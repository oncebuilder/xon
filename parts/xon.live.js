/*! XON 2.0.0 part: live | MIT */
/**
 * LIVE - "keep this current".
 *
 *   <div data-live="/events/news"></div>                       an element kept current by a stream (Server-Sent Events)
 *   <div data-live="/events/cart" data-live-into="cart"></div> a xon.data store kept current
 *   <div data-live="/socket" data-live-ws></div>               the same over a WebSocket
 *   xon.parts.live.connect('/events/cart', { data: 'cart' })   the script form
 *   xon.data('cart', { count: 0 }, { sync: true })             the tabs of this site stay in step (xon.parts.live.sync)
 *
 * What a server message may do - and nothing else:
 *   - change the ONE store the page named for that stream:  { "set": {…} }  { "merge": {…} }  { "push": {…} }  { "remove": {…} }
 *   - put a sanitized HTML fragment into the element that asked for the stream (SSE event "fragment"). XON in it
 *     is bound only where a PERSON then acts (a click, typing): anything that would run or ask the server by
 *     itself is taken out first - unless the element says data-live-bind (then: the same trust as a marked fragment).
 * A message never chooses a store, never calls a function by itself, never navigates, never makes the page send anything.
 */
(function () {
	'use strict';
	window.xon.part('live', function (xon) {
		var S = xon.security, R = xon.reactivity, B = xon.binder;
		var hasOwn = Object.prototype.hasOwnProperty;
		var FORBIDDEN = /^(__proto__|constructor|prototype)$/;
		var STORE = /^[A-Za-z_][A-Za-z0-9_]*$/, ID = /^[A-Za-z][\w:.-]*$/, INDEX = /^(0|[1-9]\d{0,8})$/;
		var SWAPS = { inner: 1, append: 1, prepend: 1, morph: 1 };
		var OPS = ['set', 'merge', 'push', 'remove'];

		/** xon.parts.live.options - times in milliseconds, sizes in characters */
		var options = {
			backoff: 1000,       // first wait before the part's own reconnect; doubles each time
			cap: 30000,          // longest wait between two attempts
			stable: 5000,        // a stream counts as working again only after it stayed open this long (else the wait keeps growing)
			giveUp: 12,          // after this many attempts in a row without a working stream the part stops (0 = never)
			pause: 30000,        // a tab hidden for longer than this closes its streams (reopened when it is shown again)
			maxMessage: 1048576  // a longer message is ignored
		};

		var conns = {};                 // key -> connection (one per address)
		var users = new WeakMap();      // element -> its user record
		var said = {};                  // what was already reported (each problem once per stream)
		var hideTimer = null, listening = false;

		function plain(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }
		function own(o, k) { return hasOwn.call(o, k); }

		function once(phase, key, message, detail) {
			if (said[key]) return;
			said[key] = true;
			xon.report(phase, message, detail || {});
		}

		// ---------------------------------------------------------------------
		// addresses
		// ---------------------------------------------------------------------
		/** address from markup or script -> { key, href, ws } or null. Same site (or an origin the page listed) only. */
		function resolve(address, ws, credentials) {
			if (typeof address !== 'string') return null;
			var a = address.trim();
			if (!a) return null;
			if (/^wss?:/i.test(a)) {
				if (!ws) return null;
				a = a.replace(/^ws/i, 'http'); // checked like every other address: as http(s) of the same host
			}
			if (!/^[a-z][a-z0-9+.-]*:/i.test(a) && a.charAt(0) !== '/') a = xon.path + '/' + a;
			var u = S.resolveURL(a, { base: xon.path });
			if (!u) return null;
			u.hash = '';
			var href = ws ? u.href.replace(/^http/, 'ws') : u.href;
			// cookies to another site the page listed: only when the author asked (withCredentials), never for a WebSocket option
			var cred = !ws && !!credentials && u.origin !== window.location.origin;
			return { key: href + (cred ? ' credentials' : ''), href: href, ws: !!ws, credentials: cred };
		}
		function withLastId(href, id) {
			if (!id) return href;
			return href + (href.indexOf('?') > -1 ? '&' : '?') + 'last-event-id=' + encodeURIComponent(id);
		}

		// ---------------------------------------------------------------------
		// store messages: set / merge / push / remove on the ONE store the page named
		// ---------------------------------------------------------------------
		/** "user.name" -> ['user', 'name']; null for anything that could walk into a prototype. "" = the store itself. */
		function keysOf(path) {
			if (typeof path !== 'string' || path.length > 200) return null;
			if (path === '') return [];
			var keys = path.split('.');
			if (keys.length > 16) return null;
			for (var i = 0; i < keys.length; i++) if (keys[i] === '' || FORBIDDEN.test(keys[i])) return null;
			return keys;
		}
		/** a value from a message is data: no key anywhere inside may be a prototype name */
		function safe(value, depth) {
			if (value === null || typeof value !== 'object') return true;
			depth = depth || 0;
			if (depth > 32) return false;
			var i;
			if (Array.isArray(value)) {
				for (i = 0; i < value.length; i++) if (!safe(value[i], depth + 1)) return false;
				return true;
			}
			var names = Object.keys(value);
			for (i = 0; i < names.length; i++) if (FORBIDDEN.test(names[i]) || !safe(value[names[i]], depth + 1)) return false;
			return true;
		}
		/** may `key` be written on this container? (a list only takes the next positions - never "length", never a hole) */
		function writable(box, key) {
			if (!Array.isArray(box)) return true;
			return INDEX.test(key) && +key <= box.length;
		}
		/** the container that holds the last key; own properties only; plain objects are created on the way when asked */
		function parentOf(store, keys, create) {
			var box = store;
			for (var i = 0; i < keys.length - 1; i++) {
				var k = keys[i], next = own(box, k) ? box[k] : undefined;
				if (next === null || typeof next !== 'object') {
					if (!create || !writable(box, k)) return null;
					box[k] = {};
					next = box[k];
				}
				box = next;
			}
			return box;
		}
		function valueAt(store, keys) {
			if (!keys.length) return store;
			var box = parentOf(store, keys, false), last = keys[keys.length - 1];
			return box && own(box, last) ? box[last] : undefined;
		}
		function setAt(store, keys, value) {
			if (!keys.length) return false;
			var box = parentOf(store, keys, true), last = keys[keys.length - 1];
			if (!box || !writable(box, last)) return false;
			box[last] = value;
			return true;
		}
		function mergeInto(target, source) {
			var names = Object.keys(source);
			for (var i = 0; i < names.length; i++) {
				var k = names[i], v = source[k];
				if (plain(v) && own(target, k) && plain(target[k])) mergeInto(target[k], v);
				else target[k] = v;
			}
		}
		function matches(item, want) {
			if (!plain(item)) return false;
			var names = Object.keys(want);
			if (!names.length) return false;
			for (var i = 0; i < names.length; i++) if (!own(item, names[i]) || item[names[i]] !== want[names[i]]) return false;
			return true;
		}
		function removeAt(store, keys, what) {
			var box = valueAt(store, keys);
			if (Array.isArray(box)) {
				if (typeof what === 'number') {
					if (Math.floor(what) !== what || what < 0 || what >= box.length) return false;
					box.splice(what, 1);
					return true;
				}
				if (!plain(what)) return false;
				for (var i = box.length - 1; i >= 0; i--) if (matches(box[i], what)) box.splice(i, 1);
				return true;
			}
			if (!plain(box) || (typeof what !== 'string' && typeof what !== 'number')) return false;
			what = String(what);
			if (FORBIDDEN.test(what)) return false;
			if (own(box, what)) delete box[what];
			return true;
		}

		/** Apply one parsed message to one store. Returns the list of refused entries (for the report). */
		function applyOps(name, msg, max) {
			var refused = [];
			var store = R.store(name) || R.store(name, {});
			if (!store) return ['the store "' + name + '"'];
			R.batch(function () {
				for (var o = 0; o < OPS.length; o++) {
					var op = OPS[o], part = msg[op];
					if (part === undefined) continue;
					if (!plain(part) || !safe(part)) { refused.push(op); continue; }
					if (op === 'merge') {
						if (Array.isArray(R.toRaw(store))) refused.push('merge (the store is a list)'); else mergeInto(store, part);
						continue;
					}
					var paths = Object.keys(part);
					for (var i = 0; i < paths.length; i++) {
						var keys = keysOf(paths[i]), value = part[paths[i]], ok = false;
						if (keys) {
							if (op === 'set') ok = setAt(store, keys, value);
							else if (op === 'remove') ok = removeAt(store, keys, value);
							else {
								var list = valueAt(store, keys);
								if (list === undefined && keys.length && setAt(store, keys, [])) list = valueAt(store, keys);
								if (Array.isArray(list)) {
									list.push(value);
									if (max && list.length > max) list.splice(0, list.length - max);
									ok = true;
								}
							}
						}
						if (!ok) refused.push(op + ' "' + paths[i] + '"');
					}
				}
			});
			return refused;
		}

		// ---------------------------------------------------------------------
		// what arrives
		// ---------------------------------------------------------------------
		function eachUser(c, fn) {
			var list = c.users.slice();
			for (var i = 0; i < list.length; i++) fn(list[i]);
		}
		/** a data message: strict JSON, an object, only the four operations */
		function onData(c, text) {
			if (typeof text !== 'string') return;
			if (text.length > options.maxMessage) { once('request', 'big' + c.key, 'XON620: a message of the live stream is longer than ' + options.maxMessage + ' characters and was ignored - send smaller messages', { url: c.href }); return; }
			var msg;
			try { msg = S.parseJSON(text); } catch (e) { msg = undefined; }
			if (!plain(msg)) {
				once('request', 'json' + c.key, 'XON621: the live stream sent something that is not a JSON object - send  data: {"set": {"count": 3}}  (for HTML use the event name "fragment":  event: fragment)', { url: c.href });
				return;
			}
			if (c.ws) {
				// a WebSocket has no event names and no ids of its own: they travel inside the JSON
				if (typeof msg.id === 'string' || typeof msg.id === 'number') c.lastId = String(msg.id).slice(0, 512);
				if (msg.close === true) { finish(c); return; }
				if (typeof msg.fragment === 'string') onFragment(c, msg.fragment);
			}
			var has = false, taken = false;
			for (var o = 0; o < OPS.length; o++) if (msg[OPS[o]] !== undefined) has = true;
			eachUser(c, function (user) {
				if (typeof user.message === 'function') {
					taken = true;
					try { user.message(msg); } catch (error) { xon.report('run', error, { url: c.href }); }
				}
				if (!has || !user.store) return;
				taken = true;
				var refused = applyOps(user.store, msg, user.max);
				if (refused.length) once('security', 'path' + c.key + refused[0], 'XON622: the live stream tried something that is not allowed and it was skipped: ' + refused.join(', ') + ' - paths are plain names with dots ("user.name", "items.0"), never __proto__ / constructor / prototype', { url: c.href, element: user.el });
			});
			if (!has) {
				if (!(c.ws && (msg.id !== undefined || msg.close !== undefined || typeof msg.fragment === 'string')) && !taken) once('request', 'unknown' + c.key, 'XON623: the live stream sent a message with none of "set", "merge", "push", "remove" - it was ignored', { url: c.href });
			} else if (!taken) {
				once('bind', 'nostore' + c.key, 'XON624: the live stream sends data but the page did not say where it goes - add data-live-into="cart" (the name of your xon.data store) to the element', { url: c.href });
			}
		}
		/**
		 * A live fragment may only add what a PERSON then uses: tokens that react to an event of the person (a click,
		 * typing ...) and call / assign / re-dispatch. Unless the element opted in with data-live-bind, everything
		 * that would run or ask the server by itself is taken out before the HTML is bound: tokens without a trigger,
		 * @load / @init / @visible / @every / @destroy, every #request, %template and ~/route, the classic & forms,
		 * and the plain words that load or send (data-load, data-show-result-in, data-instant, data-live ...).
		 */
		var SELF_RUN = { load: 1, init: 1, visible: 1, every: 1, destroy: 1 };
		var REQUEST_WORDS = /^data-(load|load-into|every|when-visible|show-result-in|instant|require|component|command|commands|onclick|xon-boost|xon-route|xon-resume|live|offline|table|optimistic)(-|$)/;
		function disarm(root) {
			var all = root.querySelectorAll('*'), dropped = 0;
			for (var i = 0; i < all.length; i++) {
				var el = all[i];
				for (var a = el.attributes.length - 1; a >= 0; a--) {
					var name = el.attributes[a].name;
					if (REQUEST_WORDS.test(name)) { el.removeAttribute(name); dropped++; }
				}
				var raw = el.getAttribute('data-xon');
				if (raw === null) continue;
				var parsed = xon.parser.parseAttribute(raw), keep = parsed.errors.length === 0;
				parsed.nodes.forEach(function (node) {
					if (node.type === 'classic' || (node.type === 'action' && (!node.trigger || SELF_RUN[node.trigger.event] === 1 || node.route || node.action.kind === 'include' || node.action.kind === 'template' || node.action.kind === 'route'))) keep = false;
				});
				if (!keep) { el.removeAttribute('data-xon'); dropped++; }
			}
			return dropped;
		}
		/** an HTML fragment: only ever through the sanitizer, only into the elements that asked for this stream */
		function onFragment(c, html) {
			if (typeof html !== 'string') return;
			if (html.length > options.maxMessage) { once('request', 'big' + c.key, 'XON620: a message of the live stream is longer than ' + options.maxMessage + ' characters and was ignored - send smaller messages', { url: c.href }); return; }
			eachUser(c, function (user) {
				var el = user.el;
				if (!el || user.store || !el.isConnected) return;
				try {
					var fragment = S.sanitize(html, 'template');
					if (!el.hasAttribute('data-live-bind') && disarm(fragment)) once('security', 'disarm' + c.key, 'XON632: a live fragment carried XON that runs or asks the server by itself (@load, #requests, data-load ...) - it was taken out. Add data-live-bind to the element if the stream may send such markup', { element: el, url: c.href });
					if (user.swap === 'morph' && user.morph) {
						user.morph(el, fragment);
						xon.render(el);
					} else {
						var nodes = [].slice.call(fragment.childNodes);
						if (user.swap === 'append') el.appendChild(fragment);
						else if (user.swap === 'prepend') el.insertBefore(fragment, el.firstChild);
						else { el.textContent = ''; el.appendChild(fragment); }
						for (var n = 0; n < nodes.length; n++) if (nodes[n].nodeType === 1 && nodes[n].isConnected) B.mount(nodes[n]);
					}
					trim(user);
				} catch (error) { xon.report('run', error, { element: el, url: c.href }); }
			});
		}
		/** data-live-max: a feed keeps only its newest N children */
		function trim(user) {
			var el = user.el, max = user.max;
			if (!max || (user.swap !== 'append' && user.swap !== 'prepend')) return;
			var count = el.children.length, first = user.swap === 'append';
			while (count > max) {
				var node = first ? el.firstChild : el.lastChild;
				if (node.nodeType === 1) { xon.destroy(node); count--; }
				el.removeChild(node);
			}
		}

		// ---------------------------------------------------------------------
		// connections: one per address, shared by every element / store that uses it
		// ---------------------------------------------------------------------
		function setState(c, state) {
			c.state = state;
			var first = state === 'connecting' && !c.wasOpen && !c.tries && !c.fails;
			var again = state === 'connecting' && !first;
			eachUser(c, function (user) { showState(c, user, state, first, again); });
		}
		function showState(c, user, state, first, again) {
			var stopped = state === 'closed' && c.given;
			var el = user.el;
			if (typeof user.state === 'function') { try { user.state(state); } catch (error) { xon.report('run', error, { url: c.href }); } }
			if (!el) return;
			var changed = el.getAttribute('data-live-state') !== state;
			el.setAttribute('data-live-state', state);
			if (first) { el.setAttribute('aria-busy', 'true'); user.busy = true; }
			else if (user.busy) { el.removeAttribute('aria-busy'); user.busy = false; }
			if (user.status) {
				var out = document.getElementById(user.status);
				if (out) {
					if (!out.hasAttribute('role') && !out.hasAttribute('aria-live')) out.setAttribute('role', 'status');
					var text = again ? (el.getAttribute('data-live-reconnecting') || 'Reconnecting…') : (stopped ? (el.getAttribute('data-live-stopped') || 'Live updates stopped. Reload the page to try again.') : '');
					if (out.textContent !== text) out.textContent = text;
				}
			}
			if (changed && el.isConnected) el.dispatchEvent(new window.CustomEvent('xon:live', { bubbles: true, detail: { url: c.href, state: state } }));
		}
		function shut(c) {
			if (c.timer) { window.clearTimeout(c.timer); c.timer = null; }
			var s = c.source;
			c.source = null;
			if (s) { try { s.close(); } catch (e) { } }
		}
		/** the server said "close": stop for good (no reconnect) */
		function finish(c) {
			shut(c);
			if (conns[c.key] === c) delete conns[c.key];
			setState(c, 'closed');
		}
		/** the part's own reconnect: exponential backoff with jitter, at most options.cap */
		function retry(c) {
			if (c.paused || conns[c.key] !== c) return;
			// a stream that opens and drops at once is not "working again": the wait keeps growing
			if (c.openedAt && Date.now() - c.openedAt >= options.stable) c.tries = 0;
			c.openedAt = 0;
			if (options.giveUp > 0 && c.tries >= options.giveUp) { giveUp(c); return; }
			var wait = Math.min(options.cap, options.backoff * Math.pow(2, Math.min(c.tries, 20)));
			wait = wait / 2 + Math.random() * wait / 2;
			c.tries++;
			setState(c, 'connecting');
			if (c.tries === 2) once('request', 'down' + c.key, 'XON625: the live stream is not answering - trying again (the wait doubles up to ' + Math.round(options.cap / 1000) + ' s). Check that the address answers with Content-Type: text/event-stream', { url: c.href });
			c.timer = window.setTimeout(function () { c.timer = null; open(c); }, wait);
		}
		function opened(c) {
			c.wasOpen = true;
			c.openedAt = Date.now();
			setState(c, 'open');
		}
		/** too many attempts in a row: stop asking a server that does not answer. The connection stays known,
		 *  so "online" (the network is back), the tab being shown again, or reconnect() gives it a fresh round. */
		function giveUp(c) {
			shut(c);
			c.given = true;
			once('request', 'gave' + c.key, 'XON627: the live stream did not work after ' + c.tries + ' attempts and the page stopped trying. It tries again when the network comes back, when the tab is shown again, or on xon.parts.live.reconnect()', { url: c.href });
			setState(c, 'closed');
		}
		/** a fresh round of attempts (tries start again at the shortest wait) */
		function restart(c) {
			c.given = false;
			c.tries = 0;
			c.fails = 0;
			open(c);
		}
		function open(c) {
			shut(c);
			if (c.paused || conns[c.key] !== c) return;
			setState(c, 'connecting');
			var address = withLastId(c.href, c.lastId), source;
			try {
				if (c.ws) {
					source = new window.WebSocket(address);
					source.onopen = function () { if (c.source === source) opened(c); };
					source.onmessage = function (e) {
						if (c.source !== source) return;
						if (typeof e.data !== 'string') { once('request', 'binary' + c.key, 'XON626: the WebSocket sent a binary message - send text (JSON) messages', { url: c.href }); return; }
						onData(c, e.data);
					};
					source.onclose = function () { if (c.source === source) { c.source = null; retry(c); } };
					// nothing is ever sent on the socket: a message from the server cannot make the page write
				} else {
					// cookies travel on the same origin only; to another origin the page listed only with the author's
					// opt-in (data-live-credentials / { credentials: true }) - that server must answer with
					// Access-Control-Allow-Origin: <this origin> + Access-Control-Allow-Credentials: true
					source = c.credentials ? new window.EventSource(address, { withCredentials: true }) : new window.EventSource(address);
					source.onopen = function () { if (c.source === source) opened(c); };
					source.onmessage = function (e) {
						if (c.source !== source) return;
						if (e.lastEventId) c.lastId = e.lastEventId;
						onData(c, e.data);
					};
					source.addEventListener('fragment', function (e) {
						if (c.source !== source) return;
						if (e.lastEventId) c.lastId = e.lastEventId;
						onFragment(c, e.data);
					});
					source.addEventListener('close', function () { if (c.source === source) finish(c); });
					source.onerror = function () {
						if (c.source !== source) return;
						// a drop after a stream that worked for a while starts the count again; one that opens and
						// drops at once does not (else the browser's own quick reconnect would repeat for ever)
						if (c.openedAt && Date.now() - c.openedAt >= options.stable) c.fails = 0;
						c.fails++;
						// the first drop: the browser reconnects by itself (it honours "retry:" and sends Last-Event-ID)
						if (source.readyState === 0 && c.fails < 2) { setState(c, 'connecting'); return; }
						// it gave up (an HTTP error) or failed twice in a row: the part takes over, with backoff
						shut(c);
						retry(c);
					};
				}
				c.source = source;
			} catch (error) {
				c.source = null;
				c.fails++;
				retry(c);
			}
		}
		function watchPage() {
			if (listening) return;
			listening = true;
			document.addEventListener('visibilitychange', function () {
				var key, c;
				if (document.hidden) {
					if (hideTimer === null) hideTimer = window.setTimeout(function () {
						hideTimer = null;
						for (key in conns) { c = conns[key]; if (!c.paused) { shut(c); c.paused = true; setState(c, 'closed'); } }
					}, options.pause);
					return;
				}
				if (hideTimer !== null) { window.clearTimeout(hideTimer); hideTimer = null; }
				for (key in conns) { c = conns[key]; if (c.paused) { c.paused = false; open(c); } else if (c.given) restart(c); }
			});
			// back on the network: do not sit out the rest of a long wait
			window.addEventListener('online', function () {
				for (var key in conns) { var c = conns[key]; if (!c.paused && (c.timer || c.given)) restart(c); }
			});
		}
		function join(where, user) {
			var c = conns[where.key];
			if (!c) {
				c = conns[where.key] = { key: where.key, href: where.href, ws: where.ws, credentials: where.credentials, users: [], source: null, state: 'connecting', wasOpen: false, fails: 0, tries: 0, timer: null, lastId: '', paused: false, given: false, openedAt: 0 };
				c.users.push(user);
				user.conn = c;
				watchPage();
				open(c);
				return c;
			}
			c.users.push(user);
			user.conn = c;
			showState(c, user, c.state, c.state === 'connecting' && !c.wasOpen && !c.tries && !c.fails, c.state === 'connecting' && (c.wasOpen || c.tries > 0 || c.fails > 0));
			return c;
		}
		function leave(user) {
			var c = user.conn;
			if (!c) return;
			user.conn = null;
			var i = c.users.indexOf(user);
			if (i > -1) c.users.splice(i, 1);
			if (user.el) {
				user.el.setAttribute('data-live-state', 'closed');
				if (user.busy) { user.el.removeAttribute('aria-busy'); user.busy = false; }
			}
			if (!c.users.length) {
				shut(c);
				c.state = 'closed';
				if (conns[c.key] === c) delete conns[c.key];
			}
		}

		// ---------------------------------------------------------------------
		// markup
		// ---------------------------------------------------------------------
		function bind(el) {
			if (!el || el.nodeType !== 1 || users.has(el)) return;
			var ws = el.hasAttribute('data-live-ws');
			var address = (el.getAttribute('data-live') || '').trim() || (el.getAttribute('data-live-ws') || '').trim();
			var where = resolve(address, ws, el.hasAttribute('data-live-credentials'));
			var shown = ws ? 'data-live-ws="' + address + '"' : 'data-live="' + address + '"';
			if (!where) {
				users.set(el, {});
				if (!address) xon.report('parse', 'XON601: data-live needs an address on this site, like data-live="/events/news"', { element: el, token: shown });
				else xon.report('security', 'XON602: ' + shown + ' was refused - a live address must be on this site (start it with "/"), or on a site the page listed in xon.config({ allowOrigins })', { element: el, token: shown });
				el.setAttribute('data-live-state', 'closed');
				return;
			}
			var user = { el: el, store: null, swap: 'inner', max: 0, status: null, busy: false, conn: null, morph: null };
			var into = el.getAttribute('data-live-into');
			if (into !== null) {
				into = into.trim();
				if (STORE.test(into) && !FORBIDDEN.test(into)) user.store = into;
				else { users.set(el, {}); xon.report('parse', 'XON603: data-live-into="' + into + '" is not the name of a store - write the name you gave xon.data(), like data-live-into="cart"', { element: el, token: 'data-live-into="' + into + '"' }); el.setAttribute('data-live-state', 'closed'); return; }
			}
			var swap = (el.getAttribute('data-live-swap') || '').trim();
			if (swap) {
				if (SWAPS[swap] === 1) user.swap = swap;
				else xon.report('parse', 'XON604: data-live-swap="' + swap + '" is not known - write one of inner, append, prepend, morph (inner is used now)', { element: el, token: 'data-live-swap="' + swap + '"' });
			}
			var max = el.getAttribute('data-live-max');
			if (max !== null) {
				if (/^\s*[1-9]\d{0,5}\s*$/.test(max)) user.max = parseInt(max, 10);
				else xon.report('parse', 'XON605: data-live-max="' + max + '" must be a whole number above 0, like data-live-max="50"', { element: el, token: 'data-live-max="' + max + '"' });
			}
			var status = el.getAttribute('data-live-status');
			if (status !== null) {
				status = status.trim();
				if (ID.test(status)) user.status = status;
				else xon.report('parse', 'XON606: data-live-status="' + status + '" must be the id of the element that shows "Reconnecting…", like data-live-status="news-status"', { element: el, token: 'data-live-status="' + status + '"' });
			}
			if (user.swap === 'morph') {
				xon.part('morph').then(function (part) {
					var fn = part && (part.morph || part.apply);
					if (typeof fn !== 'function') throw new Error('no morph function');
					user.morph = function (target, fragment) { return fn.call(part, target, fragment); };
				}).catch(function () {
					once('bind', 'morph', 'XON607: data-live-swap="morph" needs the part xon.morph.js next to xon.live.js - until it is there the content is replaced (inner)', { element: el });
				});
			}
			// a region that changes by itself is announced politely - unless the author decided otherwise
			if (!user.store && !el.hasAttribute('aria-live')) el.setAttribute('aria-live', 'polite');
			users.set(el, user);
			join(where, user);
			B.onDestroy(el, function () { leave(user); if (users.get(el) === user) users.delete(el); });
		}

		// ---------------------------------------------------------------------
		// script API
		// ---------------------------------------------------------------------
		/**
		 * connect('/events/cart', { data: 'cart' }) keeps the store "cart" current.
		 * Options: data (store name), ws (true = WebSocket), max (lists that grow by "push" keep the newest N),
		 * message(fn) gets every parsed data message, state(fn) gets 'connecting' | 'open' | 'closed'.
		 * Returns { url, state, close() } or null when the address was refused.
		 */
		function connect(address, opts) {
			opts = opts || {};
			var where = resolve(String(address), !!opts.ws, opts.credentials === true);
			if (!where) { xon.report('security', 'XON602: xon.parts.live.connect("' + address + '") was refused - a live address must be on this site (start it with "/"), or on a site the page listed in xon.config({ allowOrigins })', { url: String(address) }); return null; }
			var user = { el: null, store: null, swap: 'inner', max: opts.max > 0 ? Math.floor(opts.max) : 0, status: null, busy: false, conn: null, message: typeof opts.message === 'function' ? opts.message : null, state: typeof opts.state === 'function' ? opts.state : null };
			if (opts.data !== undefined && opts.data !== null) {
				if (typeof opts.data !== 'string' || !STORE.test(opts.data) || FORBIDDEN.test(opts.data)) { xon.report('bind', 'XON603: xon.parts.live.connect(..., { data: "' + opts.data + '" }) - data must be the name of a store, like { data: "cart" }'); return null; }
				user.store = opts.data;
			}
			var c = join(where, user);
			return {
				url: where.href,
				get state() { return user.conn ? c.state : 'closed'; },
				close: function () { leave(user); }
			};
		}
		/** close(element) stops that element's use of its stream; close('/events/news') closes the stream for everybody */
		function close(target) {
			if (target && target.nodeType === 1) {
				var user = users.get(target);
				if (user && user.conn) leave(user);
				return !!user;
			}
			var done = false;
			matching(target).forEach(function (c) {
				shut(c);
				delete conns[c.key];
				setState(c, 'closed');
				eachUser(c, function (user) { user.conn = null; });
				c.users.length = 0;
				done = true;
			});
			return done;
		}
		/** the open connections to an address (SSE or WebSocket, with or without credentials); every one without an address */
		function matching(address) {
			var out = [], hrefs = {}, key;
			if (address === undefined) { for (key in conns) out.push(conns[key]); return out; }
			if (typeof address !== 'string') return out;
			[false, true].forEach(function (ws) { var w = resolve(address, ws); if (w) hrefs[w.href] = 1; });
			for (key in conns) if (hrefs[conns[key].href] === 1) out.push(conns[key]);
			return out;
		}
		/** state('/events/news') -> 'connecting' | 'open' | 'closed' */
		function state(address) {
			var c = matching(String(address))[0];
			return c ? c.state : 'closed';
		}
		/** reconnect('/events/news') (or every stream): a fresh round of attempts now, also after the part gave up */
		function reconnect(address) {
			var list = matching(address);
			list.forEach(function (c) { if (!c.paused) restart(c); });
			return list.length > 0;
		}

		// ---------------------------------------------------------------------
		// cross-tab sync: xon.data(name, value, { sync: true })
		//   every tab of this origin that asked for it keeps the same store. BroadcastChannel('xon:' + name),
		//   or the "storage" event where there is no BroadcastChannel. A message is the whole store as strict
		//   JSON with a counter: the higher counter wins (last writer wins), equal counters are settled by tab id.
		// ---------------------------------------------------------------------
		var TAB = (Date.now().toString(36) + Math.random().toString(36).slice(2, 10));
		var SYNC_KEY = 'xon:sync:', synced = {}, storageOn = false;

		/** make the reactive `target` equal to the plain `source` in place (bindings keep their objects) */
		function reconcile(target, source) {
			var i, k;
			if (Array.isArray(source)) {
				for (i = 0; i < source.length; i++) put(target, i, source[i], i < target.length);
				if (target.length > source.length) target.splice(source.length);
				return;
			}
			var names = Object.keys(target);
			for (i = 0; i < names.length; i++) if (!own(source, names[i])) delete target[names[i]];
			names = Object.keys(source);
			for (i = 0; i < names.length; i++) { k = names[i]; put(target, k, source[k], own(target, k)); }
		}
		function put(target, key, value, has) {
			var now = has ? target[key] : undefined;
			if (now !== null && typeof now === 'object' && value !== null && typeof value === 'object' && Array.isArray(now) === Array.isArray(value)) reconcile(now, value);
			else if (now !== value || !has) target[key] = value;
		}
		function sync(name) {
			name = String(name);
			if (!STORE.test(name) || FORBIDDEN.test(name)) { xon.report('bind', 'XON630: xon.parts.live.sync("' + name + '") - not the name of a store'); return false; }
			if (synced[name]) return true;
			var s = synced[name] = { clock: 0, last: null, channel: null, applying: false, effect: null, receive: null };
			var post = function (text) {
				if (s.channel) { try { s.channel.postMessage(text); } catch (e) { } }
				else { try { window.localStorage.setItem(SYNC_KEY + name, text); } catch (e) { } }
			};
			var sendStore = function () { if (s.last !== null) post('{"from":' + JSON.stringify(TAB) + ',"n":' + s.clock + ',"store":' + s.last + '}'); };
			s.receive = function (text) {
				if (typeof text !== 'string' || text.length > options.maxMessage) return;
				var m;
				try { m = S.parseJSON(text); } catch (e) { m = null; }
				if (!plain(m) || typeof m.from !== 'string' || m.from === TAB) return;
				if (m.hello === 1) { if (s.clock > 0) sendStore(); return; } // a new tab asks for the current state
				var store = R.store(name), value = m.store;
				if (!store) return;
				if (typeof m.n !== 'number' || !(m.n >= 1) || Math.floor(m.n) !== m.n || m.n > 9007199254740990 ||
					value === null || typeof value !== 'object' || Array.isArray(value) !== Array.isArray(R.toRaw(store)) || !safe(value)) {
					once('security', 'sync' + name, 'XON631: a message from another tab for the store "' + name + '" was not what xon.parts.live.sync sends and was ignored');
					return;
				}
				// last writer wins: an older counter loses; equal counters are settled the same way in every tab
				if (m.n < s.clock || (m.n === s.clock && m.from < TAB)) return;
				s.clock = m.n;
				s.applying = true;
				try { R.batch(function () { reconcile(store, value); }); } finally { s.applying = false; }
				s.last = JSON.stringify(store); // what we hold now is what was received: not sent back (no loop)
			};
			if (typeof window.BroadcastChannel === 'function') {
				s.channel = new window.BroadcastChannel('xon:' + name);
				s.channel.onmessage = function (e) { s.receive(e.data); };
			} else if (!storageOn) {
				storageOn = true;
				window.addEventListener('storage', function (e) {
					if (!e.key || e.key.indexOf(SYNC_KEY) !== 0 || e.newValue === null) return;
					var other = synced[e.key.slice(SYNC_KEY.length)];
					if (other && !other.channel) other.receive(e.newValue);
				});
			}
			var first = true;
			s.effect = R.effect(function () {
				var store = R.store(name);
				if (!store) return;
				var json = JSON.stringify(store); // reads everything: the effect runs again after any change
				if (first || s.applying) { first = false; s.last = json; return; }
				if (json === s.last) return;
				s.last = json;
				s.clock++;
				sendStore();
			});
			post('{"from":' + JSON.stringify(TAB) + ',"hello":1,"t":"' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8) + '"}');
			return true;
		}
		/** stop keeping the store in step with the other tabs */
		function unsync(name) {
			var s = synced[String(name)];
			if (!s) return false;
			if (s.effect) s.effect.stop();
			if (s.channel) { try { s.channel.close(); } catch (e) { } }
			delete synced[String(name)];
			return true;
		}

		// data-live-ws without data-live: bound here when the part is on the page (see docs/live.md)
		var lone = document.querySelectorAll('[data-live-ws]:not([data-live])');
		for (var n = 0; n < lone.length; n++) bind(lone[n]);

		return { bind: bind, connect: connect, close: close, state: state, reconnect: reconnect, sync: sync, unsync: unsync, options: options };
	});
})();
