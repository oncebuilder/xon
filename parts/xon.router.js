/*! XON 2.0.0 part: router | MIT */
// Navigation without a page load. The core loads this part the first time a page has a navigation
// container or a route (xon.triggers), or when a script calls xon.router.go / push.
//
//   <body data-instant="main">               every same-site link swaps <main id="main"> (+ early requests on hover)
//   <a href="/pricing" data-load-into="main">  this link swaps #main
//   <nav data-xon-boost="#content">           the symbol spelling: links and forms inside swap #content
//   data-swap="morph" on the target            unchanged nodes stay (part "morph"); data-transition on the container
//                                              animates the swap with the View Transitions API (when available)
//
// The fragment contract (the core's one rule, xon.http.isFragment): an answer is swapped in only when it is HTML
// AND the server marked it with a HEADER - "X-Xon-Fragment: 1", or "X-Xon-Layout: <name>" equal to this page's
// layout (<html data-xon-layout> / <meta name="xon-layout">). A marker in the body counts only for addresses the
// script trusted (xon.include.trust('/', { scripts: false }) - a static site). Anything else is a normal page load.
// A fragment may start with <title>…</title> (or send X-Xon-Title): that becomes the page title. After a swap: URL, title, focus, scroll, the
// active link (aria-current="page") and an announcement for screen readers. Back / Forward re-request the page
// and restore the scroll position. Hooks: xon.router.on('navigate', fn) - return false to take a navigation
// over; xon.router.on('change', fn) after the URL changed.
(function () {
	'use strict';
	window.xon.part('router', function (xon) {
		var win = window, K = xon._, fmt = K.fmt, chain = K.chain;
		var enabled = true, base = '/', started = false, announcer = null;
		var entry = 0, entries = 0, scrolls = {}; // history entries made here are numbered; their scroll positions are remembered
		var current = win.location ? win.location.pathname : '/';
		var hooks = xon.router.hooks; // shared with the core's stub: hooks added before this part loaded are kept

		function run(type, detail) {
			var list = hooks[type] || [];
			for (var i = 0; i < list.length; i++) {
				try { if (list[i](detail) === false) return false; } catch (error) { xon.report('run', error); }
			}
			return true;
		}
		/** Any input -> a normalized URL on THIS origin ("/a/b?x#y"), or null (other origin, bad scheme, "//host"). */
		function full(path) {
			if (typeof path !== 'string' || !path || /[\u0000-\u001f\\]/.test(path)) return null;
			var u;
			try { u = new win.URL(path.charAt(0) === '/' || /^[a-z][a-z0-9+.\-]*:/i.test(path) ? path : base + path, win.location.origin); } catch (e) { return null; }
			if (u.origin !== win.location.origin || (u.protocol !== 'http:' && u.protocol !== 'https:')) return null;
			return u.pathname.replace(/^\/{2,}/, '/') + u.search + u.hash;
		}
		function layoutOf(doc) {
			var meta = doc.querySelector('meta[name="xon-layout"]');
			return doc.documentElement.getAttribute('data-xon-layout') || (meta ? meta.getAttribute('content') : '') || '';
		}
		function saveScroll() {
			scrolls[entry] = [win.pageXOffset, win.pageYOffset];
			try {
				var st = win.history.state;
				if (st && st.xon) win.history.replaceState(Object.assign({}, st, { scroll: scrolls[entry] }), '');
			} catch (e) { }
		}
		function pushEntry(path, restore) {
			entry = ++entries;
			win.history.pushState({ xon: 1, id: entry, path: path, restore: restore || null }, '', path);
		}
		/** The entry we are about to leave must be restorable: without a recipe it is restored by a full load. */
		function markEntry(restore) {
			try {
				var st = win.history.state;
				if (!st || !st.xon) { entry = ++entries; win.history.replaceState({ xon: 1, id: entry, path: current, restore: restore || { reload: true }, scroll: [win.pageXOffset, win.pageYOffset] }, ''); }
				saveScroll();
			} catch (e) { }
		}
		function markActive() {
			var here = win.location.pathname.replace(/\/+$/, '') || '/';
			document.querySelectorAll('[data-xon-boost] a[href], [data-instant] a[href], a[data-xon-route], a[data-load-into]').forEach(function (a) {
				var on = false, href = a.getAttribute('href');
				// an in-page link (#, #id) is not "the current page"
				try { var u = new win.URL(href, win.location.href); on = href.charAt(0) !== '#' && href !== '' && u.origin === win.location.origin && (u.pathname.replace(/\/+$/, '') || '/') === here; } catch (e) { }
				a.classList.toggle('xon-active', on);
				if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
			});
		}
		function changed(nav) {
			current = nav.path;
			markActive();
			run('change', nav);
			win.dispatchEvent(new win.CustomEvent('xonroutechange', { detail: { path: nav.path } }));
		}
		function announce(text) {
			if (!announcer) {
				announcer = document.createElement('div');
				announcer.id = 'xon-announcer';
				announcer.setAttribute('aria-live', 'polite');
				announcer.setAttribute('aria-atomic', 'true');
				announcer.style.cssText = 'position:absolute;width:1px;height:1px;margin:-1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap';
				document.body.appendChild(announcer);
			}
			announcer.textContent = text;
		}
		/**
		 * What to swap out of an answer: a fragment as it is, or the target's content out of a full document.
		 * A fragment may begin with its <title>: that is the page title, not content.
		 */
		function extract(text, selector) {
			if (!/<html[\s>]|<body[\s>]|<!doctype/i.test(text)) {
				var t = /^\s*<title(?:\s[^>]*)?>([^<]*)<\/title>\s*/i.exec(text);
				return t ? { html: text.slice(t[0].length), title: xon.security.decodeEntities(t[1]).trim() || null, layout: null } : { html: text, title: null, layout: null };
			}
			var doc = K.parse(text);
			var part = null;
			try { part = doc.querySelector(selector); } catch (e) { }
			return { html: part ? part.innerHTML : null, title: doc.title || null, layout: layoutOf(doc) };
		}

		/** Push a URL (the content is already in place). detail.restore tells Back how to rebuild this entry. */
		function push(path, detail) {
			detail = detail || {};
			var target = enabled ? full(path) : null;
			if (!target) { if (enabled) xon.report('security', fmt(208, 'router: not a path on this origin: {0}', path)); return false; }
			var nav = { path: target, from: current, title: detail.title || '', trigger: detail.trigger || 'route', element: detail.element || null, restore: detail.restore || null, push: true };
			if (!run('navigate', nav)) return false;
			markEntry();
			pushEntry(target, nav.restore);
			if (nav.title) document.title = nav.title;
			changed(nav);
			return true;
		}

		/**
		 * The fragment contract - THE one rule of the core (xon.http.isFragment / accepts). An answer is swapped in
		 * only when it is HTML AND the SERVER marked it as meant for this page: the header "X-Xon-Fragment: 1", or
		 * "X-Xon-Layout: <name>" equal to this page's layout. A marker inside the body never counts by itself (any
		 * uploaded .html page could carry one) - except for addresses the application trusted in its script
		 * (xon.include.trust('/', { scripts: false })): there a full page of the same layout (<meta name="xon-layout">)
		 * is swapped too - the zero-server way for a static site. Returns { html, title } or null.
		 */
		function accept(result, selector, path) {
			var headers = result.response && result.response.headers;
			if (!headers) return null;
			var marked = xon.http.isFragment(result), own = !marked && xon.http.accepts(result, path);
			if (!marked && !own) return null;
			var part = extract(result.text, selector);
			// a full page from a trusted place: only when it is a page of this layout (else: a normal page load)
			if (own && part.layout !== null && part.layout !== xon.http.layout()) return null;
			if (part.html === null) return null;
			var title = part.title;
			try { title = decodeURIComponent(headers.get('X-Xon-Title') || '') || title; } catch (e) { }
			return { html: part.html, title: title };
		}
		// addresses that answered with a normal page (no fragment): the next click on them is a normal link (ONE
		// request, not a request + a page load), and they are not requested early. Kept for this tab (sessionStorage).
		var PLAIN = 'xon:router:plain';
		function plainPaths() {
			try { var list = JSON.parse(win.sessionStorage.getItem(PLAIN) || '[]'); return Array.isArray(list) ? list : []; } catch (e) { return []; }
		}
		function isPlain(path) { return plainPaths().indexOf(path.split('#')[0]) > -1; }
		function notePlain(path) {
			var list = plainPaths(), p = path.split('#')[0];
			if (list.indexOf(p) > -1) return;
			list.push(p);
			try { win.sessionStorage.setItem(PLAIN, JSON.stringify(list.slice(-100))); } catch (e) { }
		}
		function swapIn(targetEl, part, path, nav, scroll) {
			var trusted = xon.include.isTrusted(path);
			// data-swap="morph" on the target (or its container): unchanged nodes stay, focus and typed text survive
			var morph = (targetEl.getAttribute('data-swap') || (nav.scope && nav.scope.getAttribute('data-swap')) || '') === 'morph';
			var swap = function () {
				xon.dom.setHTML(targetEl, part.html, { level: trusted ? 'trusted' : 'template', scripts: trusted, render: true, swap: morph ? 'morph' : 'inner' });
				if (part.title) document.title = part.title;
				targetEl.dispatchEvent(new win.CustomEvent('xon:after-swap', { bubbles: true, detail: { target: targetEl, url: path, swap: morph ? 'morph' : 'inner', trusted: trusted, navigation: true } }));
				// scroll: where the reader was (Back / Forward), else the #anchor, else the top
				var hash = path.indexOf('#') > -1 ? path.slice(path.indexOf('#') + 1) : '';
				var anchor = hash ? document.getElementById(hash) : null;
				if (scroll) win.scrollTo(scroll[0], scroll[1]);
				else if (anchor) anchor.scrollIntoView();
				else win.scrollTo(0, 0);
				// focus + announcement, so keyboard and screen-reader users know the page changed
				if (!targetEl.hasAttribute('tabindex')) targetEl.setAttribute('tabindex', '-1');
				try { targetEl.focus({ preventScroll: true }); } catch (e) { }
				announce(document.title || path);
				nav.title = document.title;
				changed(nav);
			};
			// data-transition on the container: the View Transitions API animates the swap (when the browser has it
			// and the reader did not ask for reduced motion - xon.native.transition decides)
			if (nav.scope && nav.scope.hasAttribute('data-transition')) xon.native.transition(swap); else swap();
		}

		/**
		 * Navigate: request `url`, swap the answer into options.target (a selector), update
		 * the URL. options: target, source, push (false = do not add a history entry),
		 * method + body (a boosted form). Resolves true when the page was swapped. A missing
		 * target, an answer that fails the fragment contract or a failed GET is a normal
		 * page load instead.
		 */
		function go(url, options) {
			options = options || {};
			var path = enabled ? full(url) : null;
			if (!path) return Promise.resolve(false);
			var selector = options.target || api.target, method = String(options.method || 'GET').toUpperCase();
			var nav = { path: path, from: current, title: '', trigger: options.trigger || 'boost', element: options.source || null, target: selector, method: method, push: options.push !== false, scope: options.scope || null };
			if (!run('navigate', nav)) return Promise.resolve(false);
			var targetEl = null;
			try { targetEl = selector ? document.querySelector(selector) : null; } catch (e) { }
			if (!targetEl) { if (method === 'GET') win.location.assign(path); return Promise.resolve(false); }
			if (nav.push) markEntry({ boost: selector });

			var early = method === 'GET' ? ahead.get(path) : null;
			// an early request that has not started yet must not start after the click: one request per click
			win.clearTimeout(aheadTimer);
			ahead.clear();
			var asked = early && Date.now() - early.at < 10000 ? early.promise : xon.http.request({ url: path, method: method, body: options.body, multipart: options.multipart === true, target: targetEl, source: nav.element, headers: { 'X-Xon-Fragment': '1', 'X-Xon-Target': selector } });
			return asked.then(function (result) {
				if (result.aborted || result.cancelled || result.shared) return false;
				var part = result.response ? accept(result, selector, path) : null;
				// a form post lands where the server sent it (redirect after post)
				var landed = result.response && result.response.redirected ? full(result.response.url) : null;
				if (!part) {
					if (!result.ok) xon.report('request', fmt(209, 'navigation failed{0}', (result.status ? ' (HTTP ' + result.status + ')' : ' (no answer)')), { url: path, status: result.status, element: nav.element });
					if (method === 'GET') { if (result.status || result.ok) { if (result.ok) notePlain(path); win.location.assign(path); } }
					else if (landed) win.location.assign(landed);
					else if (result.ok) xon.report('request', fmt(210, 'the answer is not a marked HTML fragment (X-Xon-Fragment: 1) - nothing was swapped'), { url: path, element: nav.element });
					return false;
				}
				if (!result.ok) { xon.http.mark(targetEl, result.status); xon.report('request', fmt(211, 'navigation failed (HTTP {0})', result.status), { url: path, status: result.status, element: nav.element }); }
				else xon.http.mark(targetEl, null);
				if (landed) nav.path = landed;
				if (nav.push && (method === 'GET' || landed)) pushEntry(nav.path, { boost: selector });
				swapIn(targetEl, part, nav.path, nav, options.scroll || null);
				return true;
			});
		}

		/**
		 * Where a link or form inside a navigation container swaps its answer: data-xon-boost="#main" (a selector),
		 * data-instant="main" (an id; empty = the <main> element), a link of its own data-load-into="main".
		 * "false" switches a part of the page off. Returns [selector, container] or null.
		 */
		function scopeOf(el) {
			var own = el.getAttribute('data-load-into');
			if (own !== null) return own && own !== 'false' ? [idSelector(own), el] : null;
			var scope = el.closest('[data-xon-boost],[data-instant]');
			if (!scope) return null;
			var boost = scope.getAttribute('data-xon-boost');
			var selector = boost !== null ? boost : idSelector(scope.getAttribute('data-instant'));
			return selector && selector !== 'false' ? [selector, scope] : null;
		}
		function idSelector(v) {
			v = String(v || '').trim();
			if (!v) return 'main';
			return /^[A-Za-z][\w-]*$/.test(v) ? (v === 'false' ? v : '#' + v) : v;
		}
		/** a same-site link this router would navigate, as "/path?query#hash"; else null */
		function linkPath(a) {
			if ((a.target && a.target !== '_self') || a.hasAttribute('download')) return null;
			var u, href = a.getAttribute('href');
			try { u = new win.URL(href, win.location.href); } catch (err) { return null; }
			if (u.origin !== win.location.origin) return null;
			// "#", "#id" and any link to this very document are in-page links: never navigated
			if (href === '' || href.charAt(0) === '#' || a.getAttribute('role') === 'button') return null;
			if (u.pathname === win.location.pathname && u.search === win.location.search && (u.hash || href.indexOf('#') > -1)) return null;
			return u.pathname + u.search + u.hash;
		}
		function onClick(e) {
			if (!enabled || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
			var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
			if (!a) return;
			var scope = scopeOf(a), path = scope ? linkPath(a) : null;
			if (!path || isPlain(path)) return; // a page that answered as a normal page before: a normal link
			e.preventDefault();
			go(path, { target: scope[0], source: a, scope: scope[1] });
		}
		// data-instant asks the server early: when the pointer rests on a link (or it gets focus), the answer is
		// requested, and a click within 10 s uses it. Not with Save-Data, never for other kinds of navigation.
		// A GET must be safe, but not every site is: early requests are made only for plain same-site links inside
		// a data-instant container - never for a link (or a part of the page) marked data-no-prefetch, rel="nofollow",
		// a download, an address outside xon.path, or one that looks like it does something (logout, sign out, delete).
		var ahead = new Map(), aheadTimer = null;
		var EFFECT = /log-?out|sign-?out|sign-?off|delete|remove|unsubscribe/i;
		function prefetchable(a, path) {
			if (a.closest('[data-no-prefetch]') || /(^|\s)nofollow(\s|$)/i.test(a.getAttribute('rel') || '') || EFFECT.test(path.split('#')[0])) return false;
			if (xon.path && path !== xon.path && path.indexOf(xon.path + '/') !== 0 && path.indexOf(xon.path + '?') !== 0) return false;
			return !isPlain(path);
		}
		function onHover(e) {
			var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
			var scope = a ? a.closest('[data-instant]') : null;
			if (!scope || !enabled || a.hasAttribute('data-load-into') || scope.getAttribute('data-instant') === 'false') return;
			var connection = win.navigator && win.navigator.connection;
			if (connection && connection.saveData) return;
			var path = linkPath(a);
			if (!path || ahead.has(path) || !prefetchable(a, path)) return;
			win.clearTimeout(aheadTimer);
			aheadTimer = win.setTimeout(function () {
				var selector = idSelector(scope.getAttribute('data-instant'));
				ahead.set(path, { at: Date.now(), promise: xon.http.request({ url: path, headers: { 'X-Xon-Fragment': '1', 'X-Xon-Target': selector, 'X-Xon-Prefetch': '1' } }) });
				if (ahead.size > 8) ahead.delete(ahead.keys().next().value);
			}, e.type === 'focusin' ? 0 : 65);
		}
		/** A form inside a boost container: GET -> the query goes into the URL, anything else -> the body. */
		function onSubmit(e) {
			if (!enabled || e.defaultPrevented) return;
			var form = e.target;
			if (!form || form.tagName !== 'FORM' || /(^|\s)@submit/.test(form.getAttribute('data-xon') || '')) return;
			var scope = scopeOf(form), selector = scope ? scope[0] : null;
			if (!selector || (form.target && form.target !== '_self')) return;
			var submitter = e.submitter || null;
			var u;
			try { u = new win.URL((submitter && submitter.getAttribute('formaction')) || form.getAttribute('action') || win.location.href, win.location.href); } catch (err) { return; }
			if (u.origin !== win.location.origin) return;
			var method = String((submitter && submitter.getAttribute('formmethod')) || form.getAttribute('method') || 'GET').toUpperCase();
			if (method === 'DIALOG') return;
			// a write is boosted only for a person's own submit to an address the page allowed
			// (xon.http.allowWrites); otherwise the browser submits the form as usual
			if (method !== 'GET' && !(K.person(e) && xon.http.writeAllowed(u))) return;
			e.preventDefault();
			if (xon.http.pending(form)) return; // its request is still out: a second submit is ignored
			var data = xon.http.formData(form, submitter);
			if (method === 'GET') {
				go(u.pathname + '?' + xon.http.query(data) + u.hash, { target: selector, source: form, scope: scope[1] });
				return;
			}
			var buttons = xon.http.lock(form);
			go(u.pathname + u.search, { target: selector, source: form, method: method, body: data, multipart: xon.http.multipart(form), trigger: 'form', scope: scope[1] }).then(buttons, buttons);
		}
		function onPop(e) {
			var st = e.state;
			if (entry) scrolls[entry] = [win.pageXOffset, win.pageYOffset]; // the entry we are leaving (Back AND Forward)
			if (!st || !st.xon || typeof st.path !== 'string') return; // not an entry this router made
			var path = full(st.path), restore = st.restore || {};
			if (!path) return;
			var from = current;
			entry = st.id || 0;
			var scroll = scrolls[entry] || st.scroll || null;
			st = Object.assign({}, st, { scroll: scroll });
			if (restore.boost) {
				go(path, { target: restore.boost, push: false, trigger: 'popstate', scroll: scroll });
			} else if (restore.include) {
				if (!run('navigate', { path: path, from: from, trigger: 'popstate', push: false, restore: restore })) return;
				var target = null;
				try { target = restore.target ? document.querySelector(restore.target) : null; } catch (err) { }
				xon.include.load(restore.include, target, { swap: restore.swap }).then(function (info) {
					if (!info) { win.location.reload(); return; }
					if (st.scroll) win.scrollTo(st.scroll[0], st.scroll[1]);
					changed({ path: path, from: from, trigger: 'popstate', push: false });
				});
			} else if (restore.reload) {
				if (run('navigate', { path: path, from: from, trigger: 'popstate', push: false, restore: restore })) win.location.reload();
			} else {
				if (run('navigate', { path: path, from: from, trigger: 'popstate', push: false, restore: restore })) changed({ path: path, from: from, trigger: 'popstate', push: false });
			}
			win.dispatchEvent(new win.CustomEvent('xonroutepopstate', { detail: st }));
		}

		var api = {
			/** Default swap target of go() when none is given. */
			target: null,
			init: function () {
				if (started) return;
				started = true;
				current = win.location.pathname + win.location.search;
				win.addEventListener('popstate', onPop);
				// on window: after the document-level dispatch of data-xon handlers, so a link or
				// form that handled its own event (default prevented) is left alone
				win.addEventListener('click', onClick);
				win.addEventListener('submit', onSubmit);
			xon.part('request').then(undefined, function () { }); // every navigation asks the server: ready before the first click
				document.addEventListener('pointerover', onHover, { passive: true });
				document.addEventListener('focusin', onHover);
				var boost = document.querySelector('[data-xon-boost],[data-instant]');
				if (boost) {
					// this page is restorable by a re-request, so Back to it works after the first navigation
					api.target = api.target || (boost.hasAttribute('data-xon-boost') ? boost.getAttribute('data-xon-boost') : idSelector(boost.getAttribute('data-instant')));
					try { if (!win.history.state) { entry = ++entries; win.history.replaceState({ xon: 1, id: entry, path: current, restore: { boost: api.target } }, ''); } } catch (e) { }
					try { win.history.scrollRestoration = 'manual'; } catch (e) { }
					markActive();
				}
			},
			go: go,
			push: push,
			markActive: markActive,
			normalize: full,
			getCurrent: function () { return current; },
			enable: function (on) { enabled = on === undefined ? true : !!on; },
			/** Paths that do not start with "/" are taken relative to this base (default "/"). */
			setBase: function (path) { base = String(path || '/'); if (base.charAt(base.length - 1) !== '/') base += '/'; },
			/** older name of push(): routeTo(path[, title]). */
			routeTo: function (path, title, detail) { return push(path, Object.assign({ title: title || '' }, detail || {})); }
		};
		Object.keys(api).forEach(function (k) { if (k !== 'target' || !xon.router.target) xon.router[k] = api[k]; });
		api = xon.router;
		if (xon.initialized) api.init();
		return api;
	});
})();
