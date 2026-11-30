/*! XON 2.0.1 component: xon-accordion | MIT */
// An accordion built on native <details> / <summary>: the browser does Enter, Space and the
// open state. This adds the arrow keys between the headers (Up / Down / Home / End), "single"
// (only one open at a time - native <details name> where the browser has it) and the event
// "toggled" { index, open } on the tag.
(function () {
	'use strict';
	var done = new WeakSet();
	window.xon.component('xon-accordion', {
		ready: function () {
			var host = this.el, self = this;
			if (done.has(host)) return;
			done.add(host);
			var box = host.querySelector('.xon-accordion') || host;
			var items = function () { return [].filter.call(box.querySelectorAll('details'), function (d) { return d.closest('xon-accordion') === host; }); };
			var single = host.hasAttribute('single'), native = 'name' in document.createElement('details');
			if (single && native) items().forEach(function (d) { if (!d.name) d.name = self.uid; });
			box.addEventListener('toggle', function (e) {
				var d = e.target, list = items();
				if (d.localName !== 'details' || list.indexOf(d) < 0) return;
				if (single && d.open && !native) list.forEach(function (o) { if (o !== d && o.open) o.open = false; });
				self.send('toggled', { index: list.indexOf(d), open: d.open });
			}, true); // "toggle" does not bubble: caught on the way down
			box.addEventListener('keydown', function (e) {
				var sum = e.target, list = items().map(function (d) { return d.querySelector('summary'); }).filter(Boolean);
				var at = list.indexOf(sum), to = -1;
				if (at < 0 || e.altKey || e.ctrlKey || e.metaKey) return;
				if (e.key === 'ArrowDown') to = (at + 1) % list.length;
				else if (e.key === 'ArrowUp') to = (at - 1 + list.length) % list.length;
				else if (e.key === 'Home') to = 0;
				else if (e.key === 'End') to = list.length - 1;
				if (to < 0) return;
				e.preventDefault();
				list[to].focus();
			});
		}
	});
})();
