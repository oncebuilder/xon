/*! XON 2.2.0 component: xon-dialog | MIT */
// A modal dialog on the native <dialog>: the browser keeps the focus inside, Esc closes it and the
// focus goes back to the button that opened it. This adds the open button (button="..."), the title
// (label="..."), a close button, the "open" attribute and the event "closed" { value } on the tag.
// <xon-dialog id="x"> also opens from any <button data-open="x"> of the page; a <button data-close>
// inside closes it.
(function () {
	'use strict';
	var done = new WeakMap(); // host -> its <dialog>
	function show(host, d) {
		if (!d.open && d.isConnected) { d.returnValue = ''; d.showModal(); }
		if (d.open && !host.hasAttribute('open')) host.setAttribute('open', '');
	}
	window.xon.component('xon-dialog', {
		ready: function () {
			var host = this.el, self = this;
			if (done.has(host)) return;
			var d = host.querySelector('dialog.xon-dialog'), opener = host.querySelector('.xon-dialog-open');
			var title = d && d.querySelector('.xon-dialog-title'), close = d && d.querySelector('.xon-dialog-close');
			if (!d) return;
			done.set(host, d);
			if (opener && !opener.textContent.trim()) opener.parentNode.removeChild(opener);
			if (title && !title.textContent.trim()) {
				// no label: the first heading you wrote names the dialog (or aria-label on the tag)
				title.parentNode.removeChild(title);
				var head = d.querySelector('h1,h2,h3,h4,h5,h6');
				if (head) { if (!head.id) head.id = self.uid + '-title'; d.setAttribute('aria-labelledby', head.id); }
				else { d.removeAttribute('aria-labelledby'); if (host.getAttribute('aria-label')) d.setAttribute('aria-label', host.getAttribute('aria-label')); }
			}
			if (close && !close.textContent.trim()) close.textContent = 'Close';
			if (opener) opener.addEventListener('click', function () { show(host, d); });
			if (close) close.addEventListener('click', function () { d.close('close'); });
			d.addEventListener('close', function () {
				if (host.hasAttribute('open')) host.removeAttribute('open');
				self.send('closed', { value: d.returnValue });
			});
			// the core's data-open="id" opens anything that has showModal()
			host.showModal = function () { show(host, d); };
			host.close = function (value) { if (d.open) d.close(value === undefined ? '' : String(value)); };
			if (host.hasAttribute('open')) show(host, d);
		},
		changed: function (name, value) {
			var d = done.get(this.el);
			if (name !== 'open' || !d) return;
			if (value !== null) show(this.el, d); else if (d.open) d.close('');
		}
	});
})();
