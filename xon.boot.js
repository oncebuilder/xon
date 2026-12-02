/*! XON 2.1.2 boot | (c) 2026 Adam Wysocki | MIT License | docs: docs/parts.md (Boot build) */
/*
 * THE BOOT BUILD - dist/xon.boot.min.js, an alternative to dist/xon.min.js (which stays the default).
 *
 * The page gets this small file first. It only LISTENS: it notes the person's presses, sees an event that reaches
 * XON markup, holds back the default action of a link or a form that XON may take over, and QUEUES the event with
 * the facts of its moment (was it trusted? was the person activating the page?). It runs nothing of the page. The
 * engine - the whole core: parser, binder, reactivity, sanitizer, templates, list engine, the same code and build
 * as xon.min.js - follows as the part "engine" (parts/xon.engine.min.js next to this file):
 *
 *   <script src="/js/xon/xon.boot.min.js"></script>                     the engine loads when the page is idle
 *   <script src="/js/xon/xon.boot.min.js" data-engine="use"></script>   ... only when something needs it
 *
 * The engine then takes over: it reads this script tag (data-path, data-allow ...), runs the API calls the page made
 * here (xon.use, xon.data ...) in their order, starts, and runs the queued events - judging each one by the facts of
 * its moment again (docs/security.md: writes still need a real gesture and xon.http.allowWrites). Nothing in markup
 * acts before the engine's checks exist. No eval, nothing inline: CSP script-src 'self' and Trusted Types hold.
 */
(function (global) {
	'use strict';
	var document = global.document, con = global.console || {}, old = global.xon;
	function error() { if (typeof con.error === 'function') con.error.apply(con, ['[XON]'].concat([].slice.call(arguments))); }
	// no DOM (node), or a core / boot that is already here: nothing to do (a DOM element named "xon" - DOM clobbering -
	// is not XON: XON has functions, markup can not make one)
	if (!document || typeof global.addEventListener !== 'function' || (old && typeof old.part === 'function')) return;
	if (typeof Proxy === 'undefined' || typeof WeakMap === 'undefined' || typeof Promise === 'undefined') { error('this browser is not supported (Proxy / WeakMap / Promise missing)'); return; }
	// the script tag of this file: through the real getter, and only when it IS a script element - markup before the
	// tag (<img name="currentScript" data-parts=...>) shadows document.currentScript (DOM clobbering)
	var current = function () { try { var s = Object.getOwnPropertyDescriptor(global.Document.prototype, 'currentScript').get.call(document); return s instanceof global.HTMLScriptElement ? s : null; } catch (e) { return null; } };
	var script = current(), tag = (script && script.dataset) || {};
	var plain = function (v) { return !!v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype; };
	// window.xonConfig counts only as a plain object a script made (markup can not set it: DOM clobbering)
	var cfg = plain(global.xonConfig) ? global.xonConfig : {};
	// when the engine loads: "idle" (default: once the page is parsed and idle) or "use" (only when it is needed)
	var lazy = (tag.engine || cfg.engine) === 'use';
	var parts = tag.parts || (typeof cfg.parts === 'string' ? cfg.parts : '');
	var E = null, H = null, calls = [], queued = [], waits = [], requested = false, started = false, listening = true, failed = false, eng = null;
	var src = script ? script.src : '', own = '';
	try { own = new URL(src).origin; } catch (e) { }
	// a script address is one of this site or of the site this file came from (http / https) - nothing else
	var ours = function (h) { var u = null; try { u = new URL(h, global.location.href); } catch (e) { } return u && /^https?:$/.test(u.protocol) && (u.origin === global.location.origin || u.origin === own) ? u : null; };

	// ---- Trusted Types: the one policy "xon" is made here (the engine's script address needs it) and handed over -
	// to the engine only (see __boot). HTML and script text: refused (XON255) until the engine gives its rule (gate):
	// only what its sanitizer / sink hands over at that moment, and the inline scripts of an include the page trusts
	// with { scripts: true }; script addresses: only this site's or the boot's own (XON256) - docs/security.md
	var policy = null, gate = null, by = function (s) { if (gate) return gate(s); throw new TypeError('XON255: Trusted Types: the policy "xon" takes only markup and script text that XON itself hands over - refused'); };
	if (global.trustedTypes && typeof global.trustedTypes.createPolicy === 'function') {
		try { policy = global.trustedTypes.createPolicy('xon', { createHTML: by, createScript: by, createScriptURL: function (s) { if (ours(s)) return s; throw new TypeError('XON256: Trusted Types: not a script address of this site (or of the site of the xon script): ' + s); } }); }
		catch (e) { error('Trusted Types policy "xon" could not be created (allow it in the trusted-types directive)', e); }
	}
	// ---- until the engine runs: what it would hide (data-if, the row markup of data-each) is not shown with its
	// {blanks}; removed when the engine started - or could not be loaded (then the page is plain HTML)
	var veil = null, html = document.documentElement, had = html.hasAttribute('class');
	if (document.readyState === 'loading' || document.querySelector('[data-if],[data-each]')) try { veil = new global.CSSStyleSheet(); veil.replaceSync('.xon-veil [data-if],.xon-veil [data-each]>*{visibility:hidden}'); html.classList.add('xon-veil'); document.adoptedStyleSheets = document.adoptedStyleSheets.concat(veil); } catch (e) { veil = null; }
	// (the class goes, the sheet stays: a sheet taken away restyles and repaints the whole page - WebKit, Firefox -
	// a class of <html> only the elements its rule names)
	var unveil = function () { if (veil) { html.classList.remove('xon-veil'); if (!had && !html.classList.length) html.removeAttribute('class'); } veil = null; };

	// ---- the person's last own press (what a write must start from): noted from the first moment, kept by the engine
	var press = { target: null, key: false, at: 0 };
	var note = function (e) { if (e.isTrusted) { press.target = e.target; press.key = e.type === 'keydown'; press.at = Date.now(); } };
	document.addEventListener('pointerdown', note, true);
	document.addEventListener('keydown', note, true);

	// ---- the part loader: the engine is a script from this site (or the site this file came from) - nowhere else.
	// Looked for in data-parts, then in the parts folder next to this file.
	function load(again) {
		if (requested || E || failed) return;
		var base = (again !== 1 && parts ? parts.replace(/\/?$/, '/') : src.replace(/[^\/]*$/, '') + 'parts/'), u = ours(base + 'xon.engine.min.js');
		if (!u) return again === 1 || !parts ? fail('XON231: the part "engine" is not on this site: ' + base) : load(1);
		requested = true;
		var s = eng = document.createElement('script'), href = u.origin === global.location.origin ? u.pathname + u.search : u.href;
		s.addEventListener('error', function () {
			requested = false;
			eng = null;
			s.remove();
			if (again !== 1 && parts) return load(1);
			fail('XON233: the part xon.engine.min.js could not be loaded from ' + base + ' - copy the parts folder there (next to the xon script), or say where it is with data-parts="/js/parts/" on the xon script tag');
		});
		s.src = policy ? policy.createScriptURL(href) : href;
		(document.head || document.documentElement).appendChild(s);
	}
	// no engine (offline, not found): the page is plain HTML again - every held link and form does what the browser
	// does without XON, nothing is held any more; reported once (console, xon.onError handlers, "xon:error");
	// when the browser is online again, the engine is tried once more
	function fail(message) {
		if (failed) return;
		failed = true;
		unveil();
		var info = { phase: 'request', message: message, error: new Error(message), token: null, element: null, url: null, status: null };
		error(message);
		calls.forEach(function (c) { if (c[0][0] === 'onError' && !c.off && typeof c[1][0] === 'function') try { c[1][0](info); } catch (e) { error(e); } });
		try { document.dispatchEvent(new global.CustomEvent('xon:error', { bubbles: true, detail: info })); } catch (e) { }
		var list = queued;
		queued = [];
		list.forEach(function (rec) { if (rec.held) native(rec); });
		global.addEventListener('online', function () { failed = false; load(); }, { once: true });
	}
	// what the browser does with a held link / form when XON does not take it: follows the link, sends the form
	// (with the button that sent it). Never through XON: no write of XON is made of it.
	function native(rec) {
		var f = rec.form;
		if (f) {
			if (!f.isConnected) return;
			if (rec.sub && rec.sub.name) { var i = document.createElement('input'); i.type = 'hidden'; i.name = rec.sub.name; i.value = rec.sub.value; f.appendChild(i); }
			global.HTMLFormElement.prototype.submit.call(f);
		} else if (rec.link && rec.link.isConnected) global.location.assign(rec.link.href);
	}

	// ---- trigger detection: does this element (or one around it) carry XON markup - a word, a symbol token, a tag?
	var WORD = /^data-(?:xon(?!-words)|on-|c-on-|text$|model$|each|if$|load|tabs?$|toggle$|show|hide$|open$|close$|wait$|key$|once$|confirm$|swap$|morph$|instant$|live|offline|optimistic|table|rule$|step|errors?-in$|virtual$|enter$|leave$|move$|attr-|class-|sortable$)/;
	// (inside data-xon-words="off" only a symbol token or a tag counts: the plain-word names there are another library's)
	function off(node) { var s = node.closest('[data-xon-words]'); return !!s && s.getAttribute('data-xon-words') === 'off'; }
	function marked(node) {
		var no = node && node.nodeType === 1 && off(node);
		for (; node && node.nodeType === 1; node = node.parentNode) {
			if (node.tagName.indexOf('-') > 0) return true;
			for (var a = node.attributes, i = 0; i < a.length; i++) if (no ? a[i].name === 'data-xon' : WORD.test(a[i].name)) return true;
		}
		return false;
	}
	// ---- the queue: an event on XON markup before the engine is there. Its facts are taken NOW; nothing runs.
	var TYPES = ['click', 'dblclick', 'submit', 'input', 'change', 'keydown', 'keyup'];
	function onEvent(e) {
		var t = e.target, sub = e.submitter, ua = global.navigator && global.navigator.userActivation, c, i, type = e.type;
		if (!listening || failed || !t || !(marked(t.nodeType === 1 ? t : t.parentNode) || (sub && marked(sub)))) return;
		var rec = { e: e, at: Date.now(), active: e.isTrusted === true && (!ua || ua.isActive === true), press: [press.target, press.key, press.at], held: 0, form: null, sub: null, link: null };
		// typing: one record per field and kind is enough (the last input; a key that is not a character stays)
		var typing = type === 'input' || type === 'keyup' || (type === 'keydown' && e.key && e.key.length === 1);
		if (typing) for (i = queued.length - 1; i >= 0; i--) if (queued[i].e.type === type && queued[i].e.target === t && (type === 'input' || String(queued[i].e.key).length === 1)) { queued.splice(i, 1); break; }
		// a full queue: a click / submit takes the place of the oldest typing record; else the event is not queued -
		// and then its default action is not held back either (nothing is lost silently)
		if (queued.length >= 100) {
			for (i = 0; i < queued.length && (queued[i].held || !/^(input|key)/.test(queued[i].e.type)); i++);
			if (typing || i === queued.length) return load();
			queued.splice(i, 1);
		}
		// the default action XON may take over (a link, a form): held back, and done when the engine did not take it
		if (e.cancelable && !e.defaultPrevented) {
			if (type === 'submit') { rec.held = 2; rec.form = t; rec.sub = sub || null; }
			else if (type === 'click' && e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey && t.closest && (c = t.closest('a[href],button,input'))) {
				if (c.tagName === 'A') { rec.held = /^https?:$/.test(c.protocol) && (!c.target || c.target === '_self') && !c.hasAttribute('download') ? 1 : 0; rec.link = c; }
				else if (c.form && (c.type === 'submit' || c.type === 'image')) { rec.held = 1; rec.form = c.form; rec.sub = c; }
			}
			if (rec.held) e.preventDefault();
		}
		queued.push(rec);
		load(); // an event needs the engine now, in both modes
	}
	TYPES.forEach(function (type) { document.addEventListener(type, onEvent); });
	// a queued event, run by the engine (replay sets the facts of its moment around this)
	function fire(rec) {
		var e = rec.e, t = e.target;
		if (rec.held === 2) {
			if (t.isConnected) { if (t.requestSubmit) t.requestSubmit(rec.sub && rec.sub.form === t ? rec.sub : undefined); else global.HTMLFormElement.prototype.submit.call(t); }
		} else if (rec.held) {
			// the click again (the browser follows the link / submits the form unless the engine prevents it)
			if (t.isConnected) t.dispatchEvent(rec.clone = new global.MouseEvent('click', { bubbles: true, cancelable: true, composed: true, view: global, detail: e.detail, screenX: e.screenX, screenY: e.screenY, clientX: e.clientX, clientY: e.clientY, button: 0, buttons: e.buttons }));
		} else H.dispatch(e);
		// the engine declined to take the person's held link / form (the moment is too old for a write): the browser
		// does its own default, as on a page without XON - XON itself writes nothing. (Any other refusal stays a
		// refusal, as with the core.)
		if (rec.held && rec.no) native(rec);
	}

	// ---- the stand-in API: calls are queued and made on the engine, in their order, before it starts
	function call(path, args) { for (var o = E, i = 0; i < path.length - 1; i++) o = o[path[i]]; return o[path[i]].apply(o, args); }
	function later(path, answer, needs) {
		return function () {
			if (E) return call(path, arguments);
			var c = [path, arguments];
			calls.push(c);
			if (needs) need();
			return answer ? answer(c) : x;
		};
	}
	// what a call answers before the engine is there: a remover (onError, watch, router.on), a computed value
	var remover = function (c) { return function () { if (typeof c.r === 'function') return c.r(); c.off = 1; }; };
	var value = function (c) { return { get value() { return c.r ? c.r.value : undefined; } }; };
	// a Promise the engine answers (xon.part): its callbacks are put on the engine's own Promise as soon as it is
	// there - before the engine starts - so they run in the same order as with the core
	var promised = function (c) {
		var then = function (a, b) {
			if (c.r) return c.r.then(a, b);
			return new Promise(function (resolve, reject) { (c.cb || (c.cb = [])).push(function () { c.r.then(a, b).then(resolve, reject); }); });
		};
		return { then: then, 'catch': function (b) { return then(undefined, b); } };
	};
	// xon.data / xon.store: the object the page gets now is the store - until the engine is there its writes go to
	// the plain data (the engine's store is made of the same object), after that to the engine's reactive store
	var made = {};
	function store(kind) {
		return function (name, init) {
			if (E) return E[kind].apply(E, arguments);
			if (init === undefined) return made[name] || (made[name] = forward({}, function () { return E[kind](name); }));
			var c = [[kind], arguments];
			calls.push(c);
			return (made[name] = forward(init && typeof init === 'object' ? init : {}, function () { return c.r; }, 1));
		};
	}
	function forward(raw, real, fixed) {
		// (the store made from this object is the same one for good: looked up once)
		var cur = null, to = function () { var r = cur || (E && real()); if (fixed) cur = r; return r || raw; }, proxy;
		return (proxy = new Proxy(raw, {
			get: function (t, k) { return to()[k]; },
			// (a write through an object that inherits from this one lands on that object, as with the engine's store)
			set: function (t, k, v, r) { return Reflect.set(to(), k, v, r === proxy ? to() : r); },
			has: function (t, k) { return k in to(); },
			deleteProperty: function (t, k) { return delete to()[k]; },
			ownKeys: function () { return Reflect.ownKeys(to()); },
			getOwnPropertyDescriptor: function (t, k) {
				var d = Reflect.getOwnPropertyDescriptor(to(), k), mine = Reflect.getOwnPropertyDescriptor(t, k);
				if (d && (!mine || mine.configurable)) d.configurable = true;
				return d;
			}
		}));
	}
	function need() { if (!E) load(); }
	var nat = null, motion = null;
	var x = {
		version: '2.1.2', initialized: false, parts: {}, triggers: {}, boot: true,
		/** xon.ready(fn) -> Promise of the engine's xon, once it started and ran what was queued (loads it now) */
		ready: function (fn) { var p = new Promise(function (resolve) { if (started) resolve(E); else waits.push(resolve); }); need(); return fn ? p.then(fn) : p; },
		data: store('data'), store: store('store'),
		flush: function () { if (E) E.flush(); },
		/** xon.part('name') -> Promise of the part (after the engine); xon.part('name', install) registers one */
		part: function (name, install) { return later(['part'], typeof install === 'function' ? 0 : promised, typeof install !== 'function').apply(x, arguments); },
		// (parseJSON is pure: the same function as the engine's)
		security: { parseJSON: function (text) { return JSON.parse(text, function (key, v) { return key === '__proto__' ? undefined : v; }); } },
		debug: { enabled: false },
		// the native hand-over table: the same feature tests as the engine's (it replaces this one) - made when first read
		get native() { return nat || (motion = typeof global.matchMedia === 'function' ? global.matchMedia('(prefers-reduced-motion: reduce)') : null, nat = {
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
			yield: function () { return global.scheduler && typeof global.scheduler.yield === 'function' ? global.scheduler.yield() : new Promise(function (resolve) { global.setTimeout(resolve, 0); }); }
		}); }
	};
	// EVERY documented function of the core's API (xon.d.ts): before the engine, a call is queued and made on the
	// engine in its order (":" = how it answers now: p a Promise of the engine's answer, r a remover, v a computed
	// value; "!" = the call needs the engine, which then loads at once). After the engine: the engine's function.
	// (a namespace makes its stand-ins when they are first asked for: nothing of this is start-up work)
	var kinds = { p: promised, r: remover, v: value };
	function make(o, path, d) { var m = /^(\w+):?(\w?)(!?)$/.exec(d); return (o[m[1]] = later(path.concat(m[1]), kinds[m[2]], !!m[3])); }
	function ns(name, list, o) {
		var find = function (k) { return typeof k === 'string' && /^\w+$/.test(k) && new RegExp('(?:^| )(' + k + '(?::\\w)?!?)(?= |$)').exec(list); };
		return new Proxy(o || {}, {
			get: function (t, k) { var m; return k in t || !(m = find(k)) ? t[k] : make(t, [name], m[1]); },
			has: function (t, k) { return k in t || !!find(k); },
			ownKeys: function (t) { list.split(' ').forEach(function (d) { if (!(d.replace(/\W.*$/, '') in t)) make(t, [name], d); }); return Reflect.ownKeys(t); }
		});
	}
	'use register allow onError:r report config html calc:v! watch:r! init! render! mount! destroy! validate:p! loadScript! loadStyle! requireScript:p!'.split(' ').forEach(function (d) { make(x, [], d); });
	x.use.auto = later(['use', 'auto']);
	x.http = ns('http', 'allowWrites writeAllowed! request:p! isFragment! accepts! layout! formData! query! multipart! lock! pending! mark! abort!');
	x.include = ns('include', 'trust isTrusted! isAccepted! resolve! fetch:p! load:p!');
	x.router = ns('router', 'on:r off go:p! push! normalize! init! markActive! getCurrent! enable! setBase! routeTo!');
	x.dom = ns('dom', 'setContent! setHTML! addClass! removeClass! toggleClass! show! hide! toggle! remove! hasClass! all! resolve!');
	x.ui = ns('ui', 'toggle! show! hide! open! close! tab! tabKey!');
	x.security = ns('security', 'esc! sanitize! sanitizeHTML! isAllowedURL! resolveURL! csrfToken! setCsrfToken', x.security);
	x.template = ns('template', 'compile! fill! interpolate! each! readJSON! itemsOf!');
	x.registry = ns('registry', 'register allow deny');
	x.debug = ns('debug', 'log info warn error toggle', x.debug);
	x.reactivity = ns('reactivity', 'effect:r! computed:v! watch:r! names! getComputed! isReactive!', {
		store: x.data, flush: x.flush,
		toRaw: function (v) { return E ? E.reactivity.toRaw(v) : v; },
		batch: function (fn) { return E ? E.reactivity.batch(fn) : fn(); }
	});
	// the hand-over to the engine: once, and only to the engine script element this file made, while it runs - not
	// to any other script of the page (it carries the Trusted Types policy and the queue)
	Object.defineProperty(x, '__boot', { value: function () {
		if (H || !eng || current() !== eng) return null;
		var own = {};
		for (var k in x) if (API.indexOf(k) < 0) own[k] = x[k];
		return (H = { script: script, policy: policy, gate: function (g) { gate = gate || g; }, press: press, own: own, arrive: arrive, started: start });
	} });
	// namespaces a page defined before (xon = { modals: ... }) are kept, as the core keeps them
	var slot = function (k) { return Object.getOwnPropertyDescriptor(x, k).value; }; // (no getter is run: xon.native stays lazy)
	var API = Object.keys(x), STAND = API.map(slot), OLD = plain(old) ? Object.keys(old) : [];
	OLD.forEach(function (k) { if (!(k in x)) x[k] = old[k]; });
	global.xon = x;

	// the engine is there (it read the tag and the config): the queued API calls, in their order
	// what the person typed / ticked / chose before the engine: noted when it arrives (its data-model bindings then
	// write the stores' values into the fields) and given back when it started, as the person's own input
	var typed = [];
	function arrive(xon) {
		E = xon;
		[].forEach.call(document.querySelectorAll('input,textarea,select'), function (f) {
			var box = f.type === 'checkbox' || f.type === 'radio', o = f.options, d = 0, changed;
			if (box) changed = f.checked !== f.defaultChecked;
			else if (o && !f.multiple) { [].forEach.call(o, function (p, i) { if (p.defaultSelected) d = i; }); changed = f.selectedIndex !== d; } // (no "selected": the first)
			else if (o) changed = [].some.call(o, function (p) { return p.selected !== p.defaultSelected; });
			else changed = f.type !== 'file' && f.value !== f.defaultValue;
			if (changed) typed.push([f, box ? f.checked : o ? [].map.call(o, function (p) { return p.selected; }) : f.value]);
		});

		// what the page set on xon itself after this file (xon.validate = ...) replaces the engine's, as it would the core's
		// (also a stand-in the page replaced: xon.validate = function () { ... })
		for (var k in x) if ((API.indexOf(k) < 0 || slot(k) !== STAND[API.indexOf(k)]) && OLD.indexOf(k) < 0) xon[k] = x[k];
		var list = calls;
		calls = [];
		list.forEach(function (c) {
			try { c.r = call(c[0], c[1]); if (c.off && typeof c.r === 'function') c.r(); (c.cb || []).forEach(function (f) { f(); }); } catch (err) { error(err); }
		});
	}
	// the engine started: the queued events, then xon.ready()
	function start(xon, replay) {
		listening = false;
		TYPES.forEach(function (type) { document.removeEventListener(type, onEvent); });
		unveil();
		// (the fields are wired first - their data-model bindings write the stores' values - then given back)
		if (typed.length) xon.flush();
		typed.forEach(function (t) {
			var f = t[0], v = t[1], box = f.type === 'checkbox' || f.type === 'radio';
			if (!f.isConnected) return;
			if (box) f.checked = v; else if (f.options) [].forEach.call(f.options, function (p, i) { p.selected = v[i]; }); else f.value = v;
			if (!box || v) f.dispatchEvent(new global.Event(box || f.options ? 'change' : 'input', { bubbles: true }));
		});
		typed = [];
		var list = queued, go = function () {
			queued = [];
			list.forEach(function (rec) { try { replay(rec, function () { fire(rec); }); } catch (err) { error(err); } });
			started = true;
			waits.splice(0).forEach(function (resolve) { resolve(xon); });
		};
		// a held link or form inside a navigation container is the router's: it is loaded first
		var nav = function () {
			if (list.some(function (r) { return r.held; }) && document.querySelector('[data-xon-boost],[data-instant],[data-load-into]')) xon.part('router').then(function (r) { r.init(); go(); }, go);
			else go();
		};
		// a held form with data-show-result-in is bound by the part request: it is loaded and the form bound first
		var forms = list.filter(function (r) { return r.form && r.form.hasAttribute('data-show-result-in'); });
		if (forms.length) xon.part('request').then(function () { forms.forEach(function (r) { xon.words.bind(r.form); }); return xon.part('request'); }).then(nav, nav);
		else nav();
	}

	// ---- when the engine loads by itself
	var NOW = '[data-text],[data-model],[data-each],[data-if],[data-load],[data-tabs],[data-tab],[data-toggle],[data-show],[data-hide],[data-open],[data-show-result-in],[data-swap],[data-virtual],[data-live],[data-live-ws],[data-offline],[data-table],[data-enter],[data-leave],[data-move],[data-rule],[data-step],[data-error-in],[data-errors-in],[data-optimistic],[data-instant],[data-load-into],[data-xon-boost],[data-xon-resume],[data-every],[data-when-visible],[data-sortable],:not(:defined)';
	function soon() {
		// the page is parsed: nothing for the veil to hide - it goes now, not in the frame of the first click
		if (!document.querySelector('[data-if],[data-each]')) unveil();
		// (both modes wait for an idle moment: "idle" to load, "use" to look - a search of a large page is not start-up work)
		var go = function () {
			// a button that shows / hides a part of the page says so before the engine (the engine does the same)
			// (only with the plain words on everywhere: window.xonConfig / a queued xon.config({ words }))
			var w = (global.xonConfig || {}).words;
			calls.forEach(function (c) { if (c[0][0] === 'config' && c[1][0] && c[1][0].words !== undefined) w = c[1][0].words; });
			if (w === undefined || w === true) [].forEach.call(document.querySelectorAll('[data-toggle]'), function (b) {
				var id = b.getAttribute('data-toggle'), t = document.getElementById(id);
				// (only for an element of this page, outside data-xon-words="off": data-toggle="tab" is Bootstrap's)
				if (!t || off(b)) return;
				if (!b.hasAttribute('aria-controls')) b.setAttribute('aria-controls', id);
				if (!b.hasAttribute('aria-expanded')) b.setAttribute('aria-expanded', t && !t.hidden && t.style.display !== 'none' ? 'true' : 'false');
			});
			if (lazy) look(); else load();
		};
		// (no requestIdleCallback - Safari: a background task, else after the first frame is drawn - a frame, then a
		// task - so the engine never runs before the first paint)
		if (typeof global.requestIdleCallback === 'function') global.requestIdleCallback(go, { timeout: 1000 });
		else if (global.scheduler && typeof global.scheduler.postTask === 'function') global.scheduler.postTask(go, { priority: 'background' });
		else global.requestAnimationFrame(function () { global.setTimeout(go, 0); });
	}
	// "use": markup that works without an event (a binding, a list, @load, a part's attribute) needs the engine now
	function look() {
		if (E || requested) return;
		var tokens = document.querySelectorAll('[data-xon]'), i;
		for (i = 0; i < tokens.length; i++) {
			var v = tokens[i].getAttribute('data-xon');
			if (!/^@(?:click|dblclick|submit|input|change|key\w*)[.$#~]/.test(v) || /\s|\.(?:window|document|outside|capture|passive)\b/.test(v)) return load();
		}
		if (document.querySelector(NOW)) load();
	}
	if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', soon); else soon();
})(typeof window !== 'undefined' ? window : this);
