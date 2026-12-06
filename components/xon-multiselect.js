/*! XON 2.2.0 component: xon-multiselect | MIT */
// Several values from one list (WAI-ARIA combobox + multi-select listbox), chips, Select all / Clear, max; options
// from a <select multiple> inside (taken over) or options="a|b"; the form gets name=value per value. docs/ui.md
(function () {
	'use strict';
	var done = new WeakSet();
	function el(tag, attrs, txt) { var e = document.createElement(tag); for (var k in attrs) e.setAttribute(k, attrs[k]); e.textContent = txt || ''; return e; }
	window.xon.component('xon-multiselect', {
		ready: function () {
			var host = this.el, self = this, q = function (c) { return host.querySelector('.xon-multiselect-' + c); };
			var input = q('input'), list = q('list'), chips = q('chips'), values = q('values'), status = q('status'), count = q('count'), source = q('source'), allB = q('all'), noneB = q('none');
			if (done.has(host) || !input || !list || !chips || !values) return;
			done.add(host);
			var w = function (n, d) { return function (x) { return (host.getAttribute(n) || d).replace(/\{\w+\}/g, x); }; };
			var W = { one: w('count-one', '1 option'), many: w('count', '{n} options'), add: w('added', '{label} chosen'), del: w('removed', '{label} removed'),
				n: w('chosen-count', '{n} chosen'), full: w('full', 'You can choose up to {n}'), rm: w('remove', 'Remove {label}'), req: w('required-message', 'Choose at least one.') };
			chips.setAttribute('aria-label', w('chosen', 'Chosen')());
			allB.textContent = w('select-all', 'Select all')();
			noneB.textContent = w('select-none', 'Clear')();
			var all = [], name = host.getAttribute('name'), chosen = [], shown = [], active = -1;
			var max = parseInt(host.getAttribute('max'), 10) || 0, required = host.hasAttribute('required'), off = host.hasAttribute('disabled');
			var find = function (v) { return all.filter(function (o) { return o.value === v; })[0]; };
			var add = function (o, yes) {
				var v = typeof o === 'string' ? o : o.value;
				if (find(v)) return;
				all.push({ value: v, label: o.textContent ? o.textContent.replace(/\s+/g, ' ').trim() : v, off: !!o.disabled });
				if (yes) chosen.push(v);
			};
			var select = source && source.querySelector('select');
			if (select) { name = name || select.name; required = required || select.required; select.disabled = true; [].forEach.call(select.options, function (o) { add(o, o.selected); }); }
			(host.getAttribute('options') || '').split('|').forEach(function (t) { if (t.trim()) add(t.trim()); });
			if (host.getAttribute('value')) chosen = host.getAttribute('value').split('|');
			var isOn = function (v) { return chosen.indexOf(v) > -1; }, full = function () { return max > 0 && chosen.length >= max; };
			var label = function (v) { return (find(v) || { label: v }).label; };
			function say(t) { status.textContent = ''; status.textContent = t; }
			function mark(i) {
				active = i;
				[].forEach.call(list.children, function (li, n) { li.classList.toggle('xon-multiselect-active', n === i); });
				if (i < 0) return input.removeAttribute('aria-activedescendant');
				input.setAttribute('aria-activedescendant', list.children[i].id);
				list.children[i].scrollIntoView({ block: 'nearest' });
			}
			function open(yes) {
				list.hidden = !yes || !shown.length;
				input.setAttribute('aria-expanded', String(!list.hidden));
				if (list.hidden) mark(-1);
			}
			function filter() { var t = input.value.trim().toLowerCase(); return all.filter(function (o) { return o.label.toLowerCase().indexOf(t) > -1; }); }
			function draw(announce) {
				var keep = shown[active] && shown[active].value;
				shown = filter();
				list.textContent = '';
				active = -1;
				shown.forEach(function (o, i) {
					var li = el('li', { id: self.uid + '-option-' + i, role: 'option', 'aria-selected': isOn(o.value) }, o.label); // text, never markup
					if (o.off || (full() && !isOn(o.value))) li.setAttribute('aria-disabled', 'true');
					list.appendChild(li);
					if (o.value === keep) active = i;
				});
				if (active > -1 && !list.hidden) mark(active);
				var n = shown.length;
				if (announce) say(n === 1 ? W.one() : W.many(n));
			}
			/** chips, hidden fields, the count, validity */
			function drawChosen() {
				var bs = function () { return chips.querySelectorAll('button'); }, at = [].indexOf.call(bs(), document.activeElement);
				chips.textContent = values.textContent = '';
				chosen.forEach(function (v) {
					var li = el('li'), b = el('button', { type: 'button', class: 'xon-multiselect-chip', 'data-value': v, 'aria-label': W.rm(label(v)) }, label(v) + ' ');
					b.appendChild(el('span', { 'aria-hidden': 'true' }, '×'));
					b.disabled = off;
					chips.appendChild(li).appendChild(b);
					if (name) values.appendChild(el('input', { type: 'hidden', name: name, value: v })).disabled = off;
				});
				chips.hidden = !chosen.length;
				if (at > -1) (bs()[Math.min(at, chosen.length - 1)] || input).focus();
				count.textContent = W.n(chosen.length) + (max ? ' / ' + max : '');
				input.setCustomValidity(required && !chosen.length ? W.req() : '');
				allB.disabled = off || full();
				noneB.disabled = off || !chosen.length;
			}
			function set(next, o, yes) {
				chosen = next.filter(function (v, i) { return find(v) && next.indexOf(v) === i; }).slice(0, max || undefined);
				drawChosen();
				draw(false);
				if (yes === undefined) return;
				self.send('choose', { values: chosen.slice(), labels: chosen.map(label), value: o ? o.value : null, label: o ? o.label : null, selected: yes });
				host.dispatchEvent(new Event('change', { bubbles: true }));
			}
			function toggle(o) {
				if (!o || o.off || off) return;
				var was = isOn(o.value), stop = !was && full();
				if (!stop) set(was ? chosen.filter(function (v) { return v !== o.value; }) : chosen.concat(o.value), o, !was);
				say(stop ? W.full(max) : (was ? W.del : W.add)(o.label) + (!was && full() ? '. ' + W.full(max) : ''));
			}
			input.addEventListener('input', function () { draw(true); open(true); });
			input.addEventListener('keydown', function (e) {
				var k = e.key, isOpen = !list.hidden, n = shown.length, stop = function () { e.preventDefault(); };
				if (k === 'ArrowDown' || k === 'ArrowUp') {
					stop();
					if (!isOpen) { draw(true); open(true); }
					if (n) mark(k === 'ArrowDown' ? (active + 1) % n : (active <= 0 ? n : active) - 1);
				} else if (k === 'Enter') {
					if (isOpen && active > -1) { stop(); toggle(shown[active]); }
				} else if (k === 'Escape' && (isOpen || input.value)) {
					stop();
					if (isOpen) open(false); else { input.value = ''; draw(false); }
				} else if ((k === 'Backspace' || k === 'ArrowLeft') && !input.value && chosen.length) {
					stop();
					if (k === 'Backspace') toggle(find(chosen[chosen.length - 1]));
					else { open(false); chips.lastChild.firstChild.focus(); }
				} else if (/^(Home|End|ArrowLeft|ArrowRight)$/.test(k)) mark(-1);
			});
			['keydown', 'click'].forEach(function (type) {
				chips.addEventListener(type, function (e) {
					var b = e.target.closest('button');
					if (b && (type === 'click' || /^(Delete|Backspace)$/.test(e.key))) { e.preventDefault(); b.focus(); toggle(find(b.getAttribute('data-value'))); }
				});
			});
			list.addEventListener('mousedown', function (e) { e.preventDefault(); }); // the focus stays in the field
			list.addEventListener('click', function (e) { var i = [].indexOf.call(list.children, e.target.closest('[role="option"]')); if (i > -1) { mark(i); toggle(shown[i]); } });
			input.addEventListener('blur', function () { open(false); });
			allB.addEventListener('click', function () {
				set(chosen.concat(filter().filter(function (o) { return !o.off; }).map(function (o) { return o.value; })), null, true);
				say(W.n(chosen.length) + (full() ? '. ' + W.full(max) : ''));
			});
			noneB.addEventListener('click', function () { set([], null, false); say(W.n(0)); input.focus(); });
			set(chosen);
			var initial = chosen.slice();
			if (host.closest('form')) host.closest('form').addEventListener('reset', function () { input.value = ''; set(initial); });
			input.disabled = off;
			Object.defineProperty(host, 'value', { configurable: true, get: function () { return chosen.slice(); },
				set: function (v) { set(Array.isArray(v) ? v.map(String) : String(v || '').split('|').filter(Boolean)); } });
		}
	});
})();
