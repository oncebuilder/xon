/*! XON 2.0.1 component: xon-tabs | MIT */
// Tabs (WAI-ARIA tabs pattern, automatic activation). Every element child of the tag is a panel;
// its data-label (or its first heading) names its tab. Arrow keys move between the tabs, Home / End
// go to the first / last. selected="2" picks the second tab; the tag says "choose" { index, label }.
(function () {
	'use strict';
	var done = new WeakMap(); // host -> select(n)
	function labelOf(panel, n) {
		var head = panel.querySelector('h1,h2,h3,h4,h5,h6');
		return (panel.getAttribute('data-label') || (head ? head.textContent : '') || 'Tab ' + n).replace(/\s+/g, ' ').trim();
	}
	window.xon.component('xon-tabs', {
		ready: function () {
			var host = this.el, self = this;
			if (done.has(host)) return;
			var list = host.querySelector('.xon-tabs-list');
			if (!list) return;
			done.set(host, function () {});
			if (!list.getAttribute('aria-label')) list.removeAttribute('aria-label');
			var vertical = host.hasAttribute('vertical');
			if (vertical) list.setAttribute('aria-orientation', 'vertical');
			var panels = [].filter.call(list.parentNode.children, function (c) { return c !== list && c.localName !== 'style'; });
			var tabs = panels.map(function (panel, i) {
				if (!panel.id) panel.id = self.uid + '-panel-' + (i + 1);
				var tab = list.children[i] || list.appendChild(document.createElement('button')); // a server-rendered tab is kept
				if (tab.localName === 'button') tab.type = 'button';
				if (!tab.textContent.trim()) tab.textContent = labelOf(panel, i + 1);
				if (!tab.id) tab.id = panel.id + '-tab';
				tab.setAttribute('role', 'tab');
				tab.setAttribute('aria-controls', panel.id);
				panel.setAttribute('role', 'tabpanel');
				panel.setAttribute('aria-labelledby', tab.id);
				if (!panel.hasAttribute('tabindex')) panel.tabIndex = 0;
				return tab;
			});
			var current = -1;
			function select(i, focus, tell) {
				if (!(i >= 0 && i < tabs.length)) return;
				for (var n = 0; n < tabs.length; n++) {
					var on = n === i;
					tabs[n].setAttribute('aria-selected', on ? 'true' : 'false');
					tabs[n].tabIndex = on ? 0 : -1;
					panels[n].hidden = !on;
				}
				if (focus) tabs[i].focus();
				if (i === current) return;
				current = i;
				if (host.getAttribute('selected') !== String(i + 1)) host.setAttribute('selected', String(i + 1));
				if (tell) self.send('choose', { index: i, label: tabs[i].textContent.trim() });
			}
			done.set(host, function (n) { select(parseInt(n, 10) - 1, false, false); });
			list.addEventListener('click', function (e) {
				var tab = e.target.closest('[role="tab"]');
				if (tab && list.contains(tab)) select(tabs.indexOf(tab), true, true);
			});
			list.addEventListener('keydown', function (e) {
				var at = tabs.indexOf(e.target), last = tabs.length - 1, to = -1;
				if (at < 0 || e.altKey || e.ctrlKey || e.metaKey) return;
				var k = e.key;
				if (k === (vertical ? 'ArrowDown' : 'ArrowRight')) to = at === last ? 0 : at + 1;
				else if (k === (vertical ? 'ArrowUp' : 'ArrowLeft')) to = at === 0 ? last : at - 1;
				else if (k === 'Home') to = 0;
				else if (k === 'End') to = last;
				if (to < 0) return;
				e.preventDefault();
				select(to, true, true);
			});
			var start = parseInt(host.getAttribute('selected'), 10) - 1;
			if (!(start >= 0 && start < tabs.length)) start = Math.max(0, tabs.findIndex(function (t) { return t.getAttribute('aria-selected') === 'true'; }));
			select(start, false, false);
		},
		changed: function (name, value) {
			if (name === 'selected' && done.has(this.el)) done.get(this.el)(value);
		}
	});
})();
