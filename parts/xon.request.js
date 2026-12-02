/*! XON 2.1.2 part: request | MIT */
// THE request layer: xon.http.request (includes, navigation, forms, data-load) and xon.include.load. The core
// keeps the rules that must hold from the first moment - xon.http.allowWrites / writeAllowed, the gesture check of
// a write, xon.include.trust / isTrusted - and loads this part the first time something asks the server.
//
//   xon.http.request({ url, method, body, headers, target, source })
//     - one request per target: a new one aborts the previous (last wins); the same GET already in flight for
//       that target is shared (dedupe);
//     - while pending: aria-busy="true" + class "xon-loading" on target and source; afterwards class "xon-error"
//       on the target if it failed;
//     - "xon:before-request" (cancelable, detail.headers editable) bubbles from the source, "xon:after-request"
//       tells how it ended; the answer is never swapped here;
//     - resolves (never rejects) with { ok, status, text, url, response, aborted, cancelled, error }.
//   xon.include.load(file, target, options) - the policy is in the core's header of section 9a (xon.js):
//     same origin, inside xon.path; a component is an author template; only trusted locations run scripts;
//     a file with an extension is content (strictly sanitized); an answer the server did not mark as a
//     fragment is text.
(function () {
	'use strict';
	window.xon.part('request', function (xon) {
		var global = window, S = xon.security, L = xon.loader, H = xon.http, api = xon.include;
		var hasOwn = Object.prototype.hasOwnProperty, report = xon.report, fmt = xon._.fmt;
		var inFlight = new WeakMap(); // target element -> { key, controller, promise }

		function busy(el, on) {
			if (!el || !el.classList) return;
			if (on) { el.setAttribute('aria-busy', 'true'); el.classList.add('xon-loading'); }
			else { el.removeAttribute('aria-busy'); el.classList.remove('xon-loading'); }
		}

		/** an HTML answer (text/html or XHTML) that is not a download (Content-Disposition) */
		function isHTML(h) {
			return /^\s*(text\/html|application\/xhtml\+xml)\s*(;|$)/i.test(String(h.get('content-type') || '')) && !h.get('content-disposition');
		}
		var R = {
			/**
			 * THE ONE RULE for HTML from the server (requests, #components, the router; xon.http.isFragment / accepts).
			 * Did the SERVER mark this answer as a fragment for this page? HTML (text/html, not an attachment) AND a
			 * header: "X-Xon-Fragment: 1", or "X-Xon-Layout: <name>" equal to this page's layout (<html data-xon-layout>
			 * or <meta name="xon-layout"> in <head>). Nothing inside the body counts - a file anyone could upload
			 * can not mark itself. (result = a request result { response } or a fetch Response)
			 */
			isFragment: function (result) {
				var h = result && (result.response || result).headers;
				if (!h || typeof h.get !== 'function' || !isHTML(h)) return false;
				var layout = h.get('X-Xon-Layout') || '', mine = R.layout();
				if (layout && layout !== mine) return false;
				return h.get('X-Xon-Fragment') === '1' || !!layout;
			},
			/**
			 * Live markup when it is HTML and the server marked it (isFragment), or when it comes from a location the
			 * application trusted in its script (xon.include.trust). Anything else is shown as text, or not at all.
			 */
			accepts: function (result, url) {
				var h = result && (result.response || result).headers;
				if (!h || typeof h.get !== 'function' || !isHTML(h)) return false;
				if (R.isFragment(result)) return true;
				return !h.get('X-Xon-Layout') && !!url && api.isAccepted(url);
			},
			/** this page's layout name: <html data-xon-layout="shop"> or <meta name="xon-layout" content="shop"> in <head> */
			layout: function () {
				var meta = document.head ? document.head.querySelector('meta[name="xon-layout"]') : null;
				return document.documentElement.getAttribute('data-xon-layout') || (meta ? meta.getAttribute('content') : '') || '';
			},
			request: function (o) {
				o = o || {};
				var method = String(o.method || 'GET').toUpperCase();
				var target = o.target || null, source = o.source || null;
				var key = method + ' ' + o.url;
				var previous = target ? inFlight.get(target) : null;
				if (previous) {
					// the same GET is already in flight: share the answer, but only the first caller swaps it
					if (previous.key === key && method === 'GET' && !o.body) return previous.promise.then(function (r) { var copy = {}; for (var k in r) copy[k] = r[k]; copy.shared = true; return copy; });
					previous.superseded = true;
					if (previous.controller) previous.controller.abort();
				}
				var headers = { 'X-Xon-Request': '1' }, name;
				for (name in (o.headers || {})) if (hasOwn.call(o.headers, name)) headers[name] = o.headers[name];
				var token = S.csrfToken();
				if (method !== 'GET' && token && S.isSameOrigin(o.url)) headers['X-CSRF-Token'] = token;

				var detail = { url: o.url, method: method, headers: headers, body: o.body, target: target, source: source };
				var origin = source && source.isConnected ? source : (target && target.isConnected ? target : document);
				var go = origin.dispatchEvent(new global.CustomEvent('xon:before-request', { bubbles: true, cancelable: true, detail: detail }));
				if (!go) return Promise.resolve({ ok: false, status: 0, text: '', url: detail.url, aborted: false, cancelled: true });

				var record = { key: key, controller: typeof global.AbortController === 'function' ? new global.AbortController() : null, superseded: false, promise: null };
				var attached = !!(target && target.isConnected), began = Date.now();
				busy(target, true);
				busy(source, true);
				var init = { method: method, headers: detail.headers, credentials: 'same-origin' };
				if (detail.body !== undefined && detail.body !== null && method !== 'GET') init.body = encode(detail.body, o.multipart === true);
				if (record.controller) init.signal = record.controller.signal;

				record.promise = global.fetch(detail.url, init).then(function (response) {
					return response.text().then(function (text) {
						return { ok: response.ok, status: response.status, text: text, url: detail.url, response: response, aborted: false, cancelled: false };
					});
				}).catch(function (error) {
					return { ok: false, status: 0, text: '', url: detail.url, aborted: !!record.superseded || (error && error.name === 'AbortError'), cancelled: false, error: error };
				}).then(function (result) {
					// superseded, or the target left the page while we waited: nobody wants this answer
					if (record.superseded || (attached && !target.isConnected)) result.aborted = true;
					busy(source, false);
					if (target && inFlight.get(target) === record) {
						inFlight.delete(target);
						busy(target, false);
						if (!result.ok && !result.aborted) H.mark(target, result.status);
					} else if (!target) {
						busy(target, false);
					}
					// for tools (the debug panel): how the request ended
					(origin.isConnected ? origin : document).dispatchEvent(new global.CustomEvent('xon:after-request', { bubbles: true, detail: { url: detail.url, method: method, status: result.status, ok: result.ok, aborted: !!result.aborted, duration: Date.now() - began, fragment: R.isFragment(result), target: target, source: source } }));
					return result;
				});
				if (target) inFlight.set(target, record);
				return record.promise;
			},
			/** Abort the request that is in flight for target (used when the element leaves the page). */
			abort: function (target) {
				var record = target ? inFlight.get(target) : null;
				if (!record) return false;
				record.superseded = true;
				if (record.controller) record.controller.abort();
				inFlight.delete(target);
				busy(target, false);
				return true;
			}
		};
		/**
		 * The body of a form, sent the way the browser sends it: application/x-www-form-urlencoded, unless the form
		 * has a file (or enctype="multipart/form-data": multipart === true). FormData stays FormData up to here, so
		 * "xon:before-request" listeners (the part "offline") see the fields.
		 */
		function encode(body, multipart) {
			if (multipart || !global.FormData || !(body instanceof global.FormData) || typeof global.URLSearchParams !== 'function') return body;
			var plain = new global.URLSearchParams(), files = false;
			body.forEach(function (value, key) { if (typeof value === 'string') plain.append(key, value); else files = true; });
			return files ? body : plain;
		}
		function extensionOf(file) {
			var m = /\.([A-Za-z0-9]+)$/.exec(String(file).split('/').pop());
			return m ? m[1].toLowerCase() : '';
		}
		function layerName(file) {
			if (file.indexOf('layers/') !== 0) return null;
			var name = file.split('/').pop().split('.')[0];
			return name.charAt(0) === '_' ? name.substring(1) : name;
		}

		/**
		 * One failure = one report (xon.onError + "xon:error"). The element gets its error
		 * state (xon.http.mark) and keeps its content; the include never starts itself again.
		 */
		function failed(info, reason, status) {
			var el = info.target || info.element;
			H.mark(el, status === 'refused' ? 0 : (status || 0));
			report(status === 'refused' ? 'security' : 'request', reason + ' - include "' + info.file + '"', { element: el, url: info.url, status: status === 'refused' ? null : status });
			return null;
		}
		function callHandler(name, data, info, result) {
			var found = xon.registry.resolve(name);
			if (found && info.self && !found.auto) { report('security', fmt(217, 'handler "{0}" may not run by itself - only on a click or submit (register it with { auto: true } if it only reads)', name), { element: info.element, url: info.url }); return; }
			if (!found) { report('run', fmt(163, 'unknown handler "{0}" is not available to the page. Add  xon.use({0})  in your script.', name), { element: info.element, url: info.url }); return; }
			found.fn.apply(found.owner, [data, info.element, { ok: result.ok, status: result.status, url: info.url }]);
		}

		R.load = function (file, target, options) {
				options = options || {};
				file = String(file);
				var el = options.element || null, request = !!options.method;
				var method = String(options.method || 'GET').toUpperCase();
				var name = file.split('?')[0], extension = request ? '' : extensionOf(name);
				var info = { file: file, component: !request && !extension, extension: extension, element: el, target: null, url: '', trusted: false, method: method, status: 0, request: request, self: options.self === true };

				if (file.length > 300 || !/^[\w\/.-]+$/.test(name) || name.indexOf('//') > -1 || /(^|\/)\.\.(\/|$)/.test(name)) return Promise.resolve(failed(info, fmt(164, 'refused: not a valid include name'), 'refused'));
				var targetEl = typeof target === 'string' ? document.querySelector(target) : (target || null);
				if (target && !targetEl) return Promise.resolve(failed(info, fmt(165, 'target not found: {0}', target)));
				if (info.component) targetEl = targetEl || el;
				info.target = targetEl;

				if (!request && !info.component && api.extensions.indexOf(extension) === -1) return Promise.resolve(failed(info, fmt(166, 'refused: file type .{0} is not allowed', extension), 'refused'));
				var viaApi = info.component && !!xon.api;
				var query = file.indexOf('?') > -1 ? file.slice(file.indexOf('?')) : '';
				var plain = request ? xon.path + (name.charAt(0) === '/' ? '' : '/') + name : String(api.resolve(name, info) || '');
				if (request && name.charAt(0) === '/' && xon.path && name.indexOf(xon.path + '/') === 0) plain = name;
				var resolved = S.resolveURL(plain + query, viaApi ? null : { base: xon.path });
				if (!resolved) return Promise.resolve(failed(info, fmt(167, 'refused: not on this origin / outside xon.path'), 'refused'));
				var url = info.url = resolved.href;
				info.trusted = options.trusted === true || api.isTrusted(resolved);

				if (extension === 'css') { L.requireStyle(resolved.pathname + resolved.search); return Promise.resolve(info); }
				if (extension === 'js') {
					if (!info.trusted) return Promise.resolve(failed(info, fmt(168, 'refused: a script include needs xon.include.trust()'), 'refused'));
					return L.requireScript(resolved.pathname + resolved.search).then(function () { return info; }, function () { return failed(info, fmt(169, 'could not be loaded')); });
				}
				if (!request && (!targetEl || targetEl === document.body || targetEl === document.documentElement)) {
					// content needs a place of its own: the page is never replaced or appended to blindly
					return Promise.resolve(failed(info, fmt(170, 'needs a target (~>selector)')));
				}

				var attached = !!(targetEl && targetEl.isConnected);
				return Promise.resolve().then(function () { return api.fetch(url, info, options); }).then(function (result) {
					var own = typeof result === 'string'; // the application's own fetch hook answered
					if (own) result = { ok: true, status: 200, text: result };
					if (!result || result.aborted || result.cancelled || result.shared) return null;
					if (attached && !targetEl.isConnected) return null; // the target left the page while the request was out
					info.status = result.status;
					var type = result.response && result.response.headers ? String(result.response.headers.get('content-type') || '') : '';
					var data = result.text;
					if (/json/i.test(type)) { try { data = S.parseJSON(result.text); } catch (e) { data = result.text; } }
					if (options.handler) {
						// the answer (also an error answer with a body) belongs to the handler
						if (!result.ok) H.mark(targetEl || el, result.status); else H.mark(targetEl || el, null);
						callHandler(options.handler, data, info, result);
						if (!result.ok) report('request', fmt(171, 'include "{0}" could not be loaded{1}', file, (result.status ? ' (HTTP ' + result.status + ')' : ' (no answer)')), { element: el, url: url, status: result.status });
						return result.ok ? info : null;
					}
					if (!result.ok && request && targetEl && typeof data === 'string' && result.status >= 400 && result.status < 500 && R.isFragment(result)) {
						// a MARKED error answer (422 with the server's validation messages ...) is shown in the target;
						// the target keeps its error state (data-xon-status, class xon-error-422)
						H.mark(targetEl, result.status);
						xon.dom.setHTML(targetEl, result.text, { level: 'template', render: true, swap: options.swap });
						(targetEl.isConnected ? targetEl : document).dispatchEvent(new global.CustomEvent('xon:after-swap', { bubbles: true, detail: { target: targetEl, element: el, file: file, url: url, swap: options.swap || 'inner', trusted: false, status: result.status } }));
						return info;
					}
					if (!result.ok) {
						// content kept in the page as <script type="text/html" id="file"> is the offline fallback
						if (info.component && targetEl && S.loadFromScriptTag && S.loadFromScriptTag(name, targetEl)) return info;
						var shown = typeof api.errorContent === 'function' && targetEl ? api.errorContent(info) : null;
						if (shown !== null && shown !== undefined) xon.dom.setContent(targetEl, shown);
						return failed(info, fmt(172, 'could not be loaded{0}', (result.status ? ' (HTTP ' + result.status + ')' : ' (no answer)')), result.status);
					}
					H.mark(targetEl, null);
					if (!targetEl) return info; // a request without a target: done ("xon:after-request" tells)
					if (typeof data !== 'string') return failed(info, fmt(173, 'answered JSON: name a handler (~>$handler) to receive it'), result.status);
					var html = result.text, inserted;
					if (info.component) {
						var layer = layerName(name);
						if (layer && (!options.swap || options.swap === 'inner')) targetEl.setAttribute('data-layer', layer);
					}
					// THE one rule (xon.http.accepts): HTML the server marked (X-Xon-Fragment: 1 / X-Xon-Layout), or from a
					// location the application trusted in its script. Never a marker inside the body.
					if ((request || info.component) && !own && !R.accepts(result, resolved)) {
						if (info.component) {
							// a component is author markup: a file sent as text/plain, an upload ... never becomes live
							return failed(info, fmt(249, 'refused: a #component must be sent as text/html with the header X-Xon-Fragment: 1, or come from a folder the script trusted - xon.include.trust(\'components/\', { scripts: false })'), 'refused');
						}
						// an answer the server did not mark as a fragment is shown as text, never parsed or bound
						xon.dom.setContent(targetEl, html, options.swap);
						report('security', fmt(218, 'the answer of "{0}" is not a marked fragment (text/html + X-Xon-Fragment: 1) - inserted as text', file), { element: el, url: url, status: result.status });
						return info;
					}
					if (info.component || request) {
						inserted = xon.dom.setHTML(targetEl, html, { level: info.trusted ? 'trusted' : 'template', scripts: info.trusted, render: true, swap: options.swap });
					} else if (extension === 'txt') {
						inserted = xon.dom.setContent(targetEl, html, options.swap);
					} else {
						// a file with an extension is content, not a component: strictly sanitized, not bound
						inserted = xon.dom.setHTML(targetEl, html, { level: 'strict', swap: options.swap });
						xon.loaded.component.add(file);
					}
					var origin = targetEl.isConnected ? targetEl : document;
					var detail = { target: targetEl, element: el, file: file, url: url, swap: options.swap || 'inner', trusted: info.trusted };
					origin.dispatchEvent(new global.CustomEvent('xon:after-swap', { bubbles: true, detail: detail }));
					if (info.component) global.dispatchEvent(new global.CustomEvent('xon:component:loaded', { detail: detail }));
					return info;
				}).catch(function (error) {
					return failed(info, fmt(174, 'failed: {0}', (error && error.message ? error.message : error)));
				});
			};
		/**
		 * data-load="/url" (xon.triggers: the first one loads this part, which binds it): @load#get:/url~>(this);
		 * + data-when-visible: @visible.once; + data-every="30s": also @every(30s); + data-swap: the swap
		 */
		R.bind = function (el) {
			if (el.hasAttribute('data-show-result-in')) resultIn(el);
			if (el.hasAttribute('data-load')) load(el);
		};
		/**
		 * <form action method data-show-result-in="id"> (xon.triggers): @submit#<method>:<action>~>#id + the swap of #id
		 * (data-swap). Bound by this part since 2.1.2 (the core keeps only the trigger); the core prepares the part
		 * while the page is idle, so it is here before the first submit.
		 */
		function resultIn(el) {
			var v = el.getAttribute('data-show-result-in').trim(), ID = /^[A-Za-z][\w:.-]*$/;
			var bad = function (attr, value, fix) { report('parse', fmt(236, '{0}="{1}" - {2}', attr, value, fix), { element: el, token: attr + '="' + value + '"' }); };
			if (el.tagName !== 'FORM' || !ID.test(v)) return bad('data-show-result-in', v, fmt(245, 'put it on a <form> and write the id of the element that shows the answer'));
			var action = el.getAttribute('action') || global.location.pathname, method = String(el.getAttribute('method') || 'get').toLowerCase(), u = null;
			try { u = new global.URL(action, global.location.href); } catch (e) { u = null; }
			if (!u || u.origin !== global.location.origin || !/^(get|post|put|patch|delete)$/.test(method) || !/^[\w\/.-]+(?:\?[\w\-.%=&+,;:@\/]*)?$/.test(u.pathname + u.search)) return bad('action', action, fmt(246, 'the form needs an action on this site and method="get" or "post"'));
			var out = document.getElementById(v), swapper = out || el, swap = (swapper.getAttribute('data-swap') || '').trim();
			if (out && !out.hasAttribute('role') && !out.hasAttribute('aria-live')) out.setAttribute('role', 'status');
			xon.binder.bindTokens(el, '@submit#' + method + ':' + u.pathname + u.search + '~>#' + v + (swap && xon.parser.SWAPS.indexOf(swap) > -1 ? '|' + swap : ''), 'data-show-result-in');
		}
		function load(el) {
			var v = (el.getAttribute('data-load') || '').trim(), swap = (el.getAttribute('data-swap') || '').trim(), every = el.getAttribute('data-every');
			var bad = function (attr, value, fix) { report('parse', fmt(236, '{0}="{1}" - {2}', attr, value, fix), { element: el, token: attr + '="' + value + '"' }); };
			swap = swap && xon.parser.SWAPS.indexOf(swap) > -1 ? '|' + swap : '';
			// not an address: the name of a function (next to the classic data-require, or one the page offered with xon.use)
			if (el.hasAttribute('data-require') || xon.registry.resolve(v)) return xon.debug.log(fmt(258, 'data-load="{0}" names a function, not an address - left to other scripts', v));
			if (!/^[\w\/.-]+(?:\?[\w\-.%=&+,;:@\/]*)?$/.test(v)) return bad('data-load', v, fmt(244, 'write an address on this site, like data-load="/latest-news"'));
			if (!el.hasAttribute('aria-live')) el.setAttribute('aria-live', 'polite');
			var tokens = (el.hasAttribute('data-when-visible') ? '@visible.once' : '@load') + '#get:' + v + '~>(this)' + swap;
			if (every !== null) {
				// the value goes into a token: only a time ("30s", "500ms", "2m") is accepted
				every = every.trim();
				if (!/^\d+(\.\d+)?(ms|s|m)?$/.test(every)) bad('data-every', every, fmt(250, 'write a time, like data-every="30s", "500ms" or "2m"'));
				else tokens += ' @every(' + every + ')#get:' + v + '~>(this)' + swap;
			}
			xon.binder.bindTokens(el, tokens, 'data-load');
		}
		// from now on the calls are direct (the core's stubs only waited for this part)
		H.request = R.request;
		H.abort = R.abort;
		H.isFragment = R.isFragment;
		H.accepts = R.accepts;
		H.layout = R.layout;
		api.load = R.load;
		xon.registry.deny(R.request, R.load);
		return R;
	});
})();
