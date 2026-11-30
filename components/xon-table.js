/*! XON 2.1.0 component: xon-table | MIT */
// The <table data-table="..."> you write inside the tag, with what goes around it: a labelled filter
// box, the status line (read out politely), the pager, and a scroll box that the keyboard can scroll
// (tabindex="0", named after the caption). Sorting, filtering and pages are the table part's
// (docs/table.md). Attributes: filter="Filter orders" (the label; no-filter leaves the box out),
// pages="Order pages" (the name of the pager), label (the name of the scroll box; default: the caption).
(function () {
	'use strict';
	var done = new WeakSet();
	window.xon.component('xon-table', {
		ready: function () {
			var host = this.el, xon = window.xon;
			if (done.has(host)) return;
			var table = host.querySelector('table[data-table]'), tools = host.querySelector('.xon-table-tools'), scroll = host.querySelector('.xon-table-scroll');
			var box = host.querySelector('.xon-table-filter'), status = host.querySelector('.xon-table-status'), pager = host.querySelector('.xon-table-pager');
			if (!scroll) return;
			done.add(host);
			if (!table) { xon.report('parse', 'XON455: <xon-table> needs a <table data-table="orders"> inside it (docs/table.md)', { element: host }); return; }
			var name = table.getAttribute('data-table').trim(), caption = table.caption ? table.caption.textContent.replace(/\s+/g, ' ').trim() : '';
			if (!scroll.getAttribute('aria-label')) { if (caption) scroll.setAttribute('aria-label', caption); else scroll.removeAttribute('aria-label'); }
			if (pager && !pager.getAttribute('aria-label')) pager.setAttribute('aria-label', caption ? caption + ' pages' : 'Pages');
			var label = tools && tools.querySelector('label');
			if (label && !label.textContent.trim()) label.textContent = 'Filter';
			if (tools && host.hasAttribute('no-filter')) { tools.parentNode.removeChild(tools); box = null; }
			if (box) { box.setAttribute('data-table-filter', name); if (table.id) box.setAttribute('aria-controls', table.id); }
			if (status) status.setAttribute('data-table-status', name);
			if (pager) pager.setAttribute('data-table-pager', name);
			xon.part('table').then(function (part) {
				part.bind(table); // the core binds it too; twice is fine
				[box, status, pager].forEach(function (el) { if (el) part.bind(el); });
			}, function () { });
		}
	});
})();
