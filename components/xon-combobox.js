/*! XON 2.1.2 component: xon-combobox | MIT */
// A combobox with a list of suggestions (WAI-ARIA combobox pattern, list autocomplete with manual
// selection). Suggestions: a <datalist> of <option>s inside the tag (valid HTML), list="id" of a
// <datalist> elsewhere in the page, options="Red|Green|Blue", or
// (bare <option>s directly inside the tag are still read, but that is not valid HTML), or
// src="/cities" on this site, asked as /cities?q=text and answering JSON ["Paris", ...] or
// [{ "value": "FR", "label": "France" }, ...] (strict JSON, shown as text).
// Keys: typing filters; Down / Up open the list and move in it (aria-activedescendant: the focus
// stays in the field); Enter takes the suggestion; Esc closes the list, a second Esc empties the field;
// Alt+Down opens it without moving. The form receives the value (name="..."); "choose" { value, label }.
(function () {
	'use strict';
	var done = new WeakSet(), MAX = 50;
	function norm(o) {
		if (o === null || o === undefined) return null;
		if (typeof o !== 'object') return { value: String(o), label: String(o) };
		var label = o.label !== undefined ? o.label : o.value;
		if (label === undefined || label === null) return null;
		return { value: String(o.value !== undefined && o.value !== null ? o.value : label), label: String(label) };
	}
	window.xon.component('xon-combobox', {
		ready: function () {
			var host = this.el, self = this, xon = window.xon;
			if (done.has(host)) return;
			var input = host.querySelector('.xon-combobox-input'), hidden = host.querySelector('.xon-combobox-value');
			var list = host.querySelector('.xon-combobox-list'), status = host.querySelector('.xon-combobox-status'), source = host.querySelector('.xon-combobox-source');
			if (!input || !list || !hidden) return;
			done.add(host);
			if (!hidden.name) hidden.removeAttribute('name');
			if (!input.placeholder) input.removeAttribute('placeholder');
			if (!list.getAttribute('aria-label')) list.removeAttribute('aria-label');
			['required', 'disabled'].forEach(function (a) { if (host.hasAttribute(a)) input.setAttribute(a, ''); });
			var words = { one: host.getAttribute('count-one') || '1 suggestion', many: host.getAttribute('count') || '{n} suggestions', none: host.getAttribute('none') || 'No suggestions' };
			var all = [], shown = [], active = -1, closedByEsc = false, src = host.getAttribute('src'), asked = 0, timer = 0;
			var addOption = function (o) { all.push({ value: o.value, label: o.textContent.replace(/\s+/g, ' ').trim() }); };
			if (source) [].forEach.call(source.querySelectorAll('option'), addOption);
			var named = host.getAttribute('list') ? document.getElementById(host.getAttribute('list')) : null;
			if (named && named.tagName === 'DATALIST') [].forEach.call(named.querySelectorAll('option'), addOption);
			if (host.getAttribute('options')) host.getAttribute('options').split('|').forEach(function (t) { t = t.trim(); if (t) all.push({ value: t, label: t }); });
			if (src) {
				var url = xon.security.resolveURL(src.trim(), { base: xon.path });
				if (!url || url.origin !== location.origin) { xon.report('security', 'XON450: src="' + src + '" of <xon-combobox> - suggestions only come from this site, like src="/cities"', { element: host }); src = null; }
				else src = url.pathname;
			}
			var known = function (text) {
				var t = text.trim().toLowerCase();
				for (var i = 0; i < all.length; i++) if (all[i].label.toLowerCase() === t) return all[i];
				return null;
			};
			function say(n) { status.textContent = n ? (n === 1 ? words.one : words.many.replace('{n}', n)) : words.none; }
			function mark(i) {
				active = i;
				for (var n = 0; n < list.children.length; n++) list.children[n].setAttribute('aria-selected', n === i ? 'true' : 'false');
				if (i < 0) { input.removeAttribute('aria-activedescendant'); return; }
				input.setAttribute('aria-activedescendant', list.children[i].id);
				var li = list.children[i];
				if (li.offsetTop < list.scrollTop) list.scrollTop = li.offsetTop;
				else if (li.offsetTop + li.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = li.offsetTop + li.offsetHeight - list.clientHeight;
			}
			function open(on) {
				list.hidden = !on || !shown.length;
				input.setAttribute('aria-expanded', list.hidden ? 'false' : 'true');
				if (list.hidden) mark(-1);
			}
			function draw(options, announce) {
				shown = options.slice(0, MAX);
				list.textContent = '';
				shown.forEach(function (o, i) {
					var li = document.createElement('li');
					li.id = self.uid + '-option-' + i;
					li.setAttribute('role', 'option');
					li.setAttribute('aria-selected', 'false');
					li.textContent = o.label; // text, never markup
					list.appendChild(li);
				});
				active = -1;
				if (announce) say(shown.length);
			}
			function filter(text) {
				var t = text.trim().toLowerCase();
				return all.filter(function (o) { return !t || o.label.toLowerCase().indexOf(t) > -1; });
			}
			function ask(text) {
				var turn = ++asked;
				xon.http.request({ url: src + '?q=' + encodeURIComponent(text) }).then(function (r) {
					if (turn !== asked || !r.ok) return;
					var data = xon.security.parseJSON(r.text);
					if (!Array.isArray(data)) { xon.report('request', 'XON451: ' + src + ' must answer a JSON list, like ["Paris", "Rome"] or [{ "value": "FR", "label": "France" }]', { element: host, url: src }); return; }
					all = data.map(norm).filter(Boolean);
					if (document.activeElement !== input) return;
					draw(all, true);
					open(true);
				}, function () { });
			}
			function update(announce) {
				if (src) { window.clearTimeout(timer); var text = input.value; timer = window.setTimeout(function () { ask(text); }, 200); return; }
				draw(filter(input.value), announce);
				open(true);
			}
			function take(i) {
				var o = shown[i];
				if (!o) return;
				input.value = o.label;
				hidden.value = o.value;
				open(false);
				self.send('choose', { value: o.value, label: o.label });
				input.dispatchEvent(new Event('change', { bubbles: true }));
			}
			input.addEventListener('input', function () {
				var hit = known(input.value);
				hidden.value = hit ? hit.value : input.value;
				closedByEsc = false;
				update(true);
			});
			input.addEventListener('keydown', function (e) {
				var k = e.key, isOpen = !list.hidden;
				if (k === 'ArrowDown' || k === 'ArrowUp') {
					e.preventDefault();
					if (!isOpen) { if (!src) draw(filter(input.value), true); open(true); if (e.altKey) return; }
					if (!shown.length) return;
					if (k === 'ArrowDown') mark(active + 1 >= shown.length ? 0 : active + 1);
					else mark(active <= 0 ? shown.length - 1 : active - 1);
				} else if (k === 'Enter') {
					if (isOpen && active > -1) { e.preventDefault(); take(active); }
				} else if (k === 'Escape') {
					if (isOpen) { e.preventDefault(); open(false); closedByEsc = true; }
					else if (input.value && closedByEsc) { e.preventDefault(); input.value = ''; hidden.value = ''; closedByEsc = false; }
					else closedByEsc = true;
				} else if (k === 'Home' || k === 'End' || k === 'ArrowLeft' || k === 'ArrowRight') {
					mark(-1); // the caret moves in the field again
				}
			});
			list.addEventListener('mousedown', function (e) { e.preventDefault(); }); // the focus stays in the field
			list.addEventListener('click', function (e) {
				var li = e.target.closest('[role="option"]');
				if (li) take([].indexOf.call(list.children, li));
			});
			input.addEventListener('blur', function () { open(false); });
			var first = all.filter(function (o) { return o.value === hidden.value; })[0] || known(input.value);
			if (first) { input.value = first.label; hidden.value = first.value; }
		}
	});
})();
