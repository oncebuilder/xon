/*! XON 2.1.2 part: offline | MIT */
// <html data-offline> : the site keeps working without a network.
//
// Read ONLY on <html> or <body> of the page (never from inserted content - XON665):
//   data-offline                             start the service worker
//   data-offline-pages="/, /pricing"         addresses saved right away (and the only pages / fragments / data saved)
//   data-offline-save="all"                  ALSO save other pages / fragments / data - only answers the server
//                                            marked "Cache-Control: public" (a request with cookies is personal)
//   data-offline-fallback="/offline.html"    page shown when a page was never saved
//   data-offline-version="3"                 change it to throw the saved copies away
//   data-offline-max="80"                    entries kept per kind
//   data-offline-assets="network-first"      scripts / styles / images: network first (default: saved copy first)
//   data-offline-status (any element)        text + data-state="online | offline | pending", kept current
// From the SCRIPT only (never from markup - a worker is code that keeps running):
//   xon.config({ offline: { worker: '/xon.sw.js', scope: '/' } })
//   worker default: xon.sw.js next to the core (the folder above parts/); scope default: xon.path + '/' or '/'.
//   A worker outside the scope's folder needs the header  Service-Worker-Allowed: <scope>  (XON663 says so).
//   Under Trusted Types the address goes through a TrustedScriptURL policy (the core's, else "xon-offline").
//
// OFFLINE FORM QUEUE. A form XON would send (data-show-result-in, an @submit#post: token, a
// boosted form) that a person submits while the browser is offline is stored in IndexedDB
// instead of being lost, and sent again - in order - when the browser is back online. The
// replay is the continuation of that person's own submit: it only happens from a page,
// only to an address the page still allows (xon.http.allowWrites), only in the SAME session
// (a record carries the origin and a hash of <meta name="xon-session" content> - else of the
// CSRF token - at queue time; a record of another session is thrown away, XON659, never sent),
// with the headers  X-Xon-Idempotency-Key: <uuid>  and  X-Xon-Replayed: 1.
// A form with a password field is never stored. Sign-out: dispatch "xon:signout" on the document
// (or call xon.parts.offline.clear('all')): the queue and every saved copy are removed.
// Same-origin script is trusted: the record checksum finds damaged / foreign records, it is not
// a protection against a script of this site (that script could send the request itself).
(function () {
	'use strict';
	// the folder of the core: this file sits in <core folder>/parts/ (or next to the core when included by hand)
	var mine = document.currentScript && document.currentScript.src ? String(document.currentScript.src) : '';
	window.xon.part('offline', function (xon) {
		var global = window, document = global.document, nav = global.navigator;
		var S = xon.security, H = xon.http;
		var STORE = 'queue', MAX_QUEUE = 100, MAX_TEXT = 1000000;
		var WRITES = { POST: 1, PUT: 1, PATCH: 1, DELETE: 1 };
		var KEY = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
		var CSRF_FIELD = /^(csrf[-_]?token|_csrf|_token|csrfmiddlewaretoken|authenticity_token)$/i;
		var SECRET = /(^|\s)(current-password|new-password|one-time-code|cc-number|cc-csc)(\s|$)/i;
		var TEXT = {
			offline: 'You are offline.',
			offlineOne: 'You are offline. 1 change will be sent when you are back online.',
			offlineMany: 'You are offline. {count} changes will be sent when you are back online.',
			pendingOne: '1 change is waiting to be sent.',
			pendingMany: '{count} changes are waiting to be sent.',
			online: '',
			back: 'You are back online.',
			queued: 'Saved on this device. It will be sent when you are back online.',
			failed: 'This could not be sent: the server did not accept it (error {status}).'
		};

		var api, host = null, started = false, registration = null, readyDone = null;
		var count = 0, wasAway = false, flushing = null, replaying = false;
		var lastSubmit = null;          // the submit event a person is causing right now
		var live = {};                  // idempotency key -> { form, target } while this page is open
		var said = {};                  // messages reported once
		var installEvent = null, channel = null, ownPolicy;
		var CACHE_PREFIX = 'xon-offline|', SESSION_KEY = 'xon-offline-session' + (xon.path ? ':' + xon.path : '');
		var ready = new Promise(function (resolve) { readyDone = resolve; });

		function online() { return nav.onLine !== false; }
		function once(code) { if (said[code]) return false; said[code] = true; return true; }
		function emit(el, name, detail) {
			var origin = el && el.isConnected ? el : document;
			return origin.dispatchEvent(new global.CustomEvent(name, { bubbles: true, detail: detail }));
		}
		function uuid() {
			var c = global.crypto;
			if (c && typeof c.randomUUID === 'function') return c.randomUUID();
			var b = c.getRandomValues(new Uint8Array(16)), hex = '';
			b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
			for (var i = 0; i < 16; i++) hex += (b[i] < 16 ? '0' : '') + b[i].toString(16) + (i === 3 || i === 5 || i === 7 || i === 9 ? '-' : '');
			return hex;
		}

		/** 64-bit FNV-1a of a string, as 16 hex digits (not a secret: it tells two values apart) */
		function hash(text) {
			var a = 0x811c9dc5, b = 0x01000193 ^ 0x5bd1e995, i, c;
			text = String(text);
			for (i = 0; i < text.length; i++) {
				c = text.charCodeAt(i);
				a = Math.imul(a ^ c, 0x01000193) >>> 0;
				b = Math.imul(b ^ c ^ (a >>> 7), 0x01000193) >>> 0;
			}
			return ('0000000' + a.toString(16)).slice(-8) + ('0000000' + b.toString(16)).slice(-8);
		}
		/**
		 * Which session is this? <meta name="xon-session" content="..."> in <head> (a value the server changes on
		 * sign-in / sign-out, e.g. a hash of the session id), else the CSRF token. Only a hash is stored.
		 */
		function session() {
			var meta = document.head ? document.head.querySelector('meta[name="xon-session"]') : null;
			if (meta) return 'meta:' + hash(meta.getAttribute('content') || '');
			var token = S.csrfToken();
			return 'csrf:' + (token ? hash(token) : '-');
		}
		/** checksum of everything a record says (finds damaged and foreign records; see the header) */
		function sumOf(r) {
			var parts = [r.key, r.url, r.method, r.origin, r.session, String(r.at)], name;
			(r.fields || []).forEach(function (f) {
				parts.push(f[0], typeof f[1] === 'string' ? 's' + f[1] : 'b' + (f[1] && f[1].size) + '|' + (f[1] && f[1].type) + '|' + (f[2] || ''));
			});
			for (name in (r.headers || {})) parts.push('h' + name + '=' + r.headers[name]);
			return hash(parts.join('\u0000'));
		}
		/** the worker address as the browser wants it: a TrustedScriptURL when Trusted Types is there */
		function scriptURL(url) {
			var tt = global.trustedTypes;
			// the core's policy "xon" (2.1.1: xon._.policy, null without Trusted Types) - it takes this site's addresses only
			if (xon._ && 'policy' in xon._) return xon._.policy ? xon._.policy.createScriptURL(url) : url;
			if (!tt || typeof tt.createPolicy !== 'function') return url;
			if (ownPolicy === undefined) {
				try {
					ownPolicy = tt.createPolicy('xon-offline', {
						// only the one address this part computed: same site, a .js file
						createScriptURL: function (s) { var u = S.resolveURL(s); if (!u || u.origin !== global.location.origin || !/\.js$/.test(u.pathname)) throw new Error('not a worker address'); return s; }
					});
				} catch (e) { ownPolicy = null; }
			}
			return ownPolicy ? ownPolicy.createScriptURL(url) : url;
		}
		function settings() {
			var c = xon.config && xon.config.offline;
			return c && typeof c === 'object' ? c : {};
		}

		// ------------------------------------------------------------------ storage (IndexedDB)
		var dbOpen = null;
		function db() {
			if (dbOpen) return dbOpen;
			dbOpen = new Promise(function (resolve, reject) {
				if (!global.indexedDB) { reject(new Error('no IndexedDB')); return; }
				// one queue per application path, so two applications of one site never send each other's forms
				var request = global.indexedDB.open('xon-offline' + (xon.path ? ':' + xon.path : ''), 1);
				request.onupgradeneeded = function () { request.result.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true }); };
				request.onsuccess = function () { resolve(request.result); };
				request.onerror = request.onblocked = function () { reject(request.error || new Error('IndexedDB refused')); };
			});
			dbOpen.catch(function () { dbOpen = null; });
			return dbOpen;
		}
		/** run fn(store) in one transaction; resolves with the result of the request fn returned */
		function tx(mode, fn) {
			return db().then(function (database) {
				return new Promise(function (resolve, reject) {
					var t = database.transaction(STORE, mode), request = fn(t.objectStore(STORE));
					t.oncomplete = function () { resolve(request ? request.result : undefined); };
					t.onerror = t.onabort = function () { reject(t.error || new Error('IndexedDB write failed')); };
				});
			});
		}
		function all() { return tx('readonly', function (s) { return s.getAll(); }).then(function (list) { return Array.isArray(list) ? list : []; }); }
		function remove(id) { return tx('readwrite', function (s) { return s.delete(id); }); }
		function recount() {
			return tx('readonly', function (s) { return s.count(); }).then(function (n) { count = +n || 0; }, function () { count = 0; }).then(render);
		}
		function changed() {
			if (channel) { try { channel.postMessage('changed'); } catch (e) { } }
			return recount();
		}

		// ------------------------------------------------------------------ status elements
		function textFor(el, state, fallback) {
			var name = 'data-offline-text-' + state;
			var own = el.getAttribute(name);
			if (own === null && host) own = host.getAttribute(name);
			return (own === null ? fallback : own).replace(/\{count\}/g, String(count));
		}
		function render() {
			var state = !online() ? 'offline' : (count > 0 ? 'pending' : 'online');
			if (state !== 'online') wasAway = true;
			var fallback = state === 'offline' ? (count === 0 ? TEXT.offline : (count === 1 ? TEXT.offlineOne : TEXT.offlineMany))
				: (state === 'pending' ? (count === 1 ? TEXT.pendingOne : TEXT.pendingMany) : (wasAway ? TEXT.back : TEXT.online));
			if (host) host.setAttribute('data-offline-state', state);
			var list = document.querySelectorAll('[data-offline-status]');
			for (var i = 0; i < list.length; i++) {
				var el = list[i], text = textFor(el, state, fallback);
				if (!el.hasAttribute('role') && !el.hasAttribute('aria-live')) el.setAttribute('role', 'status');
				if (el.getAttribute('data-state') !== state) el.setAttribute('data-state', state);
				if (el.getAttribute('data-offline-count') !== String(count)) el.setAttribute('data-offline-count', String(count));
				// written only when it changes: a status region announces every write
				if (el.textContent !== text) xon.dom.setContent(el, text);
			}
			return state;
		}

		// ------------------------------------------------------------------ the queue
		/** May this form be stored? Returns '' or the reason. */
		function secretIn(form) {
			var els = form.elements || [];
			for (var i = 0; i < els.length; i++) {
				var type = String(els[i].type || '').toLowerCase();
				if (type === 'password' || SECRET.test(els[i].getAttribute('autocomplete') || '')) return els[i].name || type;
			}
			return '';
		}
		function person() {
			var e = lastSubmit;
			// the submit event is still being delivered, came from the browser, and a person is acting
			return !!e && e.event.isTrusted === true && e.event.eventPhase !== 0 && e.active;
		}
		/** "path?query" of an address on this site (inside xon.path), or null */
		function place(url) {
			var u = S.resolveURL(String(url), { base: xon.path });
			return u && u.origin === global.location.origin ? u.pathname + u.search : null;
		}

		// The core announces every request it is about to make (the cancelable, bubbling event
		// "xon:before-request"). While offline, the write of a form a person is submitting right
		// now is taken out of that request and stored instead.
		function onBeforeRequest(e) {
			var d = e.detail;
			if (replaying || online() || !d || !WRITES[String(d.method || '').toUpperCase()]) return;
			var form = d.source;
			if (!form || form.tagName !== 'FORM' || !lastSubmit || lastSubmit.form !== form || !person()) return;
			if (!(global.FormData && d.body instanceof global.FormData)) return;
			var where = place(d.url);
			if (!where || !H.writeAllowed(where)) return;
			var secret = secretIn(form);
			if (secret) {
				xon.report('security', 'XON651: this form was not saved for later because it has a password or card field ("' + secret + '"). Such forms are only sent while the browser is online.', { element: form, url: where });
				return;
			}
			var fields = [], size = 0, big = false;
			d.body.forEach(function (value, name) {
				if (typeof value === 'string') { size += value.length; fields.push([name, value]); }
				else { size += value.size || 0; if (value.size > api.maxFileBytes) big = true; fields.push([name, value, value.name || '']); }
			});
			if (big || size > Math.max(MAX_TEXT, api.maxFileBytes)) {
				xon.report('run', 'XON652: this form was not saved for later: its files are larger than ' + api.maxFileBytes + ' bytes. Send it again when you are back online.', { element: form, url: where });
				return;
			}
			if (count >= MAX_QUEUE) {
				xon.report('run', 'XON653: this form was not saved for later: ' + MAX_QUEUE + ' changes are already waiting.', { element: form, url: where });
				return;
			}
			e.preventDefault(); // the core does not send it now (and reports nothing)
			var headers = {}, name;
			for (name in (d.headers || {})) if (/^x-xon-[\w-]+$/i.test(name) && typeof d.headers[name] === 'string') headers[name] = d.headers[name].slice(0, 200);
			var record = { key: uuid(), url: where, method: String(d.method).toUpperCase(), fields: fields, headers: headers, at: Date.now(), page: global.location.pathname,
				origin: global.location.origin, session: session() };
			record.sum = sumOf(record);
			var target = d.target && d.target.nodeType === 1 ? d.target : null;
			live[record.key] = { form: form, target: target };
			form.setAttribute('data-offline-queued', String((parseInt(form.getAttribute('data-offline-queued'), 10) || 0) + 1));
			count++; // shown at once; the stored number follows
			if (target) xon.dom.setContent(target, textFor(form, 'queued', TEXT.queued));
			render();
			tx('readwrite', function (s) { return s.add(record); }).then(function () {
				return changed().then(function () {
					emit(form, 'xon:offline-queued', { key: record.key, url: record.url, method: record.method, count: count });
				});
			}, function (error) {
				delete live[record.key];
				unmark(form);
				xon.report('run', 'XON654: this form could not be saved for later (' + (error && error.message ? error.message : 'storage refused') + '). Nothing was sent - send it again when you are back online.', { element: form, url: where });
				if (target) xon.dom.setContent(target, '');
				return recount();
			});
		}
		function unmark(form) {
			if (!form) return;
			var n = (parseInt(form.getAttribute('data-offline-queued'), 10) || 0) - 1;
			if (n > 0) form.setAttribute('data-offline-queued', String(n)); else form.removeAttribute('data-offline-queued');
		}

		/** A stored record is data from storage: checked again before anything is sent. */
		function valid(r) {
			if (!r || typeof r !== 'object' || typeof r.key !== 'string' || !KEY.test(r.key) || typeof r.url !== 'string' || !WRITES[r.method] || !Array.isArray(r.fields)) return false;
			if (r.origin !== global.location.origin || typeof r.session !== 'string' || typeof r.at !== 'number') return false;
			if (r.headers !== undefined && (!r.headers || typeof r.headers !== 'object')) return false;
			if (place(r.url) !== r.url) return false;
			for (var i = 0; i < r.fields.length; i++) {
				var f = r.fields[i];
				if (!Array.isArray(f) || typeof f[0] !== 'string' || !(typeof f[1] === 'string' || (global.Blob && f[1] instanceof global.Blob))) return false;
			}
			return r.sum === sumOf(r);
		}
		function csrfField(name, form) {
			var input = form && form.isConnected && form.elements ? form.elements[name] : null;
			if (input && typeof input.value === 'string' && input.value) return input.value;
			return S.csrfToken() || null;
		}

		/** Send one stored submission. Resolves true when the next one may follow. */
		function send(r) {
			var ui = live[r.key] || {}, form = ui.form && ui.form.isConnected ? ui.form : null, target = ui.target && ui.target.isConnected ? ui.target : null;
			var info = { key: r.key, url: r.url, method: r.method, status: 0, text: '', kept: false };
			if (!valid(r)) {
				xon.report('security', 'XON655: a stored form was thrown away: it is not a form this page could have saved.', { url: r && typeof r.url === 'string' ? r.url : '' });
				return remove(r.id).then(function () { return true; });
			}
			if (r.session !== session()) {
				// made while someone else was signed in (or before a sign-in / sign-out): never sent with THIS session
				xon.report('security', 'XON659: a saved form was thrown away, not sent: it was made in another session (someone signed in or out since). ' + r.method + ' ' + r.url, { element: form, url: r.url });
				return remove(r.id).then(function () {
					delete live[r.key];
					unmark(form);
					return changed();
				}).then(function () {
					info.count = count;
					info.reason = 'session';
					emit(form, 'xon:offline-failed', info);
					return true;
				});
			}
			if (!H.writeAllowed(r.url)) {
				if (once('w' + r.url)) xon.report('security', 'XON656: a saved form is waiting, but this page does not allow writes to "' + r.url + '". It stays saved. Add  xon.http.allowWrites(\'' + r.url.split('?')[0] + '\')  in your script.', { url: r.url });
				return Promise.resolve(false);
			}
			var body = new global.FormData();
			r.fields.forEach(function (f) {
				if (typeof f[1] !== 'string') { body.append(f[0], f[1], typeof f[2] === 'string' ? f[2] : ''); return; }
				var fresh = CSRF_FIELD.test(f[0]) ? csrfField(f[0], form) : null; // a token field gets today's token (same session: checked above)
				body.append(f[0], fresh === null ? f[1] : fresh);
			});
			var headers = {}, name;
			for (name in (r.headers || {})) if (/^x-xon-[\w-]+$/i.test(name) && typeof r.headers[name] === 'string') headers[name] = r.headers[name].slice(0, 200);
			headers['X-Xon-Idempotency-Key'] = r.key;
			headers['X-Xon-Replayed'] = '1';
			replaying = true;
			// xon.http.request adds the CSRF header from xon.security.csrfToken() as it is NOW
			var sent = H.request({ url: r.url, method: r.method, body: body, headers: headers, source: form, target: target });
			replaying = false;
			return sent.then(function (result) {
				info.status = result.status || 0;
				info.text = result.text || '';
				var again = !result.ok && (result.cancelled || result.aborted || !result.status || result.status >= 500 || result.status === 408 || result.status === 425 || result.status === 429);
				if (again) {
					// no answer, or the server is in trouble: the submission stays first in line
					info.kept = true;
					return recount().then(function () { info.count = count; emit(form, 'xon:offline-failed', info); return false; });
				}
				return remove(r.id).then(function () {
					delete live[r.key];
					unmark(form);
					return changed();
				}).then(function () {
					info.count = count;
					if (result.ok) {
						if (target) {
							// the same rule as the core: only an answer the server marked as a fragment is parsed as HTML
							if (H.isFragment(result)) xon.dom.setHTML(target, info.text, { level: 'template', render: true });
							else xon.dom.setContent(target, info.text);
						}
						emit(form, 'xon:offline-sent', info);
						return true;
					}
					if (target) xon.dom.setContent(target, textFor(form || target, 'failed', TEXT.failed).replace(/\{status\}/g, String(info.status)));
					xon.report('request', 'XON657: a saved form was refused by the server (HTTP ' + info.status + ') and was removed from the queue: ' + r.method + ' ' + r.url, { element: form, url: r.url, status: info.status });
					emit(form, 'xon:offline-failed', info);
					return false; // stop here: what follows may depend on it
				});
			});
		}

		function run() {
			return all().then(function (list) {
				var i = 0;
				var next = function () {
					if (i >= list.length || !online()) return Promise.resolve(i >= list.length);
					return send(list[i++]).then(function (go) { return go ? next() : false; });
				};
				return next();
			}).then(function (done) {
				// something was queued while we were sending: one more round
				return done ? all().then(function (list) { return list.length && online() ? run() : true; }) : false;
			});
		}
		/** Send what is waiting, in order; stops at the first failure. One run at a time (also across tabs). */
		function flush() {
			if (flushing) return flushing;
			if (!online()) return Promise.resolve(false);
			var locked = nav.locks && typeof nav.locks.request === 'function'
				? nav.locks.request('xon-offline' + (xon.path ? ':' + xon.path : ''), { ifAvailable: true }, function (lock) { return lock ? run() : false; })
				: run();
			var end = function (value) { flushing = null; return recount().then(function () { return value === true; }); };
			flushing = Promise.resolve(locked).then(end, function (error) {
				xon.report('run', 'XON658: the saved forms could not be read (' + (error && error.message ? error.message : error) + ')');
				return end(false);
			});
			return flushing;
		}

		// ------------------------------------------------------------------ the service worker
		function ask(worker, message) {
			return new Promise(function (resolve) {
				if (!worker || typeof global.MessageChannel !== 'function') { resolve(null); return; }
				var c = new global.MessageChannel();
				c.port1.onmessage = function (e) { resolve(e.data && typeof e.data === 'object' ? e.data : null); };
				try { worker.postMessage(message, [c.port2]); } catch (e) { resolve(null); }
			});
		}
		function whenActive(reg) {
			return new Promise(function (resolve) {
				var check = function () {
					if (reg.active && !reg.installing && !reg.waiting) { resolve(reg); return true; }
					return false;
				};
				var follow = function (worker) {
					if (!worker) return;
					worker.addEventListener('statechange', function () {
						// a new version that is ready takes over because THIS page asked for it
						if (worker.state === 'installed' && reg.waiting === worker) worker.postMessage({ type: 'xon:skip-waiting' });
						if (worker.state === 'activated' || worker.state === 'redundant') { if (!check() && worker.state === 'redundant' && reg.active) resolve(reg); }
					});
				};
				if (reg.waiting) reg.waiting.postMessage({ type: 'xon:skip-waiting' });
				follow(reg.installing); follow(reg.waiting);
				reg.addEventListener('updatefound', function () { follow(reg.installing); });
				check();
			});
		}
		function controlled(reg) {
			var sw = nav.serviceWorker;
			if (sw.controller && reg.active && sw.controller.scriptURL === reg.active.scriptURL) return Promise.resolve(reg);
			return new Promise(function (resolve) {
				var timer = global.setTimeout(done, 3000); // a hard reload is never controlled: do not wait for ever
				function done() { global.clearTimeout(timer); sw.removeEventListener('controllerchange', done); resolve(reg); }
				sw.addEventListener('controllerchange', done);
				if (reg.active) reg.active.postMessage({ type: 'xon:claim' });
			});
		}
		function workerURL(el) {
			var raw = (el.getAttribute('data-offline') || '').trim();
			if (raw) xon.report('parse', 'XON666: data-offline="' + raw + '" - the worker address is not read from markup (a worker is code that keeps running). Write data-offline alone, and name another file from your script:  xon.config({ offline: { worker: \'' + raw.replace(/[\\']/g, '') + '\' } })', { element: el, token: 'data-offline="' + raw + '"' });
			if (el.hasAttribute('data-offline-scope')) xon.report('parse', 'XON666: data-offline-scope is not read from markup. Set it from your script:  xon.config({ offline: { scope: \'/app/\' } })', { element: el, token: 'data-offline-scope' });
			var conf = settings();
			var core = mine.replace(/[?#].*$/, '').replace(/[^\/]*$/, '').replace(/\/parts\/$/, '/');
			var given = typeof conf.worker === 'string' && conf.worker.trim() ? conf.worker.trim() : (core || '/') + 'xon.sw.js';
			var u = S.resolveURL(given);
			if (!u || u.origin !== global.location.origin || !/\.js$/.test(u.pathname)) {
				xon.report('parse', 'XON660: the offline worker "' + given + '" - write the address of the worker file on this site, like  xon.config({ offline: { worker: \'/xon.sw.js\' } })', { element: el, url: given });
				return null;
			}
			var q = [], pages = [], attr = function (n) { return (el.getAttribute(n) || '').trim(); };
			var localPath = function (value, name) {
				var p = S.resolveURL(value);
				if (p && p.origin === global.location.origin) return p.pathname + p.search;
				xon.report('parse', 'XON661: ' + name + ' has "' + value + '" - only addresses on this site can be saved, like ' + name + '="/, /pricing"', { element: el, token: name });
				return null;
			};
			var version = attr('data-offline-version');
			if (version && !/^[\w.-]{1,32}$/.test(version)) {
				xon.report('parse', 'XON662: data-offline-version="' + version + '" - use letters, digits, dots or dashes, like data-offline-version="3"', { element: el, token: 'data-offline-version' });
				version = '';
			}
			q.push('v=' + encodeURIComponent(version || '1'));
			attr('data-offline-pages').split(',').forEach(function (item) {
				item = item.trim();
				var p = item ? localPath(item, 'data-offline-pages') : null;
				if (p && pages.indexOf(p) === -1) pages.push(p);
			});
			if (pages.length) q.push('pages=' + encodeURIComponent(pages.join(',')));
			var fallback = attr('data-offline-fallback');
			fallback = fallback ? localPath(fallback, 'data-offline-fallback') : null;
			if (fallback) q.push('fallback=' + encodeURIComponent(fallback));
			var max = parseInt(attr('data-offline-max'), 10);
			if (max > 0) q.push('max=' + max);
			if (/^network/i.test(attr('data-offline-assets'))) q.push('assets=network');
			if (attr('data-offline-save') === 'all') q.push('save=all');
			var scope = typeof conf.scope === 'string' && conf.scope.trim() ? S.resolveURL(conf.scope.trim()) : null;
			if (scope && scope.origin !== global.location.origin) scope = null;
			return {
				url: u.pathname + '?' + q.join('&'),
				folder: u.pathname.replace(/[^\/]*$/, ''),
				scope: scope ? scope.pathname : (xon.path ? xon.path + '/' : '/')
			};
		}
		function register(el) {
			if (!xon.native.serviceWorker) {
				if (xon.debug.enabled) xon.debug.log('offline: this browser (or an http:// address) has no service worker - pages are not saved; the form queue still works');
				readyDone(null);
				return;
			}
			var w = workerURL(el);
			if (!w) { readyDone(null); return; }
			var scope = w.scope;
			var options = scope === w.folder ? undefined : { scope: scope };
			var address;
			try { address = scriptURL(w.url); } catch (e) { address = w.url; }
			Promise.resolve().then(function () { return nav.serviceWorker.register(address, options); }).then(function (reg) {
				registration = reg;
				return whenActive(reg).then(controlled).then(function () {
					readyDone(reg);
					return ask(reg.active, { type: 'xon:status' });
				}).then(function (status) {
					var skipped = status && status.precache && Array.isArray(status.precache.skipped) ? status.precache.skipped : [];
					skipped.forEach(function (s) {
						if (s && typeof s.url === 'string') xon.report('request', 'XON664: "' + s.url + '" was not saved for offline use (' + String(s.reason).slice(0, 120) + '). Check the address in data-offline-pages / data-offline-fallback and what the server sends for it.', { element: el, url: s.url });
					});
				});
			}).catch(function (error) {
				var tt = /TrustedScriptURL/.test(String(error && error.message)) ? ' Under Trusted Types allow the policy: trusted-types xon xon-offline.' : '';
				xon.report('request', 'XON663: the offline worker could not be started from "' + w.url.split('?')[0] + '" for the pages below "' + scope + '" (' + (error && error.message ? error.message : error) + '). ' +
					'Copy xon.sw.js to the root of the site (so that it opens at /xon.sw.js) and name it from your script:  xon.config({ offline: { worker: \'/xon.sw.js\' } }), or make the server send the header  Service-Worker-Allowed: ' + scope + '  with that file.' + tt, { element: el, url: w.url });
				readyDone(null);
			});
		}

		// ------------------------------------------------------------------ start (first data-offline element)
		function start(el) {
			started = true;
			host = el;
			// capture phase: only remembers which form a person is submitting; nothing is stopped here
			document.addEventListener('submit', function (e) {
				var form = e.target;
				if (!form || form.tagName !== 'FORM') return;
				var ua = nav.userActivation;
				lastSubmit = { event: e, form: form, active: ua ? ua.isActive === true : true };
			}, true);
			document.addEventListener('xon:before-request', onBeforeRequest);
			global.addEventListener('offline', render);
			global.addEventListener('online', function () { render(); flush(); });
			global.addEventListener('beforeinstallprompt', function (e) {
				installEvent = e;
				emit(null, 'xon:offline-installable', {});
			});
			global.addEventListener('appinstalled', function () { installEvent = null; });
			if (xon.native.broadcastChannel) {
				try {
					channel = new global.BroadcastChannel('xon-offline' + (xon.path ? ':' + xon.path : ''));
					channel.onmessage = function () { recount(); };
				} catch (e) { channel = null; }
			}
			// sign-out: the page says so, everything this device kept for that person goes
			document.addEventListener('xon:signout', function () { api.clear('all'); });
			var now = session(), before = null;
			try { before = global.localStorage.getItem(SESSION_KEY); global.localStorage.setItem(SESSION_KEY, now); } catch (e) { before = null; }
			// the session changed since the last page of this site (signed in / out / someone else): drop what the
			// other session left behind before the worker answers anything from it
			var first = before !== null && before !== now && (before.indexOf('meta:') === 0 || now.indexOf('meta:') === 0)
				? forget(now) : Promise.resolve();
			register(el);
			// what an earlier visit left behind is sent now: it is still that person's own submit (same session)
			first.then(recount).then(function () { if (count > 0 && online()) flush(); });
		}
		/** remove the saved copies, and the waiting forms of every session but `keepSession` */
		function forget(keepSession) {
			var jobs = [dropCaches()];
			jobs.push(all().then(function (list) {
				return Promise.all(list.filter(function (r) { return !r || r.session !== keepSession; }).map(function (r) { return remove(r.id); }));
			}).then(changed, function () { }));
			return Promise.all(jobs).then(function () { }, function () { });
		}
		/** the page itself can empty Cache Storage: works with no worker running (and for every scope) */
		function dropCaches() {
			var jobs = [];
			if (registration && registration.active) jobs.push(ask(registration.active, { type: 'xon:clear' }));
			if (global.caches && typeof global.caches.keys === 'function') {
				jobs.push(global.caches.keys().then(function (names) {
					return Promise.all(names.filter(function (n) { return String(n).indexOf(CACHE_PREFIX) === 0; }).map(function (n) { return global.caches.delete(n); }));
				}, function () { }));
			}
			return Promise.all(jobs);
		}

		api = {
			/** Called by the core for every element with data-offline. Only <html> / <body> start the part. */
			bind: function (el) {
				if (el !== document.documentElement && el !== document.body) {
					// inserted content (a fragment, a component) never starts a service worker
					if (once('place')) xon.report('security', 'XON665: data-offline is read only on <html> or <body> of the page; it was ignored on <' + String(el.tagName).toLowerCase() + '>.', { element: el, token: 'data-offline' });
					return;
				}
				if (started) return;
				start(el);
			},
			/** Promise of the ServiceWorkerRegistration once the worker runs and controls this page (null: no worker). */
			ready: ready,
			/** Files up to this many bytes are stored with a queued form; a form with a larger file is not queued. */
			maxFileBytes: 1000000,
			/** Promise of the waiting submissions, oldest first: [{ key, url, method, at, fields: [[name, value]] }] */
			queue: function () {
				return all().then(function (list) {
					return list.filter(valid).map(function (r) {
						return { key: r.key, url: r.url, method: r.method, at: r.at, fields: r.fields.map(function (f) { return [f[0], f[1]]; }) };
					});
				});
			},
			/** Send what is waiting now, in order. Promise of true when the queue is empty afterwards. */
			flush: flush,
			/** clear() forgets the waiting submissions; clear('cache') the saved pages and files; clear('all') both (sign-out). */
			clear: function (what) {
				var jobs = [];
				if (what !== 'cache') jobs.push(tx('readwrite', function (s) { return s.clear(); }).then(function () {
					var forms = document.querySelectorAll('form[data-offline-queued]');
					for (var i = 0; i < forms.length; i++) forms[i].removeAttribute('data-offline-queued');
					live = {};
					return changed();
				}));
				if (what === 'cache' || what === 'all') jobs.push(dropCaches());
				return Promise.all(jobs).then(function () { return true; });
			},
			/** Look for a new worker file now and let it take over. Promise of true when a worker runs. */
			update: function () {
				if (!registration) return Promise.resolve(false);
				return registration.update().then(function () { return whenActive(registration); }).then(function () { return true; }, function () { return false; });
			},
			/** true when the browser offered to install the site as an app (see installPrompt) */
			canInstall: function () { return !!installEvent; },
			/**
			 * Show the browser's "install this site" question. Call it from a click.
			 * Promise of 'accepted' | 'dismissed' | 'unavailable' (the browser did not offer it).
			 */
			installPrompt: function () {
				var e = installEvent;
				if (!e || typeof e.prompt !== 'function') return Promise.resolve('unavailable');
				installEvent = null;
				try {
					e.prompt();
					return Promise.resolve(e.userChoice).then(function (choice) { return choice && choice.outcome === 'accepted' ? 'accepted' : 'dismissed'; }, function () { return 'dismissed'; });
				} catch (error) { return Promise.resolve('unavailable'); }
			}
		};
		return api;
	});
})();
