/*! XON v2.1.2 | (c) 2026 Adam Wysocki | MIT License | docs: README.md */
/*
 * XON v2.1.2 - declarative JS framework driven by the data-xon attribute
 *
 * Copyright (C) 2026 Adam Wysocki
 *
 * MIT License
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */
/*
 * One file, no dependencies, no eval / new Function, no inline script: runs
 * under Content-Security-Policy: script-src 'self' and with Trusted Types.
 * Browsers: Chrome / Edge 66+, Firefox 60+, Safari 12.1+ (Proxy, WeakMap,
 * fetch, AbortController, <template>, MutationObserver).
 * Also loads in node (no DOM is touched at load): require('./xon.js') gives
 * the parser, utils, reactivity and template compiler for unit tests.
 *
 *   docs   docs/ (guide.md, words.md, security.md, errors.md ...) next to this file
 *   build  ./build.sh  ->  dist/ (xon.min.js, xon.dashboard.min.js, parts)   (./build.sh --check in CI)
 *
 * Security model in one paragraph (details in docs/security.md):
 *   - markup can only CALL what the application registered (xon.registry);
 *     it never reaches window, eval, timers or prototypes;
 *   - every value written to the page is text unless it is explicitly HTML,
 *     and explicit HTML passes ONE sanitizer and ONE sink (Trusted Types);
 *   - includes are same-origin, inside xon.path, and their scripts do not
 *     run unless the application marked the location as trusted.
 *
 * Layout of this file
 *    1. core object, errors        8. parser (the one tokenizer + grammar)
 *    2. debug (the one logger)     9. include + components
 *    3. utils                     10. binder (events, bindings, lifecycle)
 *    4. security (+ the one sink) 11. router, dom
 *    5. loader + http (requests)  12. public API, COMPAT block, startup
 *    6. reactivity, registry
 *    7. template
 */
(function (global) {
	'use strict';

	var document = global.document || null;
	// who started what is running now: `redispatch` while XON itself fires an event (&event, classic
	// &trigger) - never a person's gesture; `pseudo` while that happens without any real event at all
	var chain = { redispatch: 0, pseudo: 0 };
	var HAS_DOM = !!document && typeof global.addEventListener === 'function';
	var con = global.console || {};
	/** The only place that writes to the console (see xon.debug below). */
	function emit(level, args) {
		var fn = con[level] || con.log;
		if (typeof fn === 'function') fn.apply(con, ['[XON]'].concat(Array.prototype.slice.call(args)));
	}
	if (typeof Proxy === 'undefined' || typeof WeakMap === 'undefined' || typeof Promise === 'undefined') {
		emit('error', [fmt(253, 'this browser is not supported (Proxy / WeakMap / Promise missing)')]);
		return;
	}
	// loading the core twice must not reset state, listeners or loaded components
	// (a DOM element named "xon" - DOM clobbering - is not XON: XON has functions, markup can not make one)
	if (global.xon && global.xon.binder && typeof global.xon.part === 'function') {
		if (typeof module === 'object' && module && module.exports) module.exports = global.xon;
		return;
	}

	var hasOwn = Object.prototype.hasOwnProperty;
	var slice = Array.prototype.slice;
	// window.xonConfig counts only as a PLAIN object a script made: markup can not set it (an element with
	// id="xonConfig" is reachable as window.xonConfig too - "DOM clobbering" - and is ignored)
	var config = null; // (read below, once the utils exist)
	// the script tag of this file: read through the real getter and only when it IS a script element - markup before
	// the tag (<img name="currentScript" data-parts=...>) shadows document.currentScript (DOM clobbering)
	var selfScript = null;
	try { var cs = Object.getOwnPropertyDescriptor(Document.prototype, 'currentScript').get.call(document); if (cs instanceof HTMLScriptElement) selfScript = cs; } catch (e) { }
	/* >>> XON-BOOT-START */
	// THE BOOT BUILD (dist/xon.boot.min.js, docs/parts.md "Boot build"): this file is then the part "engine", loaded by
	// a small boot file that listened first. What the boot saw before this engine existed is handed over ONCE, through
	// a function only the first caller gets: its script tag (data-path, data-allow ... and the parts folder are read
	// from it), its Trusted Types policy "xon", the person's last press, the API calls and the events it queued.
	// (the boot hands over only to the engine script element it made itself, while that one runs)
	var boot = global.xon && typeof global.xon.__boot === 'function' ? global.xon.__boot() : null;
	if (boot) selfScript = boot.script instanceof global.HTMLScriptElement ? boot.script : null;
	/* <<< XON-BOOT-END */
	var microtask = typeof global.queueMicrotask === 'function'
		? function (fn) { global.queueMicrotask(fn); }
		: function (fn) { Promise.resolve().then(fn); };

	// -------------------------------------------------------------------------
	// 1. MAIN XON OBJECT
	// -------------------------------------------------------------------------
	var xon = {
		version: '2.1.2',
		initialized: false,
		/** URL prefix of the application ('' = site root, '/xonry' = the dashboard). Includes may not leave it. */
		path: '',
		/** Include endpoint: '' (files under xon.path), a URL with {file}, or a function - see xon.include. */
		api: '',
		loaded: { js: [], css: [], component: new Set() }
	};

	// -------------------------------------------------------------------------
	// 2. DEBUG - the one gated logger. Nothing else in this file touches console.
	//    log / info / warn print only when enabled; error always prints.
	//    ERRORS have one channel: report() -> xon.onError handlers, a bubbling
	//    "xon:error" event and one console line. Nothing fails silently and one
	//    broken element never stops the others.
	// -------------------------------------------------------------------------
	var debug = xon.debug = {
		enabled: false,
		log: function () { if (debug.enabled) emit('log', arguments); },
		info: function () { if (debug.enabled) emit('info', arguments); },
		warn: function () { if (debug.enabled) emit('warn', arguments); },
		error: function () { emit('error', arguments); },
		toggle: function (on) { debug.enabled = !!on; return debug.enabled; }
	};

	/**
	 * Diagnostic text. Every message has a number: fmt(<number>, 'text with {0}', value).
	 * The readable build prints "XON123: text with value"; the minified builds are
	 * built without the texts (build.sh) and print "XON123: value" - the table
	 * of codes is docs/errors.md (node tools/errors-doc.js).
	 */
	function fmt(code, text) {
		var args = [].slice.call(arguments, 2); // (also before the utilities exist: the very first check uses it)
		if (!text) return 'XON' + code + (args.length ? ': ' + args.join(' | ') : '');
		return 'XON' + code + ': ' + String(text).replace(/\{(\d)\}/g, function (m, i) { return args[i]; });
	}

	var errorHandlers = [];
	/**
	 * phase: 'parse' (malformed token) | 'bind' | 'run' (handler threw / unknown handler)
	 *        | 'request' (include / navigation failed) | 'security' (something was refused).
	 * detail: { token, element, url, status }.
	 */
	function report(phase, error, detail) {
		detail = detail || {};
		var info = {
			phase: phase,
			error: error instanceof Error ? error : null,
			message: String(error && error.message ? error.message : error),
			token: detail.token || null,
			element: detail.element || null,
			url: detail.url || null,
			status: detail.status === undefined ? null : detail.status
		};
		// debug mode keeps the last reports, so a tool that arrives later (the panel) can show them
		if (debug.enabled) { (debug.errors || (debug.errors = [])).push(info); if (debug.errors.length > 50) debug.errors.shift(); }
		for (var i = 0; i < errorHandlers.length; i++) {
			try { errorHandlers[i](info); } catch (e) { emit('error', [fmt(254, 'an xon.onError handler failed'), e]); }
		}
		var line = phase + ': ' + info.message + (info.token ? '  [data-xon="' + info.token + '"]' : '') + (info.url ? '  [' + info.url + ']' : '');
		if (info.error) emit('error', [line, info.error]); else emit('error', [line]);
		if (HAS_DOM && typeof global.CustomEvent === 'function') {
			var origin = info.element && info.element.isConnected ? info.element : document;
			origin.dispatchEvent(new global.CustomEvent('xon:error', { bubbles: true, detail: info }));
		}
		return info;
	}
	/** xon.onError(fn): fn({ phase, message, error, token, element, url, status }). Returns the function that removes it. */
	xon.onError = function (fn) {
		if (typeof fn !== 'function') return function () { };
		errorHandlers.push(fn);
		return function () { var i = errorHandlers.indexOf(fn); if (i > -1) errorHandlers.splice(i, 1); };
	};
	xon.report = report;

	// -------------------------------------------------------------------------
	// 3. UTILS
	// -------------------------------------------------------------------------
	/** Path segments that would walk into prototypes: refused by every getter / setter / resolver. */
	var FORBIDDEN_SEGMENT = /^(__proto__|constructor|prototype)$/;

	var U = xon.utils = {
		isElement: function (el) { return !!el && typeof el === 'object' && (el.nodeType === 1 || el.nodeType === 9); },
		isPlainObject: function (obj) {
			if (!obj || typeof obj !== 'object') return false;
			var proto = Object.getPrototypeOf(obj);
			return proto === null || proto === Object.prototype;
		},
		/** true for a path that is safe to walk: no empty and no prototype segment. */
		isSafePath: function (path) {
			var keys = String(path).split('.');
			for (var i = 0; i < keys.length; i++) if (keys[i] === '' || FORBIDDEN_SEGMENT.test(keys[i])) return false;
			return true;
		},

		/** Read a dotted path ("user.profile.name", "items.0.id"). undefined when a step is missing or the path is unsafe. */
		get: function (obj, path) {
			if (path === undefined || path === null || path === '') return obj;
			var keys = String(path).split('.');
			for (var i = 0; i < keys.length; i++) {
				if (obj === undefined || obj === null || FORBIDDEN_SEGMENT.test(keys[i])) return undefined;
				obj = obj[keys[i]];
			}
			return obj;
		},
		/** Write a dotted path, creating plain objects on the way. false (nothing written) for an unsafe path. */
		set: function (obj, path, value) {
			if (!obj || !U.isSafePath(path)) return false;
			var keys = String(path).split('.');
			for (var i = 0; i < keys.length - 1; i++) {
				var next = hasOwn.call(obj, keys[i]) ? obj[keys[i]] : undefined;
				if (next === undefined || next === null || typeof next !== 'object') next = obj[keys[i]] = {};
				obj = obj[keys[i]];
			}
			obj[keys[keys.length - 1]] = value;
			return true;
		},

		/**
		 * Resolve a handler named in markup or by a module ("xonry.pages.actions.edit").
		 * ONLY what the application registered is found - xon.registry.register(name, fn)
		 * or a trusted namespace xon.registry.allow('xonry') - never window at large.
		 * The second argument is ignored (it was the lookup context of the first XON).
		 */
	};

	config = U.isPlainObject(global.xonConfig) ? extend({}, global.xonConfig) : {};
	function extend(target, more) { for (var key in more) if (hasOwn.call(more, key)) target[key] = more[key]; return target; }

	/* >>> XON-DASHBOARD-START */
	// helpers of the classic (dashboard) layer: type checks, handlers by name, URL parameter, stopwatch
	// (the core build has none of them: nothing in it, and nothing documented, uses them)
	extend(U, {
		isFunction: function (obj) { return typeof obj === 'function'; },
		isObject: function (val) { return val !== null && (typeof val === 'object' || typeof val === 'function'); },
		isArray: Array.isArray,
		isNumeric: function (n) { return !isNaN(parseFloat(n)) && isFinite(n); },
		isJson: function (str) { try { JSON.parse(str); return true; } catch (e) { return false; } },
		lookup: function (name) { return xon.registry.resolve(name); },
		functionExists: function (name) { return !!xon.registry.resolve(name); },
		/**
		 * Call a registered handler by name with one argument (the element that
		 * triggered it). `this` inside the handler is xon - the contract the dashboard
		 * modules were written against. Returns false when the name does not resolve.
		 */
		exec: function (name, context, arg, self) {
			var found = xon.registry.resolve(name);
			if (!found) { report('run', fmt(100, 'not a registered handler: {0}', name), { element: U.isElement(arg) ? arg : null }); return false; }
			// self === true: nobody clicked (an &onload / data-load of the markup) - only handlers registered as { auto: true }
			if ((self === true || chain.pseudo) && !found.auto) { report('security', fmt(216, 'handler "{0}" may not run by itself - only on a click or submit (register it with { auto: true } if it only reads)', name), { element: U.isElement(arg) ? arg : null }); return false; }
			return found.fn.apply(xon, [arg]);
		},
		/**
		 * Run a handler that a just-loaded script defines, as soon as it resolves.
		 * Bounded: gives up (and says so) after `timeout` ms instead of polling forever.
		 */
		whenFunction: function (name, context, arg, timeout, self) {
			if (U.functionExists(name)) return U.exec(name, context, arg, self);
			var started = Date.now(), limit = timeout || 10000;
			var timer = global.setInterval(function () {
				if (U.functionExists(name)) {
					global.clearInterval(timer);
					U.exec(name, context, arg, self);
				} else if (Date.now() - started > limit) {
					global.clearInterval(timer);
					report('run', fmt(101, 'not a registered handler (gave up after {0} ms): {1}', limit, name), { element: U.isElement(arg) ? arg : null });
				}
			}, 25);
		},

		/** Value of a query-string parameter: the string, true for "?flag", undefined when absent. */
		urlParam: function (name) {
			var query = global.location ? global.location.search.substring(1) : '';
			try { query = decodeURIComponent(query); } catch (e) { }
			var pairs = query.split('&');
			for (var i = 0; i < pairs.length; i++) {
				var pair = pairs[i].split('=');
				if (pair[0] === name) return pair[1] === undefined ? true : pair[1];
			}
		},
		/** timer(true) starts the stopwatch, timer() returns the seconds since then. */
		timer: function (start) {
			var now = Date.now() / 1000;
			if (start) { U.timerStart = now; return 0; }
			return now - (U.timerStart || now);
		},
		timerStart: 0
	});
	/* <<< XON-DASHBOARD-END */


	// -------------------------------------------------------------------------
	// 4. SECURITY - the one sink, the one sanitizer, escaping, URL policy, CSRF
	// -------------------------------------------------------------------------
	var NAMED = { __proto__: null, amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", colon: ':', tab: '\t', newline: '\n', nbsp: '\u00a0' };
	var ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' };
	var XHTML = 'http://www.w3.org/1999/xhtml';
	var decoder = null;
	var csrfToken = '';

	// Trusted Types: one policy "xon" (docs/security.md "Trusted Types"), and it is narrow:
	//   createHTML / createScript accept ONLY the string XON's own code is handing over at that moment (`grant`,
	//   set right before the call and used up by it): the one sink below - whose callers in the core parse into
	//   inert containers only (the sanitizer's <template>, a DOMParser document, a <textarea>) - and the inline
	//   scripts of an include the page trusts with { scripts: true } (runScripts). Any other string: XON255.
	//   createScriptURL accepts http(s) addresses of this page's site or of the site the xon script came from -
	//   the rule of the part loader (ours) - nothing else: XON256.
	var policy = null, grant = null;
	function granted(s) {
		if (s === grant) { grant = null; return s; }
		throw new TypeError(fmt(255, 'Trusted Types: the policy "xon" takes only markup and script text that XON itself hands over (its sanitizer and sink) - refused'));
	}
	/** a script address of this site or of the xon script's site (http / https): the URL, else false / undefined */
	function ours(s) {
		try { var u = new global.URL(s, global.location.href); return /^https?:$/.test(u.protocol) && (u.origin === global.location.origin || u.origin === coreOrigin()) && u; } catch (e) { }
	}
	function scriptURL(s) {
		if (ours(s)) return s;
		throw new TypeError(fmt(256, 'Trusted Types: not a script address of this site (or of the site of the xon script) - refused'));
	}
	/* >>> XON-BOOT-START */
	// (the boot made the one policy "xon": a second one would be refused; its markup / script text rule is ours)
	if (boot) { policy = boot.policy; if (boot.gate) boot.gate(granted); }
	/* <<< XON-BOOT-END */
	if (/* >>> XON-BOOT-START */!boot && /* <<< XON-BOOT-END */HAS_DOM && global.trustedTypes && typeof global.trustedTypes.createPolicy === 'function') {
		try {
			policy = global.trustedTypes.createPolicy('xon', { createHTML: granted, createScriptURL: scriptURL, createScript: granted });
		} catch (e) { emit('error', [fmt(252, 'Trusted Types policy "xon" could not be created (allow it in the trusted-types directive)'), e]); }
	}

	/**
	 * THE markup sink: the only code in this file that hands a string to the HTML
	 * parser. mode: 'inner' (default) | 'append' | 'outer'.
	 */
	function sink(el, html, mode) {
		html = String(html);
		if (policy) html = policy.createHTML(grant = html);
		if (mode === 'outer') el.outerHTML = html;
		else if (mode === 'append') el.insertAdjacentHTML('beforeend', html);
		else el.innerHTML = html;
	}
	function words(list) {
		var map = Object.create(null);
		list.split(' ').forEach(function (w) { map[w] = true; });
		return map;
	}
	/** strict profile: what untrusted markup may contain */
	var STRICT_TAGS = words('a abbr address article aside b bdi bdo blockquote br caption cite code col colgroup dd del details dfn div dl dt em figcaption figure footer h1 h2 h3 h4 h5 h6 header hr i img ins kbd li main mark nav ol p pre q s samp section small span strong sub summary sup table tbody td tfoot th thead time tr u ul var wbr');
	var STRICT_ATTRS = words('class id title alt width height colspan rowspan align valign border cellpadding cellspacing href src lang dir role datetime cite start reversed scope target rel');
	/** removed with everything inside them, in every profile except "trusted" */
	var DROP_TAGS = words('script noscript object embed applet base frame frameset');
	/** additionally removed (with content) from untrusted markup */
	var STRICT_DROP_TAGS = words('style iframe template svg math form input button select textarea option optgroup meta link title head video audio source track canvas marquee dialog');
	var URL_ATTRS = words('href src action formaction xlink:href poster data background ping cite manifest codebase');
	var MEDIA_ATTRS = words('src poster background');
	/** the attributes XON reads as tokens, names or addresses (templates: see contexts; :attr may not set them) */
	var XON_ATTR = /^data-(xon(-[\w-]+)?|(on|attr|class|live|offline|table|optimistic|c)-[\w:.-]+|load[\w-]*|every|key|wait|show-result-in|instant|text|model|each(-key)?|if|virtual|swap|require|component|commands?|query|queries|trigger|event|onclick|tabs?|toggle|show|hide|open|close|live|table|optimistic|offline|morph|once|when-visible|enter|leave|move|step|rule|errors?-in)$/;

	var S = xon.security = {
		/**
		 * Namespaces the application trusts as handler roots (see xon.registry.allow).
		 * Empty by default: markup can call nothing until the application says so.
		 */
		allowed: new Set(),
		/** The functions that turn a string into code or a prompt - never callable from markup (checked by identity). */
		isDangerousFunction: function (fn) {
			return fn === global.eval || fn === global.Function || fn === global.setTimeout || fn === global.setInterval ||
				fn === global.setImmediate || fn === global.requestAnimationFrame || fn === global.alert || fn === global.confirm ||
				fn === global.prompt || fn === global.execScript || fn === global.open || fn === global.fetch ||
				(document && (fn === document.write || fn === document.writeln)) ||
				fn === Function.prototype.call || fn === Function.prototype.apply || fn === Function.prototype.bind;
		},

		/** HTML escaping for markup built from data: & < > " ' ` */
		esc: function (v) {
			return String(v === undefined || v === null ? '' : v).replace(/[&<>"'`]/g, function (c) { return ESCAPES[c]; });
		},
		/**
		 * Decode HTML character references (&amp; &lt; &#39; ...) to plain text. Only complete
		 * references (with ';') are touched, so "a&b" or "?x=1&copy=2" stays as it is.
		 * Decoding runs in a detached <textarea> (RCDATA: no element is ever created).
		 */
		decodeEntities: function (v) {
			if (v === undefined || v === null) return '';
			v = String(v);
			if (v.indexOf('&') === -1) return v;
			return v.replace(/&(#[0-9]+|#x[0-9a-f]+|[a-z][a-z0-9]*);/gi, function (ref, body) {
				if (document) { sink(decoder || (decoder = document.createElement('textarea')), ref); return decoder.value; }
				// no DOM (node): numeric references and the few named ones that matter for checks
				var code = body.charAt(0) !== '#' ? 0 : /x/i.test(body.charAt(1)) ? parseInt(body.slice(2), 16) : +body.slice(1);
				return code ? (code < 0x110000 ? String.fromCodePoint(code) : ref) : NAMED[body.toLowerCase()] || ref;
			});
		},

		SAFE_TAG_ATTRIBUTES: ['checked', 'disabled', 'selected', 'readonly', 'required', 'hidden', 'multiple', 'src', 'alt', 'title', 'class', 'width', 'height'],
		// (to / from / by / values: what an SVG <set> / <animate> writes into the attribute it names, e.g. href)
		URL_ATTRIBUTES: Object.keys(URL_ATTRS).concat(['srcset', 'to', 'from', 'by', 'values']),
		/**
		 * URL allowlist for values that land in href / src / action ...: relative URLs,
		 * http:, https:, mailto: and tel:. javascript:, vbscript:, data: and everything
		 * else is refused. `media` (an image-like attribute: src, poster, background)
		 * additionally admits data:image/<raster>. Control characters and whitespace
		 * are ignored the way the browser ignores them inside a scheme.
		 */
		isAllowedURL: function (url, media) {
			var u = S.decodeEntities(String(url)).replace(/[\u0000- \u007f-\u009f]+/g, '');
			if (u.indexOf('\\') > -1) return false;
			var m = /^([a-z][a-z0-9+.\-]*):/i.exec(u);
			if (!m) return true;
			var scheme = m[1].toLowerCase();
			if (scheme === 'http' || scheme === 'https' || scheme === 'mailto' || scheme === 'tel') return true;
			return !!media && scheme === 'data' && /^data:image\/(png|gif|jpe?g|webp|avif|bmp|x-icon);/i.test(u);
		},
		/**
		 * A value for a CSS context (style="color: {$c}"): colours, numbers, units,
		 * keywords and rgb()/hsl()/calc()-style functions pass; anything that could open
		 * a url(), a rule, a comment or an escape returns false.
		 */
		isSafeCSSValue: function (value) {
			value = String(value);
			if (!/^[\w\s#.,%+\-()]*$/.test(value)) return false;
			var calls = value.match(/[\w-]*\s*\(/g) || [];
			for (var i = 0; i < calls.length; i++) if (!/^(rgb|rgba|hsl|hsla|calc|min|max|clamp)\s*\($/i.test(calls[i])) return false;
			return true;
		},
		/** "checked", 'src="..." class="..."' -> the same string; anything else -> false */
		plainAttributes: function (value) {
			if (/^\s*$/.test(value)) return value;
			var re = /\s*([a-zA-Z][a-zA-Z0-9-]*)(?:="([^"<>`]*)")?\s*/y, m, end = 0;
			while (end < value.length) {
				re.lastIndex = end;
				m = re.exec(value);
				if (!m || m[0] === '') return false;
				var name = m[1].toLowerCase();
				if (S.SAFE_TAG_ATTRIBUTES.indexOf(name) === -1) return false;
				if (m[2] !== undefined && URL_ATTRS[name] && !S.isAllowedURL(S.decodeEntities(m[2]), !!MEDIA_ATTRS[name])) return false;
				end = re.lastIndex;
			}
			return value;
		},
		/* >>> XON-DASHBOARD-START */
		/** exactly one <img> with plain attributes and an allowed URL */
		isPlainImg: function (value) {
			var m = /^\s*<img((?:\s+[a-zA-Z-]+="[^"<>`]*")*)\s*\/?>\s*$/i.exec(value);
			return !!m && S.plainAttributes(m[1]) !== false;
		},
		/* <<< XON-DASHBOARD-END */

		/** true when url (resolved against the page) stays on this origin. */
		isSameOrigin: function (url) {
			try { return new global.URL(url, global.location.href).origin === global.location.origin; } catch (e) { return false; }
		},
		/**
		 * URL policy for everything markup can make the page load (includes,
		 * data-require, components, dialog sources). Returns the URL object, or null:
		 *  - resolved with new URL(x, location.origin);
		 *  - http(s) only;
		 *  - this origin, or one listed in xon.config.allowOrigins;
		 *  - no ".." segment, no backslash, no control character;
		 *  - with options.base ('/xonry'): the path may not leave that folder.
		 */
		resolveURL: function (url, options) {
			if (typeof url !== 'string' || !url || /[\u0000-\u001f\\]/.test(url)) return null;
			if (/(^|\/)\.\.(\/|$)/.test(url.split(/[?#]/)[0])) return null;
			var u;
			try { u = new global.URL(url, global.location.origin); } catch (e) { return null; }
			if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
			var same = u.origin === global.location.origin;
			if (!same && xon.config.allowOrigins.indexOf(u.origin) === -1) return null;
			var base = options && options.base ? String(options.base).replace(/\/+$/, '') : '';
			if (same && base && u.pathname !== base && u.pathname.indexOf(base + '/') !== 0) return null;
			return u;
		},

		/** JSON.parse that drops "__proto__" keys, so parsed data can be merged safely. */
		parseJSON: function (text) {
			return JSON.parse(text, function (key, value) { return key === '__proto__' ? undefined : value; });
		},

		/** CSRF token for requests built by xon.http: the one the page's script set (never read from markup or a global). */
		csrfToken: function () { return csrfToken; },
		setCsrfToken: function (token) { csrfToken = typeof token === 'string' ? token : ''; return csrfToken; },

		/**
		 * THE sanitizer. Parses html inertly (inside a <template>: nothing loads, nothing
		 * runs) and returns the cleaned DocumentFragment. Two profiles:
		 *
		 *  'strict' (default) - for markup of unknown origin. An ALLOWLIST: formatting,
		 *     structure, lists, tables, links and images only; a short list of attributes;
		 *     URLs by scheme allowlist; no style, no form controls, no data-* (so no
		 *     data-xon / data-command either). Unknown elements are unwrapped.
		 *
		 *  'template' - for same-origin author markup (layers, components, raw template
		 *     values). Everything stays except what can execute on its own: <script> and
		 *     plugin elements, on* handlers, srcdoc, and URLs with a script scheme.
		 */
		sanitize: function (html, profile) {
			var box = document.createElement('template');
			sink(box, typeof html === 'string' ? html : '');
			S.clean(box.content, profile === 'template' ? 'template' : 'strict');
			return box.content;
		},
		/** sanitize() serialized back to a string. */
		sanitizeHTML: function (html, profile) {
			if (typeof html !== 'string') return '';
			var box = document.createElement('template');
			box.content.appendChild(S.sanitize(html, profile));
			return box.innerHTML;
		},
		clean: function (root, profile) {
			var strict = profile !== 'template';
			var all = slice.call(root.querySelectorAll('*'));
			for (var i = 0; i < all.length; i++) {
				var el = all[i], tag = el.localName;
				if (!el.parentNode) continue; // went away with a removed ancestor
				if (DROP_TAGS[tag] || (strict && STRICT_DROP_TAGS[tag]) ||
					(tag === 'meta' && el.hasAttribute('http-equiv')) ||
					(/^(animate|set|animatetransform|animatemotion)$/i.test(tag) && /href/i.test(el.getAttribute('attributeName') || ''))) {
					el.parentNode.removeChild(el);
					continue;
				}
				if (strict && (el.namespaceURI !== XHTML || !STRICT_TAGS[tag])) {
					// not on the allowlist: keep the text, drop the element
					while (el.firstChild) el.parentNode.insertBefore(el.firstChild, el);
					el.parentNode.removeChild(el);
					continue;
				}
				S.cleanAttributes(el, strict);
				if (!strict && tag === 'template' && el.content) S.clean(el.content, profile);
			}
			return root;
		},
		cleanAttributes: function (el, strict) {
			for (var i = el.attributes.length - 1; i >= 0; i--) {
				var name = el.attributes[i].name, lower = name.toLowerCase(), value = el.attributes[i].value;
				var keep;
				if (/^on/.test(lower) || lower === 'srcdoc') keep = false;
				else if (URL_ATTRS[lower] || lower === 'srcset') keep = (!strict || STRICT_ATTRS[lower]) && S.isAllowedURL(value, !!MEDIA_ATTRS[lower]);
				else if (strict) keep = !!STRICT_ATTRS[lower] || /^aria-[a-z]+$/.test(lower);
				else keep = true;
				if (!keep) el.removeAttribute(name);
			}
			if (el.localName === 'a' && el.hasAttribute('target')) el.setAttribute('rel', 'noopener noreferrer');
		},
		/** Whether a Trusted Types policy is active (window.trustedTypes exists and "xon" was accepted). */
		trustedTypes: !!policy
	};

	/* >>> XON-DASHBOARD-START */
	// older names, kept for the dashboard
	extend(S, {
		/**
		 * The dashboard's host page refreshes its token after a new sign-in: window.xonryCsrf - only a STRING
		 * counts (an element with id="xonryCsrf" is window.xonryCsrf too and is ignored).
		 */
		csrfToken: function () { return typeof global.xonryCsrf === 'string' && global.xonryCsrf ? global.xonryCsrf : csrfToken; },
		/** true for javascript: / vbscript: / data: (other than a raster image) URLs. */
		isScriptURL: function (url) {
			var u = String(url).replace(/[\u0000-\u0020\u007f-\u009f]+/g, '').toLowerCase();
			return /^(javascript|vbscript):/.test(u) || (/^data:/.test(u) && !/^data:image\/(png|gif|jpe?g|webp|avif|bmp|x-icon);/.test(u));
		},
		dangerous: new Set(['eval', 'Function', 'execScript', 'write', 'writeln',
			'alert', 'confirm', 'prompt', 'setTimeout', 'setInterval']),
		dangerousPatterns: [/\.innerHTML$/, /\.outerHTML$/, /\.src$/i, /\.href$/i,
			/^setTimeout$/, /^setInterval$/, /__proto__/, /(^|\.)constructor(\.|$)/, /(^|\.)prototype(\.|$)/],

		/** true when `name` is registered or lives under an allowed namespace. */
		isSafe: function (name) { return !!xon.registry.resolve(name) || S.allowed.has(String(name).split('.')[0]); },
		isDangerous: function (name) {
			if (S.dangerous.has(name)) return true;
			return S.dangerousPatterns.some(function (p) { return p.test(name); });
		},
		// older names of the two steps above
		removeDangerousElements: function (root) { return S.clean(root, 'strict'); },
		removeDangerousAttributes: function (element) { if (element.attributes) S.cleanAttributes(element, true); },

		/**
		 * Fallback for an include that could not be fetched: content kept in the page as
		 * <script type="text/html" id="<file>">. Inserted as author markup (template
		 * profile); components (no extension) are rendered.
		 */
		loadFromScriptTag: function (fileId, targetEl) {
			if (!targetEl) { debug.warn(fmt(102, 'No target element for the script tag fallback: {0}', fileId)); return false; }
			var hasExtension = /\.[a-z0-9]+$/i.test(String(fileId).split('/').pop());
			var ids = hasExtension
				? [fileId, fileId.replace('.html', ''), fileId.replace('.php', ''), fileId.replace('.htm', '')]
				: [fileId, fileId + '.html', fileId + '.htm'];
			for (var i = 0; i < ids.length; i++) {
				var scriptEl = document.getElementById(ids[i]);
				if (scriptEl && (scriptEl.type === 'text/html' || scriptEl.type === 'text/template')) {
					xon.dom.setHTML(targetEl, scriptEl.textContent, { level: hasExtension ? 'strict' : 'template', render: !hasExtension });
					return true;
				}
			}
			return false;
		},

		allowedHTMLTags: Object.keys(STRICT_TAGS),
		allowedAttributes: Object.keys(STRICT_ATTRS)
	});
	/* <<< XON-DASHBOARD-END */


	// -------------------------------------------------------------------------
	// 5a. LOADER - the one script / style / JSON loader
	// -------------------------------------------------------------------------
	var L = xon.loader = {
		/* >>> XON-DASHBOARD-START */
		/** Optional overrides of the host page's maps: { "js/xon.modals.js": 1700000000 } and one fallback key. */
		versions: null,
		version: '',
		/* <<< XON-DASHBOARD-END */
		promises: {},
		done: {},

		/** URL of an asset to load; the dashboard layer adds a stable ?v= cache key here. */
		versionedURL: function (src) { return String(src); },

		/** Append a <script>. fn(event) after it ran, onerror(event) when it failed. */
		loadScript: function (url, fn, async, onerror, quiet) {
			var script = document.createElement('script');
			script.addEventListener('load', function (event) {
				debug.log(fmt(103, 'Script loaded: {0}', url));
				if (typeof fn === 'function') fn(event);
			});
			script.addEventListener('error', function (event) {
				if (quiet !== true) report('request', fmt(104, 'script failed to load'), { url: url });
				if (typeof onerror === 'function') onerror(event);
			});
			script.src = policy ? policy.createScriptURL(url) : url;
			script.async = !!async;
			(document.head || document.documentElement).appendChild(script);
			return script;
		},
		/**
		 * Load a script once. fn runs after the script has loaded - also for a repeat call
		 * made while the first download is in flight - and synchronously when it already
		 * has. Returns a Promise that rejects on a load error; a failed src may be retried.
		 * Signatures: (src, fn, context, async) and the older (src, fn, async).
		 */
		requireScript: function (src, fn, context, async) {
			if (typeof context === 'boolean') { async = context; context = null; }
			var call = function (event) {
				if (typeof fn !== 'function') return;
				try { fn.call(context || global, event); } catch (e) { report('run', e, { url: src }); }
			};
			var promise = L.promises[src];
			if (promise && L.done[src]) {
				call();
				return promise;
			}
			if (!promise) {
				promise = L.promises[src] = new Promise(function (resolve, reject) {
					L.loadScript(L.versionedURL(src), function (event) {
						L.done[src] = true;
						if (xon.loaded.js.indexOf(src) === -1) xon.loaded.js.push(src);
						resolve(event);
					}, async, reject);
				});
				promise.catch(function () { delete L.promises[src]; });
			}
			if (typeof fn === 'function') promise.then(call, function () { });
			return promise;
		},

		/** Append a stylesheet (once per URL). fn(event) on load and on error. */
		loadStyle: function (url, fn) {
			var links = document.querySelectorAll('link[rel="stylesheet"]');
			for (var i = 0; i < links.length; i++) {
				if (links[i].getAttribute('href') === url) {
					if (typeof fn === 'function') fn({ type: 'load', target: links[i] });
					return links[i];
				}
			}
			var link = document.createElement('link');
			link.rel = 'stylesheet';
			link.href = url;
			link.addEventListener('load', function (event) { debug.log(fmt(105, 'Style loaded: {0}', url)); if (typeof fn === 'function') fn(event); });
			link.addEventListener('error', function (event) { report('request', fmt(106, 'style failed to load'), { url: url }); if (typeof fn === 'function') fn(event); });
			(document.head || document.documentElement).appendChild(link);
			return link;
		},
		/** Load a stylesheet once per src (versioned like scripts). */
		requireStyle: function (src) {
			if (xon.loaded.css.indexOf(src) > -1) return false;
			xon.loaded.css.push(src);
			return L.loadStyle(L.versionedURL(src));
		}
	};

	/* >>> XON-DASHBOARD-START */
	extend(L, {
		/** fetch JSON; callback(extracted, whole) where extracted = data[selector path]. Returns the Promise. */
		loadJSON: function (url, callback, context, selector) {
			return global.fetch(url)
				.then(function (response) {
					if (!response.ok) throw new Error(fmt(107, 'HTTP {0}', response.status));
					return response.json();
				})
				.then(function (data) {
					var extracted = selector ? xon.getNestedProperty(data, selector) : data;
					if (typeof callback === 'function') callback.call(context || global, extracted, data);
					return extracted;
				})
				.catch(function (error) { report('request', error, { url: url }); });
		},
		/**
		 * Stable cache key for assets loaded on demand (never a random number, which
		 * defeats the browser cache). In order of preference:
		 *  1. a per-file key: xon.loader.versions or window.xonryAssetVersions["js/x.js"];
		 *  2. one key for all assets: xon.loader.version or window.xonryAssetVersion;
		 *  3. the ?v= the page put on the script tag of the core / the bootstrap.
		 * Only same-origin URLs are versioned; a URL that already carries v= is left alone.
		 */
		assetVersion: function () {
			if (L.version) return String(L.version);
			var g = global.xonryAssetVersion;
			if (typeof g === 'string' || typeof g === 'number') return String(g);
			if (L.tagVersion === undefined) {
				L.tagVersion = '';
				try {
					var s = document.querySelector('script[src*="/js/xonry.js?v="], script[src*="/js/xon.js?v="], script[src*="/js/xon.min.js?v="]');
					var m = s ? /[?&]v=([^&#]+)/.exec(s.getAttribute('src')) : null;
					if (m) L.tagVersion = m[1];
				} catch (e) { }
			}
			return L.tagVersion;
		},
		versionedURL: function (src) {
			src = String(src);
			if (/[?&]v=/.test(src) || !S.isSameOrigin(src)) return src;
			var v = '', map = L.versions || global.xonryAssetVersions;
			if (map && Object.getPrototypeOf(map) !== Object.prototype) map = null; // an element (DOM clobbering) is not a map
			if (map && typeof map === 'object') {
				var rel = src.replace(/^(https?:)?\/\/[^\/]+/, '').split(/[?#]/)[0];
				if (xon.path && rel.indexOf(xon.path + '/') === 0) rel = rel.slice(xon.path.length);
				rel = rel.replace(/^\/+/, '');
				if (map[rel] != null) v = String(map[rel]);
			}
			if (!v) v = L.assetVersion();
			if (!v) return src;
			return src + (src.indexOf('?') > -1 ? '&' : '?') + 'v=' + encodeURIComponent(v);
		}
	});
	/* <<< XON-DASHBOARD-END */


	// -------------------------------------------------------------------------
	// 5b. HTTP - the rules of requests: where markup may write (allowWrites / writeAllowed), the
	//     error state of an element (mark), form helpers - and the part loader. THE request layer
	//     itself (xon.http.request: last wins per target, dedupe, aria-busy, "xon:before-request")
	//     is the part "request" (parts/xon.request.js), loaded the first time the page asks the server.
	// -------------------------------------------------------------------------
	var failedTimer = null;
	/**
	 * THE CORE NEVER GROWS: everything optional is a PART - a small file in the folder parts/
	 * next to the core file, downloaded the first time a page uses its attribute, tag or API
	 * (xon.triggers). xon.part('virtual') -> Promise of the part. The folder is the core's own
	 * (or <script data-parts="/js/xon/parts/">, xon.config({ parts })): same site, so it works
	 * under a strict CSP and needs no build step. A page that wants no extra request includes
	 * the part with a plain <script> tag. A part registers itself:
	 *     xon.part('name', function (xon) { return { bind: function (element) { } }; });
	 */
	xon.parts = {};
	var partBase = null, partLoads = {}, partsLoading = 0;
	// the file name of a part: the readable parts/xon.<name>.js next to xon.js, the built dist/parts/xon.<name>.min.js
	// next to dist/xon.min.js (build.sh rewrites this line)
	var PART_FILE = '.js';
	/** the origin the core script itself was loaded from ('' when unknown) */
	function coreOrigin() {
		try { return new global.URL(selfScript.src).origin; } catch (e) { return ''; }
	}
	xon.part = function (name, install) {
		if (typeof install === 'function') {
			// a part registers itself: xon.part('live', function (xon) { return { bind: function (el) { } }; })
			if (!xon.parts[name]) xon.parts[name] = install(xon) || {};
			return Promise.resolve(xon.parts[name]);
		}
		if (xon.parts[name]) return Promise.resolve(xon.parts[name]);
		if (partLoads[name]) return partLoads[name];
		if (!/^[a-z][a-z0-9-]*$/.test(String(name)) || !HAS_DOM) return Promise.reject(new Error(fmt(230, 'not a part name: {0}', name)));
		if (partBase === null) {
			var src = selfScript ? String(selfScript.getAttribute('data-parts') || selfScript.src || '') : '';
			partBase = xon.partsBase || (selfScript && selfScript.getAttribute('data-parts') ? src.replace(/\/?$/, '/') : src.replace(/[^\/]*$/, '') + 'parts/');
		}
		// a part is a script: from this site, or from the site the core itself came from - nowhere else
		var url = ours(partBase + 'xon.' + name + PART_FILE);
		if (!url) return Promise.reject(new Error(fmt(231, 'the part "{0}" is not on this site: {1}', name, partBase)));
		partsLoading++;
		var done = function () { partsLoading--; };
		var file = 'xon.' + name + PART_FILE, href = url.origin === global.location.origin ? url.pathname + url.search : url.href;
		var load = partLoads[name] = new Promise(function (resolve, reject) {
			// one report for a part that is not there (below), not a second one of the script loader
			L.loadScript(href, resolve, false, reject, true);
		}).then(function () {
			done();
			if (xon.loaded.js.indexOf(href) === -1) xon.loaded.js.push(href);
			if (!xon.parts[name]) throw new Error(fmt(232, 'xon.{0}.js loaded but did not register xon.parts.{1}', name, name));
			return xon.parts[name];
		}, function () {
			done();
			delete partLoads[name];
			var error = new Error(fmt(233, 'the optional part {0} could not be loaded from {1} - copy the parts folder there (next to the xon script), or say where it is with data-parts="/js/parts/" on the xon script tag or xon.config({ parts })', file, partBase));
			report('request', error, { url: url.href });
			throw error;
		});
		return load;
	};
	/**
	 * Did a person just do this? A trusted event, not one XON re-dispatched, and - where the browser can say
	 * (navigator.userActivation) - a real activation right now: a script's form.requestSubmit() makes a
	 * trusted submit event too, but no activation, so it can not make markup write.
	 */
	function person(e) {
		var ua = global.navigator && global.navigator.userActivation;
		/* >>> XON-BOOT-START */
		// an event the boot queued, run now: judged by the facts of ITS moment (see replay below) - or the submit of
		// its form that the re-fired click / requestSubmit makes during that same synchronous replay
		var r = replaying && replaying.rec;
		if (r && e && (e === r.e || e === r.clone || (e.type === 'submit' && e.target === r.form))) return replaying.person && !chain.redispatch;
		/* <<< XON-BOOT-END */
		return !!e && e.isTrusted === true && !chain.redispatch && (!ua || ua.isActive === true);
	}
	// the person's last own press (pointer or key): what a write must come from. A click the browser makes up for a
	// <label for="...">, or a click on some other element of the page, did not START on the element that writes.
	var press = { target: null, key: false, at: 0 };
	/* >>> XON-BOOT-START */
	if (boot) press = boot.press; // the boot noted every press from its first moment (and goes on doing so)
	/* <<< XON-BOOT-END */
	if (/* >>> XON-BOOT-START */!boot && /* <<< XON-BOOT-END */HAS_DOM) {
		var notePress = function (e) { if (e.isTrusted) { press.target = e.target; press.key = e.type === 'keydown'; press.at = Date.now(); } };
		document.addEventListener('pointerdown', notePress, true);
		document.addEventListener('keydown', notePress, true);
	}
/* >>> XON-BOOT-START */
	/**
	 * Run an event the boot queued before this engine existed. The boot recorded, AT EVENT TIME, whether the browser
	 * said a person was activating the page (navigator.userActivation) and which press came last; it never ran
	 * anything. Checked here again: the original Event object must say isTrusted (no script can forge that), and the
	 * moment must be recent (10 s) - else the event still runs, but as nobody's gesture: no write, no un-"auto" call.
	 * fire() dispatches it (the original event to the document listener, or a re-fired click / requestSubmit for
	 * the link or form whose default action the boot held back).
	 */
	var replaying = null;
	function replay(rec, fire) {
		var now = Date.now(), saved = [press.target, press.key, press.at];
		var real = !!rec.e && rec.e.isTrusted === true && rec.active === true;
		// late: the person's own event, too old now to write - a link / form of it is then left to the browser (the boot
		// does its default: rec.no), so the visitor's message is not lost; XON itself writes nothing
		replaying = { rec: rec, person: real && now - rec.at < 10000, late: real && now - rec.at >= 10000 };
		press.target = rec.press[0]; press.key = rec.press[1]; press.at = rec.press[2] + now - rec.at; // the same age as then
		try { fire(); } finally { replaying = null; press.target = saved[0]; press.key = saved[1]; press.at = saved[2]; }
	}
	/* <<< XON-BOOT-END */
	function within(el, node) { return !!el && !!node && (node === el || (typeof el.contains === 'function' && el.contains(node))); }
	/** Did the person's last press land on el (pointer), or happen while el (or something in it) had the focus (keyboard)? */
	function pressedOn(el) {
		if (!press.target || Date.now() - press.at > 5000) return false;
		return press.key ? within(el, document.activeElement) : within(el, press.target);
	}
	/**
	 * Is this event a person's deliberate action ON el - the rule for functions offered without "auto"? An activation
	 * (click, a key press, typing, a choice, a submit ...) whose target is el or inside it. A mouse move, hover, focus,
	 * scroll, @load / @visible / @every, or a click elsewhere on the page (.window, .document, .outside) is not: such
	 * handlers need xon.use.auto().
	 */
	var ACTIVATION = words('click dblclick contextmenu submit reset input change keydown keyup paste drop');
	function deliberate(e, el) {
		// an event your own script dispatched (isTrusted false: a custom "chosen" event ...) counts; XON's own
		// re-dispatches count only when a deliberate action started them (chain.pseudo otherwise)
		return !!e && !chain.pseudo && (ACTIVATION[e.type] === true || e.isTrusted === false) && within(el, e.target);
	}
	/** For the parts only (not an API of pages): the diagnostics formatter, who-started-what, an inert HTML document parser. */
	var K = xon._ = {
		fmt: fmt,
		chain: chain,
		person: person,
		/** the Trusted Types policy "xon" itself (null without Trusted Types): narrow, so it may be seen - it refuses
		 *  markup and script text it was not handed by XON (XON255) and other sites' script addresses (XON256);
		 *  the part "offline" registers its worker with policy.createScriptURL */
		policy: policy,
		/** an INERT document (nothing loads or runs in it) of the text: the router reads a page with it */
		/** (text is a string: the router's answer - under Trusted Types anything else is refused, XON255) */
		parse: function (text) { return new global.DOMParser().parseFromString(policy ? policy.createHTML(grant = text) : text, 'text/html'); }
	};

	var writable = []; // xon.http.allowWrites(): where a request token may send a non-GET request
	var lockedForms = new WeakSet();
	/**
	 * Is `where` ("/path?query") at or below the path `prefix`? Whole path segments only: '/contact' covers
	 * /contact, /contact?x=1 and /contact/sent - not /contact-fail. A prefix that ends with "/" is a folder.
	 */
	function underPath(where, prefix) {
		where = String(where);
		if (where.indexOf(prefix) !== 0) return false;
		if (prefix.charAt(prefix.length - 1) === '/' || where.length === prefix.length) return true;
		var next = where.charAt(prefix.length);
		return next === '/' || next === '?' || next === '#';
	}
	var H = xon.http = {
		/**
		 * Markup can read on its own; it can only WRITE (post / put / patch / delete tokens,
		 * boosted non-GET forms) when a person clicks or submits, and only to addresses the
		 * page allowed here: path prefixes below xon.path ('/orders', 'api/items/'). Default: none.
		 * Requests made from JavaScript (xon.http.request) are the application's own and are not limited.
		 */
		allowWrites: function () {
			for (var i = 0; i < arguments.length; i++) if (typeof arguments[i] === 'string' && arguments[i]) writable.push(arguments[i]);
			return writable.length;
		},
		/** May a markup token write to this URL (a URL object or an absolute path + query)? */
		writeAllowed: function (url) {
			var where = typeof url === 'string' ? url : url.pathname + url.search;
			for (var i = 0; i < writable.length; i++) {
				var p = writable[i];
				if (p.charAt(0) !== '/') p = '/' + p;
				if (xon.path && p.indexOf(xon.path + '/') !== 0) p = xon.path + p;
				if (underPath(where, p)) return true;
			}
			return false;
		},
		/**
		 * request({ url, method, body, headers, target, source }) -> Promise of { ok, status, text, url, aborted,
		 * cancelled, error }. THE request layer is the part "request" (parts/xon.request.js): it is loaded the
		 * first time something asks the server; isFragment and abort below also go there.
		 */
		request: function (o) { return xon.part('request').then(function (r) { return r.request(o); }); },
		/**
		 * THE one rule for HTML from the server lives in the part "request" (loaded before any answer arrives):
		 * isFragment(result) - HTML + the header X-Xon-Fragment: 1 / a matching X-Xon-Layout, never a marker in the
		 * body; accepts(result, url) - isFragment, or a location the script trusted (xon.include.trust); layout().
		 */
		isFragment: function (result) { return !!xon.parts.request && xon.parts.request.isFragment(result); },
		abort: function (target) { return !!xon.parts.request && xon.parts.request.abort(target); },
		/** The fields of a form as FormData (files, checkboxes, multiple selects), plus the button that submitted it. */
		formData: function (form, submitter) {
			var data = new global.FormData(form);
			if (submitter && submitter.name && !data.has(submitter.name)) data.append(submitter.name, submitter.value);
			return data;
		},
		/** FormData -> "a=1&b=2" (files are left out). */
		query: function (data) {
			var out = [];
			data.forEach(function (value, key) { if (typeof value === 'string') out.push(encodeURIComponent(key) + '=' + encodeURIComponent(value)); });
			return out.join('&');
		},
		/** true when the form must be sent as multipart/form-data: it has a file field, or enctype="multipart/form-data" */
		multipart: function (form) {
			return String(form.getAttribute('enctype') || '').toLowerCase() === 'multipart/form-data' || !!form.querySelector('[type=file]');
		},
		/**
		 * While its request is pending a form is locked: aria-disabled="true" on its submit buttons and a guard against
		 * a second submit (H.pending). The buttons are NOT disabled: a disabled button loses the keyboard focus, which
		 * would fall back to <body>. Returns the function that unlocks it; focus is kept on the button that sent it.
		 */
		lock: function (form) {
			var buttons = slice.call(form.querySelectorAll('button:not([type]),[type=submit]')).filter(function (b) { return !b.disabled && b.getAttribute('aria-disabled') !== 'true'; });
			var focused = document.activeElement;
			buttons.forEach(function (b) { b.setAttribute('aria-disabled', 'true'); });
			lockedForms.add(form);
			return function () {
				lockedForms.delete(form);
				buttons.forEach(function (b) { b.removeAttribute('aria-disabled'); });
				// the answer replaced what had the focus: it goes back to the button that sent the form when that is still here
				if (focused && focused !== document.body && (!document.activeElement || document.activeElement === document.body) && focused.isConnected && typeof focused.focus === 'function') {
					try { focused.focus({ preventScroll: true }); } catch (e) { }
				}
			};
		},
		/** true while a request of this form is out (see lock) */
		pending: function (form) { return lockedForms.has(form); },
		/**
		 * Error state of an element: data-xon-state="error", data-xon-status="404" ("0" =
		 * no answer: offline / network), classes xon-error + xon-error-404 | xon-offline.
		 * mark(el, null) clears it. The element's content is left alone.
		 */
		mark: function (el, status) {
			if (!el || !el.classList) return;
			var old = el.getAttribute('data-xon-status');
			if (old !== null) el.classList.remove('xon-error', 'xon-offline', 'xon-error-' + old);
			if (status === null || status === undefined) { el.removeAttribute('data-xon-state'); el.removeAttribute('data-xon-status'); return; }
			el.setAttribute('data-xon-state', 'error');
			el.setAttribute('data-xon-status', String(status || 0));
			el.classList.add('xon-error', status ? 'xon-error-' + status : 'xon-offline');
		},
	};

	/* >>> XON-DASHBOARD-START */
	// command URLs and form posts of a server application (the dashboard's ajax.php / dialog.php)
	extend(H, {
		/** <path>/<type>.php?c=<controller>&o=<option>&csrf_token=<live token> */
		commandURL: function (type, controller, option) {
			if (option === undefined || option === null) option = '';
			return xon.path + '/' + type + '.php?c=' + controller + '&o=' + option + '&csrf_token=' + S.csrfToken();
		},
		/** fetch() options for a POST: body, same-origin credentials and the CSRF header. */
		postOptions: function (body, url) {
			var options = { body: body, method: 'post', credentials: 'same-origin' };
			var token = S.csrfToken();
			if (token && S.isSameOrigin(url)) options.headers = { 'X-CSRF-Token': token };
			return options;
		},
		/**
		 * A request that came back without a usable answer (PHP fatal, HTML error page,
		 * network failure) is said on screen - a save must never fail silently. A 401 is
		 * announced by the host page when it provides window.xonrySessionEnded().
		 */
		requestFailed: function (status, url) {
			if (status === 401 && typeof global.xonrySessionEnded === 'function') {
				global.xonrySessionEnded();
				return;
			}
			report('request', fmt(108, 'request failed'), { url: url, status: status || 0 });
			if (!document.body) return;
			var box = document.getElementById('xon-request-failed');
			if (!box) {
				box = document.createElement('div');
				box.id = 'xon-request-failed';
				box.setAttribute('role', 'alert');
				box.style.cssText = 'position:fixed;bottom:16px;left:50%;transform:translateX(-50%);z-index:3000;background:#fdecea;color:#7a1c12;border:1px solid #f1a89f;border-radius:10px;padding:10px 16px;font:600 14px/1.4 system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.15);max-width:90vw';
				document.body.appendChild(box);
			}
			box.textContent = status === 401
				? 'Your session has ended — sign in again. Your last change was not saved.'
				: 'The server did not answer correctly' + (status ? ' (HTTP ' + status + ')' : ' (network error)') + ' — your last change may not have been saved.';
			box.style.display = 'block';
			global.clearTimeout(failedTimer);
			failedTimer = global.setTimeout(function () { box.style.display = 'none'; }, 8000);
		},
		/**
		 * POST a form, fn(json). JSON error bodies (401/403/404) still reach fn, so the
		 * caller shows the message in its own alert box; a non-JSON answer is reported.
		 */
		submitForm: function (formData, url, fn) {
			return global.fetch(url, H.postOptions(formData, url))
				.then(function (response) {
					return response.text().then(function (text) {
						var json, parsed = false;
						try { json = JSON.parse(text); parsed = true; } catch (e) { }
						if (!parsed) {
							H.requestFailed(response.ok ? 0 : response.status, url);
							if (response.ok) report('request', fmt(109, 'submitForm: the response is not JSON'), { url: url });
							return;
						}
						if (response.status === 401) H.requestFailed(401, url);
						fn(json);
					});
				})
				.catch(function (error) {
					report('request', error, { url: url });
					if (error instanceof TypeError && /fetch|network/i.test(String(error.message))) H.requestFailed(0, url);
				});
		},
		/** POST a form, fn(text). */
		submitFormText: function (formData, url, fn) {
			return global.fetch(url, H.postOptions(formData, url))
				.then(function (response) {
					if (!response.ok) H.requestFailed(response.status, url);
					return response.text();
				})
				.then(function (text) { fn(text); })
				.catch(function (error) { report('request', error, { url: url }); });
		},
		formDataToString: function (formData) {
			var out = [];
			formData.forEach(function (value, key) { out.push(encodeURIComponent(key) + '=' + encodeURIComponent(value)); });
			return out.join('&');
		}
	});
	/* <<< XON-DASHBOARD-END */


	// -------------------------------------------------------------------------
	// 6a. REACTIVITY - named stores, deep Proxy state, effects, computed, watch.
	//
	//     - a store is a plain object behind a Proxy; nested objects and arrays
	//       are wrapped on access and keep ONE proxy each (WeakMap) - nothing is
	//       ever written into the user's data to mark it;
	//     - dependencies are tracked per (object, key) and re-collected on every
	//       run; add / delete / array length changes are tracked too;
	//     - effects run batched in a microtask (xon.flush() runs them now);
	//       computed values are invalidated synchronously and recompute lazily;
	//     - nothing polls. A write runs exactly the effects that read that key.
	// -------------------------------------------------------------------------
	xon.reactivity = (function () {
		// ONE weak table for every wrapped object (raw object -> { p: its proxy, path, root, deps: Map(key ->
		// Set(effect)) }), and the proxy answers RAW (a symbol no one else has) with its raw object. A weak table
		// keeps the size it once had when its keys die, so four of them grew by 512 KB each after a few
		// 1,000-row lists (bench scenario 7): one table, a quarter of that.
		var info = new WeakMap(), RAW = Symbol();
		var stores = new Map(), computeds = new Map();
		var registry = {};             // tracked like a reactive object: key = store / computed name
		var listeners = [];
		var ITERATE = '\u0000iterate';
		var active = null, queue = new Set(), scheduled = false, flushing = false, round = 1;
		var tables = []; // the row tables of the list engine (see follow)
		var lastT = null, lastM, lastR = null, lastK, lastS; // (the set trap's last object / key - forgotten at each flush)

		function observable(v) {
			if (!v || typeof v !== 'object') return false;
			if (Array.isArray(v)) return true;
			var proto = Object.getPrototypeOf(v);
			return proto === null || proto === Object.prototype;
		}
		function rawOf(v) { try { return v[RAW]; } catch (e) { } }
		function rec(o) { var r = info.get(o); if (!r) info.set(o, r = {}); return r; }
		function toRaw(v) { return (v && typeof v === 'object' && rawOf(v)) || v; }

		function track(target, key) {
			if (!active) return;
			var r = rec(target), map = r.deps || (r.deps = new Map());
			var set = map.get(key);
			if (!set) map.set(key, set = new Set());
			if (!set.has(active)) { set.add(active); active.deps.push(set); set.queued = 0; }
		}
		// (one collector for every trigger: no closure is made per write - 10,000 writes made 10,000 of them)
		var schedulers = null, all = true;
		function enqueue(e) {
			if (e === active) { all = false; return; }
			if (e.scheduler) { all = false; (schedulers || (schedulers = [])).push(e); } else queue.add(e);
		}
		function collect(set) {
			// every effect of this key is already waiting in the queue: nothing to do (a hot
			// key written 100,000 times costs 100,000 checks, not 100,000 x effects)
			if (!set || set.queued === round) return;
			all = true;
			set.forEach(enqueue);
			if (all) set.queued = round;
		}
		function trigger(target, key, structural) {
			var r = info.get(target);
			if (r) fire(r, target, key, structural);
		}
		function fire(r, target, key, structural) {
			// list rows: found in the row tables of the lists (raw item -> row), not in a table per key - a row runs
			// when one of the keys it shows changes
			for (var t = 0, w = null; t < tables.length; t++) {
				w = tables[t].get(target);
				if (!w) continue;
				if (!w.length) { if (w.keys[key] === 1) queue.add(w); }
				else for (var j = 0; j < w.length; j++) if (w[j].keys[key] === 1) queue.add(w[j]);
			}
			var map = r.deps;
			if (!map) { if (queue.size && !scheduled && !flushing) { scheduled = true; microtask(flush); } return; }
			// computed values are invalidated now (a read right after the write is correct);
			// effects go into the queue (a Set) and run once, however many keys changed
			collect(map.get(key));
			if (structural) {
				collect(map.get(ITERATE));
				if (Array.isArray(target)) collect(map.get('length'));
			}
			if (schedulers) { var list = schedulers; schedulers = null; for (var i = 0; i < list.length; i++) list[i].scheduler(); }
			if (queue.size && !scheduled && !flushing) { scheduled = true; microtask(flush); }
		}
		/** Run the queued effects now (they would run in the next microtask anyway). */
		function flush() {
			scheduled = false;
			lastT = lastM = lastR = lastS = null;
			if (flushing) return;
			flushing = true;
			try {
				var rounds = 0;
				while (queue.size) {
					if (++rounds > 100) { queue.clear(); report('run', fmt(110, 'reactivity: effects keep re-triggering each other (stopped after 100 rounds)')); break; }
					var list = Array.from(queue);
					queue.clear();
					round++;
					for (var i = 0; i < list.length; i++) list[i].run();
				}
			} finally { flushing = false; }
		}
		function cleanup(e) {
			for (var i = 0; i < e.deps.length; i++) e.deps[i].delete(e);
			e.deps.length = 0;
		}
		function createEffect(fn, scheduler) {
			var e = {
				deps: [], active: true, scheduler: scheduler || null,
				run: function () {
					if (!e.active) return undefined;
					cleanup(e);
					var previous = active;
					active = e;
					try { return fn(); }
					catch (error) { report('run', error); return undefined; }
					finally { active = previous; }
				},
				stop: function () { cleanup(e); e.active = false; queue.delete(e); }
			};
			return e;
		}
		function notify(target, key, value, old) {
			if (!listeners.length) return;
			var m = info.get(target) || {};
			for (var i = 0; i < listeners.length; i++) {
				try { listeners[i]({ root: m.root, path: pathOf(m), key: key, value: value, old: old, target: m.p }); } catch (error) { report('run', error); }
			}
		}

		var MUTATORS = { push: 1, pop: 1, shift: 1, unshift: 1, splice: 1 }, mutators = {};
		Object.keys(MUTATORS).forEach(function (name) {
			mutators[name] = function () {
				var t = toRaw(this), before = t.length, args = [], i;
				for (i = 0; i < arguments.length; i++) args.push(toRaw(arguments[i]));
				var result = Array.prototype[name].apply(t, args), after = t.length, from = 0, to = Math.max(before, after);
				// the positions that changed: an append changes only the new ones, a same-length splice only its range
				if (name === 'push') from = before;
				else if (name === 'pop') from = after;
				else if (name === 'splice') {
					from = Math.min(Math.max(args[0] < 0 ? before + (+args[0] || 0) : (+args[0] || 0), 0), before);
					if (after === before) to = from + args.length - 2;
				}
				var map = (info.get(t) || 0).deps;
				if (map) for (i = from; i < to; i++) if (map.has(String(i))) collect(map.get(String(i)));
				trigger(t, 'length', true);
				// what comes out is what a read would give: the reactive proxy of an object
				if (name === 'splice') return result.map(function (v) { return reactive(v); });
				return name === 'pop' || name === 'shift' ? reactive(result) : result;
			};
		});
		var handler = {
			get: function (t, k, r) {
				if (k === RAW) return t;
				var v = Reflect.get(t, k, r);
				if (typeof k === 'symbol') return v;
				// methods run on the proxy, so what they read is tracked - except the array mutators: they run on the raw
				// array and report one change (a splice of one row out of 1,000 went through 1,000 traps)
				if (typeof v === 'function') return MUTATORS[k] === 1 && Array.isArray(t) && v === Array.prototype[k] && !listeners.length ? mutators[k] : v;
				track(t, k);
				if (v && typeof v === 'object') {
					// the proxy of an object seen before: no path string is built (a splice of 1,000 rows read each one)
					var known = info.get(v);
					if (known && known.p) return known.p;
					if (observable(v)) {
						var m = info.get(t) || {};
						return reactive(v, m, m.root, k);
					}
				}
				return v;
			},
			set: function (t, k, v, r) {
				// THE HOTTEST PATH: the same key of the same store again, its effects still queued (a loop of writes)
				if (r === lastR && k === lastK && typeof v !== 'object' && lastS.queued === round && !tables.length && !listeners.length) { t[k] = v; return true; }
				// (the object written last is remembered: a loop of writes to one store looks it up once)
				var m = t === lastT ? lastM : (lastM = info.get(lastT = t)), set;
				// THE HOT PATH: a new plain value for a key that is already there, whose effects are already queued
				// (10,000 writes before the next flush): one write, one lookup - no change event, no queue work
				if (m && m.p === r && m.deps && !tables.length && typeof v !== 'object' && !listeners.length && hasOwn.call(t, k) && !Array.isArray(t)) {
					if (t[k] === v) return true;
					set = m.deps.get(k);
					if (set === undefined) { t[k] = v; return true; }
					if (set.queued === round) { lastR = r; lastK = k; lastS = set; t[k] = v; return true; }
				}
				if (v && typeof v === 'object') v = toRaw(v);
				var had = hasOwn.call(t, k), old = had ? t[k] : undefined;
				// a write through the object's own proxy is a plain write (Reflect.set with the proxy as receiver
				// goes through the slow path of the engine: half the cost of 10,000 writes)
				if (m && m.p === r) t[k] = v;
				else if (!Reflect.set(t, k, v, r)) return false;
				if ((!had || old !== v) && typeof k !== 'symbol') {
					// in an array every write is a change of the list (a keyed list reads only its length)
					if (m) fire(m, t, k, !had || Array.isArray(t));
					if (listeners.length) notify(t, k, v, old);
				}
				return true;
			},
			deleteProperty: function (t, k) {
				lastR = null;
				var had = hasOwn.call(t, k), old = had ? t[k] : undefined;
				var ok = Reflect.deleteProperty(t, k);
				if (ok && had) { trigger(t, k, true); notify(t, k, undefined, old); }
				return ok;
			},
			has: function (t, k) { track(t, k); return Reflect.has(t, k); },
			ownKeys: function (t) { track(t, ITERATE); return Reflect.ownKeys(t); }
		};

		function pathOf(m) {
			if (!m) return '';
			if (m.path === undefined) { var up = pathOf(m.up); m.path = (up ? up + '.' : '') + m.k; }
			return m.path;
		}
		function reactive(obj, path, root, k) {
			if (!observable(obj)) return obj;
			if (rawOf(obj)) return obj; // already a proxy
			var r = rec(obj);
			if (r.p) return r.p;
			// a nested object keeps its parent and key: its path is spelled only when a change listener asks for it
			if (path && typeof path === 'object') { r.up = path; r.k = k; r.root = root || ''; }
			else { r.path = path || ''; r.root = root || path || ''; }
			return (r.p = new Proxy(obj, handler));
		}

		var api = {
			/**
			 * store(name)        -> the reactive store of that name (undefined when there is none)
			 * store(name, init)  -> create (or replace) it from a plain object
			 * Stores live in this registry - they are not put on window.
			 */
			/** the names of the stores that exist (for tools) */
			names: function () { return Array.from(stores.keys()); },
			store: function (name, init) {
				name = String(name);
				// a lookup is tracked: a binding made before its store exists (or before it is
				// replaced) runs again when the store is created
				if (init === undefined) { track(registry, name); return stores.get(name); }
				if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name) || FORBIDDEN_SEGMENT.test(name)) { report('bind', fmt(111, 'not a valid store name: {0}', name)); return undefined; }
				if (!observable(init)) { report('bind', fmt(112, 'a store must be a plain object or an array: {0}', name)); return undefined; }
				var state = reactive(toRaw(init), name, name);
				stores.set(name, state);
				trigger(registry, name, false);
				return state;
			},
			/** Wrap a plain object without registering it as a named store. */
			reactive: function (obj) { return reactive(obj, '', ''); },
			/**
			 * A cached value that recomputes only after something it read has changed.
			 * computed(fn) or computed(name, fn); read it through .value.
			 */
			computed: function (name, fn) {
				if (typeof name === 'function') { fn = name; name = null; }
				var value, dirty = true;
				var c = {
					get value() {
						if (dirty) { value = runner.run(); dirty = false; }
						track(c, 'value');
						return value;
					},
					_invalidate: function () {
						if (dirty) return;
						dirty = true;
						trigger(c, 'value', false);
					},
					stop: function () { runner.stop(); if (name && computeds.get(name) === c) computeds.delete(name); }
				};
				var runner = createEffect(fn, function () { c._invalidate(); });
				if (name) { computeds.set(name, c); trigger(registry, name, false); }
				return c;
			},
			/** Run fn now and again (batched) whenever a reactive value it read changes. Returns { run, stop }. */
			effect: function (fn) {
				var e = createEffect(fn);
				e.run();
				return e;
			},
			/**
			 * watch(source, callback): callback(value, previous) after the watched value
			 * changed. source = a getter function or a path "store.user.name".
			 * options.immediate: also call it now. Returns { stop }.
			 */
			watch: function (source, callback, options) {
				var getter = typeof source === 'function' ? source : function () { return api.read(String(source)); };
				var first = true, previous;
				return api.effect(function () {
					var value = getter();
					if (first) {
						first = false;
						previous = value;
						if (options && options.immediate) callback(value, undefined);
						return;
					}
					if (value === previous && (value === null || typeof value !== 'object')) return;
					var old = previous;
					previous = value;
					active = null; // what the callback reads is not a dependency
					callback(value, old);
				});
			},
			/** Read "store.path.to.value" (undefined for an unknown store or an unsafe path). */
			read: function (path) {
				path = String(path);
				var named = api.getComputed(path);
				if (named) return named.value;
				var dot = path.indexOf('.'), store = api.store(dot === -1 ? path : path.slice(0, dot));
				if (!store) return undefined;
				return dot === -1 ? store : U.get(store, path.slice(dot + 1));
			},
			/** Write "store.path.to.value"; false when the store does not exist or the path is unsafe. */
			write: function (path, value) {
				path = String(path);
				var dot = path.indexOf('.'), store = dot < 1 ? null : stores.get(path.slice(0, dot));
				if (!store) return false;
				return U.set(store, path.slice(dot + 1), value);
			},
			/** Group writes and run the dependent effects when cb returns (instead of in the next microtask). */
			batch: function (cb) {
				try { return cb(); } finally { flush(); }
			},
			flush: flush,
			/** The computed registered under name (tracked: a binding re-runs when it is registered later). */
			getComputed: function (name) { track(registry, name); return computeds.get(name); },
			isReactive: function (obj) { return !!rawOf(obj); },
			toRaw: toRaw,
			/**
			 * For the list engine (a row is its own effect, without a closure): own(e, fn, arg) runs fn.call(e, arg) as
			 * the effect e - an object with deps: [] and run() - so what it reads becomes e's dependencies;
			 * dep(raw, key) adds one dependency of the running effect; untrack(e) drops them all.
			 */
			own: function (e, fn, arg, keep) {
				if (!keep) cleanup(e);
				var previous = active;
				active = e;
				try { return fn.call(e, arg); } finally { active = previous; }
			},
			dep: track,
			untrack: cleanup,
			/**
			 * follow(table, on): a Map(raw object -> watcher | [watchers]) of the list engine. After a write to key k of
			 * such an object, every watcher w with w.keys[k] === 1 runs (w.run(), batched, once). A plain Map that the
			 * list owns: no weak table gets an entry per row (a weak table keeps the size of its peak).
			 */
			follow: function (table, on) {
				var i = tables.indexOf(table);
				if (on && i < 0) tables.push(table);
				else if (!on && i > -1) tables.splice(i, 1);
			}
		};
		/* >>> XON-DASHBOARD-START */
		// older names, kept for the dashboard and extras: createState, computed properties on a store, memo, change listeners
		var cache = new Map(); // of memo()
		extend(api, {
			/** older name of store(name, init). */
			createState: function (name, init) { return api.store(name, init || {}); },
			getState: function (name) { return api.store(name); },
			/** A store with computed properties: defs = { total: function () { return this.price * this.qty; } }. */
			createStateWithComputed: function (name, init, defs) {
				var state = api.store(name, init || {});
				if (!state) return state;
				Object.keys(defs || {}).forEach(function (k) {
					var fn = defs[k];
					var comp = api.computed(name + '.' + k, function () { return fn.call(state); });
					Object.defineProperty(toRaw(state), k, { get: function () { return comp.value; }, enumerable: true, configurable: true });
				});
				return state;
			},
			track: function (fn) { return api.effect(fn); },
			/** Result of fn cached under key for ttl ms. */
			memo: function (key, fn, ttl) {
				if (ttl === undefined) ttl = 5000;
				var k = JSON.stringify(key), now = Date.now(), hit = cache.get(k);
				if (hit && now - hit.ts < ttl) return hit.v;
				var v = fn();
				if (cache.size >= 500) cache.delete(cache.keys().next().value);
				cache.set(k, { v: v, ts: now });
				return v;
			},
			clearCache: function (key) {
				if (key === undefined || key === null) cache.clear(); else cache.delete(JSON.stringify(key));
			},
			/** fn({ root, path, key, value, old, target }) after every write to a store. Returns an unsubscribe function. */
			onChange: function (fn) {
				listeners.push(fn);
				return function () { var i = listeners.indexOf(fn); if (i > -1) listeners.splice(i, 1); };
			},
			/** The computed registered under name (tracked: a binding re-runs when it is registered later). */
		});
		/* <<< XON-DASHBOARD-END */
		return api;
	})();

	// -------------------------------------------------------------------------
	// 6b. REGISTRY - THE list of what markup may call.
	//
	//   xon.registry.register('saveNote', fn)             one handler, by name
	//   xon.registry.allow('app.actions')                 a trusted namespace: the own
	//                                                     functions below window.app.actions
	//   xon.registry.allow('app', { only: ['cart.*', 'open'] })    ...only these paths
	//   xon.registry.allow('app', { except: ['admin.*'] })         ...all but these
	//   xon.registry.allow('shop', shopObject[, options])  an object that is not on window
	//   xon.registry.deny(fn)                              never callable, wherever it sits
	//   xon.registry.register('loadList', fn, { auto: true })      may also run without a click
	//   xon.registry.allow('app', { only: [...], auto: ['list.*'] })   (@load, @init, @visible,
	//                                                     a token without an event, &onload)
	//
	// Nothing else resolves. A name is looked up among the registered handlers,
	// then inside the longest allowed namespace by walking OWN properties only -
	// so prototypes, constructors and the rest of window are unreachable.
	// HARD DENY, whatever was allowed: functions that turn a string into code or a
	// request (eval, timers, fetch, script / style loaders, form posts, URL builders,
	// HTML sinks) - by identity for the built-ins and the core's own, and by name
	// (loadScript, requireScript, submitForm, commandURL ...) inside any namespace.
	// -------------------------------------------------------------------------
	xon.registry = (function () {
		var handlers = new Map();   // name -> { fn, owner }
		var roots = new Map();      // allowed namespace -> { object, only, except }
		var denied = new WeakSet(); // functions that never resolve
		var DENY_NAME = /^(eval|Function|fetch|loadScript|requireScript|loadStyle|requireStyle|loadJSON|importScripts|submitForm|submitFormText|commandURL|setHTML|insertAdjacentHTML|write|writeln|setTimeout|setInterval)$/;

		function own(obj, key) {
			if (obj === undefined || obj === null || (typeof obj !== 'object' && typeof obj !== 'function')) return undefined;
			return hasOwn.call(obj, key) ? obj[key] : undefined;
		}
		function rootObject(root, parts) {
			if (root.object !== undefined) return root.object;
			var obj = global;
			for (var i = 0; i < parts.length && obj !== undefined; i++) obj = own(obj, parts[i]);
			return obj;
		}
		function usable(fn) { return typeof fn === 'function' && !denied.has(fn) && !S.isDangerousFunction(fn); }
		/** 'a.b' matches the rules 'a.b', 'a.*' and '*' */
		function listed(rules, rest) {
			for (var i = 0; i < rules.length; i++) {
				var rule = rules[i];
				if (rule === rest || rule === '*') return true;
				if (rule.slice(-2) === '.*' && rest.indexOf(rule.slice(0, -1)) === 0) return true;
			}
			return false;
		}

		/** name -> { fn, owner } for a registered handler or a function inside an allowed namespace; else null. */
		function resolve(name) {
			if (typeof name !== 'string' || !name || name.length > 200) return null;
			var hit = handlers.get(name);
			if (hit) return hit;
			if (!roots.size) return null;
			var parts = name.split('.'), i;
			for (i = 0; i < parts.length; i++) if (parts[i] === '' || FORBIDDEN_SEGMENT.test(parts[i])) return null;
			for (var n = parts.length; n >= 1; n--) {
				var prefix = n === parts.length ? name : parts.slice(0, n).join('.');
				var root = roots.get(prefix);
				if (!root) continue;
				var owner = rootObject(root, parts.slice(0, n)), fn = owner;
				if (n === parts.length) return (usable(fn) && !root.only && !root.except) ? { fn: fn, owner: global, auto: false } : null;
				var rest = parts.slice(n).join('.');
				if ((root.only && !listed(root.only, rest)) || (root.except && listed(root.except, rest))) return null;
				if (DENY_NAME.test(parts[parts.length - 1])) return null;
				for (i = n; i < parts.length - 1; i++) owner = own(owner, parts[i]);
				fn = own(owner, parts[parts.length - 1]);
				return usable(fn) ? { fn: fn, owner: owner, auto: !!root.auto && listed(root.auto, rest) } : null;
			}
			return null;
		}

		var api = {
			init: function () { },
			resolve: resolve,
			has: function (name) { return !!resolve(name); },
			/**
			 * Register one handler under the name markup uses: data-xon="@click$saveNote($this)".
			 * owner (optional) becomes `this` for calls made through the @ / $ tokens.
			 */
			register: function (name, fn, owner) {
				var auto = false;
				// register(name, fn, { auto: true[, owner] }): the handler may run without a gesture
				if (owner && typeof owner === 'object' && hasOwn.call(owner, 'auto') && Object.keys(owner).every(function (k) { return k === 'auto' || k === 'owner'; })) { auto = owner.auto === true; owner = owner.owner; }
				if (typeof name !== 'string' || !name || typeof fn !== 'function') return false;
				if (DENY_NAME.test(name.split('.').pop()) || S.isDangerousFunction(fn) || denied.has(fn)) { report('security', fmt(113, 'registry: refused to register {0}', name)); return false; }
				handlers.set(name, { fn: fn, owner: owner === undefined ? global : owner, auto: auto });
				return true;
			},
			unregister: function (name) { return handlers.delete(name); },
			/**
			 * Trust a namespace (see the header of this section). allow(ns), allow(ns, options),
			 * allow(ns, object), allow(ns, object, options); options = { only: [paths] } or
			 * { except: [paths] }, a path being relative to the namespace ('save', 'actions.*').
			 * Prefer the narrowest namespace: allow('app.actions'), not allow('app').
			 */
			allow: function (namespace, object, options) {
				if (typeof namespace !== 'string' || !U.isSafePath(namespace)) return false;
				if (object && !options && typeof object === 'object' && Object.keys(object).length && Object.keys(object).every(function (k) { return (k === 'only' || k === 'except' || k === 'auto') && Array.isArray(object[k]); })) { options = object; object = undefined; }
				options = options || {};
				S.allowed.add(namespace);
				roots.set(namespace, { object: object === undefined ? undefined : object, only: Array.isArray(options.only) ? options.only.slice() : null, except: Array.isArray(options.except) ? options.except.slice() : null, auto: Array.isArray(options.auto) ? options.auto.slice() : null });
				return true;
			},
			disallow: function (namespace) { roots.delete(namespace); return S.allowed.delete(namespace); },
			/** Make functions unreachable from markup for good, whatever namespace they live in. */
			deny: function () {
				for (var i = 0; i < arguments.length; i++) if (typeof arguments[i] === 'function') denied.add(arguments[i]);
			}
		};
		/* >>> XON-DASHBOARD-START */
		// older names, kept for the dashboard
		extend(api, {
			registerFunction: function (name, fn) { return api.register(name, fn); },
			registered: function (name) { var hit = handlers.get(name); return hit ? hit.fn : undefined; },
			getFunction: function (name) { var hit = resolve(name); return hit ? hit.fn : undefined; },
			listFunctions: function () { return Array.from(handlers.keys()); },
			listNamespaces: function () { return Array.from(roots.keys()); }
		});
		/* <<< XON-DASHBOARD-END */
		return api;
	})();


	// -------------------------------------------------------------------------
	// 7. TEMPLATE - JSON data islands + {$var} interpolation. ONE implementation
	//    serves both template forms:
	//      %name            render island "name" through this element's markup
	//      &template        classic: repeat this element once per item of data-source
	// -------------------------------------------------------------------------
	xon.template = (function () {
		var VOID_ELEMENTS = ['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'keygen', 'link', 'meta', 'param', 'source', 'track', 'wbr'];
		/* >>> XON-DASHBOARD-START */
		/** Classic islands pass a thumbnail as a ready <img ...> tag in these keys. */
		var LEGACY_RAW_KEYS = ['image', 'src'];
		/* <<< XON-DASHBOARD-END */

		function tryParse(text) {
			try { return { ok: true, value: S.parseJSON(text) }; } catch (e) { return { ok: false }; }
		}

		/**
		 * Serialize the nodes of a <template> island back to JSON text, tags as escaped
		 * text (start AND end tags, so "a <a href=...>link</a> b" keeps its </a>).
		 */
		function islandText(node) {
			var out = '';
			var escText = function (s) {
				// (an "&" stays as it is: the island's text is JSON, its "&amp;" were undone by the browser's parse)
				return s.replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\u00a0/g, '&nbsp;');
			};
			node.childNodes.forEach(function (child) {
				if (child.nodeType === 3) {
					out += escText(child.data);
				} else if (child.nodeType === 1) {
					// attribute values keep their raw text (JSON escapes such as \" stay intact)
					out += '&lt;' + child.localName;
					for (var i = 0; i < child.attributes.length; i++) {
						var at = child.attributes[i];
						out += ' ' + at.name + (at.value !== '' ? '=' + at.value.replace(/</g, '&lt;').replace(/>/g, '&gt;') : '');
					}
					out += '&gt;';
					if (VOID_ELEMENTS.indexOf(child.localName) === -1) {
						out += islandText(child.content || child);
						out += '&lt;/' + child.localName + '&gt;';
					}
				} else if (child.nodeType === 8) {
					out += '&lt;!--' + escText(child.data) + '--&gt;';
				}
			});
			return out;
		}

		/**
		 * Read a JSON data island by id (or element). Returns the parsed value, or false.
		 * Strict JSON only - malformed data is rejected, never "repaired".
		 *  - <script type="application/json"> is read verbatim;
		 *  - a <template> is parsed as HTML by the browser, so its innerHTML is a
		 *    re-serialization: every "&" comes back as "&amp;" (undone here, exactly), and
		 *    a value that contained a tag is rebuilt from the nodes with the tags written
		 *    back as escaped text, so one such value no longer kills the whole list.
		 * "__proto__" keys are dropped. The values are plain data either way:
		 * interpolation escapes them on output.
		 * (Lossless islands need the server side: JSON_HEX_TAG|JSON_HEX_AMP|JSON_HEX_APOS|JSON_HEX_QUOT.)
		 */
		function readJSON(ref) {
			var source = typeof ref === 'string' ? document.getElementById(ref) : ref;
			var label = typeof ref === 'string' ? '#' + ref : 'island';
			if (!source || !source.tagName) { debug.log(fmt(114, 'Source: {0} is empty', label)); return false; }

			var parsed;
			if (source.tagName === 'SCRIPT') {
				parsed = tryParse(source.textContent);
			} else {
				parsed = tryParse(source.innerHTML.replace(/&amp;/g, '&'));
				if (!parsed.ok && source.content && source.content.querySelector('*')) {
					parsed = tryParse(islandText(source.content));
					if (parsed.ok) debug.warn(fmt(115, 'Source: {0} contains markup in its data; it is read back as text', label));
				}
			}
			if (!parsed.ok) { debug.log(fmt(116, 'Source: {0} is not JSON format', label)); return false; }
			return parsed.value;
		}

		// ---- interpolation ---------------------------------------------------

		/**
		 * For each found token (sorted by position) say where it sits in the (browser-
		 * serialized) markup: { type: 'text' | 'tag' | 'attr' | 'css' | 'script',
		 * urlStart: true when it opens the value of a URL attribute such as href="{$link}" }.
		 * 'css' = a style="" value or a <style> body, 'script' = an on*="" value or a <script> body.
		 */
		/**
		 * Attributes whose value XON reads as tokens, names or addresses (data-xon, the plain words, the parts'
		 * data-* words): a {blank} in them could add a token - "a') @click#post:/x @click$b('" - so only
		 * [A-Za-z0-9_.-] passes there ('xon' context), and a data-on-* value never comes from data at all.
		 */
		function contexts(code, found) {
			var res = [], state = 0, i = 0, tagStart = -1, raw = '', attr = '', valueStart = -1;
			// state: 0 text, 1 in tag, 2 "attr", 3 'attr', 4 comment, 5 script/style body
			var openValue = function (at) {
				var m = /([^\s"'=<>\/]+)\s*=\s*$/.exec(code.slice(Math.max(0, tagStart), at));
				attr = m ? m[1].toLowerCase() : '';
				valueStart = at + 1;
			};
			for (var m = 0; m < found.length; m++) {
				var stop = found[m][0];
				for (; i < stop; i++) {
					var c = code.charAt(i);
					if (state === 0) {
						if (c === '<') {
							if (code.startsWith('<!--', i)) { state = 4; i += 3; }
							else if (/[a-zA-Z\/]/.test(code.charAt(i + 1))) { state = 1; tagStart = i + 1; }
						}
					} else if (state === 1) {
						if (c === '"') { state = 2; openValue(i); }
						else if (c === "'") { state = 3; openValue(i); }
						else if (c === '>') {
							var name = (code.charAt(tagStart) !== '/') ? (/^[a-zA-Z0-9-]+/.exec(code.slice(tagStart, tagStart + 20)) || [''])[0].toLowerCase() : '';
							if (name === 'script' || name === 'style') { state = 5; raw = '</' + name; }
							else state = 0;
						}
					} else if (state === 2) {
						if (c === '"') state = 1;
					} else if (state === 3) {
						if (c === "'") state = 1;
					} else if (state === 4) {
						if (code.startsWith('-->', i)) { state = 0; i += 2; }
					} else if (state === 5) {
						if (c === '<' && code.substr(i, raw.length).toLowerCase() === raw) { state = 1; tagStart = i + 1; }
					}
				}
				if (state === 2 || state === 3) {
					res.push({
						// srcdoc (a document) and attributeName (which attribute an SVG animation writes): no blank at all
						type: attr === 'style' ? 'css' : (/^(on|srcdoc$|attributename$)/.test(attr) ? 'script' : (XON_ATTR.test(attr) ? 'xon' : 'attr')),
						attr: attr,
						// a URL attribute is checked as a WHOLE (fill / siteText): at = which attribute, lead = the text before
						// its first blank
						url: S.URL_ATTRIBUTES.indexOf(attr) > -1, at: valueStart, lead: code.slice(valueStart, stop),
						media: attr === 'src' || attr === 'poster' || attr === 'background' || attr === 'srcset'
					});
				} else res.push({ type: state === 5 ? (raw === '</style' ? 'css' : 'script') : state === 1 ? 'tag' : 'text' });
			}
			return res;
		}

		/**
		 * Compile markup once for a key list: the literal parts and, per {$key} / {!$key},
		 * the place it lands in. Rendering N rows is then N cheap fills, not N scans.
		 */
		function compile(code, keys) {
			code = String(code);
			var found = [], k, t, pos, tokens, m;
			if (!keys) {
				// no key list: every {$path} / {!$path} is a slot ({$name}, {$user.email}, {$index})
				// {{$name}} is an escape: it comes out as {$name}, for the row markup of a nested list
				// {name} is the standard blank, {$name} the older spelling; {{name}} / {{$name}} come out as {name} / {$name}
				var re = /(\{?)\{(!?)(\$?)([A-Za-z_][\w]*(?:\.[\w]+)*)\}(\}?)/g;
				while ((m = re.exec(code))) {
					if (m[1] && m[5]) found.push([m.index, m[0].length, m[4], false, '{' + m[2] + m[3] + m[4] + '}']);
					else found.push([m.index + m[1].length, m[0].length - m[1].length - m[5].length, m[4], m[2] === '!']);
				}
				keys = [];
			}
			for (k = 0; k < keys.length; k++) {
				if (keys[k] == null) continue;
				tokens = ['{$' + keys[k] + '}', '{!$' + keys[k] + '}'];
				for (t = 0; t < 2; t++) {
					pos = code.indexOf(tokens[t]);
					while (pos > -1) {
						found.push([pos, tokens[t].length, keys[k], t === 1]);
						pos = code.indexOf(tokens[t], pos + tokens[t].length);
					}
				}
			}
			if (!found.length) return { parts: [code], slots: [] };
			found.sort(function (x, y) { return x[0] - y[0] || y[1] - x[1]; });

			var where = contexts(code, found), parts = [], slots = [], last = 0;
			for (var i = 0; i < found.length; i++) {
				var at = found[i][0];
				if (at < last) continue; // overlapping token
				parts.push(code.slice(last, at));
				slots.push({ key: found[i][2], raw: found[i][3], context: where[i], literal: found[i][4] || null });
				last = at + found[i][1];
			}
			parts.push(code.slice(last));
			return { parts: parts, slots: slots };
		}

		/**
		 * One value, made safe for the place it lands in (the ONE output rule of templates):
		 *  - text (also textarea and comment bodies): HTML-escaped, so a value is always
		 *    shown as text and can never add markup;
		 *  - a quoted attribute value: HTML-escaped, so a quote can not end the attribute;
		 *  - opening a URL attribute (href, src, action, formaction, xlink:href ...): only
		 *    relative, http:, https:, mailto: and tel: URLs pass (data:image/... for image
		 *    attributes); anything else - javascript:, vbscript:, data: - becomes "#";
		 *  - CSS (style="..." or <style>): colours, numbers, units and keywords only;
		 *  - script (on*="..." or <script>): identifiers and numbers only ([A-Za-z0-9_.-]);
		 *  - inside a tag, unquoted (<input {$disabled}>): only plain attributes pass
		 *    (checked, disabled, selected, src="...", class="...", ...).
		 * A value that does not fit its context is dropped, not "repaired".
		 * Raw HTML is an explicit opt-in ({!$key} or a "raw" key): text context only, and
		 * through the sanitizer (template profile: no script, no on*, no script URLs).
		 */
		function fillValue(value, slot, raw, options) {
			if (value === undefined && options.keepMissing) return (slot.raw ? '{!$' : '{$') + slot.key + '}';
			value = (value === undefined || value === null) ? '' : String(value);
			var context = slot.context, decode = options.decode !== false;
			if (raw && context.type === 'text') return S.sanitizeHTML(value, 'template');
			if (context.type === 'tag') {
				var attrs = S.plainAttributes(value);
				if (attrs === false) { debug.warn(fmt(117, 'Template: value of {${0}} is not a plain attribute list; dropped', slot.key)); return ''; }
				return attrs;
			}
			/* >>> XON-DASHBOARD-START */
			if (decode && context.type === 'text' && LEGACY_RAW_KEYS.indexOf(slot.key) > -1 && S.isPlainImg(value)) return value;
			/* <<< XON-DASHBOARD-END */
			if (decode) value = S.decodeEntities(value);
			if (context.type === 'xon') {
				if (/^data-(c-)?on-/.test(context.attr)) { report('security', fmt(228, 'Template: {1}="{{0}}" was left empty - the function a data-on-* attribute calls is written by the author, never taken from data', slot.key, context.attr)); return ''; }
				if (/^[\w.-]*$/.test(value)) return value;
				report('security', fmt(227, 'Template: the value of {{0}} was left out of {1}="..." - inside an XON attribute a blank may only hold letters, digits, "_", "." and "-"', slot.key, context.attr));
				return '';
			}
			if (context.type === 'script') {
				if (/^[\w.\-]*$/.test(value) && !/^[sa]/.test(context.attr)) return value;
				debug.warn(fmt(118, 'Template: value of {${0}} is not allowed in a script context; dropped', slot.key));
				return '';
			}
			if (context.type === 'css') {
				if (S.isSafeCSSValue(value)) return S.esc(value);
				debug.warn(fmt(119, 'Template: value of {${0}} is not allowed in a CSS context; dropped', slot.key));
				return '';
			}
			return S.esc(value);
		}

		/** The value of every slot of a compiled template for one item (a list row compares these before it renders). */
		function slotValues(compiled, values, options) {
			var out = [], value;
			values = values || {};
			for (var i = 0; i < compiled.slots.length; i++) {
				var key = compiled.slots[i].key;
				if (compiled.slots[i].literal) value = undefined;
				else if (hasOwn.call(values, key)) value = values[key];
				else if (key === 'index' && options.index !== undefined) value = options.index;
				else if (key.indexOf('.') > -1) value = U.get(values, key); // nested path (prototype segments are refused)
				else value = FORBIDDEN_SEGMENT.test(key) ? undefined : values[key];
				out.push(typeof value === 'function' ? undefined : value);
			}
			return out;
		}
		/** Fill a compiled template with one item. Single pass: no $& / $' expansion, inserted values are never scanned again. */
		function fill(compiled, values, options, vals) {
			options = options || {};
			vals = vals || slotValues(compiled, values, options);
			var rawKeys = options.raw || [], out = compiled.parts[0], acc = '', at, v, c;
			for (var i = 0; i < compiled.slots.length; i++) {
				var slot = compiled.slots[i], next = compiled.parts[i + 1];
				v = slot.literal || fillValue(vals[i], slot, slot.raw || rawKeys.indexOf(slot.key) > -1, options);
				c = slot.context;
				// a URL attribute is checked as a WHOLE - href="{a}{b}" or "{a}script:..." can not put a script URL
				// together: its value up to here, this blank and the text after it (to a quote: no scheme has one);
				// refused -> this blank is "#"
				if (c.url) {
					if (at !== c.at) acc = c.lead;
					at = c.at;
					if (!S.isAllowedURL(acc + v + next.split(/["']/)[0], c.media)) v = '#';
					acc += v + next;
				}
				out += v + next;
			}
			return out;
		}

		/**
		 * interpolate(code, values, keys, raw|options) - replace each {$key} of `keys` by
		 * values[key], made safe for its context (see fillValue). Raw (sanitized) HTML is
		 * an explicit opt-in: {!$key} in the markup, or the key listed in `raw`.
		 * options: { raw: [keys], decode: false (values are plain text, not HTML-encoded
		 * once by the server), keepMissing: true (leave {$key} when the value is undefined) }.
		 */
		function interpolate(code, values, keys, options) {
			if (Array.isArray(options)) options = { raw: options };
			return fill(compile(code, keys), values, options);
		}

		function one(target) { return typeof target === 'string' ? document.querySelector(target) : target; }

		/** Any value -> { items: [...], key }: an array, { items: [...] }, one object, or nothing. */
		function itemsOf(value) {
			if (Array.isArray(value)) return { items: value };
			if (value && typeof value === 'object') {
				// (data never says which of its own fields are HTML: raw output is asked for by the markup, {!name})
				if (Array.isArray(value.items)) return { items: value.items, key: typeof value.key === 'string' ? value.key : undefined };
				if (value.item && typeof value.item === 'object') return { items: [value.item] };
				return { items: [value] };
			}
			return { items: [] };
		}
		/** The items of the JSON island #id (throws when there is no such island). */
		function items(id) {
			var json = readJSON(id);
			if (json === false) throw new Error(fmt(124, 'template data not found: #{0}', id));
			return itemsOf(json);
		}

		var lists = new WeakMap(); // host element -> { markup, compiled, form, rows: [Row], keys: Map(key -> Row) }

		function rowNodes(html) {
			var box = document.createElement('template');
			sink(box, html);
			return slice.call(box.content.childNodes);
		}
		/** Indexes (into seq, from..to) of a longest increasing run of the values >= 0 get mark: the rows that need no move. */
		var tails = [], prevs = [];
		function longestRun(seq, rows, from, mark) {
			var n = seq.length, len = 0, i, lo, hi, mid;
			for (i = 0; i < n; i++) {
				if (seq[i] < 0) continue;
				lo = 0; hi = len;
				while (lo < hi) { mid = (lo + hi) >> 1; if (seq[tails[mid]] < seq[i]) lo = mid + 1; else hi = mid; }
				prevs[i] = lo > 0 ? tails[lo - 1] : -1;
				tails[lo] = i;
				if (lo === len) len++;
			}
			for (i = len ? tails[len - 1] : -1; i >= 0; i = prevs[i]) rows[from + i].keep = mark;
		}

		// ---- the DIRECT form of a row: no HTML is parsed per row -------------------------------------
		// When every blank of the row markup is plain text or a plain attribute value, the markup is parsed ONCE
		// (with a marker in each blank) into a prototype; a row is a clone of it, and a blank is a text node or an
		// attribute written with the DOM (never parsed as HTML: a value can not add markup). The same output rule
		// as fillValue: text as text, a URL that opens href / src ... only when it is allowed (else "#").
		// Anything else (raw HTML {!x}, CSS, script, XON attributes, a blank inside a tag, a comment) -> the
		// markup form: the row is rendered as a string and patched, as before.
		var BOUND = /^data-(class-|attr-|text$|if$)/, LIVE = /<[a-z][\w]*-|\sdata-(?!(on-[\w:-]+|key|wait|once|confirm|id)=)/i;
		var MARK = '⁣', MARKS = /⁣(\d+)⁣/, NO_TEXT = /^(script|style|textarea|title|noscript|iframe|xmp|noembed|noframes|plaintext|table|tbody|thead|tfoot|tr|colgroup|select|template)$/;
		function directForm(compiled, raw) {
			var html = compiled.parts[0], slots = compiled.slots, wanted = 0, sites = [], i;
			for (i = 0; i < slots.length; i++) {
				var s = slots[i], c = s.context;
				if (s.literal) { html += s.literal + compiled.parts[i + 1]; continue; }
				if (s.raw || (raw && raw.indexOf(s.key) > -1) || (c.type !== 'text' && c.type !== 'attr' && !(c.type === 'xon' && BOUND.test(c.attr)))) return null;
				html += MARK + i + MARK + compiled.parts[i + 1];
				wanted++;
			}
			var nodes = rowNodes(html), found = 0, ok = true;
			var site = function (text, path, name) {
				var bits = text.split(MARKS), b = BOUND.test(name) ? xon.binder.rowBinding(name, text, MARK) : 0;
				for (var k = 1; k < bits.length; k += 2) { bits[k] = +bits[k]; found++; }
				if (b === null) ok = false;
				sites.push({ path: path, name: name, bits: bits, b: b });
			};
			var visit = function (node, path) {
				var k, at;
				if (node.nodeType === 3) {
					if (node.data.indexOf(MARK) < 0) return true;
					if (NO_TEXT.test(node.parentNode ? node.parentNode.localName : '')) return false;
					site(node.data, path, null);
					node.data = '';
				} else if (node.nodeType === 1) {
					for (k = node.attributes.length - 1; k >= 0; k--) {
						at = node.attributes[k];
						// (a plain word with blanks is bound by the list itself: it leaves the row)
						if (at.value.indexOf(MARK) > -1) { site(at.value, path, at.name); if (BOUND.test(at.name)) node.removeAttribute(at.name); else node.setAttribute(at.name, ''); }
					}
					for (k = 0, at = node.firstChild; at; at = at.nextSibling, k++) if (!visit(at, path.concat(k))) return false;
				} else if (node.nodeType === 8 && node.data.indexOf(MARK) > -1) return false;
				return true;
			};
			for (i = 0; i < nodes.length; i++) if (!visit(nodes[i], [i])) return null;
			// live: the row still carries XON that must work without an event (a binding, a custom tag ...)
			return ok && found === wanted ? { nodes: nodes, sites: sites, live: LIVE.test(nodes.map(function (n) { return n.outerHTML || ''; }).join('')) } : null;
		}
		function siteNode(nodes, path) {
			var node = nodes[path[0]];
			for (var i = 1; i < path.length; i++) for (var k = path[i], n = node.firstChild; ; n = n.nextSibling) if (!k--) { node = n; break; }
			return node;
		}
		function siteText(state, site, vals) {
			var bits = site.bits, out = bits[0], c;
			for (var b = 1; b < bits.length; b += 2) {
				var v = vals[bits[b]];
				c = state.compiled.slots[bits[b]].context;
				out += (v === undefined || v === null ? '' : String(v)) + bits[b + 1];
			}
			// a URL attribute: the WHOLE value it gets is checked (href="{a}{b}")
			return c.url && !S.isAllowedURL(out, c.media) ? '#' : out;
		}
		/** Write the blanks of a direct row (old: the values it shows now - only the blanks that changed are written). */
		function writeSites(state, nodes, vals, old, row) {
			var sites = state.form.sites;
			for (var i = 0; i < sites.length; i++) {
				var site = sites[i], b, same = !!old;
				for (b = 1; same && b < site.bits.length; b += 2) same = old[site.bits[b]] === vals[site.bits[b]];
				if (same) continue;
				if (site.b) { bindSite(state, row, i); continue; }
				// a row that changes keeps its blanks' nodes (found once; a row that never changes keeps none)
				var node = row ? (row.sn || (row.sn = []))[i] || (row.sn[i] = siteNode(nodes, site.path)) : siteNode(nodes, site.path), text = siteText(state, site, vals);
				if (site.name === null) { if (node.data !== text) node.data = text; }
				else if (node.getAttribute(site.name) !== text) {
					node.setAttribute(site.name, text);
					// a form field shows its property, not its attribute; what the user is typing wins
					if (old && site.name === 'value' && 'value' in node && node !== document.activeElement) node.value = text;
				}
			}
		}

		// ---- the plain words of a row with blanks (data-class-on="{id} == app.selected"): compiled once (binder.rowBinding),
		// ONE effect per word and list - not one per row. It follows what the condition reads beyond the row; a row
		// evaluates it when it is made or its blanks change. When it compares the key of the list with one value, a change
		// of that value visits the two rows it concerns (select one row of 1,000: two rows run), else every row.
		function bindSite(state, row, at) {
			var site = state.form.sites[at], b = site.b, el = siteNode(row.nodes, site.path), B = xon.binder;
			// (the compared value is known: the row compares its blank with it - the effect corrects the rows when it changes)
			if (site.sel && !state.dup) B.put(el, b, B.same(row.vals[site.sel.i], site.v) !== (b.path.op === '!='));
			else Rx.own(state.fx[at], function () { B.put(el, b, B.evalNode(b.path, { source: el, row: row }, true)); }, 0, 1);
		}
		function siteEffect(state, site, at) {
			var e = null, sel = site.sel = site.b.sel && state.compiled.slots[site.b.sel.i].key === state.key ? site.b.sel : null;
			return (e = Rx.effect(function () {
				var rows = state.rows, i, k;
				if (!e) return sel && (site.v = xon.binder.evalNode(sel.e, {}, true));
				if (!sel || state.dup) { for (i = 0; i < rows.length; i++) bindSite(state, rows[i], at); return; }
				k = [site.v, site.v = xon.binder.evalNode(sel.e, {}, true)];
				for (i = 0; i < 2; i++) {
					var row = state.byKey.get(k[i]) || state.byKey.get(typeof k[i] === 'string' ? +k[i] : String(k[i]));
					if (row && !row.off) bindSite(state, row, at);
				}
			}));
		}

		// ---- a row is its own effect: it reads only the fields it shows, and a change of one of them
		// writes that row's blanks - the list itself is not walked (update every 10th row = 100 rows run)
		var Rx = null;
		function Row(state, key, item, index) {
			this.state = state; this.key = key; this.item = item; this.i = index; this.keys = state.keys;
			this.deps = []; this.vals = null; this.nodes = null; this.sn = null; this.html = ''; this.at = -1; this.mark = 0; this.keep = 0; this.off = false;
		}
		/** the values of the row's blanks; read inside the row's own effect when the list is reactive */
		/** the values of the row's blanks; tracked: read as the row's own effect (what it reads becomes its dependencies) */
		Row.prototype.read = function (tracked) {
			var state = this.state, opts = state.opts, item = this.item;
			opts.index = this.i;
			if (!tracked) return slotValues(state.compiled, item, opts);
			if (state.nested) return slotValues(state.compiled, Rx.reactive(item), opts);
			var vals = slotValues(state.compiled, item, opts), slots = state.compiled.slots;
			for (var i = 0; i < slots.length; i++) if (!slots[i].literal) Rx.dep(item, slots[i].key);
			return vals;
		};
		/** the values, and the row subscribed to them: a watcher of its item (plain fields) or an effect (a nested path) */
		Row.prototype.track = function () {
			var state = this.state;
			if (!state.reactive) return this.read(false);
			if (state.nested) return Rx.own(this, this.read, true);
			var w = state.watch.get(this.item);
			state.watch.set(this.item, !w ? this : (w.length ? w.concat(this) : [w, this]));
			return this.read(false);
		};
		/** the same key, another object: the row follows the new one */
		Row.prototype.set = function (item, at) {
			unwatch(this);
			this.item = item; this.i = at;
			this.update(this.track());
		};
		/** a field it shows changed (the queue of the reactivity runs this) */
		Row.prototype.run = function () {
			var state = this.state;
			if (this.off) return;
			// the fields of one item are its dependencies for good: only a nested path is tracked again
			var vals = state.nested ? this.track() : this.read(false);
			this.update(vals);
		};
		Row.prototype.update = function (vals) {
			var state = this.state, old = this.vals, n;
			for (n = 0; n < vals.length && vals[n] === old[n]; n++);
			if (n === vals.length) return;
			this.vals = vals;
			if (state.form) return writeSites(state, this.nodes, vals, old, this);
			var html = fill(state.compiled, this.item, state.opts, vals);
			if (html === this.html) return;
			this.html = html;
			// a changed row of the markup form is PATCHED in place (the part "morph", loaded with the list: focus, typed
			// text and scroll stay); too different to patch, or without the part: the row is replaced where it stands
			var fresh = rowNodes(html), host = state.host, P = xon.parts.morph, same = !!P && fresh.length === this.nodes.length, focused = document.activeElement;
			for (n = 0; same && n < fresh.length; n++) same = P.patch(this.nodes[n], fresh[n], focused);
			if (same) return;
			var anchor = this.nodes[this.nodes.length - 1];
			anchor = anchor && anchor.parentNode === host ? anchor.nextSibling : null;
			for (n = 0; n < this.nodes.length; n++) if (this.nodes[n].parentNode === host) host.removeChild(this.nodes[n]);
			for (n = 0; n < fresh.length; n++) host.insertBefore(fresh[n], anchor);
			this.nodes = fresh;
			if (state.live) for (n = 0; n < fresh.length; n++) if (fresh[n].nodeType === 1) xon.binder.rows(fresh[n], state.markup, true);
		};
		// a stopped row lets go of its nodes at once; its item forgets it the next time it is watched (a clear of
		// 1,000 rows does not visit 1,000 items)
		Row.prototype.stop = function () { this.off = true; this.nodes = this.sn = null; if (this.deps.length) Rx.untrack(this); };
		function dropRow(row, host) {
			for (var r = 0; r < row.nodes.length; r++) if (row.nodes[r].parentNode === host) host.removeChild(row.nodes[r]);
			row.stop();
			unwatch(row);
		}
		function unwatch(row) {
			var watch = row.state.watch, w = watch.get(row.item);
			if (w === row) watch.delete(row.item);
			else if (w && w.length) { w = w.filter(function (x) { return x !== row; }); if (w.length) watch.set(row.item, w.length > 1 ? w : w[0]); else watch.delete(row.item); }
		}

		/**
		 * Render `list` through row markup into host - keyed. options.key names a field of
		 * the items (default: the position). On an update
		 *   - a row whose data did not change is not touched; a reactive list subscribes each row to the
		 *     fields it shows, so a change of one field writes one row and nothing else runs;
		 *   - a changed row is PATCHED in place (text / attributes), so focus, typed text and
		 *     scroll survive - also when only its {$index} changed;
		 *   - new rows are inserted, missing ones removed (one removal is one removeChild), and a reorder
		 *     MOVES the fewest nodes possible (swapping two rows moves two).
		 * The markup is compiled once per host and never read back from the rendered output.
		 * Slots: {$field}, {$nested.path}, {$index}; {{$field}} is passed through as {$field}
		 * (the row markup of a nested list).
		 */
		/**
		 * Parse the markup of many rows in ONE pass (one call of the one sink), cut apart at a marker comment;
		 * when the pieces do not come out one per row (a row with an unclosed tag), each row is parsed alone.
		 */
		function parseRows(htmls) {
			var all = rowNodes(htmls.join('<!--xon-row-->')), cut = [[]], at = 0;
			for (var n = 0; n < all.length; n++) {
				if (all[n].nodeType === 8 && all[n].data === 'xon-row') cut[++at] = [];
				else cut[at].push(all[n]);
			}
			return cut.length === htmls.length ? cut : htmls.map(rowNodes);
		}
		/** forget the list of host (its element is gone): its rows stop, its row table is no longer followed */
		function release(host) {
			var state = lists.get(host);
			if (!state) return;
			for (var i = 0; i < state.rows.length; i++) state.rows[i].stop();
			state.fx.forEach(function (e) { e.stop(); });
			Rx.follow(state.watch, false);
			lists.delete(host);
		}
		var epoch = 0, seq = [];
		function each(host, markup, list, options) {
			host = one(host);
			if (!host) return false;
			Rx = xon.reactivity;
			options = options || {};
			list = Array.isArray(list) ? list : [];
			var state = lists.get(host), raw = options.raw || null, i, n, row;
			if (!state || state.markup !== markup || String(state.raw) !== String(raw)) {
				if (state) release(host);
				var compiled = compile(markup, null);
				// live: rows carry XON that must work without an event (a binding, a custom tag ...): only then are new rows
				// queried; event-only words (data-on-click ...) are wired by their first event
				state = {
					host: host, markup: markup, raw: raw, compiled: compiled, rows: [], byKey: new Map(), watch: new Map(), keys: {}, opts: { decode: false, raw: raw, index: 0 },
					form: directForm(compiled, raw), reactive: false, key: options.key, fx: [],
					index: compiled.slots.some(function (s) { return s.key === 'index'; }),
					nested: compiled.slots.some(function (s) { return s.key.indexOf('.') > -1; })
				};
				state.live = state.form ? state.form.live : LIVE.test(markup);
				if (!state.form) xon.part('morph').then(undefined, function () { }); // (the markup form patches a changed row with it)
				if (state.form) state.form.sites.forEach(function (site, at) { if (site.b) state.fx[at] = siteEffect(state, site, at); });
				for (i = 0; i < compiled.slots.length; i++) state.keys[compiled.slots[i].key] = 1;
				markup.replace(/data-on-([\w:-]+)/g, function (m, type) { xon.binder.listenFor(type); });
				lists.set(host, state);
				host.textContent = '';
			}
			// a reactive list is read through its raw array: ONE dependency on its length (an index write counts as
			// a change of the list) instead of one per row; each row is subscribed to the fields it shows
			var src = Rx.toRaw(list), key = options.key, old = state.rows, keys = state.byKey, len = src.length, olen = old.length;
			if (src !== list) { n = list.length; if (!state.reactive) Rx.follow(state.watch, state.reactive = true); }
			var mark = ++epoch, rows = new Array(len), created = [], start = 0, oend = olen - 1, end = len - 1, reused = 0;
			var keyOf = function (item, at) {
				var k = key && item[key] !== undefined ? item[key] : at;
				if (typeof k !== 'number' && typeof k !== 'string') k = String(k);
				return key && item[key] === undefined ? '\u0000' + at : k;
			};
			// (a reactive list may hold the proxies of another store's items - t.open = t.items.filter(...): a row follows
			// the raw item, which is what a change reports; a plain list is read as given, inside its caller's effect)
			var itemAt = function (at) { var item = src !== list ? Rx.toRaw(src[at]) : src[at]; return item === null || typeof item !== 'object' ? { value: item, item: item } : item; };
			var reuse = function (row, item, at) {
				row.mark = mark;
				if (row.item !== item) row.set(item, at);
				// a plain list is read again (its items may have changed in place); a reactive one only for {index}
				else if (!state.reactive || (state.index && row.i !== at)) { row.i = at; row.update(row.read(false)); }
				rows[at] = row;
				reused++;
			};
			// the same rows at the start and at the end (an append, a removal, a swap leave most of them in place)
			var item, k, a, b, ia, ib;
			for (;;) {
				for (; start <= end && start <= oend; start++) {
					item = itemAt(start); k = keyOf(item, start);
					if (old[start].key !== k) break;
					reuse(old[start], item, start);
				}
				for (; end >= start && oend >= start; end--, oend--) {
					item = itemAt(end); k = keyOf(item, end);
					if (old[oend].key !== k) break;
					reuse(old[oend], item, end);
				}
				// the first and the last row of the middle traded places (a swap): two moves, no search
				if (start >= end || start >= oend) break;
				a = old[start]; b = old[oend]; ia = itemAt(start); ib = itemAt(end);
				if (a.key !== keyOf(ib, end) || b.key !== keyOf(ia, start) || !a.nodes.length || !b.nodes.length || a.nodes[0].parentNode !== host || b.nodes[0].parentNode !== host) break;
				var after = b.nodes[b.nodes.length - 1].nextSibling;
				for (n = 0; n < b.nodes.length; n++) host.insertBefore(b.nodes[n], a.nodes[0]);
				for (n = 0; n < a.nodes.length; n++) host.insertBefore(a.nodes[n], after);
				xon.binder.done(a.nodes); xon.binder.done(b.nodes);
				reuse(b, ia, start); reuse(a, ib, end);
				start++; end--; oend--;
			}
			// the middle: rows found by key, new rows made, the rest removed; the rows of the longest run that is
			// already in order stay, the others are moved (no move at all when the order did not change)
			var moved = false, last = -1;
			for (i = start; i <= oend; i++) old[i].at = i;
			seq.length = 0;
			for (i = start; i <= end; i++) {
				item = itemAt(i); k = keyOf(item, i);
				row = keys.get(k);
				if (row && row.mark === mark) { k = '\u0000' + i; row = null; state.dup = 1; } // duplicate key: by position
				if (row) {
					reuse(row, item, i);
					if (row.at < last) moved = true; else last = row.at;
					seq.push(row.at);
				} else {
					row = new Row(state, k, item, i);
					row.vals = row.track();
					row.mark = mark;
					rows[i] = row; created.push(row); keys.set(k, row);
					seq.push(-1);
				}
			}
			// rows that are gone (one removal = one removeChild); when none of the old rows stays, the host is emptied at once
			if (reused) for (i = start; i <= oend; i++) {
				row = old[i];
				if (row.mark === mark) continue;
				if (keys.get(row.key) === row) keys.delete(row.key);
				dropRow(row, host);
			} else if (olen) {
				// nothing stays: one new key table, and the host emptied at once
				for (i = 0; i < olen; i++) { old[i].stop(); if (len) unwatch(old[i]); }
				if (!len) state.watch.clear();
				state.byKey = keys = new Map();
				for (i = 0; i < created.length; i++) keys.set(created[i].key, created[i]);
				host.textContent = '';
			}
			// new rows: cloned from the prototype (direct form), or one parse for all of them (markup form)
			if (created.length) {
				if (state.form) {
					var proto = state.form.nodes || (state.form.nodes = directForm(state.compiled, raw).nodes);
					for (i = 0; i < created.length; i++) {
						row = created[i];
						var nodes = row.nodes = new Array(proto.length);
						for (n = 0; n < proto.length; n++) nodes[n] = proto[n].cloneNode(true);
						writeSites(state, nodes, row.vals, null, row);
					}
				} else {
					var made = parseRows(created.map(function (r) { return (r.html = fill(state.compiled, r.item, state.opts, r.vals)); }));
					for (i = 0; i < created.length; i++) created[i].nodes = made[i];
				}
			}
			// place the middle: new rows, and the moved ones - a run of neighbours at a time (one insert of a fragment)
			if (moved) longestRun(seq, rows, start, mark);
			var before = null, batch = null;
			for (i = end + 1; i < len && !before; i++) before = rows[i].nodes[0] || null;
			for (i = end; i >= start; i--) {
				row = rows[i];
				if (row.at < 0 || (moved && row.keep !== mark)) {
					if (!batch) batch = document.createDocumentFragment();
					for (n = row.nodes.length - 1; n >= 0; n--) batch.insertBefore(row.nodes[n], batch.firstChild);
					xon.binder.done(row.nodes); // put in (new or moved): the document observer does not scan it again
				} else {
					if (batch) { host.insertBefore(batch, before); batch = null; }
					if (row.nodes.length) before = row.nodes[0];
				}
				row.at = -1;
			}
			if (batch) host.insertBefore(batch, before);
			state.rows = rows;
			// an empty list keeps no prototype row (detached nodes): it is made again for the next row
			if (!len && state.form) state.form.nodes = null;
			// new rows may carry XON: wired here (one pass over the host for many rows)
			if (created.length && state.live) {
				var els = [];
				for (i = 0; i < created.length; i++) for (n = 0; n < created[i].nodes.length; n++) if (created[i].nodes[n].nodeType === 1) els.push(created[i].nodes[n]);
				if (els.length > 16) xon.binder.rows(host, markup, false);
				else for (n = 0; n < els.length; n++) xon.binder.rows(els[n], markup, true);
			}
			return true;
		}

		var T = {
			readJSON: readJSON,
			items: items,
			itemsOf: itemsOf,
			each: each,
			release: release,
			islandText: islandText,
			sanitize: S.esc,
			compile: compile,
			fill: fill,
			interpolate: interpolate
		};

		/* >>> XON-DASHBOARD-START */
		// ---- classic forms (&template, &pretemplate, &templatekeys) -----------

		function showAll(selectors) {
			if (!selectors) return;
			selectors.split(' ').forEach(function (selector) {
				if (!selector) return;
				var el = null;
				try { el = document.querySelector(selector); } catch (e) { }
				if (el) el.classList.remove('d-none');
			});
		}

		/**
		 * Classic list template. The element IS the row: it is replaced by one copy per
		 * item of the island named in data-source.
		 *   data-where / data-equal   keep only items whose item[where] == equal
		 *   data-show                 selectors to un-hide (d-none) when rows were rendered
		 *   data-info                 selectors to un-hide when there were none
		 *   data-raw="key key"        keys inserted as raw HTML (also island "raw": [...])
		 * Island: { "template": [keys], "items": [...] | "item": {...},
		 *           "selectors": [field names] - form fields filled from the first item
		 *           (values decoded once; names in "rawSelectors" are set as they come) }.
		 */
		function expand(el) {
			var source = el.getAttribute('data-source');
			var json = readJSON(source) || {};

			el.removeAttribute('data-xon');
			el.removeAttribute('data-source');

			var where = el.getAttribute('data-where'), equal = el.getAttribute('data-equal');
			var stackShow = el.getAttribute('data-show'), stackInfo = el.getAttribute('data-info');
			var rawKeys = (Array.isArray(json.raw) ? json.raw : []).concat((el.getAttribute('data-raw') || '').split(/\s+/).filter(Boolean));
			el.removeAttribute('data-raw');
			var rawSelectors = Array.isArray(json.rawSelectors) ? json.rawSelectors : [];

			if (json.items === undefined && json.item !== undefined) json.items = [json.item];
			var items = json.items;

			// Selector values arrive HTML-encoded once (server-side htmlspecialchars) and a
			// form value is plain text, so it is decoded (x &gt; 5, R&amp;D would otherwise
			// be saved back corrupted). A field the server emits raw is in "rawSelectors".
			if (items !== undefined && json.selectors && items && items[0]) {
				for (var s = 0; s < json.selectors.length; s++) {
					var name = json.selectors[s], value = items[0][name];
					if (value === undefined || value === null) value = '';
					var field = el.querySelector('[name="' + String(name).replace(/["\\]/g, '\\$&') + '"]');
					if (field) field.setAttribute('value', rawSelectors.indexOf(name) > -1 ? String(value) : S.decodeEntities(value));
				}
			}

			var out = [];
			if (items !== undefined && json.template && items) {
				var compiled = compile(el.outerHTML, json.template), options = { raw: rawKeys };
				for (var i = 0; i < items.length; i++) {
					var item = items[i] || {};
					/* eslint-disable-next-line eqeqeq */
					if (where === null || item[where] == equal) out.push(fill(compiled, item, options));
				}
			}

			if (out.length > 0) {
				sink(el, out.join(''), 'outer');
				showAll(stackShow);
			} else {
				showAll(stackInfo);
			}
			debug.log(fmt(125, 'Template loaded #{0}', source));
			return out.length;
		}

		/**
		 * Classic column template: the element is repeated once per key of the island's
		 * "template" list; {$key} becomes the column name and {$value} the token
		 * {$<column>} that the row template's own pass fills in.
		 */
		function expandKeys(el) {
			var json = readJSON(el.getAttribute('data-source')) || {};
			if (json.items === undefined && json.item !== undefined) json.items = [json.item];
			if (json.items === undefined) return 0;

			el.removeAttribute('data-stack');
			el.removeAttribute('data-source');
			var markup = el.outerHTML, out = [];
			if (json.template && json.items) {
				var keys = Object.keys(json.template).map(function (key) { return json.template[key]; });
				var forKey = compile(markup, ['key']);
				for (var i = 0; i < keys.length; i++) {
					var value = keys[i] === undefined ? '' : keys[i];
					var row = fill(forKey, { key: value });
					// {$value} becomes the token of that column; only a plain column name may form a token
					if (/^[A-Za-z0-9_-]+$/.test(String(value))) row = row.split('{$value}').join('{$' + value + '}');
					else row = interpolate(row, { value: '{$' + value + '}' }, ['value']);
					out.push(row);
				}
			}
			if (out.length > 0) sink(el, out.join(''), 'outer');
			return out.length;
		}

		// the older template API: renderTo / render / renderLarge with a markup cache
		var cache = new Map();
		/** Island normalized for the % forms: { items: [...], template: [keys] } (a bare array is the item list). */
		function data(ref) {
			var json = readJSON(ref);
			if (!json) return null;
			if (Array.isArray(json)) json = { items: json };
			if (Array.isArray(json.items) && !json.template && json.items.length) json.template = Object.keys(json.items[0] || {});
			return json;
		}

		function rows(markup, items, keys, options) {
			var compiled = compile(markup, keys), out = '';
			for (var i = 0; i < items.length; i++) out += fill(compiled, items[i], options);
			return out;
		}

		function formItem(form) {
			var item = {}, keys = [];
			new global.FormData(form).forEach(function (value, key) {
				if (!hasOwn.call(item, key)) keys.push(key);
				item[key] = value;
			});
			return { items: [item], template: keys };
		}

		// ---- % forms ----------------------------------------------------

		/**
		 * Render island `name` into target: one copy of the row markup per item.
		 * The markup is `html`, else what was cached for `name`, else the island's own.
		 * With `form`, the single item is that form's current values.
		 */
		function renderTo(name, target, form, priority, html) {
			target = one(target);
			var dataEl = document.getElementById(name);
			if (!dataEl || !target) { debug.warn(fmt(120, 'Template: data element or target not found for {0}', name)); return false; }
			var json = form ? formItem(form) : data(name);
			if (!json || !json.items || !json.items.length) { debug.warn(fmt(121, 'Template: no items for {0}', name)); return false; }
			var markup = html || cache.get(name) || dataEl.innerHTML;
			if (!cache.has(name)) cache.set(name, markup);
			return render(target, markup, json);
		}

		/** Render { items, template } through row markup into target (values are plain text: escaped, not decoded). */
		function render(target, markup, json) {
			target = one(target);
			if (!target || !json || !Array.isArray(json.items)) return false;
			sink(target, rows(markup, json.items, json.template || [], { decode: false, keepMissing: true, raw: json.raw }));
			return true;
		}

		/** Like renderTo for long lists: chunkSize rows per animation frame. */
		function renderLarge(name, target, chunkSize) {
			target = one(target);
			var json = data(name), dataEl = document.getElementById(name);
			var markup = cache.get(name) || (dataEl ? dataEl.innerHTML : '');
			if (!json || !json.items || !target || !markup) { debug.warn(fmt(122, 'Template: cannot render {0} - missing data, markup or target', name)); return false; }
			chunkSize = chunkSize || 100;
			var compiled = compile(markup, json.template), done = 0, options = { decode: false, keepMissing: true, raw: json.raw };
			target.textContent = '';
			var chunk = function () {
				var end = Math.min(done + chunkSize, json.items.length), out = '';
				for (; done < end; done++) out += fill(compiled, json.items[done], options);
				sink(target, out, 'append');
				if (done < json.items.length && target.isConnected) global.requestAnimationFrame(chunk);
			};
			chunk();
			return true;
		}

		function clearCache(name) {
			if (name === undefined || name === null) cache.clear(); else cache.delete(name);
		}

		extend(T, { renderTo: renderTo, render: render, renderLarge: renderLarge, clearCache: clearCache, cache: cache, data: data });
		T.expand = expand;
		T.LEGACY_RAW_KEYS = LEGACY_RAW_KEYS;
		T.expandKeys = expandKeys;
		/* <<< XON-DASHBOARD-END */
		return T;
	})();

	// -------------------------------------------------------------------------
	// 8. PARSER - THE tokenizer and grammar of data-xon. Pure functions: text in,
	//    plain description objects out (no DOM, no lookups) - unit-testable in node.
	//
	//    attribute := json-container | token { whitespace token }
	//    token     := [ trigger ] action [ target ] [ swap ] [ route ]
	//               | binding | classic
	//    trigger   := '@' event { '.' modifier [ '(' args ')' ] } [ '~>' selector ]
	//    action    := '$' name [ '(' args ')' ]              call a registered handler
	//               | '$' path ( '++' | '--' )               \
	//               | '$' path ( '=' | '+=' | '-=' | '*=' | '/=' ) arg    > write a store value
	//               | '#' [ method ':' ] file-or-url         include (GET) / request (get post put patch delete)
	//               | '%' [ '%' ] [ '!' ] name [ '(' arg ')' ]  template ('%%' = fill a form)
	//               | '&' event                              re-dispatch (needs a trigger)
	//    target    := '~>' selector | '~>' '$' handler
	//    swap      := '|' ( inner | replace | append | prepend | before | after )
	//    route     := '~/' [ path ]        ('~/' alone = the element's href / action)
	//    selector  := bare-css-without-whitespace | '(' anything ')'
	//    binding   := ':' ( text | html | show ) '(' expr ')' | ':' ( model | each ) '(' path ')'
	//               | ':' ( attr | class ) '(' name ',' expr ')'
	//    expr      := and { '||' and } ;  and := cmp { '&&' cmp }
	//                 cmp := unary [ ( '==' | '!=' | '>=' | '<=' | '>' | '<' ) unary ] ;  unary := '!' unary | '(' expr ')' | arg
	//    classic   := '&' name                                (&onclick, &template, &trigger ...)
	//    arg       := 'string' | "string" | number | true | false | null | undefined
	//               | '{' key ':' arg { ',' key ':' arg } '}' | '[' arg { ',' arg } ']'
	//               | '$' context-variable [ '.' path ] | store-path | '!' arg | bare-word
	//
	//    A token that does not fit raises ONE error (reported through xon.onError);
	//    the other tokens and elements are not affected.
	// -------------------------------------------------------------------------
	xon.parser = (function () {
		var SWAPS = { inner: 1, replace: 1, append: 1, prepend: 1, before: 1, after: 1, morph: 1 };
		var BINDINGS = { text: 1, html: 1, show: 1, model: 1, each: 1, attr: 2, 'class': 2 };
		var KEY = /^[A-Za-z_][\w.]*$/;
		var MAX_TOKEN = 2000;

		function ParseError(message, token) {
			this.name = 'XonParseError';
			this.message = message;
			this.token = token;
		}
		ParseError.prototype = Object.create(Error.prototype);

		/**
		 * Split a data-xon value into tokens: any whitespace separates, except inside
		 * quotes and (), [], {}. Whitespace around ~> , | and ~/ is allowed, and a bare
		 * selector may continue over spaces ("~>div.box ul li$pick()").
		 */
		function tokenize(str) {
			if (!str || typeof str !== 'string') return [];
			var chunks = [], cur = '', quote = '', depth = 0, i, c;
			for (i = 0; i < str.length; i++) {
				c = str.charAt(i);
				if (quote) {
					cur += c;
					if (c === '\\' && i + 1 < str.length) cur += str.charAt(++i);
					else if (c === quote) quote = '';
					continue;
				}
				if (c === '"' || c === "'") { quote = c; cur += c; continue; }
				if (c === '(' || c === '[' || c === '{') depth++;
				else if (c === ')' || c === ']' || c === '}') depth--;
				if (c === ' ' || c === '\t' || c === '\n' || c === '\r' || c === '\f') {
					// an unbalanced bracket must not swallow the next token: " @event" always starts one
					if (depth > 0 && /^\s*@[A-Za-z]/.test(str.slice(i, i + 12))) depth = 0;
					if (depth <= 0) {
						if (cur) { chunks.push(cur); cur = ''; }
						continue;
					}
				}
				cur += c;
			}
			if (cur) chunks.push(cur);

			var tokens = [];
			for (i = 0; i < chunks.length; i++) {
				var chunk = chunks[i], last = tokens.length - 1;
				if (last > -1 && /^(~>|~\/|\|)/.test(chunk)) tokens[last] += chunk;                       // "#file ~> target"
				else if (last > -1 && /(~>|\|)$/.test(tokens[last])) tokens[last] += chunk;               // "~> target"
				else if (last > -1 && chunk.charAt(0) === '$' && /^@[^$]*~>[^$]*$/.test(tokens[last])) tokens[last] += chunk;              // "@click~>.item $pick()": the action of an open delegate
				else if (last > -1 && !/^(?:[@$%&:#{]|~\/)/.test(chunk) && /~>[^$()|]*$/.test(tokens[last])) tokens[last] += ' ' + chunk; // selector continues
				else tokens.push(chunk);
			}
			return tokens;
		}

		/** Index of the bracket that closes the one at `open` (quotes and nesting respected), or -1. */
		function findClose(str, open) {
			var depth = 0, quote = '';
			for (var i = open; i < str.length; i++) {
				var c = str.charAt(i);
				if (quote) { if (c === '\\') i++; else if (c === quote) quote = ''; continue; }
				if (c === '"' || c === "'") quote = c;
				else if (c === '(' || c === '[' || c === '{') depth++;
				else if (c === ')' || c === ']' || c === '}') { if (--depth === 0) return i; }
			}
			return -1;
		}
		/** Split on commas that are not inside quotes or brackets: "a, 'b,c', {x: 1}" -> 3 parts. */
		function splitArgs(text) {
			var out = [], cur = '', depth = 0, quote = '';
			for (var i = 0; i < text.length; i++) {
				var c = text.charAt(i);
				if (quote) {
					cur += c;
					if (c === '\\' && i + 1 < text.length) cur += text.charAt(++i);
					else if (c === quote) quote = '';
					continue;
				}
				if (c === '"' || c === "'") quote = c;
				else if (c === '(' || c === '[' || c === '{') depth++;
				else if (c === ')' || c === ']' || c === '}') depth--;
				if (c === ',' && depth === 0) { out.push(cur.trim()); cur = ''; continue; }
				cur += c;
			}
			if (quote || depth !== 0) throw new ParseError(fmt(126, 'unbalanced quotes or brackets in "{0}"', text));
			if (cur.trim() !== '' || out.length) out.push(cur.trim());
			return out;
		}
		function unquote(s) { return s.slice(1, -1).replace(/\\([\s\S])/g, '$1'); }
		/** "a.b[2].c" -> ['a', 'b', '2', 'c'], or null when a segment is empty or reaches into a prototype. */
		function pathParts(path) {
			var parts = String(path).replace(/\[(\d+)\]/g, '.$1').split('.');
			for (var i = 0; i < parts.length; i++) if (!/^[\w$]+$/.test(parts[i]) || FORBIDDEN_SEGMENT.test(parts[i])) return null;
			return parts;
		}

		/**
		 * One argument -> a node the binder evaluates when the event fires:
		 *   { t: 'lit', v }                     literal
		 *   { t: 'ctx', name, path: [...] }     $this, $event.key, $data.id ... (or $store.path)
		 *   { t: 'path', parts: [...], raw }    a store path; a bare word that is no store is its own text
		 *   { t: 'obj', pairs: [[key, node]] }  { t: 'arr', items: [node] }   { t: 'not', node }
		 */
		function parseArg(src, strict) {
			src = String(src).trim();
			if (src === '') return { t: 'lit', v: undefined };
			var first = src.charAt(0), last = src.charAt(src.length - 1), parts;
			if (first === '"' || first === "'") {
				if (last !== first || src.length < 2 || findQuoteEnd(src) !== src.length - 1) throw new ParseError(fmt(127, 'unterminated string: {0}', src));
				return { t: 'lit', v: unquote(src) };
			}
			if (src === 'true') return { t: 'lit', v: true };
			if (src === 'false') return { t: 'lit', v: false };
			if (src === 'null') return { t: 'lit', v: null };
			if (src === 'undefined') return { t: 'lit', v: undefined };
			if (src === '++' || src === '--') return { t: 'lit', v: src };
			if (/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(src)) return { t: 'lit', v: Number(src) };
			if (first === '{') {
				if (findClose(src, 0) !== src.length - 1) throw new ParseError(fmt(128, 'unbalanced { } in {0}', src));
				var pairs = [];
				splitArgs(src.slice(1, -1)).forEach(function (pair) {
					if (pair === '') return;
					var colon = pair.charAt(0) === '"' || pair.charAt(0) === "'" ? pair.indexOf(':', findQuoteEnd(pair)) : pair.indexOf(':');
					if (colon < 1) throw new ParseError(fmt(129, 'expected key: value in {0}', src));
					var key = pair.slice(0, colon).trim();
					if (/^["']/.test(key)) key = unquote(key);
					if (FORBIDDEN_SEGMENT.test(key)) throw new ParseError(fmt(130, 'key not allowed: {0}', key));
					pairs.push([key, parseArg(pair.slice(colon + 1))]);
				});
				return { t: 'obj', pairs: pairs };
			}
			if (first === '[') {
				if (findClose(src, 0) !== src.length - 1) throw new ParseError(fmt(131, 'unbalanced [ ] in {0}', src));
				return { t: 'arr', items: splitArgs(src.slice(1, -1)).filter(function (x) { return x !== ''; }).map(parseArg) };
			}
			if (first === '!') return { t: 'not', node: parseArg(src.slice(1)) };
			if (src === 'this') return { t: 'ctx', name: 'this', path: [] };
			if (first === '$') {
				parts = pathParts(src.slice(1));
				if (parts) return { t: 'ctx', name: parts[0], path: parts.slice(1) };
				throw new ParseError(fmt(132, 'not a valid reference: {0}', src));
			}
			if (/^[A-Za-z_][\w$]*(\.[\w$]+|\[\d+\])*$/.test(src)) {
				parts = pathParts(src);
				if (!parts) throw new ParseError(fmt(133, 'not a valid path: {0}', src));
				return { t: 'path', parts: parts, raw: src };
			}
			if (strict) throw new ParseError(fmt(134, 'not a path or a literal: {0}', src));
			return { t: 'lit', v: src };
		}
		/** Split at the given operators where they stand outside quotes and brackets: [[parts], [operators]]. */
		function splitTop(src, ops) {
			var parts = [], found = [], cur = '', depth = 0, quote = '';
			for (var i = 0; i < src.length; i++) {
				var c = src.charAt(i), hit = null;
				if (quote) { cur += c; if (c === '\\' && i + 1 < src.length) cur += src.charAt(++i); else if (c === quote) quote = ''; continue; }
				if (c === '"' || c === "'") quote = c;
				else if (c === '(' || c === '[' || c === '{') depth++;
				else if (c === ')' || c === ']' || c === '}') depth--;
				if (depth === 0) for (var o = 0; o < ops.length; o++) if (src.substr(i, ops[o].length) === ops[o]) { hit = ops[o]; break; }
				if (hit) { parts.push(cur); found.push(hit); cur = ''; i += hit.length - 1; continue; }
				cur += c;
			}
			parts.push(cur);
			return [parts, found];
		}
		/**
		 * The condition form of bindings - parsed here, never evaluated as JavaScript:
		 *   expr := and { '||' and }      and := cmp { '&&' cmp }
		 *   cmp  := unary [ ( '==' | '!=' | '>=' | '<=' | '>' | '<' ) unary ]
		 *   unary := '!' unary | '(' expr ')' | path | literal
		 */
		function parseExpr(src) {
			src = String(src).trim();
			var split = splitTop(src, ['||']);
			if (split[0].length > 1) return { t: 'or', items: split[0].map(parseExpr) };
			split = splitTop(src, ['&&']);
			if (split[0].length > 1) return { t: 'and', items: split[0].map(parseExpr) };
			split = splitTop(src, ['==', '!=', '>=', '<=', '>', '<']);
			if (split[0].length === 2) return { t: 'cmp', op: split[1][0], l: parseExpr(split[0][0]), r: parseExpr(split[0][1]) };
			if (split[0].length > 2) throw new ParseError(fmt(135, 'one comparison per condition (use && / ||): {0}', src));
			if (src.charAt(0) === '!') return { t: 'not', node: parseExpr(src.slice(1)) };
			if (src.charAt(0) === '(' && findClose(src, 0) === src.length - 1) return parseExpr(src.slice(1, -1));
			if (src === '') throw new ParseError(fmt(136, 'a value is missing'));
			return parseArg(src, true);
		}
		function findQuoteEnd(s) {
			var q = s.charAt(0);
			for (var i = 1; i < s.length; i++) {
				if (s.charAt(i) === '\\') i++;
				else if (s.charAt(i) === q) return i;
			}
			return -1;
		}
		function parseArgs(text) { return splitArgs(text).map(parseArg); }

		/** selector := '(' anything ')' | bare. Returns [selectorText, nextIndex]. `stop` = extra characters that end a bare selector. */
		function readSelector(s, i, stop) {
			while (s.charAt(i) === ' ') i++;
			if (s.charAt(i) === '(') {
				var close = findClose(s, i);
				if (close === -1) throw new ParseError(fmt(137, 'unbalanced ( ) in selector'));
				return [s.slice(i + 1, close).trim(), close + 1];
			}
			var start = i, depth = 0, quote = '';
			for (; i < s.length; i++) {
				var c = s.charAt(i);
				if (quote) { if (c === quote) quote = ''; continue; }
				if (c === '"' || c === "'") { quote = c; continue; }
				if (c === '[' || c === '(') depth++;
				else if (c === ']' || c === ')') depth--;
				if (depth > 0) continue;
				if (stop.indexOf(c) > -1) break;
				if (c === '~' && s.charAt(i + 1) === '/') break;
			}
			return [s.slice(start, i).trim(), i];
		}

		function parseTrigger(s, node) {
			var m = /^@([A-Za-z][\w:-]*)/.exec(s);
			if (!m) throw new ParseError(fmt(138, 'expected an event name after @'));
			var trigger = { event: m[1], modifiers: [], delegate: null, args: [] }, i = m[0].length;
			if (s.charAt(i) === '(') {
				// @every(30s): the argument of the trigger itself
				var end = findClose(s, i);
				if (end === -1) throw new ParseError(fmt(234, 'unbalanced ( ) after @{0}', m[1]));
				trigger.args = splitArgs(s.slice(i + 1, end));
				i = end + 1;
			}
			while (s.charAt(i) === '.') {
				m = /^\.([A-Za-z0-9_-]+)/.exec(s.slice(i));
				if (!m) throw new ParseError(fmt(139, 'expected a modifier name after "."'));
				var modifier = { name: m[1].toLowerCase(), args: [] };
				i += m[0].length;
				if (s.charAt(i) === '(') {
					var close = findClose(s, i);
					if (close === -1) throw new ParseError(fmt(140, 'unbalanced ( ) after .{0}', modifier.name));
					modifier.args = splitArgs(s.slice(i + 1, close));
					i = close + 1;
				}
				trigger.modifiers.push(modifier);
			}
			if (s.substr(i, 2) === '~>') {
				// delegation: the handler runs for the descendant that matches the selector
				var sel = readSelector(s, i + 2, '$');
				if (!sel[0]) throw new ParseError(fmt(141, 'expected a selector after ~>'));
				trigger.delegate = sel[0];
				i = sel[1];
			}
			node.trigger = trigger;
			return i;
		}

		function parseAction(s, i, node) {
			var c = s.charAt(i), m, close;
			if (c === '$') {
				m = /^\$([A-Za-z_][\w$]*(?:\.[\w$]+|\[\d+\])*)/.exec(s.slice(i));
				if (!m) throw new ParseError(fmt(142, 'expected a handler or store path after $'));
				var parts = pathParts(m[1]);
				if (!parts) throw new ParseError(fmt(143, 'path not allowed: {0}', m[1]));
				var name = parts.join('.');
				i += m[0].length;
				var rest = s.slice(i);
				if (rest.charAt(0) === '(') {
					close = findClose(s, i);
					if (close === -1) throw new ParseError(fmt(144, 'unbalanced ( ) after ${0}', name));
					node.action = { kind: 'call', name: name, args: parseArgs(s.slice(i + 1, close)), called: true };
					return close + 1;
				}
				m = /^(\+\+|--)/.exec(rest);
				if (m) { node.action = { kind: 'assign', path: name, op: m[1], value: null }; return i + 2; }
				m = /^(\+=|-=|\*=|\/=|=)/.exec(rest);
				if (m) {
					// the value runs to the end of the token or to a target / route tail
					var end = valueEnd(s, i + m[1].length);
					node.action = { kind: 'assign', path: name, op: m[1], value: parseArg(s.slice(i + m[1].length, end)) };
					return end;
				}
				node.action = { kind: 'call', name: name, args: [], called: false };
				return i;
			}
			if (c === '#') {
				m = /^#(?:(get|post|put|patch|delete):)?([\w\/.\-]+(?:\?[\w\-.%=&+,;:@\/]*)?)/i.exec(s.slice(i));
				if (!m) throw new ParseError(fmt(145, 'expected a file name or method:url after #'));
				node.action = { kind: 'include', file: m[2], method: m[1] ? m[1].toUpperCase() : null };
				return i + m[0].length;
			}
			if (c === '%') {
				m = /^(%%?)(!?)([\w-]+)/.exec(s.slice(i));
				if (!m) throw new ParseError(fmt(146, 'expected a template name after %'));
				node.action = { kind: 'template', name: m[3], form: m[1] === '%%', priority: !!m[2], source: null };
				i += m[0].length;
				if (s.charAt(i) === '(') {
					close = findClose(s, i);
					if (close === -1) throw new ParseError(fmt(147, 'unbalanced ( ) after %{0}', m[3]));
					var src = s.slice(i + 1, close).trim();
					node.action.source = src === '' ? null : (src.charAt(0) === '#' ? { t: 'url', v: src.slice(1) } : parseArg(src));
					i = close + 1;
				}
				return i;
			}
			if (c === '&' && node.trigger) {
				m = /^&([A-Za-z][\w:-]*)/.exec(s.slice(i));
				if (!m) throw new ParseError(fmt(148, 'expected an event name after &'));
				node.action = { kind: 'dispatch', event: m[1] };
				return i + m[0].length;
			}
			if (c === '~' && s.charAt(i + 1) === '/') { node.action = { kind: 'route' }; return i; }
			throw new ParseError(node.trigger ? fmt(248, 'an event needs an action ($handler, #include, %template, &event or ~/route)') : fmt(152, 'unexpected "{0}"', s.slice(i, i + 12)));
		}
		/** End of an assignment value: the first ~> or ~/ outside quotes and brackets. */
		function valueEnd(s, i) {
			var depth = 0, quote = '';
			for (; i < s.length; i++) {
				var c = s.charAt(i);
				if (quote) { if (c === '\\') i++; else if (c === quote) quote = ''; continue; }
				if (c === '"' || c === "'") quote = c;
				else if (c === '(' || c === '[' || c === '{') depth++;
				else if (c === ')' || c === ']' || c === '}') depth--;
				else if (depth === 0 && c === '~' && (s.charAt(i + 1) === '>' || s.charAt(i + 1) === '/')) return i;
			}
			return i;
		}
		function parseTail(s, i, node) {
			var h = /^~>\s*\$([A-Za-z_][\w$]*(?:\.[\w$]+)*)/.exec(s.slice(i));
			if (h) {
				// "~>$handler": the result (or the JSON answer of a request) goes to a registered handler
				if (!pathParts(h[1])) throw new ParseError(fmt(149, 'path not allowed: {0}', h[1]));
				node.targetHandler = h[1];
				i += h[0].length;
			} else if (s.substr(i, 2) === '~>') {
				var sel = readSelector(s, i + 2, '|');
				if (!sel[0]) throw new ParseError(fmt(150, 'expected a selector after ~>'));
				node.target = sel[0];
				i = sel[1];
			}
			if (s.charAt(i) === '|') {
				var m = /^\|([a-z]+)/.exec(s.slice(i));
				if (!m || SWAPS[m[1]] !== 1) throw new ParseError(fmt(151, 'unknown swap "{0}" (inner, replace, append, prepend, before, after, morph)', s.slice(i)));
				node.swap = m[1];
				i += m[0].length;
			}
			if (s.substr(i, 2) === '~/') {
				var path = s.slice(i + 1);
				node.route = { path: path === '/' ? null : path };
				i = s.length;
			}
			if (i < s.length) throw new ParseError(fmt(152, 'unexpected "{0}"', s.slice(i, i + 16)));
		}

		/**
		 * One token -> its description:
		 *   { type: 'action', trigger: { event, modifiers: [{ name, args }], delegate } | null,
		 *     action: { kind: 'call' | 'assign' | 'include' | 'template' | 'dispatch' | 'route', ... },
		 *     target, swap, route: { path } | null, source }
		 *   { type: 'binding', kind, name, path: argNode, source }
		 *   { type: 'classic', directive, event, source }
		 * Throws XonParseError for a malformed token.
		 */
		function parse(token) {
			token = String(token);
			try {
				if (token.length > MAX_TOKEN) throw new ParseError(fmt(153, 'token longer than {0} characters', MAX_TOKEN));
				var c = token.charAt(0), m;
				if (c === '&') {
					m = /^&([A-Za-z]*)$/.exec(token);
					if (!m) throw new ParseError(fmt(154, 'not a classic directive'));
					return { type: 'classic', directive: m[1], event: m[1].indexOf('on') === 0 ? m[1].slice(2) : null, source: token };
				}
				if (c === ':') {
					m = /^:([a-z]+)\(([\s\S]*)\)$/.exec(token);
					if (!m && /^:[a-z]+\(/.test(token)) throw new ParseError(fmt(155, 'unbalanced ( ) in {0}', token));
					if (!m || !BINDINGS[m[1]]) throw new ParseError(fmt(156, 'unknown binding (use :text :html :show :model :each :attr :class with (path))'));
					var args = splitArgs(m[2]), eachKey = null;
					// :each(list, key) - the field that identifies a row
					if (m[1] === 'each' && args.length === 2 && KEY.test(args[1])) eachKey = args.pop();
					if (args.length !== BINDINGS[m[1]]) throw new ParseError(fmt(157, ':{0} takes {1} argument(s)', m[1], BINDINGS[m[1]]));
					var binding = { type: 'binding', kind: m[1], name: eachKey, path: null, source: token };
					if (BINDINGS[m[1]] === 2) {
						binding.name = /^["']/.test(args[0]) ? unquote(args[0]) : args[0];
						if (!/^[A-Za-z_:][\w:.-]*$/.test(binding.name)) throw new ParseError(fmt(158, 'not a valid name: {0}', binding.name));
					}
					var last = args[args.length - 1];
					binding.path = (m[1] === 'model' || m[1] === 'each') ? parseArg(last, true) : parseExpr(last);
					if ((m[1] === 'model' || m[1] === 'each') && binding.path.t !== 'path' && binding.path.t !== 'ctx') throw new ParseError(fmt(159, ':{0} needs a store path', m[1]));
					return binding;
				}
				var node = { type: 'action', trigger: null, action: null, target: null, targetHandler: null, swap: 'inner', route: null, source: token }, i = 0;
				if (c === '@') i = parseTrigger(token, node);
				else if (c !== '$' && c !== '#' && c !== '%' && !(c === '~' && token.charAt(1) === '/')) throw new ParseError(fmt(160, 'unknown token (expected @event, $handler, #include, %template, ~/route, :binding or &directive)'));
				i = parseAction(token, i, node);
				parseTail(token, i, node);
				if (node.action.kind === 'route' && !node.route) throw new ParseError(fmt(161, 'expected a path after ~/'));
				if (node.action.kind === 'dispatch' && node.route) throw new ParseError(fmt(162, 'a re-dispatch takes no route'));
				if (node.trigger && node.action.kind === 'include' && node.action.method && node.action.method !== 'GET') {
					node.trigger.modifiers.forEach(function (m) {
						if (m.name === 'window' || m.name === 'document' || m.name === 'outside') throw new ParseError(fmt(226, 'a write (#{0}:) can not listen on .{1} - it is sent only for a click or submit on this element itself', node.action.method.toLowerCase(), m.name));
					});
				}
				return node;
			} catch (error) {
				if (error instanceof ParseError) { error.token = token; throw error; }
				throw new ParseError(String(error && error.message || error), token);
			}
		}

		/** Whole attribute -> { nodes: [...], errors: [XonParseError] } (never throws). */
		function parseAttribute(value) {
			var out = { nodes: [], errors: [] };
			tokenize(String(value || '')).forEach(function (token) {
				try { out.nodes.push(parse(token)); } catch (error) { out.errors.push(error); }
			});
			return out;
		}

		return {
			tokenize: tokenize,
			parse: parse,
			parseAttribute: parseAttribute,
			parseArg: parseArg,
			parseArgs: parseArgs,
			parseExpr: parseExpr,
			splitArgs: splitArgs,
			pathParts: pathParts,
			ParseError: ParseError,
			SWAPS: Object.keys(SWAPS),
			BINDINGS: Object.keys(BINDINGS),
			/* >>> XON-DASHBOARD-START */
			// older names (the dashboard's modules)
			splitTokens: tokenize,
			parseToken: function (token) { try { return parse(token); } catch (error) { return { type: 'unknown', value: token, error: error.message }; } },
			renderElement: function (el, self) { return xon.binder.mount(el, self); },
			render: function () { return xon.binder.mount(null); }
			/* <<< XON-DASHBOARD-END */
		};
	})();

	// -------------------------------------------------------------------------
	// 9a. INCLUDE - load a component / file named in data-xon="#file".
	//
	//     Policy (SEC model, see docs/security.md):
	//       - the URL is resolved with new URL(x, location.origin), must be http(s),
	//         on this origin (or in xon.config.allowOrigins) and inside xon.path;
	//       - a component (no extension) is inserted as AUTHOR TEMPLATE: its data-xon
	//         is bound (bindings can only call registered handlers), but nothing in
	//         it runs on its own - <script>, on* handlers and script URLs are removed;
	//       - only an include the APPLICATION trusted (xon.include.trust('layers/'),
	//         never the markup) is inserted raw and has its <script>s executed;
	//       - a file with an extension is content: strictly sanitized, not bound;
	//       - requests go through xon.http.request (last wins per target, aria-busy,
	//         "xon:before-request"); after the swap "xon:after-swap" bubbles from the target.
	//
	//     Extension points:
	//       xon.path / xon.api          where includes come from
	//       xon.include.resolve(f, i)   file name -> URL
	//       xon.include.fetch(url, i)   URL -> Promise<html>   (e.g. a server-fragment loader)
	// -------------------------------------------------------------------------
	xon.include = (function () {
		var trusted = [];            // path prefixes the application trusts to execute script
		var markupOnly = [];         // path prefixes whose HTML is the application's own, but whose scripts do not run

		function prefixPath(prefix) {
			prefix = String(prefix);
			return prefix.charAt(0) === '/' ? prefix : xon.path + '/' + prefix;
		}
		function under(url, list) {
			var u = typeof url === 'string' ? S.resolveURL(url) : url;
			if (!u || u.origin !== global.location.origin) return false;
			for (var i = 0; i < list.length; i++) if (underPath(u.pathname, prefixPath(list[i]))) return true;
			return false;
		}
		var api = {
			/** File types an include may name. No extension = a component (<file>.html). */
			extensions: ['js', 'css', 'html', 'htm', 'php', 'txt'],
			trusted: trusted,
			/**
			 * Trust a location to run script: components under it are inserted as they
			 * are and their <script>s execute; "#file.js" and data-require may load from
			 * it. A path prefix - 'layers/' (below xon.path) or '/abs/path/'. Call it from
			 * application code; markup cannot grant trust.
			 */
			trust: function (prefix, options) {
				var list = options && options.scripts === false ? markupOnly : trusted;
				if (typeof prefix !== 'string' || !prefix || list.indexOf(prefix) > -1) return false;
				list.push(prefix);
				return true;
			},
			/** true when the URL (a string or URL object) is on this origin and under a trusted prefix (scripts run). */
			isTrusted: function (url) { return under(url, trusted); },
			/**
			 * true when HTML from this URL is the application's own (xon.include.trust(prefix) or
			 * xon.include.trust(prefix, { scripts: false })): accepted as live markup without a server header.
			 */
			isAccepted: function (url) { return under(url, trusted) || under(url, markupOnly); },

			/**
			 * File name -> URL. Default: xon.path + file (+ ".html" for a component). When
			 * xon.api is set, components come from there instead: a function (file, info)
			 * returning the URL, a string with a {file} placeholder, or a plain prefix.
			 */
			resolve: function (file, info) {
				if (info.component && xon.api) {
					if (typeof xon.api === 'function') return xon.api(file, info);
					return xon.api.indexOf('{file}') > -1 ? xon.api.replace('{file}', encodeURIComponent(file)) : xon.api + file;
				}
				return xon.path + (file.charAt(0) === '/' ? '' : '/') + file + (info.component ? '.html' : '');
			},
			/**
			 * (url, info) -> Promise of the request result { ok, status, text, aborted } (or of
			 * the text itself). Default: xon.http.request - one request per target, last
			 * wins. Replace it to load fragments another way (POST, cache, a fixture ...).
			 */
			fetch: function (url, info, options) {
				options = options || {};
				return H.request({ url: url, method: info.method, body: options.body, multipart: options.multipart === true, target: info.target, source: info.element, headers: info.request ? { 'X-Xon-Include': info.file, 'X-Xon-Fragment': '1' } : { 'X-Xon-Include': info.file } });
			},

			/**
			 * What to show in the target of a failed include: return text (or xon.html(...)), or
			 * null to leave the target as it is (default). info.status: HTTP status, 0 = no answer.
			 */
			errorContent: null,

			/**
			 * Load `file` into `target` (part "request": the first include loads it). Resolves with the info object
			 * { file, url, target, component, trusted, status }, or null when nothing was loaded. See parts/xon.request.js.
			 */
			load: function (file, target, options) { return xon.part('request').then(function (r) { return r.load(file, target, options); }); }
		};
		return api;
	})();

	/* >>> XON-DASHBOARD-START */
	// -------------------------------------------------------------------------
	// 9b. COMPONENTS - [data-component="name"] loads <xon.path>/js/xon.<name>.js
	//     once and calls xon.<name>.init(element) once per element.
	// -------------------------------------------------------------------------
	var C = xon.components = {
		/** Names are a whitelist pattern: the value goes into a script URL. */
		pattern: /^[A-Za-z0-9_-]+$/,
		/** Core member names a component may not take (filled in below). */
		reserved: null,
		/** Component name -> script URL (must stay on this origin, inside xon.path). */
		resolve: function (name) { return xon.path + '/js/xon.' + name + '.js'; },
		init: function (el) {
			var name = el.getAttribute('data-component');
			if (!name || !C.pattern.test(name)) return false;
			if (C.reserved && C.reserved.has(name)) { report('security', fmt(175, 'component name is reserved by the core: {0}', name), { element: el }); return false; }
			if (el.getAttribute('data-binded')) return false;
			var url = S.resolveURL(String(C.resolve(name) || ''), { base: xon.path });
			if (!url) { report('security', fmt(176, 'component refused (not on this origin / outside xon.path): {0}', name), { element: el }); return false; }
			el.setAttribute('data-binded', true);
			xon.loaded.component.add(name);
			L.requireScript(url.pathname + url.search, function () {
				var ns = hasOwn.call(xon, name) ? xon[name] : null;
				if (ns && typeof ns.init === 'function') ns.init(el);
				else report('run', fmt(177, 'component script did not define xon.{0}.init', name), { element: el });
			}).catch(function () {
				// the script did not load: let a later render try again
				el.removeAttribute('data-binded');
			});
			return true;
		}
	};
	/* <<< XON-DASHBOARD-END */

	// -------------------------------------------------------------------------
	// 10. BINDER - the one place that attaches behaviour to elements and takes
	//     it away again: events, store bindings, templates, includes, the
	//     classic & directives, and the lifecycle (mount / destroy / observer).
	// -------------------------------------------------------------------------
	xon.binder = (function () {
		var bound = new WeakMap();      // element -> Set(key): what is already attached
		var scopes = new WeakMap();     // element -> { cleanups, connected }: what to undo when it leaves
		var live = new Set();           // elements that own a scope
		var rowMarkup = new WeakMap();  // element -> the pristine row markup of its template
		var ids = new WeakMap();
		var nextId = 0;
		var attrCache = new Map();
		var looseBindings = [];         // selector bindings without an owner element
		var handled = new WeakSet();    // nodes XON wired itself when it inserted them (see done)
		var observer = null;
		var NONE = {};
		var stats = { listeners: 0, effects: 0, destroyed: 0 };
		var R = xon.reactivity;

		// ---- lifecycle ---------------------------------------------------------

		/** true the first time (el, key) is seen - every binding below goes through this. */
		function once(el, key) {
			var set = bound.get(el);
			if (!set) bound.set(el, set = new Set());
			if (set.has(key)) return false;
			set.add(key);
			return true;
		}
		function uid(el) {
			var id = ids.get(el);
			if (!id) ids.set(el, id = ++nextId);
			return id;
		}
		function scopeOf(el) {
			var scope = scopes.get(el);
			if (!scope) {
				scope = { cleanups: [], connected: !!el.isConnected };
				scopes.set(el, scope);
				live.add(el);
			}
			return scope;
		}
		/** Register something to undo when el is destroyed (leaves the document, or xon.destroy). */
		function onDestroy(el, fn) { scopeOf(el).cleanups.push(fn); }
		/** Undo everything XON attached to this one element: listeners, effects, timers, its pending request. */
		function destroyOne(el) {
			var scope = scopes.get(el);
			if (!scope) return false;
			scopes.delete(el);
			live.delete(el);
			bound.delete(el);
			entriesOf.delete(el);
			H.abort(el);
			for (var i = 0; i < scope.cleanups.length; i++) {
				try { scope.cleanups[i](); } catch (error) { report('run', error, { element: el }); }
			}
			stats.destroyed++;
			return true;
		}
		/** xon.destroy(el): tear down el and everything bound inside it. */
		function destroy(root) {
			if (!root) return 0;
			var count = 0;
			live.forEach(function (el) { if (el === root || root.contains(el)) { if (destroyOne(el)) count++; } });
			return count;
		}
		/** Tear down what has left the document (called by the observer; safe to call by hand). */
		function sweep() {
			live.forEach(function (el) {
				var scope = scopes.get(el);
				if (el.isConnected) scope.connected = true;
				else if (scope.connected) destroyOne(el);
			});
			/* >>> XON-DASHBOARD-START */
			for (var i = looseBindings.length - 1; i >= 0; i--) {
				var b = looseBindings[i], gone = false;
				if (b.seen) { try { gone = !document.querySelector(b.target); } catch (e) { gone = true; } }
				if (gone) b.dispose();
			}
			/* <<< XON-DASHBOARD-END */
		}
		/** A listener that is removed again when its element is destroyed. */
		function listen(el, type, handler, options, target) {
			target = target || el;
			target.addEventListener(type, handler, options || false);
			stats.listeners++;
			onDestroy(el, function () { target.removeEventListener(type, handler, options || false); });
		}
		/** A listener of the classic forms: lives as long as its element (nothing global to undo). */
		function listenClassic(el, type, handler) {
			el.addEventListener(type, handler, false);
			stats.listeners++;
		}
		function query(selector) {
			try { return document.querySelector(selector); } catch (e) { debug.warn(fmt(178, 'Bad selector: {0}', selector)); return null; }
		}
		function inTemplateRow(el) {
			return !!(el.parentNode && el.parentNode.closest && el.parentNode.closest('[data-xon="&template"],[data-xon="&pretemplate"],[data-xon="&templatekeys"]'));
		}

		/**
		 * "~>" targets. A CSS selector is looked up in the document; these forms are
		 * relative to the element: this | closest <sel> | find <sel> | next | prev | parent.
		 */
		function resolveTargets(el, spec, actual) {
			spec = String(spec).trim();
			var me = actual || el, m;
			try {
				if (spec === 'this') return [me];
				if (spec === 'parent') return me.parentElement ? [me.parentElement] : [];
				if (spec === 'next') return me.nextElementSibling ? [me.nextElementSibling] : [];
				if (spec === 'prev' || spec === 'previous') return me.previousElementSibling ? [me.previousElementSibling] : [];
				m = /^(closest|find)\s+([\s\S]+)$/.exec(spec);
				if (m && m[1] === 'closest') { var c = me.closest(m[2]); return c ? [c] : []; }
				if (m) return slice.call(el.querySelectorAll(m[2]));
				return slice.call(document.querySelectorAll(spec));
			} catch (e) {
				throw new Error(fmt(179, 'not a valid selector: {0}', spec));
			}
		}

		// ---- values ------------------------------------------------------------
		// A token can CALL only what xon.registry resolves, WRITE only to a store, and
		// PASS only literals, store values and the event context. Nothing is evaluated
		// as code and nothing is read from window.

		var ARRAY_METHODS = { push: 1, pop: 1, shift: 1, unshift: 1, splice: 1, reverse: 1 };
		/** context variables whose properties an argument may read ($this.value, $event.key, $data.id ...) */
		var WALKABLE = { 'this': 1, el: 1, element: 1, source: 1, target: 1, event: 1, data: 1, parent: 1 };
		/** properties that lead from an element or event to the document / window: never walked */
		var NO_WALK = /^(ownerDocument|defaultView|view|document|window|parentWindow|contentWindow|contentDocument|top|self|frames|globalThis|opener|baseURI|getRootNode)$/;

		function contextValue(name, c) {
			var me = c.target || c.source;
			switch (name) {
				case 'this': case 'el': case 'element': return me;
				case 'source': return c.source;
				case 'target': return me;
				case 'event': return c.event || null;
				case 'data': return me && me.dataset ? Object.assign({}, me.dataset) : {};
				case 'value':
					if (!me) return undefined;
					if (me.type === 'checkbox') return me.checked;
					if (me.tagName === 'SELECT' && me.multiple) return slice.call(me.selectedOptions).map(function (o) { return o.value; });
					return ('value' in me && me.value !== undefined) ? me.value : me.textContent;
				case 'index': return me && me.parentElement ? slice.call(me.parentElement.children).indexOf(me) : -1;
				case 'parent': return me ? me.parentElement : null;
				case 'children': return me ? slice.call(me.children) : [];
				case 'toggle': return function (className) { return xon.dom.toggleClass(className, me); };
				case 'show': return function () { return xon.dom.removeClass('hidden', me); };
				case 'hide': return function () { return xon.dom.addClass('hidden', me); };
				case 'remove': return function () { if (me) me.remove(); };
			}
			return NONE;
		}
		/**
		 * Read a property path - data only: at most 6 steps, never a function, and never
		 * through or to the document / window (no ownerDocument, defaultView, view ...).
		 */
		function walk(value, parts) {
			if (parts.length > 6) return undefined;
			for (var i = 0; i < parts.length; i++) {
				if (value === undefined || value === null || FORBIDDEN_SEGMENT.test(parts[i]) || NO_WALK.test(parts[i])) return undefined;
				value = value[parts[i]];
				if (value === global || value === document || (value && value.nodeType === 9)) return undefined;
			}
			return typeof value === 'function' ? undefined : value;
		}
		function same(l, r) {
			if (l === r) return true;
			if (l === undefined || l === null || r === undefined || r === null) return (l === undefined || l === null) && (r === undefined || r === null);
			return typeof l !== 'object' && typeof r !== 'object' && String(l) === String(r);
		}
		/** a store value by path, or the computed registered under exactly that name */
		function readPath(parts, strict, raw) {
			var computed = parts.length > 1 ? R.getComputed(parts.join('.')) : null;
			if (computed) return computed.value;
			var store = R.store(parts[0]);
			if (store) return parts.length > 1 ? walk(store, parts.slice(1)) : store;
			return strict ? undefined : raw;
		}
		/** Evaluate an argument / condition node of the parser. strict: an unknown store is undefined, not its own text. */
		function evaluate(node, c, strict) {
			var i;
			switch (node.t) {
				case 'lit': return node.v;
				case 'not': return !evaluate(node.node, c, true);
				case 'and': for (i = 0; i < node.items.length; i++) if (!evaluate(node.items[i], c, true)) return false; return true;
				case 'or': for (i = 0; i < node.items.length; i++) if (evaluate(node.items[i], c, true)) return true; return false;
				case 'cmp':
					var l = evaluate(node.l, c, true), r = evaluate(node.r, c, true);
					switch (node.op) {
						case '==': return same(l, r);
						case '!=': return !same(l, r);
						case '>': return Number(l) > Number(r);
						case '<': return Number(l) < Number(r);
						case '>=': return Number(l) >= Number(r);
						default: return Number(l) <= Number(r);
					}
				case 'arr': return node.items.map(function (item) { return evaluate(item, c, strict); });
				case 'obj':
					var obj = {};
					node.pairs.forEach(function (pair) { obj[pair[0]] = evaluate(pair[1], c, strict); });
					return obj;
				case 'ctx':
					var v = contextValue(node.name, c || {});
					if (v === NONE) return readPath([node.name].concat(node.path), true);
					if (!node.path.length) return v;
					return WALKABLE[node.name] === 1 ? walk(v, node.path) : undefined;
				case 'path': return readPath(node.parts, strict, node.raw);
				case 'slot': return c.row.vals[node.i];
			}
			return undefined;
		}
		/** "cart.items.0.qty" -> { store, name, path } when "cart" is a store */
		function storeTarget(name) {
			var dot = name.indexOf('.');
			if (dot < 1) return null;
			var store = R.store(name.slice(0, dot));
			if (!store || !U.isSafePath(name)) return null;
			return { name: name.slice(0, dot), store: store, path: name.slice(dot + 1) };
		}
		/** the store path an argument node names (for :model and assignments), or null */
		function nodePath(node) {
			if (node.t === 'path') return node.parts.join('.');
			if (node.t === 'ctx' && contextValue(node.name, {}) === NONE) return [node.name].concat(node.path).join('.');
			return null;
		}

		// ---- actions -----------------------------------------------------------

		/**
		 * "$name(args)". ONE rule, so a store and a handler namespace can share a name:
		 *   1. a registered handler of exactly that name is called - always first;
		 *   2. else, when the first segment is a store: an array method on a store array
		 *      (push pop shift unshift splice reverse), or - the older forms - "$s.key(value)"
		 *      assigns and "$s.key()" reads a key that EXISTS in the store;
		 *   3. else an error. Nothing is written when the name is neither.
		 * Writing a new key is spelled "$s.key=value".
		 */
		function callAction(a, c, node, el) {
			var args = a.args.map(function (arg) { return evaluate(arg, c); });
			var found = xon.registry.resolve(a.name);
			if (found) {
				// nobody clicked (@load, @init, @visible, a token without an event, a re-dispatch of those):
				// only handlers the application registered as { auto: true } run
				if (!deliberate(c.event, el) && !found.auto) { report('security', fmt(219, 'handler "{0}" may not run by itself - only on a click, key press, input or submit ON its element (offer it with xon.use.auto({0}) if it may also run on its own)', a.name), { token: node.source, element: el }); return NONE; }
				return found.fn.apply(found.owner, args);
			}
			var st = storeTarget(a.name);
			if (st) {
				var cut = st.path.lastIndexOf('.'), method = st.path.slice(cut + 1);
				var list = ARRAY_METHODS[method] === 1 ? (cut === -1 ? st.store : U.get(st.store, st.path.slice(0, cut))) : null;
				if (Array.isArray(list)) return Array.prototype[method].apply(list, args);
				var current = U.get(st.store, st.path);
				if (current !== undefined && typeof current !== 'function') {
					if (a.called && args.length === 1) { U.set(st.store, st.path, args[0]); return args[0]; }
					if (args.length === 0) return current;
				}
				report('run', fmt(180, '"{0}" is neither a registered handler nor an existing value of the store "{1}" (write a new value with ${2}=value)', a.name, st.name, a.name), { token: node.source, element: el });
				return NONE;
			}
			report('run', fmt(181, 'unknown handler "{0}" is not available to the page. Add  xon.use({0})  in your script.', a.name), { token: node.source, element: el });
			return NONE;
		}
		function assignAction(a, c, node, el) {
			var st = storeTarget(a.path);
			if (!st) { report('run', fmt(182, 'no store named "{0}" (create it with xon.store) - cannot write {1}', a.path.split('.')[0], a.path), { token: node.source, element: el }); return NONE; }
			var current = U.get(st.store, st.path), value;
			if (a.op === '++' || a.op === '--') value = (Number(current) || 0) + (a.op === '++' ? 1 : -1);
			else {
				value = evaluate(a.value, c);
				if (a.op === '+=') value = (typeof current === 'string' || typeof value === 'string') ? String(current === undefined || current === null ? '' : current) + value : (Number(current) || 0) + Number(value);
				else if (a.op === '-=') value = (Number(current) || 0) - Number(value);
				else if (a.op === '*=') value = (Number(current) || 0) * Number(value);
				else if (a.op === '/=') value = (Number(current) || 0) / Number(value);
			}
			U.set(st.store, st.path, value);
			return value;
		}
		function pushRoute(el, node, restore) {
			var path = node.route.path;
			if (path === null) path = el.getAttribute('href') || el.getAttribute('action') || '';
			if (!path || path.charAt(0) === '#') return;
			xon.router.push(path, { element: el, restore: restore || null });
		}
		/**
		 * "#file" / "#method:url". A request takes its body from a form: the element itself,
		 * the form that was submitted, or (for a non-GET method) the form the element is in.
		 * The form is validated first (checkValidity; "novalidate" skips it), its submit
		 * buttons are disabled while the request is pending.
		 */
		/** the address a write goes to, under xon.path (what xon.http.allowWrites is asked about) */
		function writePath(file) {
			var name = file.split('?')[0];
			return (name.charAt(0) === '/' && xon.path && name.indexOf(xon.path + '/') === 0 ? '' : xon.path) + (name.charAt(0) === '/' ? '' : '/') + file;
		}
		function includeAction(el, node, c) {
			var a = node.action, target = null, me = c.target || el;
			if (node.target) {
				target = resolveTargets(el, node.target, c.target)[0] || null;
				if (!target) { report('run', fmt(183, 'include target not found: {0}', node.target), { token: node.source, element: el }); return undefined; }
			}
			var options = { element: el, swap: node.swap, handler: node.targetHandler || null, self: !deliberate(c.event, el) }, file = a.file, unlock = null;
			if (a.method && a.method !== 'GET') {
				// A write needs a person: a real submit of THIS form, or a real click on THIS button / link - the event
				// started on it (not a click elsewhere on the page, not a <label for> click) - and an address the page
				// allowed (xon.http.allowWrites). Nothing is sent otherwise.
				var e = c.event, tag = me.tagName;
				var gesture = person(e) && !!e.target && within(me, e.target) && pressedOn(me) &&
					((e.type === 'submit' && e.target.tagName === 'FORM') || (e.type === 'click' && (tag === 'BUTTON' || tag === 'A' || me.type === 'submit')));
				if (!gesture) { /* >>> XON-BOOT-START */if (replaying && replaying.late) replaying.rec.no = 1; /* <<< XON-BOOT-END */report('security', fmt(220, '{0} request refused: a write needs a real click on a button / link or a form submit - "{1}"', a.method, a.file), { token: node.source, element: el }); return undefined; }
				if (!H.writeAllowed(writePath(a.file))) {report('security', fmt(221, '{0} request refused: "{1}" is not an address the page allowed for writes (xon.http.allowWrites)', a.method, a.file), { token: node.source, element: el }); return undefined; }
			}
			if (a.method) {
				var form = me.tagName === 'FORM' ? me : ((c.event && c.event.type === 'submit' && c.event.target && c.event.target.tagName === 'FORM') ? c.event.target : (a.method !== 'GET' ? me.closest('form') : null));
				options.method = a.method;
				if (form) {
					if (!form.noValidate && typeof form.checkValidity === 'function' && !form.checkValidity()) {
						if (form.reportValidity) form.reportValidity();
						return undefined;
					}
					var data = H.formData(form, c.event && c.event.submitter);
					if (a.method === 'GET') { var q = H.query(data); if (q) file += (file.indexOf('?') > -1 ? '&' : '?') + q; }
					else { options.body = data; options.multipart = H.multipart(form); }
					// one request per form at a time: a second submit while the first is out is ignored
					if (H.pending(form)) return undefined;
					unlock = H.lock(form);
					options.element = form;
				}
			}
			return xon.include.load(file, target, options).then(function (info) {
				if (unlock) unlock();
				if (info && node.route) pushRoute(el, node, a.method ? null : { include: a.file, target: node.target, swap: node.swap });
			}, function (error) { if (unlock) unlock(); throw error; });
		}
		/** The pristine markup of an element, captured the first time it is asked for (never the rendered output). */
		function ownMarkup(el) {
			var markup = rowMarkup.get(el);
			if (markup === undefined) { markup = el.innerHTML; rowMarkup.set(el, markup); }
			return markup;
		}
		function dispatchAction(el, node, c) {
			var targets = node.target ? resolveTargets(el, node.target, c.target) : [el], name = node.action.event;
			// an event XON fires is not a person's gesture: writes are refused while it runs, and
			// when no real event started it, only { auto: true } handlers answer
			var self = !deliberate(c.event, el);
			chain.redispatch++;
			if (self) chain.pseudo++;
			try {
				targets.forEach(function (target) {
					if (name === 'submit' && target.tagName === 'FORM' && typeof target.requestSubmit === 'function') target.requestSubmit();
					else if (name === 'click' && typeof target.click === 'function') target.click();
					else if (name === 'focus' && typeof target.focus === 'function') target.focus();
					else target.dispatchEvent(new global.CustomEvent(name, { bubbles: true, cancelable: true }));
				});
			} finally {
				chain.redispatch--;
				if (self) chain.pseudo--;
			}
		}
		/** Write a handler result to its ~> target (text by default; "~>$handler" passes it on) and push the route. */
		function deliver(el, node, c, value) {
			if (value === NONE) return;
			if (node.targetHandler) {
				var next = xon.registry.resolve(node.targetHandler);
				if (next && !deliberate(c.event, el) && !next.auto) report('security', fmt(222, 'handler "{0}" may not run by itself - only on a click, key press, input or submit ON its element (offer it with xon.use.auto({0}) if it may also run on its own)', node.targetHandler), { token: node.source, element: el });
				else if (next) next.fn.apply(next.owner, [value, c.target || el]);
				else report('run', fmt(190, 'unknown handler "{0}" is not available to the page. Add  xon.use({0})  in your script.', node.targetHandler), { token: node.source, element: el });
			} else if (node.target && value !== undefined && value !== null) {
				var targets = resolveTargets(el, node.target, c.target);
				if (!targets.length) report('run', fmt(191, 'target not found: {0}', node.target), { token: node.source, element: el });
				for (var i = 0; i < targets.length; i++) xon.dom.setContent(targets[i], value, node.swap);
			}
			if (node.route) pushRoute(el, node);
		}
		/** Run one parsed action. Errors - also of async handlers - are reported, never swallowed. */
		function run(el, node, c) {
			var fail = function (error) { report('run', error, { token: node.source, element: el }); };
			try {
				var a = node.action, result;
				if (a.kind === 'call') result = callAction(a, c, node, el);
				else if (a.kind === 'assign') result = assignAction(a, c, node, el);
				else if (a.kind === 'include') result = includeAction(el, node, c);
				else if (a.kind === 'template') result = xon.part('templates').then(function (part) { return part.run(el, node, c); });
				else if (a.kind === 'dispatch') result = dispatchAction(el, node, c);
				if (a.kind === 'include' || a.kind === 'template' || a.kind === 'dispatch') {
					if (result && typeof result.then === 'function') return result.then(undefined, fail);
					return undefined;
				}
				if (result && typeof result.then === 'function') {
					// async handler: awaited, with the same busy state as a request
					el.setAttribute('aria-busy', 'true');
					return result.then(function (value) {
						el.removeAttribute('aria-busy');
						deliver(el, node, c, value);
					}, function (error) { el.removeAttribute('aria-busy'); fail(error); });
				}
				deliver(el, node, c, result);
			} catch (error) { fail(error); }
			return undefined;
		}

		// ---- events (@ trigger) ------------------------------------------------
		// ONE listener per event type on the document serves every element: binding an
		// element is a WeakMap entry, not addEventListener, and a removed element needs no
		// teardown. Events that do not bubble are caught in the capture phase.

		var FLAGS = { prevent: 1, stop: 1, once: 1, self: 1, passive: 1, capture: 1, outside: 1, window: 1, document: 1 };
		var KEYS = { enter: 'Enter', esc: 'Escape', escape: 'Escape', space: ' ', tab: 'Tab', up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', 'delete': 'Delete', backspace: 'Backspace' };
		var SYSTEM = { ctrl: 'ctrlKey', alt: 'altKey', shift: 'shiftKey', meta: 'metaKey' };
		var NO_BUBBLE = { focus: 1, blur: 1, mouseenter: 1, mouseleave: 1, load: 1, error: 1, scroll: 1, toggle: 1, pointerenter: 1, pointerleave: 1, invalid: 1 };
		var entriesOf = new WeakMap(); // element -> { type: [entry] }
		var listening = {};            // event types the document listens for
		var STOP = {};
		// START-UP DOES NOT SCAN. The document listens for the common events from the first
		// moment; an element that only reacts to one of the LAZY events is parsed when such an
		// event first reaches it (dispatch -> wake). Everything that must act without an event
		// (bindings, @load, includes, level-1 data attributes) is found by ONE selector query that
		// skips those event-only elements, run after start-up in time slices (see queue below).
		var COMMON = ['click', 'submit', 'input', 'change', 'keydown', 'keyup', 'focusin', 'focusout', 'mouseover', 'touchstart'];
		var LAZY = { click: 1, submit: 1, input: 1, change: 1, keydown: 1, keyup: 1 };
		var PASSIVE = { touchstart: 1, touchmove: 1, wheel: 1 };
		var EAGER = '[data-xon]';
		if (HAS_DOM) {
			try {
				var refined = '[data-xon]:not(:is([data-xon^="@click"],[data-xon^="@submit"],[data-xon^="@input"],[data-xon^="@change"],[data-xon^="@key"]):not([data-xon*=" "]):not([data-xon*=".window"]):not([data-xon*=".document"]):not([data-xon*=".outside"]):not([data-xon*=".capture"]):not([data-xon*=".passive"]))';
				document.querySelector(refined);
				EAGER = refined;
			} catch (e) { /* no :is(): every data-xon element is bound in the slices */ }
		}
		/** the plain-word attributes (level 1) plug in here: { selector, extra(root), bind(el), event(e, el), off(el) } */
		var level1 = { selector: '', extra: null, bind: null, event: null, off: function (el) {
			// are the plain words of el switched off? The nearest data-xon-words="on|off" (or the tag of a component: its
			// markup is XON's) decides; else xon.config({ words }): true (the default) on, 'scoped' / false off.
			// words: false also ignores data-xon-words="on" (docs/guide.md "Using XON with other libraries")
			var s = el.closest('[data-xon-words],:not(:defined)'), w = config.words, v = s && s.getAttribute('data-xon-words');
			return s ? v === 'off' || (v !== null && w === false) : w === false || w === 'scoped';
		} };

		function dispatch(e) {
			var type = e.type, node = e.target, direct = NO_BUBBLE[type] === 1;
			var lazy = LAZY[type] === 1, word = WORD_OF[type] || (WORD_OF[type] = 'data-on-' + type);
			while (node && node !== document) {
				var stopped = false;
				if (node.nodeType === 1) {
					// nothing was bound at start-up: an element is wired the first time an event reaches it
					if (lazy && node.hasAttribute('data-xon')) wake(node);
					if (level1.event !== null) level1.event(e, node);
					var map = entriesOf.get(node), list = map ? map[type] : null;
					if (list) {
						list = list.slice();
						for (var i = 0; i < list.length; i++) {
							if (direct && !list[i].delegate && node !== e.target) continue;
							if (list[i].handle(e) === STOP) stopped = true;
						}
					}
					// data-on-<event>="name" without modifiers is never bound: it is called from here (see plain)
					var name = OWN_TRIGGER[type] === 1 ? null : node.getAttribute(word);
					if (name !== null && (!direct || node === e.target) && plain(node, name) && !level1.off(node)) callPlain(e, node, name);
					// (a handler that called e.stopPropagation() ends the walk: an outer data-on-* does not run)
					if (stopped || e.cancelBubble) return;
				}
				node = node.parentNode;
			}
		}
		var WORD_OF = {}, warm = null;
		/** the triggers of XON itself (@load runs when bound, @every on a timer ...): never a plain call */
		var OWN_TRIGGER = { init: 1, load: 1, destroy: 1, every: 1, visible: 1 };
		/** data-on-<event>="name" with none of the words that change it (data-wait, data-once, data-key, data-confirm) */
		function plain(el, name) {
			return NAME_ONLY.test(name) && !el.hasAttribute('data-wait') && !el.hasAttribute('data-once') && !el.hasAttribute('data-key') && !el.hasAttribute('data-confirm');
		}
		var NAME_ONLY = /^[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*$/;
		/**
		 * data-on-click="hit" is "@click$hit($event, $this)", run at once: the registered handler (only what xon.use
		 * offered; on an event nobody made, only an { auto: true } one), else the token itself (a store method, the
		 * "unknown handler" report). Nothing is stored per element, so 10,000 such elements cost nothing at start-up.
		 */
		function callPlain(e, el, name) {
			var found = xon.registry.resolve(name), c = { source: el, target: null, event: e };
			if (el === warm) return deliberate(e, el); // (the warm-up of start: nothing is called)
			if (!found) return run(el, parsed('@' + e.type + '$' + name + '($event, $this)').nodes[0], c);
			if (!deliberate(e, el) && !found.auto) return run(el, { action: { kind: 'call', name: name, args: [] }, source: 'data-on-' + e.type + '="' + name + '"' }, c);
			try {
				var result = found.fn.call(found.owner, e, el);
				if (result && typeof result.then === 'function') {
					// async handler: awaited, with the same busy state as a request
					el.setAttribute('aria-busy', 'true');
					result.then(function () { el.removeAttribute('aria-busy'); }, function (error) { el.removeAttribute('aria-busy'); report('run', error, { token: 'data-on-' + e.type + '="' + name + '"', element: el }); });
				}
			} catch (error) { report('run', error, { token: 'data-on-' + e.type + '="' + name + '"', element: el }); }
		}
		/* >>> XON-BOOT-START */
		if (boot) boot.dispatch = dispatch;
		/* <<< XON-BOOT-END */
		function delegate(el, type, entry) {
			var map = entriesOf.get(el);
			if (!map) entriesOf.set(el, map = {});
			(map[type] || (map[type] = [])).push(entry);
			listenFor(type);
		}
		function listenFor(type) {
			if (listening[type] || !HAS_DOM) return;
			listening[type] = true;
			document.addEventListener(type, dispatch, PASSIVE[type] === 1 ? { passive: true, capture: NO_BUBBLE[type] === 1 } : NO_BUBBLE[type] === 1);
			stats.listeners++;
		}
		function wake(el) {
			var raw = el.getAttribute('data-xon');
			if (raw && raw.charAt(0) !== '&') guarded(parse, el);
		}

		function bindEvent(el, node) {
			var t = node.trigger, flags = {}, keys = [], system = [], delay = 0, limit = 0;
			var keyEvent = /^key/.test(t.event);
			t.modifiers.forEach(function (m) {
				if (FLAGS[m.name] === 1 || m.name === 'confirm') flags[m.name] = true;
				else if (m.name === 'debounce') delay = parseInt(m.args[0], 10) || 250;
				else if (m.name === 'throttle') limit = parseInt(m.args[0], 10) || 250;
				else if (SYSTEM[m.name]) system.push(SYSTEM[m.name]);
				else if (keyEvent && (KEYS[m.name] || m.name.length === 1 || /^f\d\d?$/.test(m.name))) keys.push(KEYS[m.name] || m.name);
				// an unknown modifier is reported and ignored: the handler stays bound
				else report('bind', fmt(192, 'unknown modifier .{0} (ignored)', m.name), { token: node.source, element: el });
			});

			var exec = function (e, actual) { return run(el, node, { source: el, target: actual, event: e }); };
			if (t.event === 'init' || t.event === 'load') { exec(null, null); return; }
			if (t.event === 'destroy') { onDestroy(el, function () { exec(null, null); }); return; }
			if (t.event === 'every') {
				// @every(30s): again and again while the element is in the page and the tab is visible.
				// Nobody clicked: reads and { auto: true } handlers only (the same rule as @load).
				var unit = /^(\d+(?:\.\d+)?)(ms|s|m)?$/.exec(String(t.args[0] || '')), period = unit ? parseFloat(unit[1]) * (unit[2] === 'ms' ? 1 : (unit[2] === 'm' ? 60000 : 1000)) : 0;
				if (!(period >= 250)) throw new Error(fmt(193, '@every needs a time of at least 250ms, like @every(30s) - got "{0}"', t.args[0] || ''));
				var tick = global.setInterval(function () { if (!document.hidden && el.isConnected) exec(null, null); }, period);
				onDestroy(el, function () { global.clearInterval(tick); });
				return;
			}
			if (t.event === 'visible') {
				// when the element scrolls into view (IntersectionObserver)
				if (typeof global.IntersectionObserver !== 'function') { exec(null, null); return; }
				var io = new global.IntersectionObserver(function (records) {
					for (var r = 0; r < records.length; r++) {
						if (!records[r].isIntersecting) continue;
						if (flags.once) io.disconnect();
						exec(null, null);
						return;
					}
				});
				io.observe(el);
				onDestroy(el, function () { io.disconnect(); });
				return;
			}

			var navigates = node.action.kind === 'include' || node.action.kind === 'route' || !!node.route;
			var writes = null;
			if (node.action.kind === 'include' && node.action.method && node.action.method !== 'GET') {
				writes = writePath(node.action.file.split('?')[0]);
			}
			var timer = null, last = 0, entry = null, direct = null;
			var handle = function (e) {
				var actual = null, i;
				if (flags.self && e.target !== el) return undefined;
				if (flags.outside && (e.target === el || el.contains(e.target))) return undefined;
				for (i = 0; i < system.length; i++) if (!e[system[i]]) return undefined;
				if (keys.length) {
					var key = String(e.key || '');
					if (!keys.some(function (k) { return k === key || k.toLowerCase() === key.toLowerCase(); })) return undefined;
				}
				if (t.delegate) {
					actual = e.target && e.target.closest ? e.target.closest(t.delegate) : null;
					if (!actual || !el.contains(actual)) return undefined;
				}
				// .confirm: ask first (the question is the element's data-confirm text)
				if (flags.confirm && !global.confirm((actual || el).getAttribute('data-confirm') || el.getAttribute('data-confirm') || 'Are you sure?')) { e.preventDefault(); return undefined; }
				// a form whose write the page did not allow is left to the browser: a normal submit
				if (writes && e.type === 'submit' && !H.writeAllowed(writes)) {
					if (once(el, 'w:' + writes)) report('security', fmt(235, 'the form is sent the normal way (page reload): "{0}" is not an address the page allowed for writes. Add  xon.http.allowWrites(\'{1}\')  in your script.', writes, writes), { token: node.source, element: el });
					return undefined;
				}
				// .once counts only an event that passed the filters above
				if (flags.once) {
					if (direct) direct[0].removeEventListener(t.event, handle, direct[1]);
					else { var list = (entriesOf.get(el) || {})[t.event] || [], at = list.indexOf(entry); if (at > -1) list.splice(at, 1); }
				}
				// no interference by default; a link / form whose action replaces the navigation is the exception
				var link = actual || el;
				if (flags.prevent || (navigates && (e.type === 'click' || e.type === 'submit') && (link.tagName === 'A' || link.tagName === 'FORM'))) e.preventDefault();
				if (flags.stop) e.stopPropagation();
				if (delay) {
					global.clearTimeout(timer);
					timer = global.setTimeout(function () { timer = null; exec(e, actual); }, delay);
				} else if (limit) {
					var now = Date.now();
					if (now - last >= limit) { last = now; exec(e, actual); }
				} else {
					exec(e, actual);
				}
				return flags.stop ? STOP : undefined;
			};
			if (flags.window || flags.document || flags.outside || flags.passive || flags.capture) {
				// these need a listener of their own
				direct = [flags.window ? global : ((flags.document || flags.outside) ? document : el), (flags.capture || flags.passive) ? { capture: !!flags.capture, passive: !!flags.passive } : false];
				listen(el, t.event, handle, direct[1], direct[0]);
			} else {
				entry = { handle: handle, delegate: !!t.delegate };
				delegate(el, t.event, entry);
			}
			if (delay) onDestroy(el, function () { global.clearTimeout(timer); });
		}

		/** A token without a trigger runs when the element is bound (once). */
		function bindImmediate(el, node) {
			var a = node.action, c = { source: el, target: null, event: null };
			if (a.kind === 'route') {
				// ~/path on an element: a route link
				delegate(el, 'click', { handle: function (e) { e.preventDefault(); pushRoute(el, node); }, delegate: false });
				return;
			}
			if (a.kind === 'call' && !storeTarget(a.name) && !xon.registry.resolve(a.name)) {
				// The handler may come with a script that is still loading (a trusted include, a
				// component): look again a few times - a bounded wait, then the "unknown handler" error.
				var started = Date.now();
				var timer = global.setInterval(function () {
					var known = !!xon.registry.resolve(a.name);
					if (!known && Date.now() - started < 3000) return;
					global.clearInterval(timer);
					run(el, node, c);
				}, 50);
				onDestroy(el, function () { global.clearInterval(timer); });
				return;
			}
			run(el, node, c);
		}

		// ---- bindings (: tokens) and selector bindings --------------------------

		function modelValue(el, current) {
			if (el.type === 'checkbox' && Array.isArray(current)) {
				// several checkboxes on one array: membership of this box's value
				var list = current.filter(function (v) { return String(v) !== el.value; });
				if (el.checked) list.push(el.value);
				return list;
			}
			if (el.type === 'checkbox') return el.checked;
			if (el.type === 'radio') return el.checked ? el.value : undefined;
			if (el.type === 'number' || el.type === 'range') return el.value === '' ? null : Number(el.value);
			if (el.tagName === 'SELECT' && el.multiple) return slice.call(el.selectedOptions).map(function (o) { return o.value; });
			return el.value;
		}
		/** write the value of a :text / :show / :class / :attr binding into el (a binding, or a binding of a list row) */
		function put(el, node, v) {
			var kind = node.kind, name = node.name, i;
			// (text: the one text node is written in place - no new node, no childList record for the document observer;
			// WebKit drew a frame of 100 replaced text nodes 3-4x slower)
			if (kind === 'text') { v = (v === undefined || v === null) ? '' : String(v); i = el.firstChild; if (i && i.nodeType === 3 && !i.nextSibling) { if (i.data !== v) i.data = v; } else if (el.textContent !== v) el.textContent = v; }
			else if (kind === 'show') { el.style.display = v ? '' : 'none'; if (v && el.hidden) el.hidden = false; }
			else if (kind === 'class') { for (name = node.cls || (node.cls = name.split('.')), i = 0; i < name.length; i++) if (name[i]) el.classList.toggle(name[i], !!v); }
			else {
				var low = name.toLowerCase();
				// aria-* states are words: false stays "false" (aria-pressed="false" means "not pressed", not "no state")
				if (typeof v === 'boolean' && low.indexOf('aria-') === 0) v = String(v);
				if (v === undefined || v === null || v === false) return el.removeAttribute(name);
				v = v === true ? '' : String(v);
				if (S.URL_ATTRIBUTES.indexOf(low) > -1 && !S.isAllowedURL(v, low === 'src' || low === 'poster')) v = '#';
				if (el.getAttribute(name) !== v) el.setAttribute(name, v);
			}
		}
		// (nor any attribute XON reads: data-on-* would let data pick the function a click calls)
		function attrBad(name) { name = name.toLowerCase(); return /^(on|srcdoc$|style$|attributename$)/.test(name) || XON_ATTR.test(name); }
		/**
		 * A plain word of a list row whose condition holds blanks - data-class-on="{id} == app.selected": compiled ONCE
		 * for the row markup, each blank a parameter (the row's value, never parsed: it can not add to the condition).
		 * text = the attribute value with the blanks marked (MARK n MARK). null: not this form (the row is rendered as markup).
		 */
		function rowBinding(attr, text, mark) {
			var w = attr.slice(5), node = { kind: w === 'if' ? 'show' : w.split('-')[0], name: w.slice(w.indexOf('-') + 1) }, p, l, j;
			var swap = function (o) {
				for (var k in o) {
					var v = o[k], m;
					if (v && typeof v === 'object') { if (v.t === 'lit' && (m = /^\u2063(\d+)\u2063$/.exec(v.v))) o[k] = { t: 'slot', i: +m[1] }; else swap(v); }
				}
			};
			try { node.path = xon.parser.parseExpr(text.replace(/(['"]?)\u2063(\d+)\u2063\1/g, "'\u2063$2\u2063'")); } catch (e) { return null; }
			swap(node);
			p = node.path; l = p.l && p.l.t === 'slot';
			// {id} == app.selected: when the blank is the key of the list, a change of app.selected visits two rows
			if (p.t === 'cmp' && /^[=!]/.test(p.op) && (l || p.r.t === 'slot') && (l ? p.r : p.l).t === 'path') node.sel = { i: (l ? p.l : p.r).i, e: l ? p.r : p.l };
			// every blank became a parameter, and nothing else holds one
			j = JSON.stringify(p);
			return (node.kind === 'attr' && attrBad(node.name)) || j.indexOf(mark) > -1 || j.split('"slot"').length !== (text.split(mark).length + 1) / 2 ? null : node;
		}
		function bindBinding(el, node) {
			var kind = node.kind, c = { source: el, target: null, event: null }, update, path;
			var read = function () { return evaluate(node.path, c, true); };
			if (kind === 'text' || kind === 'show' || kind === 'class' || kind === 'attr') {
				if (kind === 'attr' && attrBad(node.name)) throw new Error(fmt(194, ':attr may not set {0}', node.name));
				update = function () { put(el, node, read()); };
			} else if (kind === 'html') {
				update = function () { var v = read(); xon.dom.setHTML(el, (v === undefined || v === null) ? '' : String(v), { level: 'strict' }); };
			} else if (kind === 'model') {
				path = nodePath(node.path);
				if (!path || path.indexOf('.') === -1) throw new Error(fmt(195, ':model needs a store path (store.value)'));
				update = function () {
					var v = read();
					if (el.type === 'checkbox') el.checked = Array.isArray(v) ? v.map(String).indexOf(el.value) > -1 : !!v;
					else if (el.type === 'radio') el.checked = String(v) === el.value;
					else if (el.tagName === 'SELECT' && el.multiple) slice.call(el.options).forEach(function (o) { o.selected = Array.isArray(v) && v.indexOf(o.value) > -1; });
					else { var text = (v === undefined || v === null) ? '' : String(v); if (el.value !== text) el.value = text; }
				};
				var write = function () { var v = modelValue(el, xon.reactivity.toRaw(R.read(path))); if (v !== undefined && !R.write(path, v)) report('run', fmt(196, ':model - not a store: {0}', path), { token: node.source, element: el }); };
				delegate(el, (el.tagName === 'SELECT' || el.type === 'checkbox' || el.type === 'radio') ? 'change' : 'input', { handle: write, delegate: false });
			} else if (kind === 'each') {
				var markup = ownMarkup(el), key = node.name || el.getAttribute('data-xon-key') || el.getAttribute('data-each-key');
				if (el.hasAttribute('data-virtual')) {
					// a long list: the part "virtual" keeps only the rows on screen in the page (it reads the list in its own effect)
					el.textContent = '';
					xon.part('virtual').then(function (virtual) {
						if (!el.isConnected) return;
						var handle = virtual.mount(el, markup, function () { return xon.template.itemsOf(read()).items; }, { key: key });
						onDestroy(el, function () { if (handle && handle.destroy) handle.destroy(); });
					}, function () {
						// without the part: the whole list, like a plain data-each
						var effect = R.effect(function () { xon.template.each(el, markup, xon.template.itemsOf(read()).items, { key: key }); });
						onDestroy(el, effect.stop);
					});
					return;
				}
				update = function () { xon.template.each(el, markup, xon.template.itemsOf(read()).items, { key: key }); };
				onDestroy(el, function () { xon.template.release(el); });
			}
			var effect = R.effect(update);
			stats.effects++;
			onDestroy(el, effect.stop);
		}

		/* >>> XON-DASHBOARD-START */
		// ---- older forms: selector bindings and the JSON container data-xon='{"$state": ...}' ----
		function writeAll(b, value) {
			var els;
			try { els = document.querySelectorAll(b.target); } catch (e) { return; }
			if (els.length) b.seen = true;
			var text = (value === undefined || value === null) ? '' : String(value);
			for (var i = 0; i < els.length; i++) {
				var el = els[i];
				if (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) { if (el.value !== text) el.value = text; }
				else if (el.textContent !== text) el.textContent = text;
			}
		}
		function selectorBinding(b, read, owner) {
			b.target = String(b.target);
			b.seen = false;
			b.disposed = false;
			b.owner = owner || null;
			b.update = function () { writeAll(b, read()); };
			b.effect = R.effect(b.update);
			stats.effects++;
			b.dispose = function () {
				if (b.disposed) return;
				b.disposed = true;
				b.effect.stop();
				if (b.ownsComputed && b.computed.stop) b.computed.stop();
				var i = looseBindings.indexOf(b);
				if (i > -1) looseBindings.splice(i, 1);
			};
			if (owner) onDestroy(owner, b.dispose); else looseBindings.push(b);
			return b;
		}
		/**
		 * Keep the text (the value, for form fields) of every element matching `target`
		 * equal to state[statePath]. An effect on the store - no timer. Released when
		 * `owner` is destroyed (without an owner: when its targets have left the page).
		 */
		function setupAutoBinding(state, statePath, target, owner) {
			if (!U.isSafePath(statePath)) return null;
			return selectorBinding({ kind: 'bind', state: state, statePath: statePath, target: target }, function () { return U.get(state, statePath); }, owner);
		}
		/**
		 * Keep `targetSelector` equal to a computed value (an xon.reactivity.computed(), or
		 * a function that reads stores). Re-evaluated when something it read changes - no
		 * timer. Returns the binding ({ update(), dispose() }).
		 */
		function setupComputedDOMBinding(computed, targetSelector, functionName, owner) {
			var source = computed, owns = false;
			if (typeof computed === 'function') { source = R.computed(computed); owns = true; }
			if (!source || typeof source !== 'object' || !('value' in source)) { report('bind', fmt(197, 'computed binding: no computed value for {0}', targetSelector)); return null; }
			return selectorBinding({ kind: 'computed', computed: source, ownsComputed: owns, target: targetSelector, functionName: functionName || '' }, function () { return source.value; }, owner);
		}

		/**
		 * data-xon='{"$state": {...}, "$bind": {path: selector}, "$computed": {name: selector}, "$store": "name"}'
		 * Creates the store "name" (default "state"). $bind keeps selectors in sync with
		 * store paths; a value without a $bind entry updates ".<key>-display" inside the
		 * container when such an element exists. $computed names a computed registered with
		 * xon.reactivity.computed(name, fn), a registered handler (called with the store),
		 * or a computed property of the store.
		 */
		function container(el, cfg) {
			if (!cfg || typeof cfg !== 'object') return null;
			if (!cfg.$state || typeof cfg.$state !== 'object') throw new Error(fmt(198, 'a reactive container needs "$state": { ... }'));
			var name = typeof cfg.$store === 'string' ? cfg.$store : 'state';
			var state = R.store(name, cfg.$state);
			if (!state) return null;
			var binds = cfg.$bind && typeof cfg.$bind === 'object' ? cfg.$bind : {};
			Object.keys(binds).forEach(function (path) { if (typeof binds[path] === 'string') setupAutoBinding(state, path, binds[path], el); });
			Object.keys(cfg.$state).forEach(function (key) {
				if (hasOwn.call(binds, key) || !/^[\w-]+$/.test(key)) return;
				if (el.querySelector('.' + key + '-display')) setupAutoBinding(state, key, '.' + key + '-display', el);
			});
			var computed = cfg.$computed && typeof cfg.$computed === 'object' ? cfg.$computed : {};
			Object.keys(computed).forEach(function (key) {
				var source = R.getComputed(key) || R.getComputed(name + '.' + key), handler;
				if (!source) {
					handler = xon.registry.resolve(key);
					// a handler that runs when the container is bound (and again on every change) runs by itself: { auto: true } only
					if (handler && !handler.auto) { report('security', fmt(229, '$computed: handler "{0}" runs by itself (when the container is bound) - register it with { auto: true } (xon.use.auto) if it only reads', key), { element: el }); return; }
					if (handler) source = function () { return handler.fn.call(state, state); };
					else if (U.isSafePath(key) && key in state) source = function () { return state[key]; };
				}
				if (source) setupComputedDOMBinding(source, computed[key], key, el);
				else report('bind', fmt(199, '$computed: nothing named "{0}" (xon.reactivity.computed(name, fn) or xon.registry.register(name, fn))', key), { element: el });
			});
			return state;
		}
		/* <<< XON-DASHBOARD-END */

		// ---- entry points ------------------------------------------------------

		function parsed(raw) {
			var hit = attrCache.get(raw);
			if (!hit) {
				hit = xon.parser.parseAttribute(raw);
				if (attrCache.size >= 500) attrCache.clear();
				attrCache.set(raw, hit);
			}
			return hit;
		}

		/**
		 * Attach what the element's data-xon says. Safe to call again: nothing is bound
		 * twice; when the attribute text changed, the old bindings are removed first.
		 * A malformed token is reported and skipped - the rest still binds.
		 */
		function parse(el) {
			var raw = el.getAttribute('data-xon');
			if (!raw) return;
			var first = raw.charAt(0);
			if (first === '&') { if (classicParse) classicParse(el, raw); return; }
			if (first === '!') return; // "!..." = switched off
			raw = raw.trim();
			if (!raw || inTemplateRow(el)) return;
			var seen = bound.get(el);
			if (seen && seen.has('x:' + raw)) return;
			if (seen && seen.xon) { destroyOne(el); entriesOf.delete(el); bound.delete(el); } // the attribute was rewritten
			once(el, 'x:' + raw);
			bound.get(el).xon = true;

			/* >>> XON-DASHBOARD-START */
			if (raw.charAt(0) === '{') {
				try { container(el, S.parseJSON(raw)); } catch (error) { report('parse', error, { token: raw.slice(0, 80), element: el }); }
				return;
			}
			/* <<< XON-DASHBOARD-END */
			if (raw.length > 4000) { report('parse', fmt(200, 'data-xon ignored: longer than 4000 characters'), { element: el }); return; }
			bindParsed(el, parsed(raw));
		}
		/** Bind a token string to an element under a key (the plain-word attributes use this): once per (element, key). */
		function bindTokens(el, raw, key) {
			if (!once(el, 't:' + key + ':' + raw)) return;
			bindParsed(el, parsed(raw));
		}
		function bindParsed(el, result) {
			var i;
			for (i = 0; i < result.errors.length; i++) report('parse', result.errors[i].message, { token: result.errors[i].token, element: el });
			for (i = 0; i < result.nodes.length; i++) {
				var node = result.nodes[i];
				try {
					if (node.type === 'binding') bindBinding(el, node);
					else if (node.type === 'classic') report('parse', fmt(201, 'a classic & directive must be the whole attribute'), { token: node.source, element: el });
					else if (node.trigger) bindEvent(el, node);
					// a token that would run NOW is not run next to a broken one (the break may be its own trigger)
					else if (result.errors.length && node.action.kind !== 'route') report('bind', fmt(202, 'not run: the attribute has a malformed token'), { token: node.source, element: el });
					else bindImmediate(el, node);
				} catch (error) { report('bind', error, { token: node.source, element: el }); }
			}
		}

		function collect(root, self, selector) {
			var list = slice.call((root || document).querySelectorAll(selector));
			if (root && self && root.nodeType === 1 && root.matches(selector)) list.unshift(root);
			return list;
		}
		function guarded(fn, el) {
			try { fn(el); } catch (error) { report('bind', error, { element: el }); }
		}
		var classicParse = null, classicMount = null; // set by the dashboard layer

		/**
		 * Bind everything under root (default: the document; the root element itself is
		 * included unless self === false). Idempotent. One broken element never stops the
		 * others. A page without XON markup costs one querySelectorAll.
		 */
		function mount(root, self) {
			if (!HAS_DOM) return 0;
			if (root && root.nodeType === 9) root = null;
			if (root && root.nodeType !== 1 && root.nodeType !== 11) return 0;
			self = self !== false;
			var count;
			if (classicMount) count = classicMount(root, self);
			else {
				var found = collect(root, self, '[data-xon]'), scope = root || document;
				for (var i = 0; i < found.length; i++) if (found[i] === root || scope.contains(found[i])) guarded(parse, found[i]);
				count = found.length;
			}
			// the plain-word attributes under root, now (an explicit render does not wait)
			if (level1.bind !== null) {
				var words = collect(root, self, level1.selector).concat(level1.extra(root || document));
				// (an element a list took out of the page - its row markup - is not bound)
				for (var w = 0; w < words.length; w++) if (words[w] === root || (root || document).contains(words[w])) guarded(level1.bind, words[w]);
			}
			return count;
		}

		/**
		 * Content inserted by anyone (a module, another library): its data-xon tokens are
		 * bound without a call. The classic & forms, components and data-require keep
		 * their explicit contract (xon.render) - their data often arrives after the markup.
		 */
		var queue = [], draining = false;
		var clock = function () { return global.performance ? global.performance.now() : Date.now(); };
		// (the wiring of the page waits for a moment the browser has nothing better to do: it never sits between a
		// click and the frame that shows its result)
		function later(fn) {
			if (global.scheduler && typeof global.scheduler.postTask === 'function') global.scheduler.postTask(fn, { priority: 'background' });
			// (an idle moment long enough for a slice: one between two frames that are drawn anyway is too short)
			else if (typeof global.requestIdleCallback === 'function') global.requestIdleCallback(function idle(d) { if (d.timeRemaining() < 12 && !d.didTimeout) global.requestIdleCallback(idle, { timeout: 500 }); else fn(); }, { timeout: 500 });
			else global.setTimeout(fn, 0);
		}
		function wire(el) {
			if (!el.isConnected) return;
			if (el.hasAttribute('data-xon')) wake(el);
			if (level1.bind !== null) guarded(level1.bind, el);
		}
		/** Work through the queue: at most ~6 ms at a time unless sync, then yield to the browser. */
		function drain(sync) {
			var end = sync === true ? Infinity : clock() + 6;
			while (queue.length) {
				var list = queue[0];
				while (list.at < list.length) {
					wire(list[list.at++]);
					if ((list.at & 15) === 0 && clock() > end) { later(drain); return; }
				}
				queue.shift();
			}
			draining = false;
		}
		/** Queue what needs wiring under node (not the event-only elements). defer: start in a later task. */
		var scans = [];
		function scanLater() { var list = scans; scans = []; for (var i = 0; i < list.length; i++) autoMount(list[i]); }
		function autoMount(node, defer, text) {
			// defer: even the search waits for a later task (start-up does nothing but listen)
			if (defer) { if (scans.push(node) === 1) later(scanLater); return; }
			// (the whole page: its plain words are found by extra)
			var list = collect(node, true, node && level1.selector ? EAGER + ',' + level1.selector : EAGER + ',:not(:defined)');
			if (level1.extra !== null) list = list.concat(level1.extra(node || document, text));
			if (!list.length) return;
			list.at = 0;
			queue.push(list);
			if (draining) return;
			draining = true;
			drain(false);
		}
		/* >>> XON-BOOT-START */
		// the engine came late (the boot build) to a browser with no idle time to wait for (Safari): the search of the
		// whole page is made in slices too - its data-* attributes read ~1 ms at a time, a task each - so a click as the
		// engine arrives does not wait behind one long search (what extra would read of the whole page's markup)
		function sliced() {
			var w = document.createTreeWalker(document.documentElement, 1), n = w.currentNode, text = ' ', k = 0, c = new global.MessageChannel();
			c.port1.onmessage = function step() {
				if (n && !n.isConnected) { c.port1.close(); return sliced(); }
				for (var end = clock() + 1; n; n = w.nextNode()) {
					for (var a = n.getAttributeNames(), i = 0; i < a.length; i++) if (!a[i].indexOf('data-')) text += ' ' + a[i] + '="' + n.getAttribute(a[i]).replace(/[&"<>\u00a0]/g, '&') + '"';
					if (!(++k & 31) && clock() > end) { n = w.nextNode(); return c.port2.postMessage(0); }
				}
				c.port1.close();
				autoMount(null, 0, text);
			};
			c.port2.postMessage(0);
		}
		/* <<< XON-BOOT-END */
		/** Start: listen for the common events, wire the rest of the page after this task. */
		function start() {
			var i;
			for (i = 0; i < COMMON.length; i++) listenFor(COMMON[i]);
			// the path of the first click runs once now, on a detached element that calls nothing: the engine
			// compiles it at start-up instead of inside the first click
			// (a real click event, dispatched on the detached element itself: the engine learns the shape of the events it
			// will see - a plain object here made the first real click slower)
			warm = document.createElement('b');
			warm.setAttribute('data-on-click', 'x');
			warm.addEventListener('click', dispatch);
			warm.click();
			warm = null;
			if (debug.enabled) EAGER = '[data-xon]'; // debug mode: check every attribute now, so mistakes show at once
			if (debug.enabled) xon.part('devpanel').then(undefined, function () { });
			// RESUME: a server that rendered the page can record what needs wiring (part "resume", docs/resume.md):
			// <script type="application/json" data-xon-resume>{"v":1,"wire":["#cart"],"events":["chosen"]}</script>
			// Then nothing is searched for at start: the part wires the listed elements on the first interaction
			// (or when the page is idle), every other element when an event first reaches it.
			var note = document.querySelector('script[type="application/json"][data-xon-resume]');
			if (note) {
				api.resumed = true;
				xon.part('resume').then(function (resume) { resume.start(note); }, function () { api.resumed = false; autoMount(null, true); });
				return;
			}
			// the full build (dashboard) binds the page now, as its modules expect; the core build
			// wires what needs no event after this task, in slices
			if (classicMount) mount(null);
			/* >>> XON-BOOT-START */
			else if (boot && !(global.scheduler && global.scheduler.postTask) && !global.requestIdleCallback) sliced();
			/* <<< XON-BOOT-END */
			else autoMount(null, true);
			// a page that talks to the server gets the part "request" while it is idle - before the first click,
			// and while it is still online (the part "offline" keeps the files for later)
			later(function () {
				try { if (document.querySelector('[data-xon*="#"],form[data-show-result-in],[data-load],[data-offline]')) xon.part('request').then(undefined, function () { }); } catch (e) { }
				// (and tabs in the symbol spelling - $xon.ui.tab(...) without data-tabs - get theirs before the first click)
				if (document.querySelector('[data-xon*="xon.ui.tab"]')) xon.part('tabs').then(undefined, function () { });
			});
		}
		/** Start watching the document: bind what is added, tear down what is removed. */
		function observe() {
			if (observer || !HAS_DOM || !global.MutationObserver) return false;
			var added = [], removed = false, queued = false;
			var work = function () {
				queued = false;
				var roots = added, i, n;
				added = [];
				if (removed && (live.size || looseBindings.length)) sweep();
				removed = false;
				// one scan per added subtree: a root inside another added root is covered by it
				var set = new Set(roots);
				set.forEach(function (root) {
					// a mark is used once: dropped here, so the weak set does not keep the size of every list ever drawn
					if (handled.delete(root) || !root.isConnected) return;
					for (n = root.parentNode; n; n = n.parentNode) if (set.has(n)) return;
					autoMount(root);
				});
			};
			observer = new global.MutationObserver(function (records) {
				for (var i = 0; i < records.length; i++) {
					if (records[i].removedNodes.length) removed = true;
					var nodes = records[i].addedNodes;
					for (var n = 0; n < nodes.length; n++) if (nodes[n].nodeType === 1) added.push(nodes[n]);
				}
				// all records of this turn are handled together, once
				if (!queued && (removed || added.length)) { queued = true; microtask(work); }
			});
			observer.observe(document.documentElement, { childList: true, subtree: true });
			return true;
		}

		var api = {
			mount: mount,
			/** nodes XON inserted and wired itself (list rows): the document observer does not scan them again */
			done: function (nodes) { for (var i = 0; i < nodes.length; i++) if (nodes[i].nodeType === 1) handled.add(nodes[i]); },
			/**
			 * New list rows under root (the host, or one row), with their row markup: wired now is only what must
			 * work WITHOUT an event (bindings, @load, data-load, a custom tag ...), with one query - the event-only
			 * elements (data-on-click, @click ...) are wired when their first event reaches them, as at start-up.
			 */
			rows: function (root, markup, self) {
				var list = collect(root, self, level1.selector ? EAGER + ',' + level1.selector : EAGER);
				if (level1.extra !== null && /data-(attr|class|live|table|optimistic)-/.test(markup)) list = list.concat(level1.extra(root));
				for (var i = 0; i < list.length; i++) wire(list[i]);
			},
			start: start,
			/** finish queued wiring now (xon.flush() calls it) */
			settle: function () { if (scans.length) scanLater(); if (queue.length) drain(true); },
			/** for the part "resume": queue a list of elements for wiring (in time slices); wire one element now */
			wire: wire,
			/** wiring still queued, or a part still loading (tests and tools wait for this) */
			pending: function () { return queue.length > 0 || scans.length > 0 || partsLoading > 0; },
			level1: level1,
			plain: function (el, name, type) { return OWN_TRIGGER[type] !== 1 && plain(el, name); },
			bindTokens: bindTokens,
			delegate: delegate,
			listenFor: listenFor,
			wake: wake,
			parse: parse,
			destroy: destroy,
			sweep: sweep,
			observe: observe,
			onDestroy: onDestroy,
			evaluate: function (source, context) { return evaluate(xon.parser.parseArg(source), context || {}); },
			resolveTargets: resolveTargets,
			/** for the parts: evaluate a parsed argument / condition node; the pristine markup of an element */
			evalNode: evaluate,
			put: put,
			same: same,
			rowBinding: rowBinding,
			ownMarkup: ownMarkup,
			/* >>> XON-DASHBOARD-START */
			container: container,
			setupAutoBinding: setupAutoBinding,
			setupComputedDOMBinding: setupComputedDOMBinding,
			/* <<< XON-DASHBOARD-END */
			/** counters for tests and leak checks: { listeners, effects, destroyed } + live() */
			stats: stats,
			live: function () { return live.size; }
		};

		/* >>> XON-DASHBOARD-START */
		// ---- classic directives (&on<event>, &trigger, data-onclick, data-require) ----
		// The contract the dashboard markup was written against - including the marker
		// attributes data-binded / data-bindedd / data-binded2 that keep a binding
		// single, preventDefault on every command, and explicit rendering (xon.render).
		// Commands are resolved through xon.registry like every other handler.

		/**
		 * Inside a dialog loaded from dialog.php?c=<module>, an xonry.<x>.... command runs
		 * only when <x> is that module: dialogs copied from another module may name its
		 * commands, and that module can be loaded with stale state after a soft navigation.
		 * Outside a dialog every (registered) command runs.
		 */
		function commandAllowed(element, command) {
			var m = /^xonry\.([A-Za-z0-9_]+)\./.exec(String(command || ''));
			if (!m) return true;
			var node = element;
			while (node && node.nodeType === 1) {
				var src = node.getAttribute('data-source');
				if (src && /(^|\/)dialog\.php\?/.test(src)) {
					var c = /[?&]c=([A-Za-z0-9_-]+)/.exec(src);
					if (c && c[1] !== m[1]) {
						debug.warn(fmt(203, 'Refused: {0} is not a command of the \'{1}\' dialog', command, c[1]));
						return false;
					}
					return true;
				}
				node = node.parentNode;
			}
			return true;
		}
		/**
		 * A button outside a form submits it: data-trigger-submit="<form id>". The form is
		 * looked up inside the button's own dialog first (several dialogs reuse one form
		 * id). It clicks the form's submit button so the module's onsubmit handler runs.
		 * Optional data-target-show / data-target-hide = element ids to show / hide.
		 */
		function triggerClick(element) {
			if (!element) return;
			var id = element.getAttribute('data-trigger-submit');
			if (id) {
				var form = null;
				var scope = element.closest ? element.closest('.modal, [data-source]') : null;
				if (scope && global.CSS && global.CSS.escape) form = scope.querySelector('#' + global.CSS.escape(id));
				if (!form) form = document.getElementById(id);
				// Module binders attach onsubmit through getElementById(id), i.e. to the FIRST form
				// with that id. A stale dialog left in <body> can hold the id, so this dialog's form
				// may have no handler: its submit would POST natively and reload the page. Refuse.
				var first = document.getElementById(id);
				if (form && first && first !== form && !form.onsubmit) {
					debug.warn(fmt(204, 'Trigger: form #{0} has no submit handler (another #{1} in the page got it); not submitted', id, id));
					return;
				}
				if (form) {
					var submit = form.querySelector('[type="submit"]');
					chain.redispatch++; // not the person's own submit: write tokens of the form do not fire
					try {
						if (submit) submit.click();
						else if (form.requestSubmit) form.requestSubmit();
						else form.dispatchEvent(new global.Event('submit', { cancelable: true }));
					} finally { chain.redispatch--; }
				} else {
					debug.warn(fmt(205, 'Trigger: form #{0} not found', id));
				}
			}
			var show = element.getAttribute('data-target-show');
			if (show && document.getElementById(show)) xon.dom.show(document.getElementById(show));
			var hide = element.getAttribute('data-target-hide');
			if (hide && document.getElementById(hide)) xon.dom.hide(document.getElementById(hide));
		}

		function descendants(el, selector) {
			if (!selector) return [];
			try { return el.querySelectorAll(selector); } catch (e) { debug.warn(fmt(206, 'Bad selector: {0}', selector)); return []; }
		}

		/** data-xon="&..." */
		function classic(el, raw) {
			if (raw === '&trigger' || raw === '&trigsger') {
				el.onclick = function (e) {
					if (e) e.preventDefault();
					triggerClick(this);
				};
				return;
			}
			if (raw.indexOf('&on') !== 0) return; // &template, &pretemplate, &tpl, &bind ...: nothing to attach
			var event = raw.substring(3);
			var single = el.getAttribute('data-query'), multi = el.getAttribute('data-queries');
			var command = el.getAttribute('data-command'), commands = el.getAttribute('data-commands');
			if (!command && !commands) return;

			if (single) {
				// one command for every descendant matching data-query
				var key = 'q:' + event + ':' + uid(el);
				descendants(el, single).forEach(function (queried) {
					if (!once(queried, key)) return;
					listenClassic(queried, event, function (e) {
						e.preventDefault();
						el.setAttribute('data-binded', true);
						// a hover, focus ... (&onmouseover) is not a person's action: only { auto: true } handlers answer it
						U.exec(el.getAttribute('data-command'), global, this, !deliberate(e, this));
					});
				});
			} else if (multi) {
				// data-queries[i] -> data-commands[i]
				if (!commands) return;
				var cmds = commands.split(' ');
				multi.split(' ').forEach(function (selector, i) {
					descendants(el, selector).forEach(function (queried) {
						if (queried.hasAttribute('data-binded')) return;
						listenClassic(queried, event, function (e) {
							e.preventDefault();
							U.exec(cmds[i], global, this, !deliberate(e, this));
						});
						queried.setAttribute('data-binded', true);
					});
				});
			} else if (raw === '&onload') {
				// runs on every render that covers the element
				if (command) U.exec(command, global, el, true);
			} else if (!el.getAttribute('data-bindedd') && command !== null && event) {
				listenClassic(el, event, function (e) {
					e.preventDefault();
					U.exec(el.getAttribute('data-command'), global, this, !deliberate(e, this));
				});
				el.setAttribute('data-bindedd', true);
			}
		}

		/**
		 * [data-require="script"] [data-load="function"]: load the script, then call the
		 * function with the element. With data-xon="&onmouseover" only on first hover.
		 * The script URL comes from markup: it must be on this origin, inside xon.path
		 * and in a location the application trusted (xon.include.trust).
		 */
		function requireScript(el) {
			var load = function () {
				if (el.getAttribute('data-binded2')) return;
				var src = el.getAttribute('data-require'), fn = el.getAttribute('data-load');
				var url = S.resolveURL(src, { base: xon.path });
				if (!url || !xon.include.isTrusted(url)) {
					if (once(el, 'require:refused')) report('security', fmt(207, 'data-require refused - not a trusted script location (xon.include.trust): {0}', src), { element: el });
					return;
				}
				el.setAttribute('data-binded2', true);
				L.requireScript(src, function () {
					// loaded on a hover (&onmouseover) or with the page: nobody acted, so only { auto: true } handlers answer
					if (fn) U.whenFunction(fn, global, el, 0, true);
				}).catch(function () { el.removeAttribute('data-binded2'); });
			};
			if (el.getAttribute('data-xon') === '&onmouseover') {
				if (once(el, 'require')) listenClassic(el, 'mouseover', function (e) { e.preventDefault(); load(); });
			} else {
				load();
			}
		}

		/** [data-xon="&on<event>"][data-trigger="selector"][data-event="name"]: re-dispatch as a custom event. */
		function relay(el) {
			var event = el.getAttribute('data-xon').substring(3);
			if (!event || !once(el, 'relay:' + event)) return;
			listenClassic(el, event, function () {
				var target = query(el.getAttribute('data-trigger'));
				if (target) target.dispatchEvent(new global.CustomEvent(el.getAttribute('data-event')));
			});
		}

		/**
		 * Dialog shorthand (elements WITHOUT data-xon):
		 *   data-onclick="&command"  + data-command                    click runs the command
		 *   data-onclick="&commands" + data-queries + data-commands    click on each matched descendant runs its command
		 *   data-onclick="&trigger"  + data-trigger-submit / data-target-show / data-target-hide
		 */
		function onclick(el) {
			if (el.hasAttribute('data-xon')) return;
			var mode = el.getAttribute('data-onclick');
			if (mode === '&commands') {
				// per-descendant marker, so children added by a later re-render still get bound
				var queries = String(el.getAttribute('data-queries') || '').trim().split(/\s+/);
				var commands = String(el.getAttribute('data-commands') || '').trim().split(/\s+/);
				queries.forEach(function (selector, i) {
					if (!selector || !commands[i]) return;
					descendants(el, selector).forEach(function (queried) {
						if (queried.hasAttribute('data-binded')) return;
						listenClassic(queried, 'click', function (e) {
							e.preventDefault();
							if (commandAllowed(el, commands[i])) U.exec(commands[i], global, this);
						});
						queried.setAttribute('data-binded', true);
					});
				});
			} else if (mode === '&command') {
				if (!once(el, 'onclick')) return;
				listenClassic(el, 'click', function (e) {
					var command = el.getAttribute('data-command');
					if (!command) return;
					e.preventDefault();
					if (commandAllowed(el, command)) U.exec(command, global, el);
				});
			} else if (mode === '&trigger') {
				if (!once(el, 'onclick')) return;
				listenClassic(el, 'click', function (e) {
					e.preventDefault();
					triggerClick(el);
				});
			}
		}

		var SCAN = '[data-xon],[data-component],[data-require],[data-onclick]';
		var TEMPLATE_FORMS = { '&pretemplate': 1, '&templatekeys': 1, '&template': 1 };

		/** mount() of the full build: classic templates, components, data-require, data-onclick, then every data-xon. */
		classicMount = function (root, self) {

			var found = collect(root, self, SCAN);
			if (!found.length) return 0;
			var T = xon.template, i, el;

			// 1. classic templates first: they create the elements the later passes bind
			for (i = 0; i < found.length; i++) {
				if (TEMPLATE_FORMS[found[i].getAttribute('data-xon')] !== 1) continue;
				if (root && self && root.nodeType === 1 && TEMPLATE_FORMS[root.getAttribute('data-xon')] === 1 && root.parentNode) {
					// the root is itself a row template: it is about to be replaced
					var parent = root.parentNode;
					guarded(root.getAttribute('data-xon') === '&templatekeys' ? T.expandKeys : T.expand, root);
					return classicMount(parent, false);
				}
				collect(root, false, '[data-xon="&pretemplate"]').forEach(function (n) { if (n.parentNode) guarded(T.expand, n); });
				collect(root, false, '[data-xon="&templatekeys"]').forEach(function (n) { if (n.parentNode) guarded(T.expandKeys, n); });
				collect(root, false, '[data-xon="&template"]').forEach(function (n) { if (n.parentNode) guarded(T.expand, n); });
				found = collect(root, self, SCAN);
				break;
			}

			// 2. components, 3. script requirements, 4. event relays, 5. data-onclick, 6. data-xon
			var scope = root || document;
			for (i = 0; i < found.length; i++) if (found[i].hasAttribute('data-component')) guarded(xon.components.init, found[i]);
			for (i = 0; i < found.length; i++) if (found[i].hasAttribute('data-require')) guarded(requireScript, found[i]);
			for (i = 0; i < found.length; i++) {
				el = found[i];
				if (el.hasAttribute('data-xon') && el.hasAttribute('data-trigger') && el.hasAttribute('data-event')) guarded(relay, el);
			}
			for (i = 0; i < found.length; i++) if (found[i].hasAttribute('data-onclick')) guarded(onclick, found[i]);
			for (i = 0; i < found.length; i++) {
				el = found[i];
				// an element that a template rendered away in this pass is skipped
				if (el.hasAttribute('data-xon') && (el === root || scope.contains(el))) guarded(parse, el);
			}
			return found.length;
		};
		// older names, kept for the dashboard
		/** Re-apply selector bindings by hand (updates are automatic; kept for older callers). */
		function triggerTemplate() { R.flush(); looseBindings.forEach(function (b) { b.update(); }); }

		function apply(el, val, type) {
			switch (type) {
				case 'text': el.textContent = val == null ? '' : val; break;
				case 'html': xon.dom.setHTML(el, val == null ? '' : String(val), { level: 'strict' }); break;
				case 'value': if ('value' in el) el.value = val == null ? '' : val; break;
				case 'show': el.style.display = val ? '' : 'none'; break;
				case 'hide': el.style.display = val ? 'none' : ''; break;
				case 'class': if (val) el.classList.add(val); break;
				case 'attr':
					if (val && typeof val === 'object') Object.keys(val).forEach(function (a) { if (/^on/i.test(a)) return; if (val[a] == null) el.removeAttribute(a); else el.setAttribute(a, val[a]); });
					break;
			}
		}

		extend(api, { apply: apply, triggerTemplate: triggerTemplate, getNestedProperty: function (obj, path) { return U.get(obj, path); },
			getFunctionContext: function (name) { var found = xon.registry.resolve(name); return found ? found.owner : null; } });
		classicParse = classic;
		extend(api, { require: requireScript, relay: relay, onclick: onclick, triggerClick: triggerClick, commandAllowed: commandAllowed });
		/* <<< XON-DASHBOARD-END */
		return api;
	})();
	// -------------------------------------------------------------------------
	// 9b. PLAIN WORDS (level 1) and YOUR OWN FUNCTIONS (level 2).
	//
	// Every plain-word attribute is a SPELLING: it is translated into the symbol token
	// that does the same thing and bound by the same engine (xon.binder.bindTokens), so
	// there is one behaviour to learn, test and secure. The table (docs/words.md):
	//
	//   data-text="a.b"              :text(a.b)            data-model="a.b"   :model(a.b)
	//   data-each="list"             :each(list)           data-if="a > 1"    :show(a > 1)
	//   data-attr-href="a.url"       :attr(href, a.url)    data-class-on="a.b" :class(on, a.b)
	//   data-on-click="name"         @click$name($event, $this)
	//     + data-wait="300"          .debounce(300)        + data-once        .once
	//     + data-key="Enter"         .enter                + data-confirm="?" .confirm
	//   data-toggle="id"             @click$xon.ui.toggle('id', $this)       (show / hide alike)
	//   data-open="id"               @click$xon.ui.open('id', $this)
	//   data-close                   @click$xon.ui.close($this)
	//   data-tab="id" (in data-tabs) @click$xon.ui.tab('id', $this) @keydown$xon.ui.tabKey($event, $this)
	//   data-load="/url"             @load#get:/url~>(this)
	//     + data-every="30s"         @every(30s)#get:/url~>(this)
	//     + data-when-visible        @visible.once#get:/url~>(this)
	//   <form action method data-show-result-in="id">   @submit#<method>:<action>~>#id
	//   (data-instant / data-load-into are spellings of the router's data-xon-boost)
	//
	// PARTS: an attribute or tag of an optional part loads that part the first time a
	// page uses it (the trigger table below) - the core itself never grows.
	// -------------------------------------------------------------------------
	(function () {
		if (!HAS_DOM) { xon.ui = {}; return; }
		var B = xon.binder, wired = new WeakSet();
		var ID = /^[A-Za-z][\w:.-]*$/, NAME = /^[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*$/, WORD = /^[A-Za-z_:][\w:.-]*$/;
		var KEYNAMES = { arrowup: 'up', arrowdown: 'down', arrowleft: 'left', arrowright: 'right', ' ': 'space', escape: 'esc' };
		// the values Bootstrap gives data-toggle: never XON's unless an element has that id
		var OTHERS = words('tab pill collapse dropdown modal tooltip popover button buttons offcanvas list');

		// THE TRIGGER TABLE: attribute -> part. The first element that carries one loads the part, and the
		// part's bind(element) runs for it (parts make bind safe to call again). A name listed in PREFIXES also
		// covers data-<name>-* (data-live-into, data-offline-pages ...): those load the part, the part reads them.
		// Also triggers: a custom element (<price-box>) -> "components" (which loads components/<tag>.html when the
		// file exists), the swap "morph" (|morph, data-swap="morph"), <script type="application/json" data-xon-resume>
		// -> "resume", data-each + data-virtual -> "virtual", a %token -> "templates", debug mode -> "devpanel".
		var TRIGGERS = xon.triggers = {
			'data-virtual': 'virtual', 'data-live': 'live', 'data-live-ws': 'live', 'data-offline': 'offline', 'data-table': 'table',
			'data-enter': 'animate', 'data-leave': 'animate', 'data-move': 'animate',
			'data-rule': 'validate', 'data-step': 'validate', 'data-error-in': 'validate', 'data-errors-in': 'validate',
			'data-optimistic': 'optimistic', 'data-optimistic-class': 'optimistic',
			'data-instant': 'router', 'data-load-into': 'router', 'data-tabs': 'tabs', 'data-load': 'request', 'data-show-result-in': 'request', 'data-sortable': 'sortable'
		};
		var PREFIXES = { live: 1, table: 1, optimistic: 1 }; // (data-offline-status alone does not load "offline")
		var partBinds = function (name, el) {
			var done = partsOf.get(el);
			if (!done) partsOf.set(el, done = {});
			if (done[name]) return;
			done[name] = 1;
			xon.part(name).then(function (part) { if (part && typeof part.bind === 'function' && el.isConnected) part.bind(el); }, function () {
				// the part could not be loaded (offline, a wrong parts folder): try again when the browser is back online
				done[name] = 0;
				global.addEventListener('online', function () { if (el.isConnected) partBinds(name, el); }, { once: true });
			});
		};
		var partsOf = new WeakMap();

		function bad(el, attr, value, fix) {
			report('parse', fmt(236, '{0}="{1}" - {2}', attr, value, fix), { element: el, token: attr + '="' + value + '"' });
		}
		function byId(id) { return document.getElementById(id); }
		function shown(el) { return !el.hidden && el.style.display !== 'none'; }
		/** every button that controls #id says whether it is open */
		function expanded(id, on) {
			var list = document.querySelectorAll('[aria-controls~="' + id + '"][aria-expanded]');
			for (var i = 0; i < list.length; i++) list[i].setAttribute('aria-expanded', on ? 'true' : 'false');
		}
		function setShown(id, on) {
			var el = byId(id);
			if (!el) { report('run', fmt(237, 'there is no element with id="{0}" to show or hide', id)); return false; }
			el.hidden = !on;
			if (on && el.style.display === 'none') el.style.display = '';
			expanded(id, on);
			return on;
		}

		// ---- the built-in handlers the plain words call (also usable as $xon.ui.toggle('id')) ----
		var ui = xon.ui = {
			toggle: function (id) { var el = byId(id); return setShown(id, el ? !shown(el) : true); },
			show: function (id) { return setShown(id, true); },
			hide: function (id) { return setShown(id, false); },
			/** native first: <dialog> opens modal, [popover] as a popover; anything else is shown */
			open: function (id) {
				var el = byId(id);
				if (!el) { report('run', fmt(238, 'there is no element with id="{0}" to open', id)); return; }
				if (typeof el.showModal === 'function') { if (!el.open) el.showModal(); }
				else if (el.hasAttribute('popover') && typeof el.showPopover === 'function') el.showPopover();
				else setShown(id, true);
			},
			close: function (from) {
				var el = typeof from === 'string' ? byId(from) : (from && from.closest ? from.closest('dialog,[popover]') : null);
				if (!el) return;
				if (typeof el.close === 'function' && el.tagName === 'DIALOG') el.close();
				else if (el.hasAttribute('popover') && typeof el.hidePopover === 'function') el.hidePopover();
				else if (el.id) setShown(el.id, false);
			}
		};
		// tabs are the part "tabs" (a data-tabs group loads it, xon.triggers): the first call loads it
		['tab', 'tabKey'].forEach(function (name) { ui[name] = function () { var a = arguments; return xon.part('tabs').then(function (p) { return p[name].apply(p, a); }); }; });
		['toggle', 'show', 'hide', 'open', 'close', 'tab', 'tabKey'].forEach(function (name) {
			xon.registry.register('xon.ui.' + name, ui[name], { auto: true, owner: ui });
		});

		function controls(el, id, popup) {
			var target = byId(id);
			if (!el.hasAttribute('aria-controls')) el.setAttribute('aria-controls', id);
			if (popup) { if (!el.hasAttribute('aria-haspopup')) el.setAttribute('aria-haspopup', 'dialog'); }
			else if (!el.hasAttribute('aria-expanded')) el.setAttribute('aria-expanded', target && shown(target) ? 'true' : 'false');
		}
		/** Translate the plain-word attributes of one element and bind them. Runs once per element. */
		function bind(el) {
			if (wired.has(el)) return;
			wired.add(el);
			var attrs = el.attributes, tag = el.tagName;
			if (tag.indexOf('-') > 0 && !global.customElements.get(tag.toLowerCase())) partBinds('components', el);
			if (B.level1.off(el)) return;
			for (var i = attrs.length - 1; i >= 0; i--) {
				var name = attrs[i].name;
				if (name.charCodeAt(0) !== 100 || name.charCodeAt(4) !== 45 || name === 'data-xon') continue; // "data-"
				var v = attrs[i].value.trim(), word = name.slice(5), tokens = null;
				if (TRIGGERS[name]) partBinds(TRIGGERS[name], el);
				else if (PREFIXES[word.split('-')[0]] === 1) xon.part(word.split('-')[0]).then(undefined, function () { });
				if (word === 'swap' && v === 'morph') xon.part('morph').then(undefined, function () { });
				switch (word) {
					case 'text': tokens = ':text(' + v + ')'; break;
					case 'model': tokens = ':model(' + v + ')'; break;
					case 'each': tokens = ':each(' + v + ')'; break;
					case 'if': tokens = ':show(' + v + ')'; break;
					case 'toggle': case 'show': case 'hide': case 'open':
						// a value that can not be an id here is another library's (data-toggle="tab", data-show="#panel"): left alone
						if (!ID.test(v) || (OTHERS[v] && !byId(v))) { debug.log(fmt(257, '{0}="{1}" is not the id of an element - left to other scripts', name, v)); break; }
						controls(el, v, word === 'open');
						tokens = '@click$xon.ui.' + word + '(\'' + v + '\', $this)';
						break;
					case 'close':
						if (v && !ID.test(v)) { bad(el, name, v, fmt(242, 'leave it empty inside the <dialog>, or write the id to close')); break; }
						tokens = v ? '@click$xon.ui.close(\'' + v + '\')' : '@click$xon.ui.close($this)';
						break;
					case 'tab':
						if (/xon\.ui\.tab\(/.test(el.getAttribute('data-xon') || '')) break; // the symbol spelling already does it
						if (!ID.test(v)) { bad(el, name, v, fmt(243, 'write the id of the panel this tab shows, like data-tab="prices"')); break; }
						tokens = '@click$xon.ui.tab(\'' + v + '\', $this) @keydown$xon.ui.tabKey($event, $this)';
						break;
					default:
						if (word.indexOf('attr-') === 0 && WORD.test(word.slice(5))) tokens = ':attr(' + word.slice(5) + ', ' + v + ')';
						else if (word.indexOf('class-') === 0 && WORD.test(word.slice(6))) tokens = ':class(' + word.slice(6) + ', ' + v + ')';
						else if (word.indexOf('on-') === 0 && WORD.test(word.slice(3))) {
							// the plain spelling is called by the document listener itself (binder: callPlain)
							if (B.plain(el, attrs[i].value, word.slice(3))) { B.listenFor(word.slice(3)); break; }
							if (!NAME.test(v)) { bad(el, name, v, fmt(247, 'write only the name of your function, like {0}="showMenu" (and offer it with xon.use(showMenu))', name)); break; }
							var mods = '', wait = el.getAttribute('data-wait'), key = el.getAttribute('data-key');
							if (wait !== null) mods += '.debounce(' + (parseInt(wait, 10) || 300) + ')';
							if (el.hasAttribute('data-once')) mods += '.once';
							if (key && /^key/.test(word.slice(3))) {
								key = key === ' ' ? key : key.trim().toLowerCase();
								key = KEYNAMES[key] || key;
								// the value goes into a token: one key name only (enter, esc, a, f2 ...)
								if (!/^[a-z0-9-]+$/.test(key)) { bad(el, 'data-key', el.getAttribute('data-key'), fmt(251, 'write one key name, like data-key="Enter", "Escape" or "a"')); break; }
								mods += '.' + key;
							}
							if (el.hasAttribute('data-confirm')) mods += '.confirm';
							tokens = '@' + word.slice(3) + mods + '$' + v + '($event, $this)';
						}
				}
				if (tokens !== null) B.bindTokens(el, tokens, name);
			}
		}

		// what the wiring pass looks for (events on these also wake them at event time)
		// (data-on-<a common event> is left out: the document listens for those from the start and calls them itself)
		// (data-wait / data-key / data-once / data-confirm change a data-on-*: those are bound in the wiring pass, so a
		// mistake in them is reported at once)
		var WORDS = 'text model each if tab toggle show hide open swap wait key once confirm'.split(' ').concat(Object.keys(TRIGGERS).map(function (a) { return a.slice(5); }));
		B.level1.selector = WORDS.map(function (w) { return '[data-' + w + ']'; }) + ',:not(:defined)';
		// The attributes found by the start of their NAME (data-attr-*, data-class-* ...): CSS can not select them, and
		// an XPath query over 10,000 elements took 15-20 ms. The serialized markup is read once instead, the names in
		// it collected (a mention in a text is harmless: it selects nothing), and the elements found with one CSS query.
		// The wiring pass of the whole page finds the plain words this way too: the selector above over 10,000
		// elements took 5-8 ms (Firefox, Chrome); a query of only the names the page uses takes next to nothing.
		var EXTRA_NAMES = new RegExp('\\sdata-(?:(?:attr|class|' + Object.keys(PREFIXES).join('|') + ')-[\\w:.-]+|' + WORDS.join('|') + '|on-(?!(?:click|submit|input|change|keydown|keyup|focusin|focusout|mouseover|touchstart)[=\\s>/])[\\w:.-]+|(on-[\\w:.-]+)="(?![A-Za-z_$][\\w$]*(?:\\.[A-Za-z_$][\\w$]*)*")([^"&{\\\\\\n]*)")(?=[=\\s>/])', 'gi');
		B.level1.extra = function (root, text) {
			var out = [], found, node, names = {}, list = [], html = text || (root.nodeType === 9 ? root.documentElement.outerHTML : root.innerHTML);
			// (a fragment has no innerHTML: the markup of its elements)
			if (typeof html !== 'string') { html = ''; for (node = root.firstChild; node; node = node.nextSibling) html += node.outerHTML || ''; }
			// (and a data-on-* of a common event whose value is not a plain name - data-on-click="hit()": bound now, so
			// the mistake is reported at load, not at the first click)
			html.replace(EXTRA_NAMES, function (m, n, v) { m = n ? '[data-' + CSS.escape(n) + '="' + CSS.escape(v) + '"]' : '[' + CSS.escape(m.slice(1).toLowerCase()) + ']'; if (names[m] !== 1) { names[m] = 1; list.push(m); } });
			if (!list.length) return out;
			found = root.querySelectorAll(list.join(','));
			for (var i = 0; i < found.length; i++) {
				node = found[i];
				out.push(node);
				// an event the document does not listen for yet (data-on-chosen): listen now
				for (var a = 0; a < node.attributes.length; a++) if (node.attributes[a].name.indexOf('data-on-') === 0) B.listenFor(node.attributes[a].name.slice(8));
			}
			return out;
		};
		B.level1.bind = bind;
		// at event time: an element with no plain word other than data-on-<event>="name" (called by the document
		// listener itself) is not bound at all - the first click on one of 10,000 buttons does no wiring
		B.level1.event = function (e, el) {
			if (wired.has(el)) return;
			if (el.tagName.indexOf('-') > 0) return bind(el);
			for (var a = el.attributes, i = 0; i < a.length; i++) {
				var n = a[i].name;
				if (n.charCodeAt(0) === 100 && n.charCodeAt(4) === 45 && n !== 'data-xon' && !(n.charCodeAt(5) === 111 && n.charCodeAt(6) === 110 && n.charCodeAt(7) === 45 && B.plain(el, a[i].value, n.slice(8)))) return bind(el);
			}
		};
		xon.words = { bind: bind };
		/* >>> XON-DASHBOARD-START */
		// the dashboard build: an element written in a classic form (data-xon="&template", "&onload" ..., data-require) is
		// the classic layer's - its data-show, data-load, data-toggle ... mean what they meant there, never a plain word
		var coreOff = B.level1.off;
		B.level1.off = function (el) { return /^\s*&/.test(el.getAttribute('data-xon') || '') || el.hasAttribute('data-require') || coreOff(el); };
		/* <<< XON-DASHBOARD-END */
	})();


	// -------------------------------------------------------------------------
	// 11a. ROUTER - navigation without a page load is the part "router" (parts/xon.router.js).
	//   The core keeps the hooks and loads the part the first time a page has a navigation
	//   container (data-instant, data-load-into, data-xon-boost) or a "~/" route, or a script
	//   calls a method below. Until then every method answers with a Promise of its result.
	// -------------------------------------------------------------------------
	xon.router = (function () {
		var hooks = { navigate: [], change: [] };
		var api = {
			target: null,
			hooks: hooks,
			/** on('navigate', fn): before a navigation (return false to take it over); on('change', fn): after the URL changed */
			on: function (type, fn) {
				if (!hooks[type] || typeof fn !== 'function') return function () { };
				hooks[type].push(fn);
				return function () { api.off(type, fn); };
			},
			off: function (type, fn) {
				var i = hooks[type] ? hooks[type].indexOf(fn) : -1;
				if (i > -1) hooks[type].splice(i, 1);
			}
		};
		'init go push markActive normalize getCurrent enable setBase routeTo'.split(' ').forEach(function (name) {
			api[name] = function () {
				var args = arguments;
				return xon.part('router').then(function (router) { return router[name].apply(router, args); });
			};
		});
		return api;
	})();

	// -------------------------------------------------------------------------
	// 11b. DOM - class / visibility helpers and THE output layer.
	//      `target` is an element, a selector, or a list of elements; selectors
	//      are queried live (no cache).
	//
	//      setContent(target, value)  writes TEXT (a string is never parsed as markup)
	//      setHTML(target, html, { level })  is the one way markup gets in:
	//         parse inertly -> sanitize for the level -> move the nodes in
	// -------------------------------------------------------------------------
	var D = xon.dom = (function () {
		var htmlMarks = new WeakMap(); // objects made by xon.html() -> sanitizer profile

		function resolve(target) {
			if (!target) return [];
			if (typeof target === 'string') {
				try { return slice.call(document.querySelectorAll(target)); } catch (e) { debug.warn(fmt(212, 'Bad selector: {0}', target)); return []; }
			}
			if (target.nodeType) return [target];
			if (typeof target.length === 'number') return slice.call(target);
			return [];
		}
		function classes(className) { return String(className === undefined || className === null ? '' : className).split(/\s+/).filter(Boolean); }
		function eachClass(method) {
			return function (className, target) {
				var names = classes(className), els = resolve(target), count = 0;
				for (var i = 0; i < els.length; i++) {
					if (!els[i] || !els[i].classList) continue;
					for (var n = 0; n < names.length; n++) els[i].classList[method](names[n]);
					count++;
				}
				return count;
			};
		}
		function eachElement(fn) {
			return function (target) {
				var els = resolve(target);
				for (var i = 0; i < els.length; i++) if (els[i]) fn(els[i]);
				return els.length;
			};
		}
		/** Scripts that came through the HTML parser do not run: re-create them (trusted markup only). */
		function runScripts(nodes) {
			nodes.forEach(function (root) {
				if (root.nodeType !== 1) return;
				var scripts = root.localName === 'script' ? [root] : slice.call(root.querySelectorAll('script'));
				scripts.forEach(function (old) {
					var script = document.createElement('script');
					for (var i = 0; i < old.attributes.length; i++) {
						var name = old.attributes[i].name, value = old.attributes[i].value;
						// (under Trusted Types: of this site only - XON256, reported; the script is left out)
						if (name === 'src') try { script.src = policy ? policy.createScriptURL(value) : value; } catch (e) { report('security', e); return; }
						else script.setAttribute(name, value);
					}
					if (!old.src) script.text = policy ? policy.createScript(grant = old.textContent) : old.textContent;
					if (old.parentNode) old.parentNode.replaceChild(script, old);
				});
			});
		}
		/**
		 * Put nodes (a DocumentFragment or one Node) at the place a swap strategy names:
		 * inner (default) | replace | append | prepend | before | after.
		 */
		function place(el, content, swap) {
			var parent = el.parentNode;
			switch (swap) {
				case 'append': el.appendChild(content); break;
				case 'prepend': el.insertBefore(content, el.firstChild); break;
				case 'before': if (parent) parent.insertBefore(content, el); break;
				case 'after': if (parent) parent.insertBefore(content, el.nextSibling); break;
				case 'replace': if (parent) parent.replaceChild(content, el); break;
				// keyed morphing (the part "morph"): nodes that did not change stay, focus and typed text survive
				case 'morph':
					if (xon.parts.morph) xon.parts.morph.morph(el, content);
					else xon.part('morph').then(function (morph) { morph.morph(el, content); }, function () { el.textContent = ''; el.appendChild(content); xon.binder.mount(el, false); });
					break;
				default: el.textContent = ''; el.appendChild(content);
			}
		}

		var api = {
			resolve: resolve,
			/** document.querySelectorAll - always the current result. */
			all: function (selector) { return document.querySelectorAll(selector); },
			addClass: eachClass('add'),
			removeClass: eachClass('remove'),
			toggleClass: eachClass('toggle'),
			/** true when the (first) target carries the class. */
			hasClass: function (className, target) {
				var el = resolve(target)[0];
				return !!el && !!el.classList && el.classList.contains(className);
			},
			show: eachElement(function (el) { el.style.display = 'block'; }),
			hide: eachElement(function (el) { el.style.display = 'none'; }),
			toggle: eachElement(function (el) {
				var view = el.ownerDocument.defaultView;
				if (view.getComputedStyle(el, null).display === 'none') {
					el.style.display = '';
					// still hidden by a stylesheet rule -> force it visible
					if (view.getComputedStyle(el, null).display === 'none') el.style.display = 'block';
				} else {
					el.style.display = 'none';
				}
			}),
			remove: eachElement(function (el) { if (el.parentNode) el.parentNode.removeChild(el); }),

			/**
			 * THE way markup gets into the page. options.level decides how much it may do:
			 *   'strict'   (default) unknown origin: allowlist sanitizer; no data-*, style or controls
			 *   'template' same-origin author markup: nothing that runs on its own (no <script>,
			 *              on*, script URLs); data-xon stays and can be bound (options.render)
			 *   'trusted'  the application's own markup, as it is; with options.scripts === true
			 *              its <script>s are executed
			 * options.swap: inner (default) | replace | append | prepend | before | after.
			 * Returns the inserted top-level elements.
			 */
			setHTML: function (target, html, options) {
				options = options || {};
				var level = options.level === 'trusted' || options.level === 'template' ? options.level : 'strict';
				var swap = options.swap || (options.mode === 'append' ? 'append' : 'inner');
				var els = resolve(target), inserted = [];
				html = (html === undefined || html === null) ? '' : String(html);
				for (var i = 0; i < els.length; i++) {
					var fragment;
					if (level === 'trusted') {
						var box = document.createElement('template');
						sink(box, html);
						fragment = box.content;
					} else {
						fragment = S.sanitize(html, level);
					}
					// the parsed nodes are moved in, never serialized again: nothing can change on a second parse
					var nodes = slice.call(fragment.childNodes);
					place(els[i], fragment, swap);
					if (level === 'trusted' && options.scripts === true) runScripts(nodes);
					for (var n = 0; n < nodes.length; n++) {
						if (nodes[n].nodeType !== 1) continue;
						inserted.push(nodes[n]);
						if (options.render && level !== 'strict' && nodes[n].isConnected) xon.binder.mount(nodes[n]);
					}
				}
				return inserted;
			},
			/** Mark a string as HTML for setContent / a "~>" target: xon.html(markup[, 'template']). It is sanitized on output. */
			html: function (markup, profile) {
				var mark = Object.freeze({ toString: function () { return String(markup); } });
				htmlMarks.set(mark, profile === 'template' ? 'template' : 'strict');
				return mark;
			},
			/**
			 * Put a value into the target(s) - as TEXT, whatever it contains. The explicit
			 * forms: a DOM Node is inserted (cloned), a value made by xon.html(...) is
			 * sanitized HTML, an object is shown as JSON. swap: inner (default) | replace |
			 * append | prepend | before | after.
			 */
			setContent: function (target, content, swap) {
				var els = resolve(target);
				for (var i = 0; i < els.length; i++) {
					var el = els[i];
					if (content !== null && content !== undefined && typeof content === 'object' && htmlMarks.has(content)) {
						api.setHTML(el, String(content), { level: htmlMarks.get(content), render: true, swap: swap });
						continue;
					}
					var node;
					if (content === null || content === undefined) node = document.createTextNode('');
					else if (content.nodeType) node = content.cloneNode(true);
					else if (typeof content === 'object') node = document.createTextNode(JSON.stringify(content, null, 2));
					else node = document.createTextNode(String(content));
					place(el, node, swap);
				}
				return els.length;
			},
			/* >>> XON-DASHBOARD-START */
			/** <img onerror> fallback: swap in src once (deferred, so a failing fallback cannot loop tightly). */
			imageError: function (image, src) {
				global.setTimeout(function () { image.src = src; }, 10);
			}
			/* <<< XON-DASHBOARD-END */

		};
		return api;
	})();

	// -------------------------------------------------------------------------
	// 12a. PUBLIC TOP-LEVEL API
	// -------------------------------------------------------------------------
	xon.loadScript = L.loadScript;
	xon.requireScript = L.requireScript;
	xon.loadStyle = L.loadStyle;
	/* >>> XON-DASHBOARD-START */
	// older names, kept for the dashboard: type check, JSON loader, path lookup, query shortcuts
	xon.isFunction = U.isFunction;
	xon.loadJSON = L.loadJSON;
	/** Dotted path lookup; null when a step is missing. */
	xon.getNestedProperty = function (obj, path) {
		if (!path || !obj) return obj;
		var value = U.get(obj, path);
		return value === undefined ? null : value;
	};
	xon.by = function (s) { return document.querySelector(s); };
	xon.byAll = function (s) { return document.querySelectorAll(s); };
	xon.byId = function (s) { return document.getElementById(s); };
	xon.byClass = function (s) { return document.getElementsByClassName(s); };
	xon.byTag = function (s) { return document.getElementsByTagName(s); };

	/* <<< XON-DASHBOARD-END */

	/** xon.store(name[, init]) - named reactive stores (xon.reactivity.store). */
	xon.store = xon.reactivity.store;
	/** Run pending reactive updates now instead of in the next microtask. */
	/** Finish everything that is pending now: queued wiring of new markup, then the data updates. */
	xon.flush = function () { xon.binder.settle(); xon.reactivity.flush(); };
	/** xon.register(name, fn) / xon.allow(namespace) - what markup may call (xon.registry). */
	xon.register = xon.registry.register;
	/**
	 * xon.use(showMenu, search) - "the page may call these". The name of each function is
	 * the name markup uses: data-on-click="showMenu". Also xon.use({ name: fn }) and
	 * xon.use('name', fn). xon.use.auto(loadNews) offers a function that may also run by
	 * itself (when the page opens, on a timer) - only for functions that just read.
	 */
	var useAll = function (args, auto) {
		var options = auto ? { auto: true } : undefined;
		if (typeof args[0] === 'string') return xon.registry.register(args[0], args[1], options);
		for (var i = 0; i < args.length; i++) {
			var item = args[i];
			if (typeof item === 'function') {
				if (!item.name) { report('bind', fmt(239, 'xon.use() needs a named function - write  function showMenu() { }  or  xon.use(\'showMenu\', fn)')); continue; }
				xon.registry.register(item.name, item, options);
			} else if (item && typeof item === 'object') {
				for (var key in item) if (hasOwn.call(item, key) && typeof item[key] === 'function') xon.registry.register(key, item[key], options);
			}
		}
		return xon;
	};
	xon.use = function () { return useAll(arguments, false); };
	xon.use.auto = function () { return useAll(arguments, true); };
	/**
	 * xon.data('cart', { count: 0 }) - named data the page shows; change it and the page
	 * follows. xon.data('cart') reads it. Options: { save: 'local' } keeps it in this
	 * browser between visits; { sync: true } keeps the tabs of this site in step (part "live").
	 */
	xon.data = function (name, init, options) {
		if (init === undefined) return xon.reactivity.store(name);
		var key = 'xon:' + name, saved = null;
		if (options && options.save === 'local') {
			try { saved = S.parseJSON(global.localStorage.getItem(key) || 'null'); } catch (e) { saved = null; }
			if (saved && typeof saved === 'object') init = saved;
		}
		var store = xon.reactivity.store(name, init);
		if (options && options.save === 'local') xon.reactivity.effect(function () { try { global.localStorage.setItem(key, JSON.stringify(store)); } catch (e) { } });
		if (options && options.sync && HAS_DOM) xon.part('live').then(function (live) { if (live.sync) live.sync(name); }, function () { });
		return store;
	};
	/** xon.calc('cart.total', function (cart) { return ... }) - a value worked out from data, readable like data */
	xon.calc = function (name, fn) {
		var owner = String(name).split('.')[0];
		return xon.reactivity.computed(name, function () { return fn(xon.reactivity.store(owner)); });
	};
	xon.watch = xon.reactivity.watch;
	/** xon.validate(markup or element) -> Promise of a list of problems in plain English, each with the fix (part "lint") */
	xon.validate = function (markup) { return xon.part('lint').then(function (lint) { return lint.check(markup); }); };
	/**
	 * THE NATIVE HAND-OVER TABLE: what the browser does itself, so XON does not. true = the browser has it and
	 * XON uses it; false = XON's fallback (or nothing). Checked once, by feature detection, never by browser name.
	 *   dialog / popover    data-open, data-close: showModal() / showPopover() (focus trap, Esc, top layer)
	 *   viewTransitions     data-transition on a navigation container animates the swap (part "router")
	 *   navigation          the Navigation API is present (the router keeps the History API: it works everywhere)
	 *   schedulerYield / postTask / idleCallback   long work is cut into slices that let the browser breathe
	 *   intersectionObserver  @visible, data-when-visible;  trustedTypes  the one "xon" policy
	 *   eventSource / webSocket / broadcastChannel / serviceWorker   parts "live" and "offline"
	 *   has / reducedMotion   CSS :has(); the reader asked for less motion (no transitions then)
	 * Helpers: xon.native.transition(fn) runs fn inside a View Transition when there is one (and motion is
	 * welcome), else right away; xon.native.yield() -> a Promise that resolves after the browser had a turn.
	 */
	var motion = HAS_DOM && typeof global.matchMedia === 'function' ? global.matchMedia('(prefers-reduced-motion: reduce)') : null;
	xon.native = HAS_DOM ? {
		dialog: typeof global.HTMLDialogElement === 'function',
		popover: !!global.HTMLElement && 'popover' in global.HTMLElement.prototype,
		viewTransitions: typeof document.startViewTransition === 'function',
		navigation: !!global.navigation,
		schedulerYield: !!global.scheduler && typeof global.scheduler.yield === 'function',
		postTask: !!global.scheduler && typeof global.scheduler.postTask === 'function',
		idleCallback: typeof global.requestIdleCallback === 'function',
		intersectionObserver: typeof global.IntersectionObserver === 'function',
		trustedTypes: !!global.trustedTypes,
		eventSource: typeof global.EventSource === 'function',
		webSocket: typeof global.WebSocket === 'function',
		broadcastChannel: typeof global.BroadcastChannel === 'function',
		serviceWorker: !!global.navigator && 'serviceWorker' in global.navigator,
		has: !!global.CSS && !!global.CSS.supports && global.CSS.supports('selector(:has(*))'),
		get reducedMotion() { return !!motion && motion.matches; },
		transition: function (fn) {
			if (typeof document.startViewTransition !== 'function' || (motion && motion.matches)) { fn(); return null; }
			return document.startViewTransition(fn);
		},
		yield: function () {
			if (global.scheduler && typeof global.scheduler.yield === 'function') return global.scheduler.yield();
			return new Promise(function (resolve) { global.setTimeout(resolve, 0); });
		}
	} : {};
	xon.allow = xon.registry.allow;
	/** xon.html(markup): mark a handler result as (sanitized) HTML - see xon.dom.setContent. */
	xon.html = D.html;

	/**
	 * xon.config({ debug, path, api, allow, trust, allowOrigins, assetVersion, assetVersions })
	 *   path: '/app'             URL prefix of the application; includes may not leave it
	 *   allow: ['xonry']         namespaces markup may call into (xon.registry.allow)
	 *   trust: ['layers/']       include locations whose scripts may run (xon.include.trust)
	 *   allowOrigins: ['https://cdn.example']   other origins includes may load from
	 */
	xon.config = function (options) {
		if (!U.isPlainObject(options)) {
			if (options != null) report('security', fmt(223, 'xon.config() takes a plain object like { debug: true } - this value was ignored'));
			return xon;
		}
		// every option has one type: anything else is reported and ignored (never turned into a string)
		var typed = function (name, ok) {
			if (options[name] === undefined) return false;
			if (ok(options[name])) return true;
			report('security', fmt(224, 'xon.config: the option "{0}" has the wrong type - it was ignored', name));
			return false;
		};
		var str = function (v) { return typeof v === 'string'; }, strs = function (v) { return typeof v === 'string' || (Array.isArray(v) && v.every(str)); };
		if (typed('debug', function (v) { return typeof v === 'boolean'; })) debug.toggle(options.debug);
		if (typed('path', str)) xon.path = options.path.replace(/\/+$/, '');
		if (typed('api', function (v) { return typeof v === 'string' || typeof v === 'function'; })) xon.api = options.api;
		if (typed('parts', str)) {
			// the parts are scripts: only from this site (or the site the core itself came from)
			var where = ours(options.parts.replace(/\/?$/, '/'));
			if (where) xon.partsBase = where.href;
			else report('security', fmt(225, 'xon.config: the parts folder must be on this site - "{0}" was ignored', options.parts));
		}
		/* >>> XON-DASHBOARD-START */
		// cache keys of the dashboard's assets (versionedURL is a dashboard function)
		if (typed('assetVersion', function (v) { return typeof v === 'string' || typeof v === 'number'; })) L.version = options.assetVersion;
		if (typed('assetVersions', U.isPlainObject)) L.versions = options.assetVersions;
		/* <<< XON-DASHBOARD-END */
		if (typed('autoInit', function (v) { return typeof v === 'boolean'; })) config.autoInit = options.autoInit;
		if (typed('words', function (v) { return v === !!v || v === 'scoped'; })) config.words = options.words;
		// the settings of the part "offline" (read by the part: the worker address never comes from markup)
		if (typed('offline', U.isPlainObject)) xon.config.offline = Object.assign({}, options.offline);
		if (typed('allow', strs)) [].concat(options.allow).forEach(function (ns) { xon.registry.allow(ns); });
		if (typed('trust', strs)) [].concat(options.trust).forEach(function (prefix) { xon.include.trust(prefix); });
		if (typed('allowOrigins', strs)) [].concat(options.allowOrigins).forEach(function (origin) {
			try { origin = new global.URL(origin).origin; } catch (e) { return; }
			if (origin !== 'null' && xon.config.allowOrigins.indexOf(origin) === -1) xon.config.allowOrigins.push(origin);
		});
		return xon;
	};
	/** Origins (besides this one) that includes may load from. Empty = same-origin only. */
	xon.config.allowOrigins = [];

	/**
	 * Start (idempotent): router, first render, and the observer that binds content
	 * inserted later and tears down content that is removed. Runs by itself when the
	 * DOM is ready unless xonConfig.autoInit === false / <script data-autoinit="false">.
	 */
	xon.init = function (options) {
		if (options) xon.config(options);
		if (xon.initialized || !HAS_DOM) return xon;
		xon.initialized = true;
		var started = global.performance ? global.performance.now() : 0;
		// debug mode: performance marks / measures "xon:init" (DevTools > Performance > Timings)
		var perf = debug.enabled && global.performance && global.performance.mark ? global.performance : null;
		if (perf) perf.mark('xon:init:start');
		// navigation without a page load: the part "router", when the page has a navigation container
		if (xon.parts.router || document.querySelector('[data-xon-boost],[data-instant],[data-load-into],a[data-xon-route]') || (global.history.state && global.history.state.xon)) xon.part('router').then(function (router) { router.init(); }, function () { });
		xon.binder.start();
		xon.binder.observe();
		if (perf) { perf.mark('xon:init:end'); try { perf.measure('xon:init', 'xon:init:start', 'xon:init:end'); } catch (e) { } }
		if (debug.enabled) debug.log(fmt(213, 'XON {0} initialised in {1} ms', xon.version, ((global.performance ? global.performance.now() : 0) - started).toFixed(2)));
		/* >>> XON-BOOT-START */
		if (boot) boot.started(xon, replay); // the queued events run now, then xon.ready() resolves
		/* <<< XON-BOOT-END */
		return xon;
	};

	/**
	 * Bind the XON markup of the whole document, or of one element (a selector or the
	 * element; itself included). Idempotent. Needed for the classic & forms, components
	 * and data-require (their data usually arrives after the markup); plain data-xon
	 * tokens in inserted content are also bound automatically.
	 */
	xon.render = function (target) {
		if (target === undefined || target === null || target === '') return xon.binder.mount(null);
		var el = target;
		if (typeof target === 'string') {
			try { el = document.querySelector(target); } catch (e) { el = null; }
		}
		if (!el) { debug.warn(fmt(214, 'render: element not found: {0}', target)); return 0; }
		return xon.binder.mount(el);
	};
	xon.mount = xon.render;
	/** Remove everything XON attached to el and its descendants (listeners, effects, timers, requests). */
	xon.destroy = function (target) {
		var count = 0;
		D.resolve(target).forEach(function (el) { count += xon.binder.destroy(el); });
		return count;
	};

	// the only handlers markup can call without the application registering anything:
	// class and visibility switches on elements of this page
	['addClass', 'removeClass', 'toggleClass', 'show', 'hide', 'toggle'].forEach(function (name) {
		xon.registry.register('xon.dom.' + name, D[name], { auto: true, owner: D });
	});

	// the core's own loaders, request helpers and HTML sinks can never be reached from markup,
	// whatever namespace an application allows
	xon.registry.deny(L.loadScript, L.requireScript, L.loadStyle, L.requireStyle, H.request,
		xon.include.load, D.setHTML, D.html, xon.render, xon.init, xon.config, xon.registry.register, xon.registry.allow, xon.part, K.parse, K.fmt);

	/* >>> XON-DASHBOARD-START */
	// every member defined up to here belongs to the core: a component may not take its name
	C.reserved = new Set(Object.keys(xon).concat(['compat', 'deprecated']));
	/* <<< XON-DASHBOARD-END */

	// component namespaces defined before the core loaded (xon = { modals: ... }) are kept
	var previous = global.xon;
	/* >>> XON-BOOT-START */
	if (boot) previous = boot.own; // only what the page itself put on xon before (the boot's own stand-ins are not kept)
	/* <<< XON-BOOT-END */
	if (U.isPlainObject(previous)) {
		Object.keys(previous).forEach(function (key) { if (!(key in xon)) xon[key] = previous[key]; });
	}

	if (typeof module === 'object' && module && module.exports) module.exports = xon;
	if (HAS_DOM) {
		global.xon = xon;
		/* >>> XON-DASHBOARD-START */
		global.xonRegister = xon.registry.register;
		global.xonAllowNamespace = xon.registry.allow;
		global.xonRegisterNamespace = xon.registry.allow;
		/* <<< XON-DASHBOARD-END */
	}

	/* >>> XON-DASHBOARD-START */
	/* =========================================================================
	 * >>> XON-COMPAT-START
	 * 12b. COMPAT - the flat API of the first XON (TEMPORARY).
	 *
	 * Thin aliases onto the namespaces above, so code written against the old
	 * core keeps working while it is migrated. Nothing outside this block uses
	 * it: when the last caller is gone, delete everything between the
	 * XON-COMPAT-START and XON-COMPAT-END markers (and xon.compat-map.json).
	 *
	 * Every alias reports through xon.deprecated(name, replacement):
	 *   - xon.compat.hits[name] counts the calls (always; read it in a test run),
	 *   - with xon.debug on it warns once per name.
	 * The old -> new table lives in xon.compat.map and, with argument notes, in
	 * docs/compat-map.json.
	 * ====================================================================== */
	if (HAS_DOM) (function () {
		var compat = xon.compat = { hits: {}, warned: {}, map: {} };

		xon.deprecated = function (name, replacement) {
			compat.hits[name] = (compat.hits[name] || 0) + 1;
			if (debug.enabled && !compat.warned[name]) {
				compat.warned[name] = true;
				debug.warn(fmt(215, 'deprecated: {0} -> {1}', name, replacement));
			}
		};
		function alias(name, replacement, fn) {
			var full = 'xon.' + name;
			compat.map[full] = replacement;
			xon[name] = function () {
				xon.deprecated(full, replacement);
				return fn.apply(this, arguments);
			};
		}

		// DOM: the old helpers take (element, className) - xon.dom takes (className, target)
		alias('addClass', 'xon.dom.addClass(className, el)', function (el, className) { return D.addClass(className, el); });
		alias('removeClass', 'xon.dom.removeClass(className, el)', function (el, className) { return D.removeClass(className, el); });
		alias('toggleClass', 'xon.dom.toggleClass(className, el)', function (el, className) { return D.toggleClass(className, el); });
		alias('hasClass', 'xon.dom.hasClass(className, el)', function (el, className) { return D.hasClass(className, el); });
		alias('show', 'xon.dom.show(el)', D.show);
		alias('hide', 'xon.dom.hide(el)', D.hide);
		alias('toggle', 'xon.dom.toggle(el)', D.toggle);
		alias('removeElement', 'xon.dom.remove(el)', D.remove);
		alias('imageError', 'xon.dom.imageError(image, src)', D.imageError);
		alias('byTagName', 'xon.byTag(name)', xon.byTag);

		// requests
		alias('commandURL', 'xon.http.commandURL(type, controller, option)', H.commandURL);
		alias('submitForm', 'xon.http.submitForm(formData, url, fn)', H.submitForm);
		alias('submitFormText', 'xon.http.submitFormText(formData, url, fn)', H.submitFormText);
		alias('requestFailed', 'xon.http.requestFailed(status, url)', H.requestFailed);
		alias('formDataToString', 'xon.http.formDataToString(formData)', H.formDataToString);
		compat.map['xon.csrf_token'] = 'xon.security.csrfToken() / xon.security.setCsrfToken(token)';
		Object.defineProperty(xon, 'csrf_token', {
			configurable: true, enumerable: true,
			get: function () { xon.deprecated('xon.csrf_token', compat.map['xon.csrf_token']); return S.csrfToken(); },
			set: function (token) { xon.deprecated('xon.csrf_token', compat.map['xon.csrf_token']); S.setCsrfToken(token); }
		});

		// loader
		alias('requireStyle', 'xon.loader.requireStyle(src)', L.requireStyle);
		alias('versionedURL', 'xon.loader.versionedURL(src)', L.versionedURL);

		// templates / data islands
		alias('readJSON', 'xon.template.readJSON(id)', xon.template.readJSON);
		alias('interpolate', 'xon.template.interpolate(code, values, keys, raw)', xon.template.interpolate);
		alias('islandText', 'xon.template.islandText(node)', xon.template.islandText);
		alias('triggerClick', 'xon.binder.triggerClick(el)', xon.binder.triggerClick);

		// escaping
		alias('esc', 'xon.security.esc(value)', S.esc);
		alias('decodeEntities', 'xon.security.decodeEntities(value)', S.decodeEntities);

		// functions by name, type checks, small utilities
		// existence only (nothing is called): a registered handler, or - as the old helper was used to
		// test for a loaded library - a global function of that plain name
		alias('isFunctionExist', 'xon.utils.functionExists(name) / typeof window.Name', function (name) {
			return U.functionExists(name) || (/^[A-Za-z_$][\w$]*$/.test(String(name)) && hasOwn.call(global, name) && typeof global[name] === 'function');
		});
		alias('executeFunctionByName', 'xon.utils.exec(name, context, arg)', U.exec);
		alias('lazyFunctionLoad', 'xon.utils.whenFunction(name, context, arg, timeout)', U.whenFunction);
		alias('getURLParamValue', 'xon.utils.urlParam(name)', U.urlParam);
		alias('microTimer', 'xon.utils.timer(start)', function (start) { var t = U.timer(start); return start ? undefined : t; });
		alias('isObject', 'xon.utils.isObject(value)', U.isObject);
		alias('isNumeric', 'xon.utils.isNumeric(value)', U.isNumeric);
		alias('isJson', 'xon.utils.isJson(text)', U.isJson);
		alias('isElement', 'xon.utils.isElement(value)', U.isElement);
		alias('isArray', 'Array.isArray(value)', Array.isArray);

		// xon.render("someId"): the old core took a bare element id and bound its descendants only.
		// The core takes a selector, so a bare word that is an id is translated here.
		var coreRender = xon.render;
		compat.map['xon.render(id)'] = 'xon.render("#id")';
		xon.render = function (target) {
			if (typeof target === 'string' && /^[A-Za-z0-9_-]+$/.test(target)) {
				var byId = document.getElementById(target);
				if (byId) {
					xon.deprecated('xon.render(id)', compat.map['xon.render(id)']);
					return xon.binder.mount(byId, false);
				}
			}
			return coreRender(target);
		};

		// globals of the old core: a(value) = console.log, now behind the debug flag
		compat.map.a = 'xon.debug.log(value)';
		global.a = function (value) { xon.deprecated('a', compat.map.a); debug.log(value); };
		compat.map.a2 = 'xon.debug.log(value)';
		global.a2 = function (value) {
			xon.deprecated('a2', compat.map.a2);
			if (value && typeof value === 'object') {
				var out = '';
				for (var key in value) out += key + ': ' + value[key] + '; ';
				debug.log(out);
			} else {
				debug.log(value);
			}
		};
		compat.map['Array.prototype.inArray'] = 'array.includes(value)';
		if (!Array.prototype.inArray) {
			Object.defineProperty(Array.prototype, 'inArray', {
				value: function (value) { xon.deprecated('Array.prototype.inArray', 'array.includes(value)'); return this.indexOf(value) > -1; },
				enumerable: false, configurable: true, writable: true
			});
		}
	})();
	/* <<< XON-COMPAT-END */
	/* <<< XON-DASHBOARD-END */

	// -------------------------------------------------------------------------
	// 12c. STARTUP
	//      window.xonConfig = { path, debug, allow, trust, autoInit, ... } before the script, or
	//      <script src="xon.js" data-path="/app" data-allow="app" data-trust="layers/" data-debug>.
	// -------------------------------------------------------------------------
	if (selfScript && selfScript.dataset) {
		var tag = selfScript.dataset, list = function (v) { return String(v).split(/[\s,]+/).filter(Boolean); };
		if (tag.path !== undefined && config.path === undefined) config.path = tag.path;
		if (tag.debug !== undefined && config.debug === undefined) config.debug = tag.debug !== 'false';
		if (tag.autoinit === 'false' && config.autoInit === undefined) config.autoInit = false;
		if (tag.allow !== undefined && config.allow === undefined) config.allow = list(tag.allow);
		if (tag.trust !== undefined && config.trust === undefined) config.trust = list(tag.trust);
	}
	xon.config(config);
	/** xon.ready(fn) -> Promise of xon (the boot build: once the engine runs; the core: at once) - one page, both builds */
	xon.ready = function (fn) { return Promise.resolve(xon).then(fn); };
	/* >>> XON-BOOT-START */
	// the API calls the page made to the boot (xon.use, xon.data ...) run now, in their order, before the start
	if (boot) boot.arrive(xon);
	/* <<< XON-BOOT-END */

	if (HAS_DOM && config.autoInit !== false) {
		if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { xon.init(); });
		else xon.init();
	}
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
