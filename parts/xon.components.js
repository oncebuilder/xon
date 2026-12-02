/*! XON 2.1.2 part: components | MIT */
/**
 * A component is a file with blanks. components/price-box.html:
 *
 *   <div class="box"><h3>{title}</h3><p class="price">{price}</p><slot></slot></div>
 *   <style> .box { border: 1px solid #ddd } </style>
 *
 * used in a page as  <price-box title="Starter" price="9">Good for one site.</price-box>
 *
 * The four rules:
 *   1. the file name is the tag name, and it contains a hyphen (price-box.html -> <price-box>);
 *   2. {word} is a blank, filled from the attribute of that name. It is written as TEXT or as
 *      an attribute VALUE through the DOM - never parsed as HTML; a URL attribute only takes a
 *      safe address. A missing attribute is empty. {uid} is a ready-made id, different for
 *      every instance (for id= / for= / aria-controls=). {{word}} stays {word};
 *   3. <slot> receives the content of the tag, <slot name="x"> the children with slot="x";
 *      what a <slot> holds in the file is the default;
 *   4. an optional <style> is scoped to the tag, an optional <script src="price-box.js">
 *      names the behaviour file next to it.
 *
 * Behaviour (components/price-box.js):
 *
 *   xon.component('price-box', {
 *     data: function () { return { open: false }; },   // private state, one per instance
 *     toggle: function (event, el) { this.open = !this.open; this.send('toggled', this.open); },
 *     ready: function () { }, removed: function () { }, changed: function (name, value, old) { }
 *   });
 *
 * Inside the file data-on-click="toggle" calls the component's own method, data-text="open"
 * reads its own state. The part does that by rewriting, when an instance is made, the plain
 * words data-on-*, data-text, data-model, data-each, data-if, data-attr-*, data-class-* of the
 * FILE's markup: a name the component owns (a method, a key of data()) gets the instance's
 * private name in front; every other name stays a name of the page. Nothing is put on window
 * and a method is registered under a name no other markup knows.
 *
 * Where files come from: <base>/<tag>.html, base = "components/" below xon.path, or
 * <script src="xon.js" data-components="/my/components/">, or xon.parts.components.base.
 * Same site only. That folder is trusted author markup; nothing else is.
 *
 * A server-rendered instance (<price-box data-xon-rendered> with its content already in the
 * page) is attached, not rendered again: its nodes stay, only the behaviour is wired - see
 * docs/components.md for the data-c-* spelling the server writes.
 *
 * Messages of this part: XON400 - XON419.
 */
(function () {
	'use strict';
	window.xon.part('components', function (xon) {
		var S = xon.security, B = xon.binder, R = xon.reactivity, doc = document, win = window;
		var TAG = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)+$/;
		var BLANK = /(\{?)\{\$?([A-Za-z_][\w-]*)\}(\}?)/g;
		var PATH = /'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|[$.]?[A-Za-z_][\w$]*(?:\.[\w$]+|\[\d+\])*/g;
		var LOCAL = /^data-(?:text|model|each|if|attr-.+|class-.+)$/;
		var NAME = /^[A-Za-z_$][\w$]*$/, WORD = /^[A-Za-z_:][\w:.-]*$/;
		var KEYNAMES = { arrowup: 'up', arrowdown: 'down', arrowleft: 'left', arrowright: 'right', ' ': 'space', escape: 'esc' };
		// names of a behaviour that markup can never call
		var RESERVED = { data: 1, ready: 1, removed: 1, changed: 1, el: 1, uid: 1, send: 1, attr: 1 };
		var URLS = {}, MEDIA = { src: 1, poster: 1, background: 1 };
		(S.URL_ATTRIBUTES || ['href', 'src', 'action', 'formaction', 'xlink:href', 'poster', 'data', 'background', 'ping', 'cite', 'srcset']).forEach(function (n) { URLS[n] = 1; });
		var MAX_DEPTH = 24;
		var has = Object.prototype.hasOwnProperty;

		var defs = {};                  // tag -> Promise of the parsed file (null when it could not be used)
		var behaviours = {};            // tag -> the object given to xon.component
		var instances = new WeakMap();  // host -> instance (or true while its file is loading)
		var parked = new WeakMap();     // host that left the page -> its instance (bind(el) revives it)
		var seq = 0, salt = '';
		try { var rnd = new Uint32Array(2); win.crypto.getRandomValues(rnd); salt = rnd[0].toString(36) + rnd[1].toString(36); } catch (e) { salt = String(Math.random()).slice(2); }

		function say(phase, code, text, extra) { xon.report(phase, 'XON' + code + ': ' + text, extra || {}); }
		function coreScript(attr) { return doc.querySelector('script[src][' + attr + ']'); }

		/** the folder of the component files as a path on this site ("/components/"), or null */
		function basePath() {
			var raw = api.base, tag;
			if (raw === null || raw === undefined || raw === '') {
				tag = coreScript('data-components');
				raw = tag ? tag.getAttribute('data-components') : (xon.path || '') + '/components/';
			}
			raw = String(raw).replace(/\/?$/, '/');
			var u = S.resolveURL(raw);
			if (!u || u.origin !== win.location.origin) {
				say('security', 401, 'the components folder "' + raw + '" is refused: component files are only read from this site. Write a path on this site, like data-components="/components/"');
				return null;
			}
			return u.pathname;
		}

		// ---- the scoped <style> ------------------------------------------------

		/** index of the } that closes the { at `open` (quotes are skipped), or -1 */
		function closing(css, open) {
			var depth = 0, quote = '';
			for (var i = open; i < css.length; i++) {
				var c = css.charAt(i);
				if (quote) { if (c === '\\') i++; else if (c === quote) quote = ''; continue; }
				if (c === '"' || c === "'") quote = c;
				else if (c === '{') depth++;
				else if (c === '}' && --depth === 0) return i;
			}
			return -1;
		}
		/** "a, b:is(x, y)" -> ['a', 'b:is(x, y)'] */
		function splitList(list) {
			var out = [], cur = '', depth = 0, quote = '';
			for (var i = 0; i < list.length; i++) {
				var c = list.charAt(i);
				if (quote) { cur += c; if (c === '\\') cur += list.charAt(++i); else if (c === quote) quote = ''; continue; }
				if (c === '"' || c === "'") quote = c;
				else if (c === '(' || c === '[') depth++;
				else if (c === ')' || c === ']') depth--;
				if (c === ',' && depth === 0) { out.push(cur); cur = ''; continue; }
				cur += c;
			}
			out.push(cur);
			return out;
		}
		function scopeSelectors(list, tag) {
			return splitList(list).map(function (sel) {
				sel = sel.trim();
				if (!sel) return '';
				if (sel.indexOf(':host') > -1) return sel.replace(/:host\(([^()]*)\)/g, tag + '$1').replace(/:host/g, tag);
				return tag + ' ' + sel;
			}).filter(Boolean).join(', ');
		}
		/**
		 * Put the tag name in front of every selector: ".box, p > a" -> "price-box .box, price-box p > a".
		 * :host is the tag itself, :host(.big) is price-box.big. The rules inside @media, @supports and
		 * @container are scoped too; @keyframes stays as it is. Everything else that could reach outside the
		 * tag is DROPPED: @import (it would load another stylesheet), statements outside a rule, and every other
		 * at-rule (@layer, @scope, @font-face, @starting-style, @page ...). Scoping is not isolation: a page
		 * rule can still style the inside of a component (use the shadow DOM for that).
		 */
		function scopeCSS(css, tag) {
			css = String(css).replace(/\/\*[\s\S]*?\*\//g, '');
			var out = '', i = 0;
			while (i < css.length) {
				var open = css.indexOf('{', i);
				if (open === -1) break; // a trailing statement (@import ...; color: red;): dropped
				var head = css.slice(i, open), semi = head.lastIndexOf(';');
				if (semi > -1) head = head.slice(semi + 1); // statements before the rule (@import url(...); ...): dropped
				var close = closing(css, open);
				if (close === -1) break; // an unclosed block: dropped
				var body = css.slice(open + 1, close);
				head = head.trim();
				if (head.charAt(0) === '@') {
					if (/^@(media|supports|container)\b/i.test(head)) out += head + '{' + scopeCSS(body, tag) + '}';
					else if (/^@(-webkit-)?keyframes\s+[\w-]+$/i.test(head)) out += head + '{' + body + '}';
				} else if (head) out += scopeSelectors(head, tag) + '{' + body.trim() + '}';
				i = close + 1;
			}
			return out;
		}
		function addStyle(tag, css) {
			var el = doc.createElement('style'), nonce = coreScript('data-style-nonce');
			el.setAttribute('data-xon-component', tag);
			if (nonce) el.nonce = nonce.getAttribute('data-style-nonce');
			el.textContent = css;
			doc.head.appendChild(el);
		}

		// ---- the file ------------------------------------------------------------

		/** text of a component file -> { tag, template (inert DocumentFragment), blanks } */
		function parse(tag, text, base) {
			var css = '', src = [], inline = false;
			text = String(text).replace(/<!--[\s\S]*?-->/g, '');
			text = text.replace(/<style\b[^>]*>([\s\S]*?)<\/style\s*>/gi, function (m, body) { css += body + '\n'; return ''; });
			text = text.replace(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi, function (m, attrs, body) {
				var s = /\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(attrs);
				if (s) src.push(s[1] || s[2] || s[3] || '');
				else if (body.trim()) inline = true;
				return '';
			});
			var where = base + tag;
			if (inline) say('security', 405, 'the <script> written inside ' + where + '.html is not run: XON never runs script that arrives as text (a page with a Content-Security-Policy forbids it). Move the code to ' + where + '.js and write <script src="' + tag + '.js"></script> in the file');
			var wantsScript = false;
			src.forEach(function (s) {
				if (s.replace(/^\.\//, '') === tag + '.js') wantsScript = true;
				else say('security', 406, 'a component file may only name its own behaviour file. In ' + where + '.html write <script src="' + tag + '.js"></script> (found src="' + s + '"); load other scripts in the page');
			});
			// the one parser: the core's sanitizer, profile "template" (author markup; nothing that runs on its own)
			var template = S.sanitize(text, 'template');
			while (template.firstChild && template.firstChild.nodeType === 3 && !template.firstChild.data.trim()) template.removeChild(template.firstChild);
			while (template.lastChild && template.lastChild.nodeType === 3 && !template.lastChild.data.trim()) template.removeChild(template.lastChild);
			var own = template.querySelectorAll(tag);
			if (own.length) {
				say('bind', 408, 'the component <' + tag + '> uses itself inside ' + where + '.html - that would never end, so the inner <' + tag + '> is left out. Remove it from the file');
				for (var i = 0; i < own.length; i++) if (own[i].parentNode) own[i].parentNode.removeChild(own[i]);
			}
			if (css.trim()) addStyle(tag, scopeCSS(css, tag));
			var def = { tag: tag, template: template, base: base };
			if (!wantsScript || behaviours[tag]) return def;
			return xon.requireScript(where + '.js').then(function () {
				if (!behaviours[tag]) say('bind', 407, where + '.js was loaded but it did not describe the component. It must call xon.component(\'' + tag + '\', { ... })');
				return def;
			}, function () {
				say('request', 407, 'the behaviour file ' + where + '.js could not be loaded. Create it, or remove the <script src="' + tag + '.js"> line from ' + where + '.html', { url: where + '.js' });
				return def;
			});
		}
		/** the parsed file of a tag: asked for once, however many instances there are */
		function load(tag) {
			tag = String(tag).toLowerCase();
			if (defs[tag]) return defs[tag];
			if (!TAG.test(tag)) return Promise.resolve(null);
			var base = basePath(), url = base ? S.resolveURL(base + tag + '.html', { base: base.replace(/\/$/, '') }) : null;
			if (!url || url.origin !== win.location.origin) return (defs[tag] = Promise.resolve(null));
			var address = url.pathname;
			return (defs[tag] = xon.http.request({ url: address }).then(function (r) {
				var res = r.response, type = res && res.headers ? String(res.headers.get('content-type') || '') : '', landed = null;
				try { landed = res && res.url ? new win.URL(res.url) : null; } catch (e) { landed = null; }
				if (landed && (landed.origin !== win.location.origin || landed.pathname.indexOf(base) !== 0)) {
					say('security', 403, 'the component <' + tag + '> is refused: ' + address + ' sent the browser to another place (' + landed.href + '). Component files are only read from ' + base, { url: address });
					return null;
				}
				if (!r.ok) {
					say('request', 402, 'there is no file for <' + tag + '>: create ' + address + ' (the server answered ' + (r.status || 'nothing') + '). The file name is the tag name', { url: address, status: r.status });
					return null;
				}
				// the one HTML rule of XON: text/html, not a download - and only from the components folder (checked above)
				if (!/^\s*text\/html\s*(;|$)/i.test(type) || res.headers.get('content-disposition')) {
					say('security', 403, 'the component <' + tag + '> is refused: ' + address + ' was sent as "' + type + '". A component file must be sent as text/html', { url: address });
					return null;
				}
				return parse(tag, r.text, base);
			}).then(null, function (error) { xon.report('bind', error); return null; }));
		}

		// ---- blanks --------------------------------------------------------------

		/** "a {x} b" -> ['a ', { key: 'x' }, ' b'], or null when there is no blank */
		function split(text) {
			if (text.indexOf('{') === -1) return null;
			var out = [], last = 0, m;
			BLANK.lastIndex = 0;
			while ((m = BLANK.exec(text))) {
				out.push(text.slice(last, m.index));
				if (m[1] && m[3]) out.push(m[0].slice(1, -1)); // {{word}} is the text {word}
				else { out.push(m[1]); out.push({ key: m[2].toLowerCase() }); out.push(m[3]); }
				last = BLANK.lastIndex;
			}
			if (!last) return null;
			out.push(text.slice(last));
			return out;
		}
		/** find the blanks of a fresh copy of the file: text nodes and attribute values (not the rows of a data-each list) */
		function scan(root, inst) {
			var walker = doc.createTreeWalker(root, 5), node, skip = null, parts;
			while ((node = walker.nextNode())) {
				if (skip) { if (skip.contains(node)) continue; skip = null; }
				if (node.nodeType === 3) {
					parts = split(node.data);
					if (parts) inst.fills.push({ node: node, parts: parts });
					continue;
				}
				for (var i = node.attributes.length - 1; i >= 0; i--) {
					var name = node.attributes[i].name, value = node.attributes[i].value;
					if (name.indexOf('{') > -1) {
						say('parse', 410, 'in ' + inst.def.base + inst.tag + '.html a blank stands where an attribute NAME goes (' + name + '). A blank can only be text or an attribute value: write  disabled="{disabled}"  or use data-attr-disabled', { element: inst.host });
						node.removeAttribute(name);
						continue;
					}
					parts = split(value);
					if (!parts) continue;
					if (name === 'data-xon' || name.indexOf('data-on-') === 0) {
						say('security', 409, 'in ' + inst.def.base + inst.tag + '.html the attribute ' + name + ' has a blank. What a component DOES can not come from an attribute of the tag: write the name of a method there and tell the page with this.send(\'something\')', { element: inst.host });
						node.removeAttribute(name);
						continue;
					}
					inst.fills.push({ el: node, name: name, parts: parts, url: URLS[name] === 1, media: MEDIA[name] === 1, css: name === 'style' });
				}
				if (node.hasAttribute('data-each') || node.localName === 'template') skip = node;
			}
		}
		function fill(inst) {
			var host = inst.host;
			for (var i = 0; i < inst.fills.length; i++) {
				var f = inst.fills[i], v = '';
				for (var p = 0; p < f.parts.length; p++) {
					var part = f.parts[p];
					if (typeof part === 'string') { v += part; continue; }
					var one = part.key === 'uid' ? inst.uid : (host.getAttribute(part.key) || '');
					if (f.css && !(S.isSafeCSSValue && S.isSafeCSSValue(one))) one = '';
					v += one;
				}
				if (f.node) { if (f.node.data !== v) f.node.data = v; continue; }
				if (f.url && !S.isAllowedURL(v, f.media)) v = '#';
				if (f.el.getAttribute(f.name) !== v) f.el.setAttribute(f.name, v);
			}
		}

		// ---- names of the instance -------------------------------------------------

		/** "!open && cart.count > 0" -> "!xc_k_1.open && cart.count > 0" (only the keys of this instance's data) */
		function localPaths(expr, inst) {
			return String(expr).replace(PATH, function (m) {
				var c = m.charAt(0);
				if (c === '"' || c === "'" || c === '$' || c === '.') return m;
				var head = m.split(/[.\[]/)[0];
				return has.call(inst.keys, head) ? inst.name + '.' + m : m;
			});
		}
		function localMethod(name, inst) { return has.call(inst.methods, name) ? inst.name + '.' + name : name; }
		/** a fresh copy of the file: give the names the component owns their private spelling */
		function localise(root, inst) {
			var all = root.querySelectorAll('*');
			for (var i = 0; i < all.length; i++) {
				var el = all[i];
				for (var a = el.attributes.length - 1; a >= 0; a--) {
					var name = el.attributes[a].name, value = el.attributes[a].value, next = value;
					if (name.charCodeAt(0) !== 100 || name.charCodeAt(4) !== 45) continue; // "data-"
					if (name.indexOf('data-on-') === 0) next = localMethod(value.trim(), inst);
					else if (LOCAL.test(name)) next = localPaths(value, inst);
					if (next !== value) el.setAttribute(name, next);
				}
			}
		}
		/** a server-rendered instance: data-c-on-click="toggle", data-c-text="open" ... are bound here, by the same engine */
		function attach(inst) {
			var host = inst.host, all = host.querySelectorAll('*');
			for (var i = 0; i < all.length; i++) {
				var el = all[i], owner = el.parentNode.closest('[data-xon-rendered]');
				if (owner !== host) continue; // belongs to a rendered component inside this one
				for (var a = el.attributes.length - 1; a >= 0; a--) {
					var name = el.attributes[a].name;
					if (name.indexOf('data-c-') !== 0) continue;
					var word = name.slice(7), v = el.attributes[a].value.trim(), tokens = null;
					if (word.indexOf('on-') === 0 && WORD.test(word.slice(3)) && NAME.test(v)) {
						var mods = '', wait = el.getAttribute('data-wait'), key = el.getAttribute('data-key');
						if (wait !== null) mods += '.debounce(' + (parseInt(wait, 10) || 300) + ')';
						if (el.hasAttribute('data-once')) mods += '.once';
						if (key && /^key/.test(word.slice(3))) {
							key = key === ' ' ? key : key.trim().toLowerCase();
							key = KEYNAMES[key] || key;
							// the value goes into a token: one key name only
							if (!/^[a-z0-9-]+$/.test(key)) { say('parse', 414, 'data-key="' + el.getAttribute('data-key') + '" in <' + inst.tag + '> is not one key name - write data-key="Enter", "Escape" or "a"', { element: el }); continue; }
							mods += '.' + key;
						}
						if (el.hasAttribute('data-confirm')) mods += '.confirm';
						tokens = '@' + word.slice(3) + mods + '$' + localMethod(v, inst) + '($event, $this)';
					} else if (word === 'text') tokens = ':text(' + localPaths(v, inst) + ')';
					else if (word === 'if') tokens = ':show(' + localPaths(v, inst) + ')';
					else if (word === 'model') tokens = ':model(' + localPaths(v, inst) + ')';
					else if (word.indexOf('attr-') === 0 && WORD.test(word.slice(5))) tokens = ':attr(' + word.slice(5) + ', ' + localPaths(v, inst) + ')';
					else if (word.indexOf('class-') === 0 && WORD.test(word.slice(6))) tokens = ':class(' + word.slice(6) + ', ' + localPaths(v, inst) + ')';
					if (tokens === null) {
						say('parse', 411, name + '="' + v + '" in a server-rendered <' + inst.tag + '> is not understood. The server may write data-c-on-<event>, data-c-text, data-c-if, data-c-model, data-c-attr-<name> and data-c-class-<name>', { element: el });
						continue;
					}
					B.bindTokens(el, tokens, name);
				}
			}
		}

		// ---- one instance ----------------------------------------------------------

		function call(inst, name, args) {
			var fn = inst.be && inst.be[name];
			if (typeof fn !== 'function') return undefined;
			try { return fn.apply(inst.ctx, args || []); } catch (error) { xon.report('run', error, { element: inst.host }); }
			return undefined;
		}
		/** state, `this` and the callable methods of an instance */
		function equip(inst) {
			var be = inst.be, host = inst.host, helpers = Object.create(null), init = {};
			if (typeof be.data === 'function') {
				try { init = be.data.call(null, host); } catch (error) { xon.report('run', error, { element: host }); init = {}; }
				if (!init || typeof init !== 'object' || Array.isArray(init)) {
					say('bind', 412, 'data() of the component <' + inst.tag + '> must give back an object, like  data: function () { return { open: false }; }', { element: host });
					init = {};
				}
			}
			inst.state = R.store(inst.name, init) || {};
			Object.keys(init).forEach(function (k) { inst.keys[k] = 1; });
			helpers.el = host;
			helpers.uid = inst.uid;
			/** tell the page: heard on the tag as data-on-<event>="pageFunction" (event.detail is the value) */
			helpers.send = function (event, value) {
				return host.dispatchEvent(new win.CustomEvent(String(event), { detail: value, bubbles: true, cancelable: true }));
			};
			helpers.attr = function (name) { return host.getAttribute(name); };
			inst.ctx = new Proxy(helpers, {
				get: function (t, k) { return k in t ? t[k] : inst.state[k]; },
				set: function (t, k, v) { if (k in t) return false; inst.state[k] = v; return true; },
				has: function (t, k) { return k in t || k in inst.state; }
			});
			Object.keys(be).forEach(function (k) {
				if (typeof be[k] !== 'function' || RESERVED[k] === 1 || !NAME.test(k)) return;
				inst.methods[k] = 1;
				helpers[k] = function () { return be[k].apply(inst.ctx, arguments); };
			});
		}
		/** what lives only while the instance is in the page: the callable names, the attribute watcher, the goodbye */
		function wire(inst) {
			var host = inst.host, be = inst.be;
			inst.alive = true;
			Object.keys(inst.methods).forEach(function (k) {
				// the name is private to this instance; the call must also come from inside it
				xon.registry.register(inst.name + '.' + k, function (event, el) {
					if (!inst.alive || !el || el.nodeType !== 1 || !host.contains(el)) {
						say('security', 413, 'a method of the component <' + inst.tag + '> can only be called from inside that component', { element: el && el.nodeType === 1 ? el : host });
						return undefined;
					}
					return be[k].call(inst.ctx, event, el);
				});
			});
			if ((inst.fills.length || (be && typeof be.changed === 'function')) && win.MutationObserver) {
				inst.observer = new win.MutationObserver(function (records) {
					var seen = {};
					fill(inst);
					for (var i = 0; i < records.length; i++) {
						var name = records[i].attributeName, now = host.getAttribute(name);
						if (seen[name] === 1 || now === records[i].oldValue) continue;
						seen[name] = 1;
						call(inst, 'changed', [name, now, records[i].oldValue]);
					}
				});
				inst.observer.observe(host, { attributes: true, attributeOldValue: true });
			}
			B.onDestroy(host, function () {
				if (!inst.alive) return;
				inst.alive = false;
				call(inst, 'removed');
				Object.keys(inst.methods).forEach(function (k) { xon.registry.unregister(inst.name + '.' + k); });
				if (inst.observer) { inst.observer.disconnect(); inst.observer = null; }
				instances.delete(host);
				parked.set(host, inst);
			});
		}
		/** put a filled copy of the file into the tag; the tag's own content goes to the slots */
		function render(inst) {
			var host = inst.host, copy = doc.importNode(inst.def.template, true), i, n;
			scan(copy, inst);
			fill(inst);
			if (inst.be) localise(copy, inst);
			var given = [].slice.call(host.childNodes), used = [], slots = copy.querySelectorAll('slot');
			for (i = 0; i < slots.length; i++) {
				var slot = slots[i], name = slot.getAttribute('name'), nodes = [], real = false;
				for (n = 0; n < given.length; n++) {
					var node = given[n], named = node.nodeType === 1 ? node.getAttribute('slot') : null;
					if (used.indexOf(node) > -1 || (name ? named !== name : !!named)) continue;
					nodes.push(node);
					if (node.nodeType === 1 || (node.nodeType === 3 && node.data.trim())) real = true;
				}
				if (real) {
					for (n = 0; n < nodes.length; n++) { used.push(nodes[n]); slot.parentNode.insertBefore(nodes[n], slot); }
				} else {
					while (slot.firstChild) slot.parentNode.insertBefore(slot.firstChild, slot); // the default written in the file
				}
				slot.parentNode.removeChild(slot);
			}
			while (host.firstChild) host.removeChild(host.firstChild); // content no slot asked for
			host.appendChild(copy);
		}
		function start(host, def) {
			var tag = def.tag, be = behaviours[tag] || null, depth = 0;
			for (var p = host.parentNode; p; p = p.parentNode) if (instances.has(p)) depth++;
			if (depth > MAX_DEPTH) {
				say('bind', 408, 'components are nested more than ' + MAX_DEPTH + ' deep at <' + tag + '> - two components probably use each other. Remove one of them from the other\'s file', { element: host });
				return;
			}
			var n = ++seq;
			var inst = { host: host, def: def, tag: tag, be: be, uid: 'xc' + n, name: 'xc_' + salt + '_' + n, state: null, ctx: null, keys: {}, methods: {}, fills: [], observer: null, alive: false };
			instances.set(host, inst);
			if (be) equip(inst);
			var rendered = host.hasAttribute('data-xon-rendered') && !!host.firstChild;
			if (!rendered) render(inst);
			wire(inst);
			if (rendered) attach(inst); else xon.render(host);
			call(inst, 'ready');
		}

		/**
		 * Called by the core for every hyphenated tag that no custom element defines. Safe to call
		 * again: an instance is made once. Calling it by hand for a component that was taken out
		 * of the page and put back wires it again (its content and state were kept).
		 */
		function bind(el) {
			if (!el || el.nodeType !== 1 || instances.has(el)) return;
			var tag = el.localName;
			if (!TAG.test(tag) || (win.customElements && win.customElements.get(tag))) return;
			var old = parked.get(el);
			if (old) {
				parked.delete(el);
				instances.set(el, old);
				wire(old);
				call(old, 'ready');
				return;
			}
			instances.set(el, true);
			load(tag).then(function (def) {
				if (instances.get(el) !== true) return;
				if (!def) return; // reported once, when the file was asked for; the tag keeps its own content
				try { start(el, def); } catch (error) { xon.report('bind', error, { element: el }); }
			});
		}

		/**
		 * xon.component('price-box', { data, ready, removed, changed, ...methods }) - the behaviour
		 * of a file component. Written in components/price-box.js. It applies to the instances
		 * made after the call.
		 */
		xon.component = function (tag, behaviour) {
			tag = String(tag).toLowerCase();
			if (!TAG.test(tag)) {
				say('bind', 400, '"' + tag + '" can not be a component: the name needs a hyphen and small letters, like xon.component(\'price-box\', { ... }) for the file components/price-box.html');
				return xon;
			}
			if (!behaviour || typeof behaviour !== 'object') {
				say('bind', 400, 'xon.component(\'' + tag + '\', ...) needs an object with the methods of the component, like { toggle: function () { } }');
				return xon;
			}
			behaviours[tag] = behaviour;
			return xon;
		};

		var api = {
			/** folder of the component files; set it before the first component is met. Default: <xon.path>/components/ */
			base: null,
			bind: bind,
			/** fetch and parse the file of a tag now (a Promise; null when it can not be used) */
			load: load,
			scopeCSS: scopeCSS,
			/** true when the element is a wired component instance */
			has: function (el) { var i = instances.get(el); return !!i && i !== true; }
		};
		return api;
	});
})();
