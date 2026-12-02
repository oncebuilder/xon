/*! XON 2.1.2 part: templates | MIT */
// The "%" symbol: render a JSON data island (or a store, or a JSON address) through row markup.
// The core loads this part the first time a %token runs (data-each and {name} blanks are core).
//
//   <ul data-xon="%users"><li>{name}</li></ul>          island #users through the element's own markup
//   <ul data-xon="%row(users)"></ul>  <template id="row"><li>{name}</li></template>
//   <ol data-xon="%row($todo.items)"></ol>               a store as the source: the list follows it
//   <div data-xon="%users~>#list"></div>                 into another element
//   <button data-xon="@click%%user~>#form">              fill the fields of a form from island #user
//   %name(#/api/users.json)                              JSON from this site (inside xon.path)
//
// Rows go through xon.template.each: keyed, patched in place, values escaped for where they land.
(function () {
	'use strict';
	window.xon.part('templates', function (xon) {
		var doc = document, win = window, T = xon.template, B = xon.binder, R = xon.reactivity, S = xon.security;
		var fmt = xon._.fmt;

		/** Fill the fields of form from the first item of island `name` (matched by name=""). */
		function populateForm(form, name, notify) {
			form = typeof form === 'string' ? doc.querySelector(form) : form;
			var json = T.itemsOf(T.readJSON(name) || null);
			if (!form || !json.items.length) { xon.debug.warn(fmt(123, 'Template: no data to populate the form from {0}', name)); return false; }
			var item = json.items[0];
			Object.keys(item).forEach(function (key) {
				var selector = '[name="' + String(key).replace(/["\\]/g, '\\$&') + '"]';
				var field = form.querySelector(selector);
				if (!field || !/^(INPUT|TEXTAREA|SELECT)$/.test(field.tagName)) return;
				if (field.type === 'radio') {
					form.querySelectorAll(selector).forEach(function (radio) { radio.checked = radio.value === String(item[key]); });
				} else if (field.type === 'checkbox') {
					field.checked = !!item[key] && item[key] !== '0' && item[key] !== 'false';
				} else {
					field.value = item[key] == null ? '' : item[key];
				}
				if (notify) {
					field.dispatchEvent(new win.Event('input', { bubbles: true }));
					field.dispatchEvent(new win.Event('change', { bubbles: true }));
				}
			});
			return true;
		}

		/**
		 * Row markup of a template, in this order: the element #name when it is a markup
		 * <template> / <script type="text/template">; the element's own markup when it
		 * renders into itself; a .template-content child (or the <template> itself) of the
		 * element; the element's own markup when it holds a {blank}; else the target's own.
		 */
		function markupOf(el, name, target) {
			var holder = name && name !== 'this' ? doc.getElementById(name) : null;
			if (holder && holder.tagName === 'TEMPLATE' && !/^\s*[\[{]/.test(holder.innerHTML)) return holder.innerHTML;
			if (holder && holder.tagName === 'SCRIPT' && /^text\/(template|html)$/.test(holder.type)) return holder.textContent;
			if (!target || target === el) return B.ownMarkup(el);
			if (el.tagName === 'TEMPLATE') return el.innerHTML;
			var inner = el.querySelector('.template-content');
			if (inner) return inner.innerHTML;
			var own = B.ownMarkup(el);
			if (/\{!?\$?[A-Za-z_]\w*(?:\.\w+)*\}/.test(own)) return own;
			return B.ownMarkup(target);
		}
		/** items of a template source: an island id (+ path), a store path, a literal, or #url (JSON, same origin). */
		function templateData(a, c) {
			var source = a.source;
			if (source === null) return T.items(a.name);
			if (source.t === 'url') {
				var url = S.resolveURL((source.v.charAt(0) === '/' ? '' : xon.path + '/') + source.v, { base: xon.path });
				if (!url) throw new Error(fmt(184, 'template data refused (not on this origin / outside xon.path): {0}', source.v));
				return xon.http.request({ url: url.href }).then(function (result) {
					if (!result.ok) throw new Error(fmt(185, 'template data could not be loaded: {0}', source.v));
					return T.itemsOf(S.parseJSON(result.text));
				});
			}
			if (source.t === 'path' && !R.store(source.parts[0])) {
				var island = T.readJSON(source.parts[0]);
				if (island === false) throw new Error(fmt(186, 'template data not found: {0}', source.raw));
				return T.itemsOf(source.parts.length > 1 ? xon.utils.get(island, source.parts.slice(1).join('.')) : island);
			}
			return T.itemsOf(B.evalNode(source, c, true));
		}
		/** run one parsed %token (the binder hands it over) */
		function run(el, node, c) {
			var a = node.action;
			var targets = node.target ? B.resolveTargets(el, node.target, c.target) : [el];
			if (!targets.length) { xon.report('run', fmt(187, 'template target not found: {0}', node.target), { token: node.source, element: el }); return undefined; }
			if (a.form) {
				var form = node.target ? targets[0] : (el.tagName === 'FORM' ? el : (el.closest('form') || el.querySelector('form')));
				if (!form) { xon.report('run', fmt(188, 'no form to fill for %%{0}', a.name), { token: node.source, element: el }); return undefined; }
				populateForm(form, a.name, true);
				return undefined;
			}
			var markups = targets.map(function (target) { return markupOf(el, a.name, target); });
			if (!markups.some(function (m) { return /\S/.test(m); })) { xon.report('bind', fmt(189, 'no row markup for the template %{0} (put it into the element, a <template id>, or the target)', a.name), { token: node.source, element: el }); return undefined; }
			var draw = function (data) {
				for (var i = 0; i < targets.length; i++) T.each(targets[i], markups[i], data.items, { key: el.getAttribute('data-xon-key') || targets[i].getAttribute('data-xon-key') || data.key });
			};
			var reactive = a.source && (a.source.t === 'ctx' || (a.source.t === 'path' && !!R.store(a.source.parts[0])));
			if (reactive && !node.trigger) {
				// a store is the source: keep the list in sync with it
				var effect = R.effect(function () { draw(templateData(a, c)); });
				B.stats.effects++;
				B.onDestroy(el, effect.stop);
				return undefined;
			}
			var data = templateData(a, c);
			if (data && typeof data.then === 'function') return data.then(draw);
			draw(data);
			return undefined;
		}

		T.populateForm = populateForm;
		return { run: run, populateForm: populateForm, markupOf: markupOf };
	});
})();
