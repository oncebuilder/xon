/*! XON 2.2.0 part: tabs | MIT */
// Tabs in plain words (docs/words.md "Tabs"; WAI-ARIA tabs pattern). Loaded by the first data-tabs group (xon.triggers)
// or the first $xon.ui.tab(...) / $xon.ui.tabKey(...) call - the core keeps the words (data-tab -> @click$xon.ui.tab)
// and calls this part:
//
//   <div data-tabs>
//     <button type="button" data-tab="prices">Prices</button> <button type="button" data-tab="terms">Terms</button>
//     <section id="prices">...</section> <section id="terms" hidden>...</section>
//   </div>
//
//   bind(group)          roles (tablist / tab / tabpanel), aria-controls, aria-labelledby, the first shown panel selected
//   tab(id, from)        select the tab of panel #id inside its group: aria-selected, roving tabindex, the panels' hidden
//   tabKey(event, from)  arrow keys, Home and End move between the tabs of a group
(function () {
	'use strict';
	window.xon.part('tabs', function (xon) {
		function byId(id) { return document.getElementById(id); }
		var ui = {
			/** select the tab of panel #id inside its data-tabs group */
			tab: function (id, from) {
				adopt(from);
				var group = from && from.closest ? from.closest('[data-tabs]') : null;
				if (!group) { var t = document.querySelector('[data-tab="' + id + '"]'); group = t ? t.closest('[data-tabs]') : null; }
				if (!group) return;
				var tabs = group.querySelectorAll('[data-tab]');
				for (var i = 0; i < tabs.length; i++) {
					if (tabs[i].closest('[data-tabs]') !== group) continue;
					var on = tabs[i].getAttribute('data-tab') === id, panel = byId(tabs[i].getAttribute('data-tab'));
					tabs[i].setAttribute('aria-selected', on ? 'true' : 'false');
					tabs[i].tabIndex = on ? 0 : -1;
					if (panel) panel.hidden = !on;
				}
			},
			/** arrow keys, Home and End move between the tabs of a group (WAI-ARIA tabs pattern) */
			tabKey: function (e, from) {
				adopt(from);
				var group = from.closest('[data-tabs]'), move = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
				if (!group || (!move && e.key !== 'Home' && e.key !== 'End')) return;
				var tabs = [].filter.call(group.querySelectorAll('[data-tab]'), function (t) { return t.closest('[data-tabs]') === group && !t.disabled; });
				var at = tabs.indexOf(from), next = e.key === 'Home' ? 0 : (e.key === 'End' ? tabs.length - 1 : (at + move + tabs.length) % tabs.length);
				e.preventDefault();
				tabs[next].focus();
				ui.tab(tabs[next].getAttribute('data-tab'), tabs[next]);
			}
		};
		/**
		 * The symbol spelling of tabs - buttons with only data-xon="@click$xon.ui.tab('prices', $this)" - is the same
		 * as the plain words: the first time such a button is used, it and its sibling buttons get the data-tab they
		 * name, their parent becomes the data-tabs group (when there is none), and the roles are set.
		 */
		var TAB_CALL = /xon\.ui\.tab\(\s*'([A-Za-z][\w:.-]*)'/;
		function adopt(from) {
			if (!from || !from.parentElement || from.hasAttribute('data-tab') || !TAB_CALL.test(from.getAttribute('data-xon') || '')) return;
			var group = from.closest('[data-tabs]') || from.parentElement;
			group.setAttribute('data-tabs', '');
			[].forEach.call(group.querySelectorAll('[data-xon*="xon.ui.tab("]:not([data-tab])'), function (b) { var m = TAB_CALL.exec(b.getAttribute('data-xon')); if (m) b.setAttribute('data-tab', m[1]); });
			tabs(group);
		}
		/** roles and keyboard support of a data-tabs group; the tab buttons get a role="tablist" parent of their own */
		function tabs(group) {
			var all = [].filter.call(group.querySelectorAll('[data-tab]'), function (t) { return t.closest('[data-tabs]') === group; });
			if (!all.length) return;
			var parent = all[0].parentNode, list = parent;
			var together = all.every(function (t) { return t.parentNode === parent; });
			if (together && ![].every.call(parent.children, function (c) { return c.hasAttribute('data-tab'); })) {
				// tabs and panels are siblings: wrap the buttons so that the list holds only tabs
				list = document.createElement('div');
				list.setAttribute('data-tablist', '');
				parent.insertBefore(list, all[0]);
				for (var i = 0; i < all.length; i++) list.appendChild(all[i]);
			}
			list.setAttribute('role', 'tablist');
			var current = null;
			all.forEach(function (tab) {
				var id = tab.getAttribute('data-tab'), panel = byId(id);
				tab.setAttribute('role', 'tab');
				if (!tab.id) tab.id = 'tab-' + id;
				tab.setAttribute('aria-controls', id);
				if (panel) {
					panel.setAttribute('role', 'tabpanel');
					panel.setAttribute('aria-labelledby', tab.id);
					if (!panel.hasAttribute('tabindex')) panel.tabIndex = 0;
					if (!current && !panel.hidden) current = id;
				}
			});
			ui.tab(current || all[0].getAttribute('data-tab'), all[0]);
		}
		ui.bind = tabs;
		return ui;
	});
})();
