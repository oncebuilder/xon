/*! XON 2.2.0 part: optimistic | MIT */
// Update first, roll back when the server refuses.
//
//   <form action="/todos" method="post" data-show-result-in="list" data-optimistic="todo-row">
//       the moment the form is really sent, a row made from <template id="todo-row"> (filled with the
//       form's values, as text) appears in #list, marked data-pending + aria-busy="true". The server's
//       answer replaces it. If the server refuses: the row goes away, the fields come back, and a
//       role="alert" message says so.
//   data-optimistic-add="#list"       put the row there instead        data-optimistic-first   on top
//   data-optimistic-keep              do not empty the form            data-optimistic-error="..."  the words
//   <button data-optimistic-class="liked">   flips the class + aria-pressed at once, flips back on refusal
//
// This part never sends anything. It only watches the request the core makes for a person's own
// submit / click ("xon:before-request"), and its outcome ("xon:after-swap" / "xon:error").
(function () {
	'use strict';
	window.xon.part('optimistic', function (xon) {
		var doc = document, win = window;
		var CLASS = /^[A-Za-z_][\w-]*$/, LISTS = /^(?:UL|OL|MENU)$/, TABLE = /^(?:TABLE|TBODY|THEAD|TFOOT|TR)$/;
		var pending = [];            // requests that are out: { source, url, target, rows, undo, form, saved }
		var gesture = null;          // the person's submit / click of this very moment
		var wired = false;

		function byId(id) { return id ? doc.getElementById(id) : null; }
		function find(selector) { try { return selector ? doc.querySelector(selector) : null; } catch (e) { return null; } }
		function resultOf(el) { var form = el.tagName === 'FORM' ? el : el.closest('form'); return form ? byId(form.getAttribute('data-show-result-in')) : null; }
		function attrOf(el, name) {
			var holder = el.closest('[' + name + ']');
			return holder ? holder.getAttribute(name) : null;
		}

		function clearAlert(rec) {
			var old = doc.querySelectorAll('[data-optimistic-failed]');
			for (var i = 0; i < old.length; i++) if (old[i].xonSource === rec.source && old[i].parentNode) old[i].parentNode.removeChild(old[i]);
		}
		/** Say that it did not work: role="alert" text in the result element (or right after the form / button). */
		function announce(rec) {
			var source = rec.source, where = resultOf(source) || rec.target || null;
			var inside = !!where && where.isConnected && !TABLE.test(where.tagName);
			var note = doc.createElement(inside && LISTS.test(where.tagName) ? 'li' : 'p');
			note.setAttribute('role', 'alert');
			note.setAttribute('data-optimistic-failed', '');
			note.xonSource = source;
			note.textContent = attrOf(rec.trigger || source, 'data-optimistic-error') || attrOf(source, 'data-optimistic-error') || 'Could not save. Please try again.';
			if (inside) where.appendChild(note);
			else if (source.parentNode) source.parentNode.insertBefore(note, source.nextSibling);
		}

		function snapshot(form) {
			var out = [], all = form.elements;
			for (var i = 0; i < all.length; i++) {
				var f = all[i];
				if (f.type === 'file' || f.type === 'hidden' || !/^(?:INPUT|SELECT|TEXTAREA)$/.test(f.tagName)) continue;
				out.push({ f: f, value: f.value, checked: f.checked, selected: f.options ? [].map.call(f.options, function (o) { return o.selected; }) : null });
			}
			return out;
		}
		function restore(saved) {
			for (var i = 0; i < saved.length; i++) {
				var s = saved[i], f = s.f;
				if (f.type === 'checkbox' || f.type === 'radio') f.checked = s.checked;
				else if (s.selected) for (var o = 0; o < s.selected.length && o < f.options.length; o++) f.options[o].selected = s.selected[o];
				else f.value = s.value;
			}
		}
		function hasFiles(form) {
			var files = form.querySelectorAll('input[type="file"]');
			for (var i = 0; i < files.length; i++) if (files[i].files && files[i].files.length) return true;
			return false;
		}
		/** What is being sent, as plain text values by field name (a file gives its name). */
		function valuesOf(body, form) {
			var values = {}, data = body && typeof body.forEach === 'function' ? body : (form ? new win.FormData(form) : null);
			if (data) data.forEach(function (value, key) {
				var text = typeof value === 'string' ? value : (value && value.name ? value.name : '');
				values[key] = Object.prototype.hasOwnProperty.call(values, key) ? values[key] + ', ' + text : text;
			});
			return values;
		}

		/** The pending row: the template filled with the values as text, inserted through the sanitizer. */
		function addRow(form, rec, body) {
			var id = (form.getAttribute('data-optimistic') || '').trim();
			if (!id) return;
			var template = byId(id);
			if (!template || template.tagName !== 'TEMPLATE') {
				xon.report('parse', 'XON741: data-optimistic="' + id + '" - there is no <template id="' + id + '"> to make the waiting row from.', { element: form, token: 'data-optimistic="' + id + '"' });
				return;
			}
			var where = form.hasAttribute('data-optimistic-add') ? find(form.getAttribute('data-optimistic-add')) : (resultOf(form) || rec.target);
			if (!where) {
				xon.report('parse', 'XON742: the waiting row has no place. Write data-optimistic-add="#list" (the list it joins) on the form.', { element: form });
				return;
			}
			// {!$field} (HTML) is not offered here: what a person typed is always text
			var markup = String(template.innerHTML).replace(/\{!\$/g, '{$');
			var html = xon.template.interpolate(markup, valuesOf(body, form), null, { decode: false });
			rec.rows = xon.dom.setHTML(where, html, { level: 'template', swap: form.hasAttribute('data-optimistic-first') ? 'prepend' : 'append', render: false });
			for (var i = 0; i < rec.rows.length; i++) {
				rec.rows[i].setAttribute('data-pending', '');
				rec.rows[i].setAttribute('aria-busy', 'true');
			}
			if (rec.rows.length && !form.hasAttribute('data-optimistic-keep') && !hasFiles(form)) {
				rec.saved = snapshot(form);
				form.reset();
			}
		}
		function flip(button, rec) {
			var name = (button.getAttribute('data-optimistic-class') || '').trim();
			if (!CLASS.test(name)) {
				xon.report('parse', 'XON743: data-optimistic-class="' + name + '" - write one class name, like data-optimistic-class="liked".', { element: button });
				return;
			}
			var had = button.classList.contains(name), pressed = button.getAttribute('aria-pressed');
			button.classList.toggle(name, !had);
			button.setAttribute('aria-pressed', had ? 'false' : 'true');
			rec.trigger = button;
			rec.undo = function () {
				button.classList.toggle(name, had);
				if (pressed === null) button.setAttribute('aria-pressed', had ? 'true' : 'false'); else button.setAttribute('aria-pressed', pressed);
			};
		}

		/** The request is over. ok: true (answered), false (refused / failed), null (nobody said: it was replaced or needs no swap). */
		function settle(rec, ok) {
			var at = pending.indexOf(rec);
			if (at < 0) return;
			pending.splice(at, 1);
			if (rec.watch) rec.watch.disconnect();
			var rows = rec.rows || [];
			for (var i = 0; i < rows.length; i++) if (rows[i].parentNode) rows[i].parentNode.removeChild(rows[i]);
			if (ok !== false) return;
			if (rec.undo) rec.undo();
			if (rec.saved) restore(rec.saved);
			announce(rec);
		}

		function onBefore(e) {
			var d = e.detail, source = d && d.source, g = gesture;
			if (!d || !source || source.nodeType !== 1 || String(d.method).toUpperCase() === 'GET' || !g) return;
			if (g.form !== source && g.button !== source && !(g.button && source.contains(g.button))) return;
			var rec = { source: source, url: d.url, target: d.target || null, rows: null, undo: null, saved: null, trigger: null, watch: null };
			clearAlert(rec);
			if (g.button && g.button.hasAttribute('data-optimistic-class')) flip(g.button, rec);
			if (source.tagName === 'FORM' && source === g.form && source.hasAttribute('data-optimistic')) addRow(source, rec, d.body);
			if (!rec.rows && !rec.undo) return;
			gesture = null; // one gesture, one optimistic update
			pending.push(rec);
			// The core marks the source aria-busy while the request is out. If it is not busy in a moment,
			// another listener cancelled the request: undo quietly. When it stops being busy and neither
			// "xon:after-swap" nor "xon:error" follows, the answer needed no swap (or was replaced): tidy up.
			Promise.resolve().then(function () {
				if (pending.indexOf(rec) < 0) return;
				if (source.getAttribute('aria-busy') !== 'true') { if (rec.undo) rec.undo(); if (rec.saved) restore(rec.saved); rec.undo = rec.saved = null; settle(rec, null); return; }
				rec.watch = new win.MutationObserver(function () {
					if (source.getAttribute('aria-busy') === 'true') return;
					win.setTimeout(function () { settle(rec, null); }, 0);
				});
				rec.watch.observe(source, { attributes: true, attributeFilter: ['aria-busy'] });
			});
		}
		function onSwap(e) {
			var d = e.detail || {};
			for (var i = pending.length - 1; i >= 0; i--) if (pending[i].source === d.element || (d.url && pending[i].url === d.url && pending[i].target === d.target)) settle(pending[i], true);
		}
		function onError(e) {
			var d = e.detail || {}, el = d.element, i;
			if (d.phase !== 'request' && d.phase !== 'security') return;
			var answered = d.status >= 200 && d.status < 300; // the server said yes; only the answer could not be shown as HTML
			for (i = pending.length - 1; i >= 0; i--) {
				var rec = pending[i];
				if ((d.url && d.url === rec.url) || (el && (el === rec.source || el === rec.target))) { settle(rec, answered); return; }
			}
			// refused before anything was sent (an address the page did not allow): nothing to undo, but say so
			var g = gesture;
			if (d.phase === 'security' && g && el && (el === g.form || el === g.button) && (el.hasAttribute('data-optimistic') || (g.button && g.button.hasAttribute('data-optimistic-class')))) {
				var refused = { source: el, target: null, trigger: g.button };
				gesture = null;
				clearAlert(refused);
				announce(refused);
			}
		}
		/** Remember a person's own submit / click for the rest of this turn - a script's submit() or click() is not one. */
		function onGesture(e) {
			// isTrusted alone is not enough: the submit event of a script's form.requestSubmit() is trusted too.
			// A person is acting only while the page has user activation (where the browser can say so).
			var ua = win.navigator.userActivation;
			if (e.isTrusted !== true || (ua && ua.isActive !== true)) return;
			var t = e.target, g = null;
			if (e.type === 'submit') {
				if (!t || t.tagName !== 'FORM') return;
				var by = e.submitter && e.submitter.hasAttribute('data-optimistic-class') ? e.submitter : null;
				if (t.hasAttribute('data-optimistic') || by) g = { form: t, button: by };
			} else {
				var b = t && t.closest ? t.closest('[data-optimistic-class]') : null;
				if (b) g = { form: b.form || b.closest('form'), button: b };
			}
			if (!g) return;
			gesture = g;
			win.setTimeout(function () { if (gesture === g) gesture = null; }, 0);
		}

		return {
			bind: function () {
				if (wired) return;
				wired = true;
				doc.addEventListener('submit', onGesture, true);
				doc.addEventListener('click', onGesture, true);
				doc.addEventListener('xon:before-request', onBefore);
				doc.addEventListener('xon:after-swap', onSwap);
				doc.addEventListener('xon:error', onError);
			},
			/** How many optimistic updates are waiting for their answer. */
			pending: function () { return pending.length; }
		};
	});
})();
