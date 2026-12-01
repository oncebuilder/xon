/*! XON 2.1.1 part: validate | MIT */
// Form rules on top of the browser's own validation.
//
// The browser checks required / type / min / max / pattern / minlength first. This part only adds
// what HTML lacks, through setCustomValidity - so :invalid, checkValidity() and "the form is not
// sent while it is invalid" keep working exactly as before.
//
//   data-rule="match:#password"          the same value as another field of the form
//   data-rule="required-if:#other"       required when the other field is filled in (or "#other=value")
//   data-rule="min-words:3"  "max-words:50"  "one-of:red|green|blue"      (several rules: separate by spaces)
//   data-message="..."  data-message-match="..."  data-message-required="..."   your own words
//   data-error-in="id"                   the field's message is shown, as text, in that element
//   <form data-errors-in="id">           a summary of all problems after a failed submit (focus moves there)
//   data-step  data-step-next  data-step-back  data-step-list              one form in several steps
//
// Rule values are data, never code: a selector is only looked up inside the same form.
(function () {
	'use strict';
	window.xon.part('validate', function (xon) {
		var doc = document, win = window;
		var NATIVE = [['valueMissing', 'required'], ['typeMismatch', 'type'], ['badInput', 'type'], ['rangeUnderflow', 'min'], ['rangeOverflow', 'max'],
			['patternMismatch', 'pattern'], ['tooShort', 'minlength'], ['tooLong', 'maxlength'], ['stepMismatch', 'step']];
		var FIELD = /^(?:INPUT|SELECT|TEXTAREA)$/, NOT_TEXT = /^(?:button|submit|reset|image|hidden)$/;
		var forms = new WeakMap();   // form -> { live: [fields that show their state], failed: [], step: 0, queued: false }
		var parsed = new WeakMap();  // field -> { raw, list }
		var boxes = new WeakSet(), told = new WeakMap();
		var serial = 0;

		function tell(el, code, message, token) {
			var seen = told.get(el);
			if (!seen) told.set(el, seen = {});
			if (seen[code + token]) return;
			seen[code + token] = true;
			xon.report('parse', code + ': ' + message, { element: el, token: token });
		}
		function isField(el) { return !!el && FIELD.test(el.tagName) && !NOT_TEXT.test(el.type) && typeof el.setCustomValidity === 'function'; }
		function fieldsOf(root, form) {
			var out = [], all = form.elements;
			for (var i = 0; i < all.length; i++) if (isField(all[i]) && (root === form || root.contains(all[i]))) out.push(all[i]);
			return out;
		}
		function valueOf(f, form) {
			if (f.type === 'radio' && f.name) { var group = form.elements.namedItem(f.name); return group && typeof group.value === 'string' ? group.value : (f.checked ? f.value : ''); }
			if (f.type === 'checkbox') return f.checked ? (f.value || 'on') : '';
			return String(f.value === undefined || f.value === null ? '' : f.value);
		}
		/** The other field a rule names: a selector, looked up inside the same form only. */
		function other(f, form, selector, rule) {
			var el = null;
			try { el = form.querySelector(selector); } catch (e) { el = null; }
			if (!el || !FIELD.test(el.tagName)) { tell(f, 'XON722', 'data-rule="' + rule + '" - there is no field "' + selector + '" in this form. Write the id of the other field, like ' + rule.split(':')[0] + ':#password', rule); return null; }
			return el;
		}
		function words(text) { text = text.trim(); return text ? text.split(/\s+/).length : 0; }
		function rulesOf(f) {
			var raw = f.getAttribute('data-rule') || '', p = parsed.get(f);
			if (p && p.raw === raw) return p.list;
			var list = raw.split(/\s+/).filter(Boolean).map(function (rule) {
				var at = rule.indexOf(':');
				return { name: at < 0 ? rule : rule.slice(0, at), arg: at < 0 ? '' : rule.slice(at + 1), raw: rule };
			});
			parsed.set(f, { raw: raw, list: list });
			return list;
		}
		/** The message of the first rule this field breaks, or ''. */
		function broken(f, form) {
			var list = rulesOf(f), v = valueOf(f, form), i, o, n, text = '';
			for (i = 0; i < list.length && !text; i++) {
				var r = list[i];
				switch (r.name) {
					case 'match':
						o = other(f, form, r.arg, r.raw);
						if (o && valueOf(o, form) !== v) text = 'Please enter the same value again.';
						break;
					case 'required-if':
						var eq = r.arg.indexOf('='), want = eq < 0 ? null : r.arg.slice(eq + 1);
						o = other(f, form, eq < 0 ? r.arg : r.arg.slice(0, eq), r.raw);
						if (o && v.trim() === '' && (want === null ? valueOf(o, form).trim() !== '' : valueOf(o, form) === want)) text = 'Please fill in this field.';
						break;
					case 'min-words': case 'max-words':
						n = parseInt(r.arg, 10);
						if (!(n >= 0)) { tell(f, 'XON721', 'data-rule="' + r.raw + '" needs a number, like ' + r.name + ':3', r.raw); break; }
						if (v.trim() === '') break; // an empty field is the business of "required"
						if (r.name === 'min-words' && words(v) < n) text = 'Please write at least ' + n + (n === 1 ? ' word.' : ' words.');
						if (r.name === 'max-words' && words(v) > n) text = 'Please write no more than ' + n + (n === 1 ? ' word.' : ' words.');
						break;
					case 'one-of':
						var options = r.arg.split('|');
						if (v !== '' && options.indexOf(v) < 0) text = 'Please enter one of: ' + options.join(', ') + '.';
						break;
					default:
						tell(f, 'XON721', 'data-rule="' + r.raw + '" is not a rule. The rules are match:#id, required-if:#id, min-words:3, max-words:50 and one-of:a|b|c.', r.raw);
				}
				if (text) text = f.getAttribute('data-message-' + r.name) || f.getAttribute('data-message') || text;
			}
			return text;
		}
		/** Work out the validity of one field (nothing is shown). Native rules first, then data-rule. */
		function compute(f, form) {
			f.setCustomValidity('');
			if (!f.willValidate) return;
			var v = f.validity, text = '';
			if (!v.valid) {
				for (var i = 0; i < NATIVE.length; i++) if (v[NATIVE[i][0]]) { text = f.getAttribute('data-message-' + NATIVE[i][1]) || ''; break; }
			} else if (f.hasAttribute('data-rule')) {
				text = broken(f, form);
			}
			if (text) f.setCustomValidity(text);
		}
		function computeAll(form) {
			var list = fieldsOf(form, form);
			for (var i = 0; i < list.length; i++) compute(list[i], form);
		}
		function slotOf(f) {
			var id = f.getAttribute('data-error-in');
			if (!id) return null;
			var slot = doc.getElementById(id);
			if (!slot) tell(f, 'XON723', 'data-error-in="' + id + '" - there is no element with id="' + id + '" to show the message in.', id);
			return slot;
		}
		function summaryOf(form) {
			var id = form.getAttribute('data-errors-in');
			return id ? doc.getElementById(id) : null;
		}
		/** Show the state of one field: aria-invalid, and its message as text in its data-error-in element. */
		function render(f, st) {
			var bad = f.willValidate && !f.validity.valid, slot = slotOf(f);
			if (bad) {
				f.setAttribute('aria-invalid', 'true');
				if (st.live.indexOf(f) < 0) st.live.push(f);
			} else {
				f.removeAttribute('aria-invalid');
			}
			if (slot) {
				var ids = (f.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean);
				if (ids.indexOf(slot.id) < 0) { ids.push(slot.id); f.setAttribute('aria-describedby', ids.join(' ')); }
				var text = bad ? f.validationMessage : '';
				if (slot.textContent !== text) slot.textContent = text;
			}
			return !bad;
		}
		function labelOf(f) {
			var text = f.labels && f.labels.length ? f.labels[0].textContent : (f.getAttribute('aria-label') || f.name || 'Field');
			return String(text).replace(/\s+/g, ' ').trim().replace(/[:*\s]+$/, '');
		}

		// ---- steps ----
		function stepsOf(form) {
			return [].filter.call(form.querySelectorAll('[data-step]'), function (s) { return s.closest('form') === form; });
		}
		function stepOf(form, el) {
			var steps = stepsOf(form);
			for (var i = 0; i < steps.length; i++) if (steps[i].contains(el)) return i;
			return -1;
		}
		function titleOf(step, n) {
			var named = step.getAttribute('data-step').trim(), head = step.querySelector('legend,h1,h2,h3,h4,h5,h6');
			return named || (head ? head.textContent.replace(/\s+/g, ' ').trim() : '') || 'Step ' + n;
		}
		function showStep(form, st, index, focus) {
			var steps = stepsOf(form), i;
			if (!steps.length) return false;
			index = Math.max(0, Math.min(steps.length - 1, index));
			for (i = 0; i < steps.length; i++) steps[i].hidden = i !== index;
			st.step = index;
			var list = form.querySelector('[data-step-list]');
			if (list) {
				if (!list.children.length) {
					for (i = 0; i < steps.length; i++) { var li = doc.createElement('li'); li.textContent = titleOf(steps[i], i + 1); list.appendChild(li); }
				}
				for (i = 0; i < list.children.length; i++) {
					if (i === index) list.children[i].setAttribute('aria-current', 'step'); else list.children[i].removeAttribute('aria-current');
				}
			}
			if (focus) {
				var to = steps[index].querySelector('input:not([type="hidden"]):not([disabled]),select:not([disabled]),textarea:not([disabled])');
				if (!to) { to = steps[index]; if (!to.hasAttribute('tabindex')) to.setAttribute('tabindex', '-1'); }
				to.focus();
			}
			form.dispatchEvent(new win.CustomEvent('xon:step', { bubbles: true, detail: { index: index, count: steps.length, step: steps[index] } }));
			return true;
		}
		/** Check a list of fields and show what is wrong. true = all fine. */
		function checkFields(form, st, list) {
			var bad = [], plain = null, i;
			for (i = 0; i < list.length; i++) {
				compute(list[i], form);
				if (render(list[i], st)) continue;
				bad.push(list[i]);
				if (!plain && !slotOf(list[i]) && !summaryOf(form)) plain = list[i];
			}
			if (!bad.length) return true;
			if (plain) plain.reportValidity(); // no place of its own for the message: the browser's bubble
			else { st.failed = bad; afterFail(form, st); }
			return false;
		}
		function next(form) {
			var st = setup(form), steps = stepsOf(form);
			if (!steps.length || st.step >= steps.length - 1) return false;
			if (!checkFields(form, st, fieldsOf(steps[st.step], form))) return false;
			clearSummary(form);
			return showStep(form, st, st.step + 1, true);
		}
		function back(form) {
			var st = setup(form);
			if (st.step <= 0) return false;
			clearSummary(form);
			return showStep(form, st, st.step - 1, true);
		}

		// ---- the summary ----
		function clearSummary(form) {
			var box = summaryOf(form);
			if (box && box.firstChild) { box.textContent = ''; box.hidden = true; }
		}
		function summarize(form, st, list) {
			var box = summaryOf(form);
			if (!box) return null;
			if (!boxes.has(box)) {
				boxes.add(box);
				// a link of the summary takes you to its field (and to the step the field is in)
				box.addEventListener('click', function (e) {
					var a = e.target && e.target.closest ? e.target.closest('a') : null, id = a ? (a.getAttribute('href') || '').slice(1) : '';
					var f = id ? doc.getElementById(id) : null;
					if (!f || !form.contains(f)) return;
					e.preventDefault();
					var at = stepOf(form, f);
					if (at > -1 && at !== st.step) showStep(form, st, at, false);
					f.focus();
				});
			}
			box.textContent = '';
			var head = doc.createElement('h2'), ul = doc.createElement('ul');
			head.textContent = form.getAttribute('data-errors-title') || ('There is a problem with ' + list.length + (list.length === 1 ? ' field' : ' fields'));
			for (var i = 0; i < list.length; i++) {
				var f = list[i], li = doc.createElement('li'), a = doc.createElement('a');
				if (!f.id) f.id = 'xon-field-' + (++serial);
				a.setAttribute('href', '#' + f.id);
				a.textContent = labelOf(f) + ': ' + f.validationMessage;
				li.appendChild(a);
				ul.appendChild(li);
			}
			box.appendChild(head);
			box.appendChild(ul);
			box.setAttribute('role', 'alert');
			if (!box.hasAttribute('tabindex')) box.setAttribute('tabindex', '-1');
			box.hidden = false;
			return box;
		}
		/** After a failed check: go to the step of the first problem, show the summary, move the focus. */
		function afterFail(form, st) {
			var list = st.failed.filter(function (f) { return f.isConnected && !f.validity.valid; });
			st.failed = [];
			st.queued = false;
			if (!list.length) return;
			var at = stepOf(form, list[0]);
			if (at > -1 && at !== st.step) showStep(form, st, at, false);
			var box = summarize(form, st, list);
			if (box) box.focus(); else if (!st.native) list[0].focus();
			st.native = false;
		}

		function setup(form) {
			var st = forms.get(form);
			if (st) return st;
			st = { live: [], failed: [], step: 0, queued: false, native: false };
			forms.set(form, st);
			var refresh = function () {
				computeAll(form);
				// fields that already showed a problem follow every keystroke; the others wait for blur
				st.live = st.live.filter(function (f) { return f.isConnected; });
				for (var i = 0; i < st.live.length; i++) render(st.live[i], st);
			};
			form.addEventListener('input', refresh);
			form.addEventListener('change', refresh);
			form.addEventListener('focusout', function (e) {
				if (!isField(e.target) || e.target.form !== form) return;
				compute(e.target, form);
				render(e.target, st);
			});
			// "invalid" does not bubble: it is caught on the way down. The browser fires it for every
			// invalid field when a submit is refused (and so does the core's own check before sending).
			form.addEventListener('invalid', function (e) {
				var f = e.target;
				if (!isField(f)) return;
				if (slotOf(f) || summaryOf(form)) e.preventDefault(); // the message has a place: no bubble as well
				else st.native = true;
				render(f, st);
				if (st.failed.indexOf(f) < 0) st.failed.push(f);
				// a task, not a microtask: when the browser itself refuses a submit, microtasks run between
				// the invalid events of its fields, and the summary must list all of them
				if (!st.queued) { st.queued = true; win.setTimeout(function () { afterFail(form, st); }, 0); }
			}, true);
			form.addEventListener('click', function (e) {
				var b = e.target && e.target.closest ? e.target.closest('button,input[type="submit"],input[type="image"],[data-step-next],[data-step-back]') : null;
				if (!b || !form.contains(b)) return;
				computeAll(form); // values set by a script are seen too
				if (b.hasAttribute('data-step-next')) { e.preventDefault(); next(form); return; }
				if (b.hasAttribute('data-step-back')) { e.preventDefault(); back(form); return; }
				var steps = stepsOf(form), submits = b.type === 'submit' || b.type === 'image';
				if (!steps.length || !submits || st.step >= steps.length - 1) return;
				// a submit button before the last step (also the one the Enter key "presses") means Next
				e.preventDefault();
				if (!/xon\.form\.(?:next|back)/.test(b.getAttribute('data-xon') || '')) next(form);
			}, true);
			form.addEventListener('keydown', function (e) {
				if (e.key !== 'Enter' || e.isComposing) return;
				computeAll(form);
				var t = e.target, steps = stepsOf(form);
				if (!steps.length || st.step >= steps.length - 1 || !t || !/^(?:INPUT|SELECT)$/.test(t.tagName) || /^(?:button|submit|reset|image|file)$/.test(t.type)) return;
				e.preventDefault(); // Enter never skips a step
				next(form);
			});
			form.addEventListener('submit', function (e) {
				var steps = stepsOf(form);
				if (steps.length && st.step < steps.length - 1) { e.preventDefault(); e.stopImmediatePropagation(); next(form); return; }
				clearSummary(form);
			}, true);
			form.addEventListener('reset', function () {
				win.setTimeout(function () {
					var live = st.live;
					st.live = [];
					computeAll(form);
					for (var i = 0; i < live.length; i++) { live[i].removeAttribute('aria-invalid'); var slot = slotOf(live[i]); if (slot) slot.textContent = ''; }
					clearSummary(form);
					if (stepsOf(form).length) showStep(form, st, 0, false);
				}, 0);
			});
			computeAll(form);
			if (stepsOf(form).length) showStep(form, st, 0, false);
			return st;
		}
		function formOf(el) { return el ? (el.tagName === 'FORM' ? el : (el.form || (el.closest ? el.closest('form') : null))) : null; }
		function one(target) {
			if (target && target.nodeType === 1) return target;
			if (typeof target !== 'string' || !target) return null;
			try { return doc.querySelector(target); } catch (e) { return null; }
		}

		var bound = new WeakSet();
		var api = {
			bind: function (el) {
				if (!el || el.nodeType !== 1 || bound.has(el)) return;
				bound.add(el);
				var form = formOf(el);
				if (!form) { tell(el, 'XON724', 'data-rule, data-error-in and data-step work inside a <form>. Put this element in a form.', el.tagName.toLowerCase()); return; }
				var st = forms.get(form);
				if (!st) { setup(form); return; }
				// a field or step that arrived later
				if (isField(el)) compute(el, form);
				else if (el.hasAttribute('data-step')) showStep(form, st, st.step, false);
			},
			/** Check a form, a step or one field now and show what is wrong. Returns true when all is valid. */
			check: function (target) {
				var el = one(target), form = formOf(el);
				if (!form) return false;
				var st = setup(form);
				computeAll(form);
				return checkFields(form, st, isField(el) ? [el] : fieldsOf(el, form));
			},
			/** Next step of the form (the current step must be valid). Takes the form or anything inside it. */
			next: function (target) { var form = formOf(one(target)); return form ? next(form) : false; },
			/** Previous step (nothing is checked). */
			back: function (target) { var form = formOf(one(target)); return form ? back(form) : false; },
			/** Go to step number n (1 = first). Going forward checks every step on the way. */
			go: function (target, n) {
				var form = formOf(one(target));
				if (!form) return false;
				var st = setup(form), to = parseInt(n, 10) - 1;
				if (!(to >= 0)) return false;
				while (st.step < to) if (!next(form)) return false;
				if (st.step > to) { clearSummary(form); showStep(form, st, to, true); }
				return true;
			}
		};
		// the same from markup: data-step-next is @click$xon.form.next($this)
		['next', 'back', 'go', 'check'].forEach(function (name) {
			xon.registry.register('xon.form.' + name, function (a, b) { return api[name](a, b); }, { auto: true, owner: api });
		});
		return api;
	});
})();
