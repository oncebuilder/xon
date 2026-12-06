/*! XON 2.2.0 component: xon-toast | MIT */
// Short messages ("Saved", "Copied"). The two live regions are in the page before any message, so
// every message is read out: politely, or at once with urgent. A message stays while the pointer or
// the focus is on it (WCAG 2.2.1) and has a button to dismiss it.
//   <xon-toast id="note"></xon-toast>
//   document.getElementById('note').show('Saved')            or  .show('Failed', { urgent: true, timeout: 0 })
//   <xon-toast message="Saved"></xon-toast>                   a message from the server (or data-attr-message)
// timeout="6000" (ms, 0 = until dismissed), dismiss="Close message" (the name of the button).
(function () {
	'use strict';
	var done = new WeakSet(), MAX = 5;
	function setup(host) {
		var regions = host.querySelectorAll('.xon-toast-list');
		if (regions.length < 2) return null;
		function show(text, options) {
			options = options || {};
			text = text === undefined || text === null ? '' : String(text);
			if (!text.trim()) return null;
			var box = regions[options.urgent ? 1 : 0], item = document.createElement('div'), p = document.createElement('p'), x = document.createElement('button');
			var wait = options.timeout !== undefined ? +options.timeout : parseInt(host.getAttribute('timeout'), 10);
			if (!(wait >= 0)) wait = 6000;
			item.className = 'xon-toast-item';
			p.textContent = text; // text, never markup
			x.type = 'button';
			x.className = 'xon-toast-dismiss';
			x.setAttribute('aria-label', host.getAttribute('dismiss') || 'Dismiss');
			x.textContent = '×';
			item.appendChild(p);
			item.appendChild(x);
			var timer = 0, held = false;
			function gone() {
				window.clearTimeout(timer);
				if (!item.parentNode) return;
				var focus = item.contains(document.activeElement);
				item.parentNode.removeChild(item);
				if (focus && host.isConnected) { host.tabIndex = -1; host.focus(); } // the focus is not lost into <body>
			}
			function arm() { window.clearTimeout(timer); if (wait > 0 && !held) timer = window.setTimeout(gone, wait); }
			function hold(on) { held = on; if (on) window.clearTimeout(timer); else arm(); }
			x.addEventListener('click', gone);
			item.addEventListener('mouseenter', function () { hold(true); });
			item.addEventListener('mouseleave', function () { hold(item.contains(document.activeElement)); });
			item.addEventListener('focusin', function () { hold(true); });
			item.addEventListener('focusout', function (e) { if (!item.contains(e.relatedTarget)) hold(item.matches(':hover')); });
			item.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.preventDefault(); gone(); } });
			box.appendChild(item);
			while (box.children.length > MAX) box.removeChild(box.firstChild);
			arm();
			return { close: gone, element: item };
		}
		return show;
	}
	window.xon.component('xon-toast', {
		ready: function () {
			var host = this.el;
			if (done.has(host)) return;
			var show = setup(host);
			if (!show) return;
			done.add(host);
			host.show = show;
			if (host.getAttribute('message')) show(host.getAttribute('message'), { urgent: host.hasAttribute('urgent') });
		},
		changed: function (name, value) {
			if (name === 'message' && value && typeof this.el.show === 'function') this.el.show(value, { urgent: this.el.hasAttribute('urgent') });
		}
	});
})();
