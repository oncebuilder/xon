/*! XON 2.2.0 component: xon-countdown | MIT */
// The time left until a moment (to="2026-12-31T23:59:59Z") or for a duration (duration="10m", "1h30m",
// "90" = seconds). The visible clock is role="timer" (not read out by itself); a screen reader hears
// the time left only at the milestones (milestones="1h 10m 1m 10s", the default) and when it is done -
// never every second. The clock stops ticking while the page is hidden or the tag is off screen (the
// end still comes on time). paused (duration only) stops the clock; el.restart() starts a duration
// again. At the end: the done words (done="Time is up"), the attribute finished, and the event "done".
(function () {
	'use strict';
	var state = new WeakMap();
	var UNITS = [['day', 86400], ['hour', 3600], ['minute', 60], ['second', 1]];
	function seconds(text) {
		text = String(text || '').replace(/\s+/g, '').toLowerCase();
		if (/^\d+(\.\d+)?$/.test(text)) return +text;
		var m = /^(?:(\d+)d)?(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(text);
		if (!m || !text) return NaN;
		return (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0);
	}
	function two(n) { return n < 10 ? '0' + n : String(n); }
	window.xon.component('xon-countdown', {
		ready: function () {
			var host = this.el, self = this, xon = window.xon;
			if (state.has(host)) return;
			var time = host.querySelector('.xon-countdown-time'), wordsEl = host.querySelector('.xon-countdown-words'), status = host.querySelector('.xon-countdown-status');
			var timer = host.querySelector('.xon-countdown-timer'), labelEl = host.querySelector('.xon-countdown-label');
			if (!time || !wordsEl || !status || !timer) return;
			if (labelEl && !labelEl.textContent.trim()) { labelEl.hidden = true; timer.setAttribute('aria-labelledby', wordsEl.id); }
			var lang = (host.closest('[lang]') || document.documentElement).getAttribute('lang') || undefined;
			var fmt = {};
			function unit(name, n) {
				try {
					if (!fmt[name]) fmt[name] = new Intl.NumberFormat(lang, { style: 'unit', unit: name, unitDisplay: 'long' });
					return fmt[name].format(n);
				} catch (e) { return n + ' ' + name + (n === 1 ? '' : 's'); }
			}
			/** 3725 -> "1 hour, 2 minutes, 5 seconds" (the words a screen reader hears) */
			function say(left) {
				var out = [];
				UNITS.forEach(function (u) { var n = Math.floor(left / u[1]); left -= n * u[1]; if (n) out.push(unit(u[0], n)); });
				return out.length ? out.join(', ') : unit('second', 0);
			}
			var st = { end: 0, left: 0, timer: 0, visible: true, last: Infinity, missed: false, finished: false, io: null };
			state.set(host, st);
			function attr(n, d) { var v = host.getAttribute(n); return v === null ? d : v; }
			function marks() {
				var v = attr('milestones', '1h 10m 1m 10s').trim();
				if (!v || v === 'off') return [];
				return v.split(/[\s,]+/).map(seconds).filter(function (n) { return n > 0; }).sort(function (a, b) { return b - a; });
			}
			function setup() {
				st.finished = false;
				host.removeAttribute('finished');
				var to = host.getAttribute('to'), dur = host.getAttribute('duration');
				if (to) {
					var at = Date.parse(to);
					if (isNaN(at)) { xon.report('parse', 'XON460: to="' + to + '" of <xon-countdown> is not a date and time - write one like to="2026-12-31T23:59:59Z"', { element: host }); at = Date.now(); }
					st.end = at;
					st.left = -1;
				} else if (dur === null) {
					// nothing to count yet: 00:00 until to or duration is set
					st.left = 0;
					st.end = 0;
					return draw(0);
				} else {
					var s = seconds(dur);
					if (!(s >= 0)) { xon.report('parse', 'XON461: <xon-countdown> needs to="2026-12-31T23:59:59Z" or a duration like duration="10m", "1h30m" or "90" (seconds) - found duration="' + (dur || '') + '"', { element: host }); s = 0; }
					st.left = s * 1000;
					st.end = Date.now() + st.left;
				}
				st.last = Infinity;
				tick();
			}
			function paused() { return !host.getAttribute('to') && host.hasAttribute('paused'); }
			function remaining() { return paused() ? st.left : Math.max(0, st.end - Date.now()); }
			function draw(ms) {
				var s = Math.ceil(ms / 1000), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), sec = s % 60;
				var clock = (d || h ? two(h) + ':' : '') + two(m) + ':' + two(sec);
				time.textContent = d ? unit('day', d) + ' ' + clock : clock;
				time.setAttribute('datetime', 'P' + (d ? d + 'D' : '') + 'T' + h + 'H' + m + 'M' + sec + 'S');
				wordsEl.textContent = say(s);
				return s;
			}
			function announce(t) { status.textContent = ''; status.textContent = t; }
			function finish() {
				if (st.finished) return;
				st.finished = true;
				window.clearTimeout(st.timer);
				draw(0);
				host.setAttribute('finished', '');
				announce(attr('done', 'Time is up'));
				self.send('done', {});
			}
			function tick() {
				window.clearTimeout(st.timer);
				if (!host.isConnected || st.finished || (!host.getAttribute('to') && host.getAttribute('duration') === null)) return;
				var ms = remaining();
				if (ms <= 0 && !paused()) return finish();
				var s = draw(ms), list = marks(), crossed = null;
				for (var i = 0; i < list.length; i++) if (s <= list[i] && st.last > list[i]) crossed = list[i];
				if (st.last !== Infinity && crossed !== null) {
					if (st.visible && !document.hidden) announce(attr('left', '{time} left').replace('{time}', say(s)));
					else st.missed = true;
				}
				st.last = s;
				if (paused()) return;
				// ticking only while it can be seen; else one timer for the end (milestones are not read to a hidden page)
				if (!st.visible || document.hidden) { st.timer = window.setTimeout(tick, Math.min(ms, 2147483000)); return; }
				st.timer = window.setTimeout(tick, (ms % 1000 || 1000) + 5);
			}
			function seen() {
				if (st.missed && !document.hidden && st.visible && !st.finished) { st.missed = false; announce(attr('left', '{time} left').replace('{time}', say(Math.ceil(remaining() / 1000)))); }
				tick();
			}
			st.onVisibility = function () { seen(); };
			document.addEventListener('visibilitychange', st.onVisibility);
			if (window.IntersectionObserver) {
				st.io = new IntersectionObserver(function (entries) { st.visible = entries[entries.length - 1].isIntersecting; seen(); });
				st.io.observe(host);
			}
			st.pause = function (on) {
				if (host.getAttribute('to')) return;
				if (on) st.left = Math.max(0, st.end - Date.now()); else st.end = Date.now() + st.left;
				tick();
			};
			st.setup = setup;
			host.restart = function () { setup(); };
			setup();
		},
		changed: function (name, value, old) {
			var st = state.get(this.el);
			if (!st || !st.setup) return;
			if (name === 'to' || name === 'duration') st.setup();
			else if (name === 'paused' && (value === null) !== (old === null)) st.pause(value !== null);
		},
		removed: function () {
			var st = state.get(this.el);
			if (!st) return;
			window.clearTimeout(st.timer);
			if (st.io) st.io.disconnect();
			document.removeEventListener('visibilitychange', st.onVisibility);
			state.delete(this.el);
		}
	});
})();
