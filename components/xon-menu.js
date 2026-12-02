/*! XON 2.1.2 component: xon-menu | MIT */
// A menu button (WAI-ARIA menu button pattern). The buttons and links you write inside the tag are
// the items. The menu is a native popover: a click outside closes it, Esc closes it.
// Keys: Enter / Space / Down open it on the first item, Up on the last; in the menu Up / Down move
// (and wrap), Home / End, a letter goes to the next item starting with it, Esc and Tab close.
// Choosing an item says "choose" { index, text, value } on the tag (value: the item's value).
(function () {
	'use strict';
	var done = new WeakSet();
	window.xon.component('xon-menu', {
		ready: function () {
			var host = this.el, self = this;
			if (done.has(host)) return;
			var button = host.querySelector('.xon-menu-button'), menu = host.querySelector('.xon-menu-list');
			if (!button || !menu) return;
			done.add(host);
			var popover = typeof menu.showPopover === 'function', want = 0;
			var items = function () { return [].filter.call(menu.querySelectorAll('button, a[href], [role="menuitem"]'), function (i) { return !i.disabled && i.closest('.xon-menu-list') === menu; }); };
			items().forEach(function (i) { i.setAttribute('role', 'menuitem'); i.tabIndex = -1; });
			[].forEach.call(menu.querySelectorAll('hr'), function (hr) { hr.setAttribute('role', 'separator'); });
			if (!popover) { button.removeAttribute('popovertarget'); menu.removeAttribute('popover'); menu.hidden = true; }
			var isOpen = function () { return popover ? menu.matches(':popover-open') : !menu.hidden; };
			function place() {
				var r = button.getBoundingClientRect(), w = menu.offsetWidth, h = menu.offsetHeight, vw = document.documentElement.clientWidth, vh = window.innerHeight;
				var left = Math.max(0, Math.min(r.left, vw - w)), top = r.bottom + h > vh && r.top - h >= 0 ? r.top - h : r.bottom;
				at(left, top);
			}
			function at(left, top) {
				var st = menu.style;
				st.position = 'fixed'; st.inset = 'auto'; st.margin = '0';
				st.left = left + 'px'; st.top = top + 'px';
			}
			function opened(on) {
				button.setAttribute('aria-expanded', on ? 'true' : 'false');
				if (!on) return;
				place();
				var list = items();
				if (list.length) list[want < 0 ? list.length - 1 : 0].focus();
				want = 0;
			}
			function open(last) {
				want = last ? -1 : 0;
				if (isOpen()) { opened(true); return; }
				if (popover) menu.showPopover(); else { menu.hidden = false; opened(true); }
			}
			function close(focus) {
				if (!isOpen()) return;
				if (popover) menu.hidePopover(); else menu.hidden = true;
				opened(false);
				if (focus) button.focus();
			}
			if (popover) {
				menu.addEventListener('beforetoggle', function (e) { if (e.newState === 'open') { var r = button.getBoundingClientRect(); at(r.left, r.bottom); } });
				menu.addEventListener('toggle', function (e) { opened(e.newState === 'open'); });
			}
			else button.addEventListener('click', function () { if (isOpen()) close(false); else open(false); });
			button.addEventListener('keydown', function (e) {
				if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); open(e.key === 'ArrowUp'); }
			});
			menu.addEventListener('keydown', function (e) {
				var list = items(), at = list.indexOf(document.activeElement), to = -1, k = e.key;
				if (k === 'Escape') { e.preventDefault(); close(true); return; }
				if (k === 'Tab') { close(false); return; }
				if (e.altKey || e.ctrlKey || e.metaKey || !list.length) return;
				if (k === 'ArrowDown') to = (at + 1) % list.length;
				else if (k === 'ArrowUp') to = at <= 0 ? list.length - 1 : at - 1;
				else if (k === 'Home') to = 0;
				else if (k === 'End') to = list.length - 1;
				else if (k.length === 1 && k.trim()) {
					// type-ahead: the next item that starts with the letter
					for (var n = 1; n <= list.length && to < 0; n++) {
						var c = list[(at + n) % list.length];
						if (c.textContent.trim().toLowerCase().indexOf(k.toLowerCase()) === 0) to = (at + n) % list.length;
					}
					if (to < 0) return;
				} else return;
				e.preventDefault();
				list[to].focus();
			});
			menu.addEventListener('click', function (e) {
				var item = e.target.closest('[role="menuitem"]'), list = items();
				if (!item || list.indexOf(item) < 0) return;
				close(true);
				self.send('choose', { index: list.indexOf(item), text: item.textContent.trim(), value: item.value || item.getAttribute('data-value') || item.textContent.trim() });
			});
			// the focus left the menu (a click elsewhere is the browser's light dismiss)
			menu.addEventListener('focusout', function (e) { if (e.relatedTarget && !host.contains(e.relatedTarget)) close(false); });
		}
	});
})();
