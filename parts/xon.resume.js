/*! XON 2.0.1 part: resume | MIT */
// RESUME: the server rendered the page and recorded what in it needs XON - so the browser does no work
// at start-up at all. The core sees the note, searches for nothing and loads this part; the part wires the
// recorded elements on the first interaction (or when the page is idle), and every other element is wired
// when an event first reaches it (that is how the core always works for clicks, input, keys ...).
//
//   <script type="application/json" data-xon-resume>
//     {"v": 1, "wire": ["#cart", "#news"], "events": ["chosen"], "data": {"cart": {"count": 2}}, "when": "interaction"}
//   </script>
//
// The contract (docs/resume.md - for servers such as Xonry):
//   v       1 (required). Another version is not read: the page is wired the usual way.
//   wire    CSS selectors of the elements that must work WITHOUT an event: data-text / data-if / data-each /
//           data-attr-* / data-class-* bindings, data-load, @load / @visible / @every tokens, part attributes
//           (data-live, data-table ...). Elements that only react to an event are NOT listed.
//   events  custom event types the markup listens for (data-on-chosen -> "chosen"); click, input, submit,
//           keydown ... are always heard.
//   data    the stores the server rendered the page with: { name: object }. Each is created like
//           xon.data(name, value) unless the page's script made it already.
//   parts   optional parts to fetch while wiring, e.g. ["table"].
//   when    "interaction" (default): the first pointer, key, focus or touch; "idle": when the browser is idle
//           (use it when data changes without the reader - timers, live updates); "now": right after start.
// A malformed note is reported (XON301) and the page is wired the usual way - nothing breaks.
(function () {
	'use strict';
	window.xon.part('resume', function (xon) {
		var doc = document, win = window, fmt = xon._.fmt, B = xon.binder;
		var FIRST = ['pointerdown', 'keydown', 'focusin', 'touchstart', 'wheel'];
		var state = { started: false, wired: false, map: null, elements: 0 };

		function fallback(message) {
			xon.report('parse', message);
			B.resumed = false;
			B.mount(null);
		}
		function wireAll() {
			if (state.wired) return;
			state.wired = true;
			FIRST.forEach(function (type) { doc.removeEventListener(type, wireAll, true); });
			var map = state.map, list = [];
			(map.wire || []).forEach(function (selector) {
				if (typeof selector !== 'string') return;
				try { list = list.concat(Array.prototype.slice.call(doc.querySelectorAll(selector))); } catch (e) { xon.report('parse', fmt(302, 'resume: "{0}" in "wire" is not a CSS selector - skipped', selector)); }
			});
			// wired now, in this event: the first click already sees its bindings
			for (var i = 0; i < list.length; i++) B.wire(list[i]);
			state.elements = list.length;
			(map.parts || []).forEach(function (name) { if (/^[a-z][a-z0-9-]*$/.test(String(name))) xon.part(name).then(undefined, function () { }); });
			doc.dispatchEvent(new win.CustomEvent('xon:resumed', { detail: { elements: list.length } }));
		}
		function start(note) {
			if (state.started) return state;
			state.started = true;
			var map;
			// the note is the page's own: read at start-up only (never from inserted content), and only when it is a
			// child of <head> or <body> - not one hidden deeper inside content (a comment, a post ...)
			if (!note || (note.parentNode !== doc.head && note.parentNode !== doc.body)) { fallback(fmt(304, 'the data-xon-resume note must be a child of <head> or <body> - it was not read, the page is wired the usual way')); return state; }
			try { map = xon.security.parseJSON(note.textContent); } catch (e) { fallback(fmt(301, 'the data-xon-resume note is not valid JSON - the page is wired the usual way')); return state; }
			if (!map || map.v !== 1 || (map.wire !== undefined && !Array.isArray(map.wire))) { fallback(fmt(303, 'the data-xon-resume note is not version 1 ({"v": 1, "wire": [...]}) - the page is wired the usual way')); return state; }
			state.map = map;
			(Array.isArray(map.events) ? map.events : []).forEach(function (type) { if (/^[A-Za-z][\w:-]*$/.test(String(type))) B.listenFor(type); });
			var data = map.data && typeof map.data === 'object' ? map.data : {};
			Object.keys(data).forEach(function (name) {
				if (!xon.data(name) && data[name] && typeof data[name] === 'object') xon.data(name, data[name]);
			});
			if (map.when === 'now') wireAll();
			else if (map.when === 'idle') (win.requestIdleCallback || function (fn) { return win.setTimeout(fn, 1); })(wireAll, { timeout: 2000 });
			else FIRST.forEach(function (type) { doc.addEventListener(type, wireAll, { capture: true, passive: true }); });
			return state;
		}
		return { start: start, wire: wireAll, state: state };
	});
})();
