/*! XON 2.1.0 component: xon-tooltip | MIT */
// A tooltip (WAI-ARIA tooltip pattern + WCAG 1.4.13): it describes the first control inside the tag
// (aria-describedby), shows on hover and on keyboard focus, stays while the pointer is on it, and Esc
// hides it. It never holds anything to click: put that in a xon-dialog or a xon-menu.
(function () {
	'use strict';
	var done = new WeakMap(); // host -> hide()
	window.xon.component('xon-tooltip', {
		ready: function () {
			var host = this.el;
			if (done.has(host)) return;
			var tip = host.querySelector('.xon-tooltip-tip');
			var control = host.querySelector('button, a[href], input, select, textarea, [tabindex]:not(.xon-tooltip-tip)');
			if (!tip || !control) return;
			done.set(host, function () {});
			var popover = typeof tip.showPopover === 'function', timer = 0, shown = false;
			if (!popover) { tip.removeAttribute('popover'); tip.hidden = true; }
			var ids = (control.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean);
			if (ids.indexOf(tip.id) < 0) control.setAttribute('aria-describedby', ids.concat(tip.id).join(' '));
			function esc(e) { if (e.key === 'Escape' && shown) { hide(); } }
			function place() {
				var r = control.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight, vw = document.documentElement.clientWidth, st = tip.style;
				var top = r.top - h - 6 >= 0 ? r.top - h - 6 : r.bottom + 6;
				st.position = 'fixed'; st.inset = 'auto'; st.margin = '0';
				st.left = Math.max(0, Math.min(r.left + r.width / 2 - w / 2, vw - w)) + 'px';
				st.top = top + 'px';
			}
			function show() {
				window.clearTimeout(timer);
				if (shown || !tip.textContent.trim()) return;
				shown = true;
				if (popover) tip.showPopover(); else tip.hidden = false;
				place();
				document.addEventListener('keydown', esc, true);
			}
			function hide() {
				window.clearTimeout(timer);
				if (!shown) return;
				shown = false;
				if (popover) { if (tip.matches(':popover-open')) tip.hidePopover(); } else tip.hidden = true;
				document.removeEventListener('keydown', esc, true);
			}
			function later(fn, ms) { window.clearTimeout(timer); timer = window.setTimeout(fn, ms); }
			host.addEventListener('mouseenter', function () { later(show, 150); });
			host.addEventListener('mouseleave', function () { if (!control.matches(':focus-visible')) later(hide, 100); });
			control.addEventListener('focus', show);
			control.addEventListener('blur', hide);
			done.set(host, hide);
		},
		removed: function () { if (done.has(this.el)) done.get(this.el)(); }
	});
})();
