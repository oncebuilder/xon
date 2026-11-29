/*! XON 2.0.0 part: devpanel | MIT */
// The small on-page panel of debug mode. Loaded only when the page is in debug mode
// (<script src="xon.js" data-debug>), or included by hand with a plain <script> tag while
// you develop. It is never part of a production page.
//
// What it is: ONE fixed element at the end of <body>, holding a real <button> and (after
// the first click) a panel with six tabs: Errors, Bindings, Data, Requests, Accessibility,
// Speed. Everything inside lives in a shadow root, so:
//   - the page's CSS does not reach the panel and the panel's CSS does not reach the page;
//   - XON does not bind anything inside (the core never looks into a shadow root) and the
//     panel carries no data-* attributes of XON at all (the host has data-xon-ignore);
//   - the page's own accessibility checks do not see the panel.
//
// Rules this file keeps:
//   - every piece of page data, attribute text, server answer and error message is put in
//     the panel with textContent - never parsed as HTML;
//   - styles go through a constructed stylesheet (adoptedStyleSheets) and element.style,
//     so the panel works under a Content-Security-Policy without 'unsafe-inline';
//   - nothing is read from the page at start-up, there are no timers while the panel is
//     idle, and the Data tab watches the stores only while it is on screen.
//
// Console helpers: xon.parts.devpanel.open(), .close(), .toggle(), .log (everything the
// panel recorded, oldest first), .watch('storeName'), .highlight(element).
(function () {
	'use strict';
	window.xon.part('devpanel', function (xon) {
		var win = window, doc = document;
		var MAX_ERRORS = 200, MAX_REQUESTS = 50, MAX_WARNINGS = 100, MAX_LOG = 300, MAX_ROWS = 400, MAX_CHILDREN = 100, MAX_DEPTH = 12;
		var TABS = [['errors', 'Errors'], ['bindings', 'Bindings'], ['data', 'Data'], ['requests', 'Requests'], ['a11y', 'Accessibility'], ['speed', 'Speed']];

		var errors = [], requests = [], warnings = [], log = [];

		// The core build (xon.min.js / xon.core.js) has no dashboard layer. In debug mode, code that still uses one of
		// its names (written against the full xon.js) is told so - once per name - instead of failing with "not a function".
		var DASHBOARD_ONLY = {
			'': 'isFunction loadJSON getNestedProperty by byAll byId byClass byTag addClass removeClass toggleClass hasClass show hide toggle removeElement imageError byTagName commandURL submitForm submitFormText requestFailed formDataToString csrf_token requireStyle versionedURL readJSON interpolate islandText triggerClick esc decodeEntities isFunctionExist executeFunctionByName lazyFunctionLoad getURLParamValue microTimer isObject isNumeric isJson isElement isArray',
			http: 'commandURL postOptions requestFailed submitForm submitFormText formDataToString',
			security: 'isPlainImg isSafe isDangerous removeDangerousElements removeDangerousAttributes loadFromScriptTag',
			loader: 'loadJSON assetVersion',
			template: 'renderTo render renderLarge',
			utils: 'exec whenFunction urlParam timer',
			reactivity: 'createState getState createStateWithComputed memo onChange'
		};
		if (!xon.compat) Object.keys(DASHBOARD_ONLY).forEach(function (ns) {
			var owner = ns ? xon[ns] : xon;
			if (!owner || typeof owner !== 'object' && typeof owner !== 'function') return;
			DASHBOARD_ONLY[ns].split(' ').forEach(function (name) {
				if (name in owner) return;
				var told = false, full = 'xon.' + (ns ? ns + '.' : '') + name;
				try {
					Object.defineProperty(owner, name, {
						configurable: true, enumerable: false,
						get: function () {
							if (!told) { told = true; xon.report('run', 'XON913: ' + full + ' is part of the dashboard layer only (the full xon.js / xon.dashboard.min.js) - it does not exist in this core build. Use the core API (docs/guide.md), or load the dashboard build.'); }
							return undefined;
						},
						set: function (v) { Object.defineProperty(owner, name, { value: v, writable: true, configurable: true, enumerable: true }); }
					});
				} catch (e) { }
			});
		});
		var longTasks = { count: 0, total: 0, last: [] };
		var host = null, root = null, toggleButton = null, badge = null, panel = null, status = null, ring = null, ringLabel = null;
		var tabButtons = {}, tabPanels = {}, current = 'errors', isOpen = false, returnTo = null;
		var renderQueued = false, ringTimer = 0, ringTarget = null;
		var warned = new WeakSet(), requestSeq = 0;
		var watched = [], openPaths = {}, dataEffect = null, storeList = [];
		var lint = { state: 'idle', list: [], probing: false };
		var focusBefore = new WeakMap(); // request target -> the element that had focus when the request started

		function now() { return win.performance && win.performance.now ? win.performance.now() : Date.now(); }
		function ms(n) { return n === null || n === undefined ? '' : (n < 10 ? n.toFixed(1) : String(Math.round(n))) + ' ms'; }
		function reducedMotion() { return !!(win.matchMedia && win.matchMedia('(prefers-reduced-motion: reduce)').matches); }
		function push(list, item, max) { list.push(item); if (list.length > max) list.shift(); }
		function record(kind, entry) { entry.kind = kind; push(log, entry, MAX_LOG); }
		function absolute(url) { try { return new win.URL(String(url), doc.baseURI).href; } catch (e) { return String(url); } }
		function inPanel(el) { return !!el && (el === host || (root && el.getRootNode && el.getRootNode() === root)); }

		/** createElement + textContent: the only way anything gets into the panel */
		function h(tag, className, text) {
			var el = doc.createElement(tag);
			if (className) el.className = className;
			if (text !== undefined && text !== null) el.textContent = String(text);
			return el;
		}
		function add(parent) {
			for (var i = 1; i < arguments.length; i++) if (arguments[i]) parent.appendChild(arguments[i]);
			return parent;
		}
		function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); }
		function cut(text, max) { text = String(text); return text.length > max ? text.slice(0, max) + '...' : text; }

		/** <button#save.primary> - a short name of an element, as text */
		function describe(el) {
			if (!el || !el.tagName) return '';
			var out = el.tagName.toLowerCase();
			if (el.id) out += '#' + el.id;
			var cls = typeof el.className === 'string' ? el.className.trim() : '';
			if (cls) out += '.' + cls.split(/\s+/).slice(0, 3).join('.');
			return '<' + cut(out, 70) + '>';
		}
		function elementButton(el) {
			if (!el || !el.tagName) return null;
			var b = h('button', 'el', describe(el));
			b.type = 'button';
			b.title = 'Show this element in the page';
			b.addEventListener('click', function () { highlight(el); });
			return b;
		}
		function say(text) { if (status) status.textContent = text; }

		// ---------------------------------------------------------------------
		// STYLE - one constructed stylesheet, adopted by the shadow root only
		// ---------------------------------------------------------------------
		var CSS = [
			':host{all:initial;position:fixed;right:12px;bottom:12px;z-index:2147483647;font:13px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif;color-scheme:light dark;',
			'--bg:#ffffff;--fg:#1b1f24;--dim:#57606a;--line:#d0d7de;--soft:#f3f5f7;--accent:#0b5cad;--bad:#b3261e;--warn:#8a4b00;--ring:#d1242f}',
			'@media (prefers-color-scheme:dark){:host{--bg:#16191d;--fg:#e6e9ed;--dim:#a3acb7;--line:#3a424c;--soft:#20252b;--accent:#79b8ff;--bad:#ff8f87;--warn:#f0b35a;--ring:#ff6b6b}}',
			'*{box-sizing:border-box}',
			'[hidden]{display:none!important}',
			'.wrap{display:flex;flex-direction:column-reverse;align-items:flex-end;gap:8px;color:var(--fg)}',
			'button{font:inherit;color:inherit;cursor:pointer}',
			':focus-visible{outline:2px solid var(--accent);outline-offset:2px}',
			'.toggle{display:inline-flex;align-items:center;gap:6px;min-height:32px;padding:4px 12px;border:1px solid var(--line);border-radius:16px;background:var(--bg);font-weight:600;box-shadow:0 2px 8px rgba(0,0,0,.25)}',
			'.badge{min-width:20px;padding:0 6px;border-radius:10px;background:var(--bad);color:var(--bg);font-size:12px;text-align:center}',
			'.panel{display:flex;flex-direction:column;width:min(640px,calc(100vw - 24px));height:min(420px,calc(100vh - 72px));background:var(--bg);border:1px solid var(--line);border-radius:8px;box-shadow:0 6px 24px rgba(0,0,0,.3);overflow:hidden}',
			'.head{display:flex;align-items:center;gap:8px;padding:6px 10px;border-bottom:1px solid var(--line);background:var(--soft)}',
			'.head strong{flex:1}',
			'.tabs{display:flex;gap:2px;padding:4px 6px 0;border-bottom:1px solid var(--line);overflow-x:auto}',
			'.tab{flex:none;padding:5px 10px;border:1px solid transparent;border-bottom:3px solid transparent;border-radius:4px 4px 0 0;background:none;color:var(--dim)}',
			'.tab[aria-selected="true"]{color:var(--fg);font-weight:600;border-bottom-color:var(--accent)}',
			'.body{flex:1;min-height:0;overflow:auto;padding:8px 10px}',
			'.status{min-height:1.45em;padding:2px 10px;border-top:1px solid var(--line);color:var(--dim);font-size:12px}',
			'.small,.plain{border:1px solid var(--line);border-radius:4px;background:var(--bg);padding:2px 8px}',
			'ul,ol{margin:0;padding:0;list-style:none}',
			'li.row{padding:6px 0;border-bottom:1px solid var(--line)}',
			'.chip{display:inline-block;margin-right:6px;padding:0 6px;border:1px solid currentColor;border-radius:3px;font-size:11px;font-weight:600;text-transform:uppercase}',
			'.chip.bad{color:var(--bad)}.chip.warn{color:var(--warn)}.chip.ok{color:var(--accent)}',
			'.msg{margin:2px 0;white-space:pre-wrap;overflow-wrap:anywhere}',
			'.fix{margin:2px 0;color:var(--dim);white-space:pre-wrap;overflow-wrap:anywhere}',
			'code,.el,.tree{font:12px/1.45 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}',
			'code{display:block;overflow-wrap:anywhere;white-space:pre-wrap}',
			'.el{display:inline-block;max-width:100%;margin:2px 0;padding:1px 6px;border:1px solid var(--line);border-radius:3px;background:var(--soft);color:var(--accent);text-align:left;overflow-wrap:anywhere}',
			'.dim{color:var(--dim)}',
			'h3{margin:10px 0 4px;font-size:13px}h3:first-child{margin-top:0}',
			'.bar{display:flex;align-items:center;gap:8px;margin-bottom:6px}',
			'table{width:100%;border-collapse:collapse}th,td{padding:3px 6px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top;overflow-wrap:anywhere}th{color:var(--dim);font-weight:600;white-space:nowrap}',
			'.tree details{padding-left:14px}.tree summary{margin-left:-14px;cursor:pointer}.tree .leaf{padding-left:14px;overflow-wrap:anywhere}',
			'.key{color:var(--accent)}',
			'dl{display:grid;grid-template-columns:max-content 1fr;gap:2px 12px;margin:0}dt{color:var(--dim)}dd{margin:0;overflow-wrap:anywhere}',
			'.ring{position:fixed;left:0;top:0;pointer-events:none;border:3px solid var(--ring);border-radius:3px;box-shadow:0 0 0 2px #fff,0 0 0 4px #000}',
			'.ring span{position:absolute;left:-3px;bottom:100%;padding:1px 6px;background:var(--ring);color:#fff;font:12px/1.4 ui-monospace,Menlo,Consolas,monospace;white-space:nowrap}',
			'@media (prefers-color-scheme:dark){.ring span{color:#000}}',
			'@media (prefers-reduced-motion:no-preference){.ring{transition:opacity .2s}}'
		].join('\n');

		function style(shadow) {
			try {
				var sheet = new win.CSSStyleSheet();
				sheet.replaceSync(CSS);
				shadow.adoptedStyleSheets = [sheet];
				return;
			} catch (e) { /* an older browser: a <style> element (needs style-src 'unsafe-inline' under a CSP) */ }
			shadow.appendChild(h('style', '', CSS));
		}

		// ---------------------------------------------------------------------
		// MOUNT - the host and the button; the panel itself is built on first open
		// ---------------------------------------------------------------------
		function mount() {
			if (host || !doc.body) return;
			host = doc.createElement('div');
			host.id = 'xon-devpanel';
			host.setAttribute('data-xon-ignore', '');
			// the layout-critical styles are set directly, so the page is never shifted even if the stylesheet could not be used
			host.style.position = 'fixed';
			host.style.right = '12px';
			host.style.bottom = '12px';
			host.style.zIndex = '2147483647';
			host.style.margin = '0';
			if (!host.attachShadow) return; // no shadow DOM: no panel (the console still has every message)
			root = host.attachShadow({ mode: 'open' });
			style(root);
			var wrap = h('div', 'wrap');
			toggleButton = h('button', 'toggle');
			toggleButton.type = 'button';
			toggleButton.id = 'xdp-toggle';
			toggleButton.setAttribute('aria-expanded', 'false');
			toggleButton.setAttribute('aria-controls', 'xdp-panel');
			badge = h('span', 'badge');
			badge.hidden = true;
			add(toggleButton, h('span', '', 'XON debug'), badge);
			toggleButton.addEventListener('click', function () { if (isOpen) close(); else open(); });
			root.addEventListener('keydown', onKey);
			add(root, add(wrap, toggleButton));
			doc.body.appendChild(host);
			updateBadge();
		}

		function updateBadge() {
			if (!badge) return;
			var n = errors.length;
			badge.hidden = !n;
			badge.textContent = n ? String(n) : '';
			toggleButton.setAttribute('aria-label', 'XON debug panel' + (n ? ', ' + n + (n === 1 ? ' error' : ' errors') : ''));
		}

		function build() {
			panel = h('div', 'panel');
			panel.id = 'xdp-panel';
			panel.setAttribute('role', 'region');
			panel.setAttribute('aria-label', 'XON debug panel');
			var head = h('div', 'head');
			add(head, h('strong', '', 'XON ' + (xon.version || '') + ' debug'));
			var refresh = h('button', 'small', 'Refresh');
			refresh.type = 'button';
			refresh.id = 'xdp-refresh';
			refresh.addEventListener('click', function () { if (current === 'a11y') lint.state = 'idle'; render(true); say('Refreshed.'); });
			add(head, refresh);
			var tablist = h('div', 'tabs');
			tablist.setAttribute('role', 'tablist');
			tablist.setAttribute('aria-label', 'Debug panel sections');
			add(panel, head, tablist);
			TABS.forEach(function (tab) {
				var id = tab[0], b = h('button', 'tab', tab[1]);
				b.type = 'button';
				b.id = 'xdp-tab-' + id;
				b.setAttribute('role', 'tab');
				b.setAttribute('aria-controls', 'xdp-body-' + id);
				b.addEventListener('click', function () { select(id, false); });
				tabButtons[id] = b;
				tablist.appendChild(b);
				var body = h('div', 'body');
				body.id = 'xdp-body-' + id;
				body.setAttribute('role', 'tabpanel');
				body.setAttribute('aria-labelledby', b.id);
				body.tabIndex = 0;
				body.hidden = true;
				tabPanels[id] = body;
				panel.appendChild(body);
			});
			status = h('div', 'status');
			status.setAttribute('role', 'status');
			panel.appendChild(status);
			ring = h('div', 'ring');
			ring.hidden = true;
			ring.setAttribute('aria-hidden', 'true');
			ringLabel = h('span');
			ring.appendChild(ringLabel);
			root.appendChild(ring);
			toggleButton.parentNode.appendChild(panel);
		}

		/** Esc closes; arrow keys, Home and End move between the tabs (WAI-ARIA tabs pattern, automatic activation) */
		function onKey(e) {
			if (e.key === 'Escape' && isOpen) { e.preventDefault(); e.stopPropagation(); close(); return; }
			var at = root.activeElement;
			if (!at || at.getAttribute('role') !== 'tab') return;
			var i = -1, n = TABS.length, k;
			for (k = 0; k < n; k++) if (tabButtons[TABS[k][0]] === at) i = k;
			var next = e.key === 'ArrowRight' ? (i + 1) % n : e.key === 'ArrowLeft' ? (i + n - 1) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1;
			if (i < 0 || next < 0) return;
			e.preventDefault();
			select(TABS[next][0], true);
		}

		function select(id, focus) {
			if (id !== current) leave(current);
			current = id;
			TABS.forEach(function (tab) {
				var on = tab[0] === id;
				tabButtons[tab[0]].setAttribute('aria-selected', on ? 'true' : 'false');
				tabButtons[tab[0]].tabIndex = on ? 0 : -1;
				tabPanels[tab[0]].hidden = !on;
			});
			if (focus) tabButtons[id].focus();
			say('');
			render(true);
		}
		/** a tab that goes off screen stops whatever it kept alive */
		function leave(id) { if (id === 'data') stopData(); }

		function open(tab) {
			mount();
			if (!root) return api;
			if (!panel) build();
			if (!isOpen) {
				var active = doc.activeElement;
				returnTo = active && active !== doc.body && active !== host ? active : toggleButton;
				isOpen = true;
				panel.hidden = false;
				toggleButton.setAttribute('aria-expanded', 'true');
			}
			select(typeof tab === 'string' && tabButtons[tab] ? tab : current, true);
			return api;
		}
		function close() {
			if (!isOpen) return api;
			isOpen = false;
			leave(current);
			hideRing();
			panel.hidden = true;
			toggleButton.setAttribute('aria-expanded', 'false');
			var to = returnTo && returnTo.isConnected ? returnTo : toggleButton;
			returnTo = null;
			if (root.activeElement || doc.activeElement === doc.body) { try { to.focus(); } catch (e) { toggleButton.focus(); } }
			return api;
		}

		/** draw the tab that is on screen; fresh = read the page again (Bindings, Data, Accessibility, Speed read on demand) */
		function render(fresh) {
			if (!isOpen) return;
			var body = tabPanels[current];
			if (current === 'errors') renderErrors(body);
			else if (current === 'requests') renderRequests(body);
			else if (current === 'bindings') { if (fresh) renderBindings(body); }
			else if (current === 'data') { if (fresh) startData(body); }
			else if (current === 'a11y') renderA11y(body, fresh);
			else if (current === 'speed') { if (fresh) renderSpeed(body); }
		}
		/** many reports in one turn = one redraw */
		function queueRender(tab) {
			if (!isOpen || current !== tab || renderQueued) return;
			renderQueued = true;
			Promise.resolve().then(function () { renderQueued = false; render(false); });
		}
		function empty(body, text) { clear(body); body.appendChild(h('p', 'dim', text)); }

		// ---------------------------------------------------------------------
		// HIGHLIGHT - an outline over an element of the page
		// ---------------------------------------------------------------------
		function placeRing() {
			if (!ringTarget || !ringTarget.isConnected) { hideRing(); return; }
			var r = ringTarget.getBoundingClientRect();
			ring.style.transform = 'translate(' + Math.round(r.left - 3) + 'px,' + Math.round(r.top - 3) + 'px)';
			ring.style.width = Math.round(r.width + 6) + 'px';
			ring.style.height = Math.round(r.height + 6) + 'px';
		}
		function hideRing() {
			if (!ringTarget) return;
			ringTarget = null;
			if (ring) ring.hidden = true;
			win.clearTimeout(ringTimer);
			win.removeEventListener('scroll', placeRing, true);
			win.removeEventListener('resize', placeRing);
		}
		function highlight(el) {
			if (!el || !el.isConnected || !el.getBoundingClientRect) { say('That element is no longer in the page.'); return false; }
			if (inPanel(el)) return false;
			mount();
			if (!root) return false;
			if (!panel) build();
			hideRing();
			try { el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' }); } catch (e) { el.scrollIntoView(); }
			ringTarget = el;
			ringLabel.textContent = describe(el);
			ring.hidden = false;
			placeRing();
			win.addEventListener('scroll', placeRing, { capture: true, passive: true });
			win.addEventListener('resize', placeRing, { passive: true });
			ringTimer = win.setTimeout(hideRing, 4000);
			say('Outlined ' + describe(el) + ' in the page.');
			return true;
		}

		// ---------------------------------------------------------------------
		// 1. ERRORS - every xon.onError report since the part was loaded
		// ---------------------------------------------------------------------
		xon.onError(function (info) {
			// the panel's own question "is the checker there?" is not a mistake of the page
			if (lint.probing && info.phase === 'request' && /xon\.lint\.js/.test(String(info.url || info.message))) return;
			var entry = { time: now(), phase: info.phase, message: String(info.message), token: info.token || null, url: info.url || null, status: info.status === undefined ? null : info.status, element: info.element || null };
			push(errors, entry, MAX_ERRORS);
			record('error', entry);
			updateBadge();
			queueRender('errors');
		});

		function renderErrors(body) {
			if (!errors.length) return empty(body, 'No errors since this page was loaded.');
			clear(body);
			var list = h('ol');
			list.setAttribute('aria-live', 'off');
			for (var i = errors.length - 1; i >= 0; i--) {
				var e = errors[i], li = h('li', 'row');
				add(li, add(h('div'), h('span', 'chip bad', e.phase), h('span', 'dim', 'at ' + ms(e.time))));
				add(li, h('p', 'msg', e.message));
				if (e.token) add(li, h('code', '', e.token));
				if (e.url || e.status !== null) add(li, h('p', 'fix', (e.url ? e.url : '') + (e.status !== null ? '  (HTTP ' + e.status + ')' : '')));
				add(li, elementButton(e.element));
				list.appendChild(li);
			}
			body.appendChild(list);
		}

		// ---------------------------------------------------------------------
		// 2. BINDINGS - read from the DOM when the tab is opened or refreshed
		// ---------------------------------------------------------------------
		var MODIFIERS = { 'data-wait': 1, 'data-once': 1, 'data-key': 1, 'data-confirm': 1, 'data-every': 1, 'data-when-visible': 1 };
		var ID = /^[A-Za-z][\w:.-]*$/, WORD = /^[A-Za-z_:][\w:.-]*$/;
		var KEYNAMES = { arrowup: 'up', arrowdown: 'down', arrowleft: 'left', arrowright: 'right', ' ': 'space', escape: 'esc' };

		/** a plain-word attribute -> { kind, symbol }: the same table as the core's (docs/words.md); null = not a XON word */
		function translate(el, name, v) {
			v = v.trim();
			var word = name.slice(5), q = '\'' + v + '\'';
			switch (word) {
				case 'text': return { kind: 'bindings', symbol: ':text(' + v + ')' };
				case 'model': return { kind: 'bindings', symbol: ':model(' + v + ')' };
				case 'each': return { kind: 'bindings', symbol: ':each(' + v + ')' };
				case 'if': return { kind: 'bindings', symbol: ':show(' + v + ')' };
				case 'toggle': case 'show': case 'hide': return { kind: 'events', symbol: ID.test(v) ? '@click$xon.ui.' + word + '(' + q + ', $this)' : null };
				case 'open': return { kind: 'events', symbol: ID.test(v) ? '@click$xon.ui.open(' + q + ', $this)' : null };
				case 'close': return { kind: 'events', symbol: v ? (ID.test(v) ? '@click$xon.ui.close(' + q + ')' : null) : '@click$xon.ui.close($this)' };
				case 'tabs': return { kind: 'events', symbol: null };
				case 'tab': return { kind: 'events', symbol: ID.test(v) ? '@click$xon.ui.tab(' + q + ', $this) @keydown$xon.ui.tabKey($event, $this)' : null };
				case 'load':
					var s = (el.hasAttribute('data-when-visible') ? '@visible.once' : '@load') + '#get:' + v + '~>(this)';
					if (el.hasAttribute('data-every')) s += ' @every(' + el.getAttribute('data-every').trim() + ')#get:' + v + '~>(this)';
					return { kind: 'loads', symbol: s };
				case 'show-result-in':
					var u = null, method = String(el.getAttribute('method') || 'get').toLowerCase();
					try { u = new win.URL(el.getAttribute('action') || win.location.pathname, win.location.href); } catch (e) { u = null; }
					return { kind: 'forms', symbol: u && el.tagName === 'FORM' && ID.test(v) ? '@submit#' + method + ':' + u.pathname + u.search + '~>#' + v : null };
				case 'instant': case 'load-into': case 'xon-boost': case 'xon-route': return { kind: 'loads', symbol: word.indexOf('xon-') === 0 ? null : 'data-xon-boost' };
			}
			if (word.indexOf('attr-') === 0 && WORD.test(word.slice(5))) return { kind: 'bindings', symbol: ':attr(' + word.slice(5) + ', ' + v + ')' };
			if (word.indexOf('class-') === 0 && WORD.test(word.slice(6))) return { kind: 'bindings', symbol: ':class(' + word.slice(6) + ', ' + v + ')' };
			if (word.indexOf('on-') === 0 && WORD.test(word.slice(3))) {
				var mods = '', wait = el.getAttribute('data-wait'), key = el.getAttribute('data-key');
				if (wait !== null) mods += '.debounce(' + (parseInt(wait, 10) || 300) + ')';
				if (el.hasAttribute('data-once')) mods += '.once';
				if (key && /^key/.test(word.slice(3))) { key = key.trim().toLowerCase(); mods += '.' + (KEYNAMES[key] || key); }
				if (el.hasAttribute('data-confirm')) mods += '.confirm';
				return { kind: 'events', symbol: '@' + word.slice(3) + mods + '$' + v + '($event, $this)' };
			}
			if (xon.triggers && xon.triggers[name]) return { kind: 'parts', symbol: null, part: xon.triggers[name] };
			return null;
		}
		/** "a b(c d) 'e f'" -> the tokens of a data-xon attribute (spaces inside brackets and quotes do not split) */
		function tokens(text) {
			var out = [], depth = 0, quote = '', start = -1, i, c;
			for (i = 0; i <= text.length; i++) {
				c = text.charAt(i);
				if (i === text.length || (!depth && !quote && /\s/.test(c))) { if (start > -1) out.push(text.slice(start, i)); start = -1; continue; }
				if (start < 0) start = i;
				if (quote) { if (c === '\\') i++; else if (c === quote) quote = ''; }
				else if (c === '\'' || c === '"') quote = c;
				else if (c === '(' || c === '[' || c === '{') depth++;
				else if ((c === ')' || c === ']' || c === '}') && depth) depth--;
			}
			return out;
		}
		function kindOfToken(token) {
			if (/^@submit\b/.test(token)) return 'forms';
			if (/#(get|post|put|patch|delete):/i.test(token) || /^[~#]/.test(token)) return 'loads';
			if (token.charAt(0) === ':') return 'bindings';
			return 'events';
		}
		/** walk the page once: fn(element, attributeName, value) for every data-* attribute, fn(element, null) for an unknown hyphenated tag */
		function walk(fn) {
			if (!doc.body) return;
			var walker = doc.createTreeWalker(doc.body, 1, null), el = doc.body, i, a;
			for (; el; el = walker.nextNode()) {
				if (el === host) continue;
				a = el.attributes;
				for (i = 0; i < a.length; i++) if (a[i].name.slice(0, 5) === 'data-') fn(el, a[i].name, a[i].value);
				if (el.tagName.indexOf('-') > 0 && win.customElements && !win.customElements.get(el.tagName.toLowerCase())) fn(el, null, '');
			}
		}
		function renderBindings(body) {
			var groups = { events: [], bindings: [], loads: [], forms: [], parts: [] }, total = 0;
			walk(function (el, name, value) {
				if (name === null) { groups.parts.push({ el: el, text: describe(el), symbol: null, note: 'a tag the browser does not know yet: loaded as a component' }); total++; return; }
				if (MODIFIERS[name]) return;
				if (name === 'data-xon') {
					tokens(value).forEach(function (token) { groups[kindOfToken(token)].push({ el: el, text: 'data-xon="' + token + '"', symbol: null }); total++; });
					return;
				}
				var t = translate(el, name, value);
				if (!t) return;
				groups[t.kind].push({ el: el, text: name + (value ? '="' + value + '"' : ''), symbol: t.symbol, note: t.part ? 'handled by the part "' + t.part + '"' : null });
				total++;
			});
			clear(body);
			if (!total) return empty(body, 'No XON attributes in this page right now.');
			body.appendChild(h('p', 'dim', total + ' in the page right now. Press Refresh to read the page again.'));
			[['events', 'Events'], ['bindings', 'Bindings'], ['loads', 'Loads'], ['forms', 'Forms'], ['parts', 'Parts']].forEach(function (g) {
				var rows = groups[g[0]];
				if (!rows.length) return;
				body.appendChild(h('h3', '', g[1] + ' (' + rows.length + ')'));
				var list = h('ul');
				rows.slice(0, MAX_ROWS).forEach(function (row) {
					var li = h('li', 'row');
					add(li, elementButton(row.el), h('code', '', cut(row.text, 400)));
					if (row.symbol) add(li, h('p', 'fix', 'the same in symbols: ' + cut(row.symbol, 400)));
					if (row.note) add(li, h('p', 'fix', row.note));
					list.appendChild(li);
				});
				body.appendChild(list);
				if (rows.length > MAX_ROWS) body.appendChild(h('p', 'dim', '... and ' + (rows.length - MAX_ROWS) + ' more'));
			});
		}

		// ---------------------------------------------------------------------
		// 3. DATA - the named stores, as a tree that follows the data while on screen
		// ---------------------------------------------------------------------
		/** names of stores: the names used by the bindings in the page + .watch(). xon.reactivity.names() is NOT used to
		 *  discover stores: a store no attribute shows (a token, a draft) stays out of the panel until watch(name) asks. */
		function findStores() {
			var seen = {}, out = [], tried = 0;
			function offer(name) {
				if (seen[name] || tried > 400) return;
				seen[name] = 1; tried++;
				var store;
				try { store = xon.data(name); } catch (e) { store = null; }
				if (store && typeof store === 'object') out.push(name);
			}
			watched.forEach(offer);
			var NAME = /(^|[^\w$.'"])([A-Za-z_][A-Za-z0-9_]*)/g;
			walk(function (el, name, value) {
				if (name === null || !value) return;
				var word = name.slice(5);
				if (!(name === 'data-xon' || /^(text|model|each|if)$/.test(word) || word.indexOf('attr-') === 0 || word.indexOf('class-') === 0)) return;
				var m;
				NAME.lastIndex = 0;
				while ((m = NAME.exec(value))) offer(m[2]);
			});
			return out.sort();
		}
		function preview(v) {
			if (Array.isArray(v)) return '[' + v.length + (v.length === 1 ? ' item]' : ' items]');
			var n = Object.keys(v).length;
			return '{' + n + (n === 1 ? ' key}' : ' keys}');
		}
		function leafText(v) {
			if (typeof v === 'string') return JSON.stringify(cut(v, 300));
			if (typeof v === 'function') return 'function';
			if (typeof v === 'symbol') return 'symbol';
			if (v instanceof Date) return 'Date ' + (isNaN(v) ? 'invalid' : v.toISOString());
			return String(v);
		}
		/** one node of the tree; only OPEN branches read their children (so only what is on screen is watched) */
		function node(key, value, path, depth, trail) {
			var isBranch = value !== null && typeof value === 'object' && !(value instanceof Date);
			if (!isBranch) return add(h('div', 'leaf'), h('span', 'key', key + ': '), h('span', '', leafText(value)));
			var raw = xon.reactivity.toRaw(value);
			var d = h('details'), s = h('summary');
			add(s, h('span', 'key', key), h('span', 'dim', '  ' + preview(value)));
			d.appendChild(s);
			d.xdpPath = path;
			if (trail.indexOf(raw) > -1) { d.appendChild(h('div', 'leaf dim', '(points back to itself)')); return d; }
			if (openPaths[path] && depth < MAX_DEPTH) {
				d.open = true;
				var keys = Object.keys(value), next = trail.concat([raw]);
				keys.slice(0, MAX_CHILDREN).forEach(function (k) { d.appendChild(node(k, value[k], path + '.' + k, depth + 1, next)); });
				if (keys.length > MAX_CHILDREN) d.appendChild(h('div', 'leaf dim', '... and ' + (keys.length - MAX_CHILDREN) + ' more'));
			}
			d.addEventListener('toggle', function () {
				if (d.open === !!openPaths[path]) return;
				if (d.open) openPaths[path] = 1; else delete openPaths[path];
				if (dataEffect) dataEffect.run();
			});
			return d;
		}
		function drawData(body) {
			var focused = root.activeElement, focusPath = focused && focused.parentNode && focused.parentNode.xdpPath;
			var scroll = body.scrollTop;
			clear(body);
			if (!storeList.length) {
				body.appendChild(h('p', 'dim', 'No named data found. The panel lists the stores that the page\'s attributes use (data-text="cart.count"). For another one, type in the console: xon.parts.devpanel.watch(\'name\')'));
				return;
			}
			var tree = h('div', 'tree');
			tree.setAttribute('aria-live', 'off');
			storeList.forEach(function (name) {
				var store = xon.data(name);
				if (store && typeof store === 'object') tree.appendChild(node(name, store, name, 0, []));
			});
			body.appendChild(tree);
			body.scrollTop = scroll;
			if (focusPath) {
				var all = tree.querySelectorAll('details');
				for (var i = 0; i < all.length; i++) if (all[i].xdpPath === focusPath) { all[i].firstChild.focus(); break; }
			}
		}
		function startData(body) {
			stopData();
			storeList = findStores();
			storeList.forEach(function (name) { if (openPaths[name] === undefined) openPaths[name] = 1; });
			// the effect reads the open branches; XON runs it again when one of those values changes
			dataEffect = xon.reactivity.effect(function () { drawData(body); });
		}
		function stopData() { if (dataEffect) { dataEffect.stop(); dataEffect = null; } }

		// ---------------------------------------------------------------------
		// 4. REQUESTS - from the events the core sends; the last 50
		// ---------------------------------------------------------------------
		function pendingFor(target, url) {
			var abs = url ? absolute(url) : null, i, r;
			for (i = requests.length - 1; i >= 0; i--) { r = requests[i]; if (r.state === 'pending' && target && r.target === target && (!abs || r.abs === abs)) return r; }
			for (i = requests.length - 1; i >= 0; i--) { r = requests[i]; if (r.state === 'pending' && abs && r.abs === abs) return r; }
			return null;
		}
		/** what the browser measured for this address (status needs a recent browser) */
		function timing(r) {
			if (!win.performance || !win.performance.getEntriesByName) return null;
			var list = win.performance.getEntriesByName(r.abs, 'resource'), i;
			for (i = 0; i < list.length; i++) if (list[i].startTime >= r.start - 5 && list[i].responseEnd > 0) return list[i];
			return null;
		}
		function finish(r, state, statusCode, fragment) {
			var t = timing(r);
			r.state = state;
			r.duration = t ? t.duration : now() - r.start;
			if (statusCode !== null && statusCode !== undefined) r.status = statusCode;
			else if (t && t.responseStatus) r.status = t.responseStatus;
			if (fragment !== undefined) r.fragment = fragment;
			queueRender('requests');
		}
		doc.addEventListener('xon:before-request', function (e) {
			var d = e.detail || {};
			var r = { id: ++requestSeq, time: now(), start: now(), method: String(d.method || 'GET'), url: String(d.url), abs: absolute(d.url), status: null, duration: null, fragment: null, state: 'pending', target: d.target || null, source: d.source || null };
			// the core lets the last request of a target win: an older one that is still out was replaced
			if (r.target) requests.forEach(function (old) { if (old.state === 'pending' && old.target === r.target) { old.state = 'replaced'; old.duration = r.start - old.start; } });
			push(requests, r, MAX_REQUESTS);
			record('request', r);
			// for the "focus was lost" warning: where was the focus when this request started?
			var active = doc.activeElement;
			if (r.target && active && active !== doc.body && !inPanel(active)) focusBefore.set(r.target, active);
			// another listener may still cancel it: look once this event is over
			Promise.resolve().then(function () { if (e.defaultPrevented && r.state === 'pending') { r.state = 'cancelled'; r.duration = 0; } });
			queueRender('requests');
		}, true);
		doc.addEventListener('xon:after-swap', function (e) {
			var d = e.detail || {}, r = pendingFor(d.target, d.url);
			if (r) finish(r, 'done', d.status, d.trusted ? 'trusted' : true);
			focusCheck(d.target);
		}, true);
		// a core that tells the end of every request (see the report: "xon:after-request") is used when it is there
		doc.addEventListener('xon:after-request', function (e) {
			var d = e.detail || {}, r = pendingFor(d.target, d.url);
			if (!r) return;
			if (typeof d.fragment === 'boolean') r.fragment = d.fragment;
			if (typeof d.status === 'number') r.status = d.status;
			if (d.aborted) finish(r, 'replaced');
			else if (!d.target || d.ok === false) finish(r, d.ok === false ? 'failed' : 'done', d.status);
		}, true);
		doc.addEventListener('xon:error', function (e) {
			var d = e.detail || {};
			if (!d.url) return;
			var r = pendingFor(d.element, d.url) || pendingFor(null, d.url);
			if (!r) return;
			// "not a marked fragment - inserted as text" is an answer that arrived; everything else here failed
			if (d.phase === 'security' && d.status && d.status < 400) finish(r, 'done', d.status, false);
			else finish(r, 'failed', d.status);
		}, true);

		function renderRequests(body) {
			if (!requests.length) return empty(body, 'No requests yet. Requests made by XON attributes and xon.http.request show up here.');
			clear(body);
			var table = h('table'), head = h('tr');
			table.setAttribute('aria-live', 'off');
			['Method', 'Address', 'Status', 'Time', 'Marked fragment', 'Target'].forEach(function (t) { var th = h('th', '', t); th.scope = 'col'; head.appendChild(th); });
			table.appendChild(add(h('thead'), head));
			var rows = h('tbody');
			for (var i = requests.length - 1; i >= 0; i--) {
				var r = requests[i];
				// an answer nobody swapped (a handler took it, or there was no target): ask the browser what happened
				if (r.state === 'pending') { var t = timing(r); if (t) { r.state = 'done'; r.duration = t.duration; if (t.responseStatus) r.status = t.responseStatus; } }
				var tr = h('tr');
				var statusText = r.state === 'pending' ? 'waiting' : r.state === 'cancelled' ? 'cancelled' : r.state === 'replaced' ? 'replaced' : (r.status ? String(r.status) : (r.state === 'failed' ? 'no answer' : 'ok')) + (r.state === 'failed' ? ' (failed)' : '');
				add(tr, h('td', '', r.method), h('td', '', cut(r.url, 300)), h('td', '', statusText), h('td', '', r.duration === null ? '' : ms(r.duration)),
					h('td', '', r.fragment === null ? '' : r.fragment === 'trusted' ? 'trusted place' : r.fragment ? 'yes' : 'no - shown as text'), add(h('td'), elementButton(r.target)));
				rows.appendChild(tr);
			}
			body.appendChild(add(table, rows));
		}

		// ---------------------------------------------------------------------
		// 5. ACCESSIBILITY - the lint part on demand + cheap warnings while the page is used
		// ---------------------------------------------------------------------
		var RULES = { XON910: 'not-a-button', XON911: 'missing-target', XON912: 'focus-lost' };
		function warn(code, message, fix, el) {
			if (el) { if (warned.has(el)) return; warned.add(el); }
			var entry = { time: now(), rule: RULES[code], level: 'warning', message: code + ': ' + message, fix: fix, element: el || null };
			push(warnings, entry, MAX_WARNINGS);
			record('a11y', entry);
			queueRender('a11y');
		}
		var NATIVE = /^(BUTTON|A|INPUT|SELECT|TEXTAREA|SUMMARY|LABEL|OPTION|AREA)$/;
		var CLICK_WORDS = ['data-on-click', 'data-toggle', 'data-show', 'data-hide', 'data-open', 'data-close', 'data-tab'];
		var ID_WORDS = ['data-toggle', 'data-show', 'data-hide', 'data-open', 'data-tab'];
		function clickAction(el) {
			for (var i = 0; i < CLICK_WORDS.length; i++) if (el.hasAttribute(CLICK_WORDS[i])) return CLICK_WORDS[i];
			return /(^|\s)@click\b/.test(el.getAttribute('data-xon') || '') ? 'data-xon="@click..."' : null;
		}
		function checkClickable(el) {
			var word = clickAction(el);
			if (!word) return;
			if (!(NATIVE.test(el.tagName) && (el.tagName !== 'A' || el.hasAttribute('href'))) && !(el.hasAttribute('role') && el.hasAttribute('tabindex'))) {
				warn('XON910', describe(el) + ' reacts to a click (' + word + ') but it is not a button, so the keyboard and screen readers cannot use it.',
					'Use a <button type="button"> for it. If it really cannot be a button, add role="button" tabindex="0" and handle the Enter and Space keys.', el);
			}
			checkIds(el);
		}
		function checkIds(el) {
			for (var i = 0; i < ID_WORDS.length; i++) {
				var id = el.getAttribute(ID_WORDS[i]);
				if (id !== null && ID.test(id.trim()) && !doc.getElementById(id.trim())) {
					warn('XON911', ID_WORDS[i] + '="' + id + '" on ' + describe(el) + ' names an element that is not in the page.',
						'Give the element to show or hide that id: id="' + id.trim() + '" - or correct the name in ' + ID_WORDS[i] + '.', el);
				}
			}
		}
		// one passive listener: looks only at the elements between the click and <body>
		doc.addEventListener('click', function (e) {
			for (var el = e.target; el && el.nodeType === 1 && el !== doc.body; el = el.parentNode) { if (inPanel(el)) return; checkClickable(el); }
		}, { capture: true, passive: true });
		/** after a swap: the element that had the focus is gone and the focus fell back to <body> */
		function focusCheck(target) {
			if (!target) return;
			var before = focusBefore.get(target);
			focusBefore.delete(target);
			if (!before || before.isConnected) return;
			var active = doc.activeElement;
			if (active && active !== doc.body && active !== doc.documentElement) return;
			if (warned.has(target)) warned.delete(target); // each lost focus is worth a line
			warn('XON912', 'The new content of ' + describe(target) + ' replaced the element that had the keyboard focus (' + describe(before) + '); the focus is now nowhere, so a keyboard user starts from the top of the page.',
				'Keep the focused control outside the part that is replaced, or put autofocus on a control in the answer, or give the new content tabindex="-1" and focus it.', target);
		}

		function runLint() {
			lint.state = 'running';
			lint.probing = true;
			var done = function (state, list) { lint.probing = false; lint.state = state; lint.list = list; if (isOpen && current === 'a11y') renderA11y(tabPanels.a11y, false); };
			var promise;
			try { promise = xon.validate(doc.body); } catch (e) { promise = Promise.reject(e); }
			Promise.resolve(promise).then(function (list) {
				done('done', (Array.isArray(list) ? list : []).filter(function (p) { return p && !inPanel(p.element); }));
			}, function () { done('missing', []); });
		}
		function problemRow(p) {
			var li = h('li', 'row'), level = String(p.level || 'warning');
			add(li, add(h('div'), h('span', 'chip ' + (level === 'error' ? 'bad' : 'warn'), level), p.rule ? h('span', 'dim', String(p.rule)) : null));
			add(li, h('p', 'msg', p.message === undefined ? '' : String(p.message)));
			if (p.fix) add(li, h('p', 'fix', 'Fix: ' + String(p.fix)));
			add(li, elementButton(p.element));
			return li;
		}
		function renderA11y(body, fresh) {
			if (fresh && lint.state === 'idle') {
				// the toggles of the page whose target does not exist: one cheap look when the tab is opened
				var list = doc.querySelectorAll('[data-toggle],[data-show],[data-hide],[data-open],[data-tab]');
				for (var i = 0; i < list.length; i++) checkIds(list[i]);
				runLint();
			}
			clear(body);
			body.appendChild(h('h3', '', 'Checks of the page'));
			if (lint.state === 'running' || lint.state === 'idle') body.appendChild(h('p', 'dim', 'Checking...'));
			else if (lint.state === 'missing') body.appendChild(h('p', 'dim', 'Checks not available: the file parts/xon.lint.js was not found next to xon.js.'));
			else if (!lint.list.length) body.appendChild(h('p', 'dim', 'No problems found.'));
			else {
				var ul = h('ul');
				ul.setAttribute('aria-live', 'off');
				lint.list.slice(0, MAX_ROWS).forEach(function (p) { ul.appendChild(problemRow(p)); });
				body.appendChild(ul);
			}
			body.appendChild(h('h3', '', 'Seen while you used the page (' + warnings.length + ')'));
			if (!warnings.length) { body.appendChild(h('p', 'dim', 'Nothing yet. Click around: the panel notes click actions on things that are not buttons, focus that gets lost, and toggles that point at nothing.')); return; }
			var seen = h('ul');
			seen.setAttribute('aria-live', 'off');
			for (var w = warnings.length - 1; w >= 0; w--) seen.appendChild(problemRow(warnings[w]));
			body.appendChild(seen);
		}

		// ---------------------------------------------------------------------
		// 6. SPEED - read when the tab is opened or refreshed
		// ---------------------------------------------------------------------
		try {
			if (win.PerformanceObserver && (win.PerformanceObserver.supportedEntryTypes || []).indexOf('longtask') > -1) {
				new win.PerformanceObserver(function (list) {
					list.getEntries().forEach(function (t) { longTasks.count++; longTasks.total += t.duration; push(longTasks.last, { start: t.startTime, duration: t.duration }, 10); });
				}).observe({ type: 'longtask', buffered: true });
				longTasks.supported = true;
			}
		} catch (e) { /* no long-task reports in this browser */ }

		function renderSpeed(body) {
			clear(body);
			var B = xon.binder || {}, stats = B.stats || {}, dl = h('dl');
			function line(name, value) { add(dl, h('dt', '', name), h('dd', '', value)); }
			line('Event listeners made', String(stats.listeners === undefined ? '?' : stats.listeners));
			line('Data bindings made', String(stats.effects === undefined ? '?' : stats.effects));
			line('Elements cleaned up', String(stats.destroyed === undefined ? '?' : stats.destroyed));
			line('Elements wired now', typeof B.live === 'function' ? String(B.live()) : '?');
			line('Wiring still waiting', typeof B.pending === 'function' ? (B.pending() ? 'yes' : 'no') : '?');
			line('Parts loaded', Object.keys(xon.parts).join(', '));
			line('Long tasks (over 50 ms)', longTasks.supported ? longTasks.count + (longTasks.count ? ', ' + ms(longTasks.total) + ' in total' : '') : 'not reported by this browser');
			body.appendChild(dl);
			if (longTasks.last.length) {
				body.appendChild(h('h3', '', 'Last long tasks'));
				var lt = h('ul');
				longTasks.last.slice().reverse().forEach(function (t) { lt.appendChild(h('li', '', 'at ' + ms(t.start) + ': ' + ms(t.duration))); });
				body.appendChild(lt);
			}
			var entries = [];
			if (win.performance && win.performance.getEntriesByType) {
				entries = win.performance.getEntriesByType('measure').concat(win.performance.getEntriesByType('mark')).filter(function (m) { return String(m.name).indexOf('xon:') === 0; });
				entries.sort(function (a, b) { return a.startTime - b.startTime; });
			}
			body.appendChild(h('h3', '', 'Marks and measures named xon:* (' + entries.length + ')'));
			if (!entries.length) { body.appendChild(h('p', 'dim', 'None. XON writes them in debug mode.')); return; }
			var table = h('table'), rows = h('tbody');
			entries.slice(-MAX_ROWS).forEach(function (m) {
				add(rows, add(h('tr'), h('td', '', cut(m.name, 120)), h('td', '', m.entryType), h('td', '', 'at ' + ms(m.startTime)), h('td', '', m.entryType === 'measure' ? ms(m.duration) : '')));
			});
			body.appendChild(add(table, rows));
		}

		// ---------------------------------------------------------------------
		// START - the part starts itself: the button appears as soon as there is a <body>
		// ---------------------------------------------------------------------
		var api = {
			open: open,
			close: close,
			toggle: function () { return isOpen ? close() : open(); },
			/** everything recorded, oldest first: { kind: 'error' | 'request' | 'a11y', time, ... } - try console.table(xon.parts.devpanel.log) */
			log: log,
			/** show a store in the Data tab that no attribute of the page uses */
			watch: function (name) { name = String(name); if (watched.indexOf(name) < 0) watched.push(name); if (isOpen && current === 'data') render(true); return api; },
			highlight: highlight,
			/** the panel has nothing to bind: it is not driven by attributes */
			bind: function () { }
		};
		if (doc.body) mount();
		else doc.addEventListener('DOMContentLoaded', mount);
		return api;
	});
})();
