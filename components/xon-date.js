/*! XON 2.1.1 component: xon-date | MIT */
// A date field: the browser's own <input type="date"> (its calendar, its keyboard, the format of the
// visitor's language) with a label, a hint that says the allowed dates in words, and a message in words
// when the date is outside them (aria-invalid + aria-describedby). Alt+Down opens the calendar.
// Attributes: label, name, value, min, max (YYYY-MM-DD), hint, required, message; "choose" { value }.
(function () {
	'use strict';
	var done = new WeakSet(), ISO = /^\d{4}-\d{2}-\d{2}$/;
	/** "2026-03-01" -> "1 March 2026" in the page's language; the text itself when it can not be read */
	function words(iso) {
		if (!ISO.test(iso)) return iso;
		try {
			var d = new Date(iso + 'T00:00:00Z');
			if (isNaN(d.getTime())) return iso;
			return new Intl.DateTimeFormat(document.documentElement.lang || undefined, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(d);
		} catch (e) { return iso; }
	}
	window.xon.component('xon-date', {
		ready: function () {
			var host = this.el, self = this;
			if (done.has(host)) return;
			var input = host.querySelector('.xon-date-input'), hint = host.querySelector('.xon-date-hint'), error = host.querySelector('.xon-date-error');
			if (!input || !error) return;
			done.add(host);
			['name', 'value', 'min', 'max'].forEach(function (a) { if (!input.getAttribute(a)) input.removeAttribute(a); });
			['required', 'disabled', 'readonly'].forEach(function (a) { if (host.hasAttribute(a)) input.setAttribute(a, ''); });
			var min = input.getAttribute('min') || '', max = input.getAttribute('max') || '';
			if (hint && !hint.textContent.trim()) {
				if (min && max) hint.textContent = 'From ' + words(min) + ' to ' + words(max) + '.';
				else if (min) hint.textContent = 'On or after ' + words(min) + '.';
				else if (max) hint.textContent = 'On or before ' + words(max) + '.';
			}
			if (hint && !hint.textContent.trim()) { input.setAttribute('aria-describedby', error.id); hint.parentNode.removeChild(hint); }
			function message() {
				var v = input.validity, own = host.getAttribute('message');
				if (v.valid) return '';
				if (own) return own;
				if (v.valueMissing) return 'Enter a date.';
				if (v.badInput) return 'Enter a whole date.';
				if (v.rangeUnderflow) return 'Choose ' + words(min) + ' or later.';
				if (v.rangeOverflow) return 'Choose ' + words(max) + ' or earlier.';
				return input.validationMessage;
			}
			function check() {
				var text = message();
				if (text) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
				if (error.textContent !== text) error.textContent = text;
				return !text;
			}
			input.addEventListener('change', function () { if (check() && input.value) self.send('choose', { value: input.value }); });
			input.addEventListener('blur', function () { if (input.value || input.hasAttribute('aria-invalid')) check(); });
			input.addEventListener('invalid', check);
			input.addEventListener('keydown', function (e) {
				if (e.key === 'ArrowDown' && e.altKey && typeof input.showPicker === 'function') { e.preventDefault(); try { input.showPicker(); } catch (x) { /* not allowed now */ } }
			});
		}
	});
})();
