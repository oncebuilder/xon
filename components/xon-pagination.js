/*! XON 2.1.0 component: xon-pagination | MIT */
// Pages: Previous, the page numbers (first, last and the ones around the current page), Next.
//   href="/news?page={page}"   real links: they work without JavaScript and the server renders the page
//   no href                    buttons: pressing one sets page="n" and says "choose" { page } on the tag
// The current page has aria-current="page"; every number is named "Page n" (page-label="Strona {n}").
(function () {
	'use strict';
	var done = new WeakMap(); // host -> draw()
	/** 7 places at most: 1 2 3 4 5 ... 20 | 1 ... 9 10 11 ... 20 | 1 ... 16 17 18 19 20 (0 = a gap) */
	function list(page, pages) {
		var out = [], i;
		if (pages <= 7) { for (i = 1; i <= pages; i++) out.push(i); return out; }
		if (page <= 4) return [1, 2, 3, 4, 5, 0, pages];
		if (page >= pages - 3) return [1, 0, pages - 4, pages - 3, pages - 2, pages - 1, pages];
		return [1, 0, page - 1, page, page + 1, 0, pages];
	}
	window.xon.component('xon-pagination', {
		ready: function () {
			var host = this.el, self = this, xon = window.xon;
			if (done.has(host)) return;
			var nav = host.querySelector('.xon-pagination'), ul = host.querySelector('.xon-pagination-list');
			if (!nav || !ul) return;
			if (!nav.getAttribute('aria-label')) nav.setAttribute('aria-label', 'Pages');
			function draw() {
				var pages = Math.max(1, parseInt(host.getAttribute('pages'), 10) || 1), page = Math.min(pages, Math.max(1, parseInt(host.getAttribute('page'), 10) || 1));
				var href = host.getAttribute('href'), name = host.getAttribute('page-label') || 'Page {n}';
				var focus = ul.contains(document.activeElement) ? document.activeElement.getAttribute('data-page-kind') : null;
				var box = document.createDocumentFragment(), again = null, current = null;
				function item(kind, go, text, label, off) {
					var li = document.createElement('li'), el;
					if (off) { el = document.createElement('span'); el.setAttribute('aria-disabled', 'true'); }
					else if (href) {
						el = document.createElement('a');
						var url = href.replace(/\{page\}/g, String(go));
						el.setAttribute('href', xon.security.isAllowedURL(url) ? url : '#');
					} else { el = document.createElement('button'); el.type = 'button'; }
					el.textContent = text;
					if (label) el.setAttribute('aria-label', label);
					if (kind === 'page') { el.setAttribute('aria-current', 'page'); current = el; }
					if (!off) { el.setAttribute('data-page-go', String(go)); el.setAttribute('data-page-kind', kind); }
					if (!off && focus === kind) again = el;
					li.appendChild(el);
					box.appendChild(li);
				}
				item('previous', page - 1, host.getAttribute('previous') || 'Previous', '', page <= 1);
				list(page, pages).forEach(function (n) {
					if (!n) { var li = document.createElement('li'); li.setAttribute('aria-hidden', 'true'); li.textContent = '…'; box.appendChild(li); return; }
					item(n === page ? 'page' : 'n' + n, n, String(n), name.replace('{n}', n), false);
				});
				item('next', page + 1, host.getAttribute('next') || 'Next', '', page >= pages);
				ul.textContent = '';
				ul.appendChild(box);
				if (focus !== null && (again || current)) (again || current).focus(); // Next, Next, Next with the keyboard: the focus stays on the pager
			}
			done.set(host, draw);
			ul.addEventListener('click', function (e) {
				var b = e.target.closest('button[data-page-go]');
				if (!b || host.hasAttribute('href')) return;
				var go = b.getAttribute('data-page-go');
				if (go === host.getAttribute('page')) return;
				host.setAttribute('page', go);
				draw();
				self.send('choose', { page: +go });
			});
			draw();
		},
		changed: function (name) {
			if ((name === 'page' || name === 'pages' || name === 'href') && done.has(this.el)) done.get(this.el)();
		}
	});
})();
