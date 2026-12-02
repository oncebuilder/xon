/*! XON 2.1.2 part: virtual | MIT */
// Long lists: only the rows on screen (plus a few) are in the page; scrolling swaps them.
//
//   <ul data-each="rows" data-virtual style="max-height: 400px; overflow: auto"><li>{label}</li></ul>
//   <ul data-each="rows" data-virtual="32">          every row is 32 px high (fixed: no measuring at all)
//   <table data-table="orders" data-table-virtual>    the part "table" uses this part for its <tbody>
//
// Rows are measured as they appear (data-virtual without a number), so rows of different heights work;
// an estimate stands in for the rows not seen yet. The list scrolls inside the nearest scrolling ancestor,
// or with the page. Screen readers hear the real size of the list: aria-setsize / aria-posinset on list
// items, aria-rowcount / aria-rowindex on table rows. Rows that can take focus (tabindex) can be walked
// with the arrow keys, Page Up / Down, Home and End - the row is brought on screen first; the row that has
// focus is never taken out of the page while the reader is on it.
//
// API (docs/virtual.md):
//   xon.parts.virtual.mount(host, markup, rows | getter, { key, height, overscan })
//     -> { update(rows), scrollTo(index), destroy(), range() }
//   rows: an array (call update(rows) for new data), or a function that returns the list - then the part
//   reads it in an effect and follows the data by itself (that is how data-each data-virtual works).
(function () {
	'use strict';
	window.xon.part('virtual', function (xon) {
		var doc = document, win = window, T = xon.template, R = xon.reactivity;
		var ESTIMATE = 32, OVERSCAN = 6;

		function scroller(el) {
			for (var n = el.parentElement; n && n !== doc.body && n !== doc.documentElement; n = n.parentElement) {
				var oy = win.getComputedStyle(n).overflowY;
				if (oy === 'auto' || oy === 'scroll' || oy === 'overlay') return n;
			}
			// the host scrolls by itself
			var own = win.getComputedStyle(el).overflowY;
			return own === 'auto' || own === 'scroll' ? el : null;
		}
		function spacer(host) {
			var tag = host.tagName, s;
			if (tag === 'TBODY' || tag === 'THEAD' || tag === 'TFOOT' || tag === 'TABLE') {
				// a row without cells: it takes its height, and selectors such as "tbody tr td" find only real rows
				s = doc.createElement('tr');
				s.style.cssText = 'padding:0;border:0;height:0';
				s.xonCell = s;
			} else {
				s = doc.createElement(tag === 'UL' || tag === 'OL' ? 'li' : 'div');
				s.style.cssText = 'list-style:none;margin:0;padding:0;border:0;height:0';
				s.xonCell = s;
			}
			s.setAttribute('aria-hidden', 'true');
			s.setAttribute('data-virtual-spacer', '');
			return s;
		}

		function mount(host, markup, source, options) {
			options = options || {};
			var attr = host.getAttribute('data-virtual');
			var fixed = +(options.height || (attr && /^\d+(\.\d+)?$/.test(attr) ? attr : 0)) || 0;
			var overscan = options.overscan || OVERSCAN;
			var compiled = T.compile(markup, null);
			var getter = typeof source === 'function' ? source : null;
			var items = getter ? [] : (Array.isArray(source) ? source : []);
			var rows = new Map(), heights = [], measured = 0, measuredSum = 0;
			var start = 0, end = 0, frame = 0, gone = false;
			var top = spacer(host), bottom = spacer(host);
			var box = scroller(host);
			var table = host.closest ? host.closest('table') : null;
			var headRows = table && table.tHead ? table.tHead.rows.length : 0;

			host.textContent = '';
			host.appendChild(top);
			host.appendChild(bottom);

			function height(i) { return fixed || heights[i] || (measured ? measuredSum / measured : ESTIMATE); }
			function offset(i) {
				if (fixed) return i * fixed;
				var sum = 0;
				for (var k = 0; k < i; k++) sum += height(k);
				return sum;
			}
			/** the rows that are on screen now: [first, last) */
			function visible() {
				var view, from;
				if (box && box !== host) {
					view = box.clientHeight;
					from = box.scrollTop - (host.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop);
				} else if (box === host) {
					view = host.clientHeight;
					from = host.scrollTop;
				} else {
					view = win.innerHeight;
					from = -host.getBoundingClientRect().top;
				}
				from = Math.max(0, from);
				var n = items.length, i = 0, y = 0;
				if (fixed) i = Math.min(n, Math.floor(from / fixed));
				else while (i < n && y + height(i) <= from) { y += height(i); i++; }
				var first = i, h = 0;
				while (i < n && h < view + 1) { h += height(i); i++; }
				return [Math.max(0, first - overscan), Math.min(n, i + overscan)];
			}
			function keyOf(item, i) {
				return options.key && item && typeof item === 'object' && item[options.key] !== undefined ? 'k:' + item[options.key] : 'i:' + i;
			}
			function build(html) {
				var holder = doc.createElement('div');
				// fill() escaped every value for where it lands; the row markup is the author's (template profile)
				xon.dom.setHTML(holder, html, { level: 'template' });
				return Array.prototype.slice.call(holder.childNodes);
			}
			/** the rows of the window that need nodes: ONE parse for all of them, cut apart at a marker comment */
			function buildAll(list) {
				if (!list.length) return;
				var all = build(list.map(function (r) { return r.html; }).join('<!--xon-row-->')), cut = [[]], at = 0;
				for (var n = 0; n < all.length; n++) {
					if (all[n].nodeType === 8 && all[n].data === 'xon-row') cut[++at] = [];
					else cut[at].push(all[n]);
				}
				for (n = 0; n < list.length; n++) list[n].nodes = cut.length === list.length ? cut[n] : build(list[n].html);
			}
			var live = /\sdata-|<[a-z][\w]*-/i.test(markup); // rows that can carry XON are wired after they are placed
			function focusedIndex() {
				var a = doc.activeElement;
				if (!a || !host.contains(a)) return -1;
				var found = -1;
				rows.forEach(function (row) { for (var n = 0; n < row.nodes.length; n++) if (row.nodes[n] === a || (row.nodes[n].contains && row.nodes[n].contains(a))) found = row.index; });
				return found;
			}
			function label(row, i, n) {
				for (var k = 0; k < row.nodes.length; k++) {
					var el = row.nodes[k];
					if (el.nodeType !== 1) continue;
					if (el.tagName === 'TR' || el.getAttribute('role') === 'row') el.setAttribute('aria-rowindex', String(i + 1 + headRows));
					else if (el.tagName === 'LI' || /^(listitem|option|treeitem|article)$/.test(el.getAttribute('role') || '')) { el.setAttribute('aria-setsize', String(n)); el.setAttribute('aria-posinset', String(i + 1)); }
				}
			}
			function render() {
				if (gone) return;
				if (getter) items = getter() || [];
				var n = items.length, range = visible(), keep = focusedIndex();
				start = range[0]; end = range[1];
				// the row the reader is on stays in the page (the range grows up to it, when it is near)
				if (keep > -1 && keep < n && (keep < start || keep >= end) && Math.abs(keep - start) < 200) { start = Math.min(start, keep); end = Math.max(end, keep + 1); }
				var next = new Map(), before = bottom, created = [], i;
				for (i = start; i < end; i++) {
					var item = items[i];
					if (item === null || typeof item !== 'object') item = { value: item, item: item };
					var key = keyOf(item, i);
					if (next.has(key)) key += ':' + i;
					var html = T.fill(compiled, item, { decode: false, index: i, raw: options.raw });
					var row = rows.get(key);
					if (row && row.html !== html) {
						var focus = focusedIndex() === row.index && xon.parts.morph;
						if (focus) {
							// keep the focused nodes: morph the row in place
							var frag = doc.createDocumentFragment();
							build(html).forEach(function (x) { frag.appendChild(x); });
							var wrap = doc.createElement('div');
							row.nodes.forEach(function (x) { wrap.appendChild(x); });
							xon.parts.morph.morph(wrap, frag);
							row.nodes = Array.prototype.slice.call(wrap.childNodes);
						} else {
							row.nodes.forEach(function (x) { if (x.parentNode) x.parentNode.removeChild(x); });
							row.nodes = null;
							created.push(row);
						}
						row.html = html;
					} else if (!row) {
						row = { html: html, nodes: null };
						created.push(row);
					}
					row.index = i;
					next.set(key, row);
				}
				buildAll(created);
				rows.forEach(function (row, key) {
					if (next.get(key) === row) return;
					row.nodes.forEach(function (x) { if (x.parentNode === host) host.removeChild(x); });
				});
				// place the rows in order between the two spacers (only the nodes not already in place move)
				var order = [];
				next.forEach(function (row) { order.push(row); });
				order.sort(function (a, b) { return a.index - b.index; });
				for (i = order.length - 1; i >= 0; i--) {
					var nodes = order[i].nodes;
					for (var k = nodes.length - 1; k >= 0; k--) {
						if (nodes[k].nextSibling !== before || nodes[k].parentNode !== host) host.insertBefore(nodes[k], before);
						before = nodes[k];
					}
					label(order[i], order[i].index, n);
				}
				rows = next;
				var fresh = [];
				for (i = 0; i < created.length; i++) for (var c = 0; c < created[i].nodes.length; c++) if (created[i].nodes[c].nodeType === 1) fresh.push(created[i].nodes[c]);
				if (xon.binder.done) xon.binder.done(fresh); // wired here: the document observer does not scan them again
				if (live) for (i = 0; i < fresh.length; i++) xon.binder.mount(fresh[i]);
				// measure what is on screen (not with a fixed height): the estimate of the others improves
				if (!fixed) order.forEach(function (row) {
					var h = 0;
					row.nodes.forEach(function (x) { if (x.nodeType === 1) h += x.getBoundingClientRect().height; });
					if (h > 0) {
						if (heights[row.index] === undefined) { measured++; measuredSum += h; }
						else measuredSum += h - heights[row.index];
						heights[row.index] = h;
					}
				});
				if (heights.length > n) heights.length = n;
				top.xonCell.style.height = offset(start) + 'px';
				var below = 0;
				if (fixed) below = (n - end) * fixed;
				else for (i = end; i < n; i++) below += height(i);
				bottom.xonCell.style.height = below + 'px';
				if (table) table.setAttribute('aria-rowcount', String(n + headRows));
				host.setAttribute('data-virtual-range', start + '-' + end + '/' + n);
			}

			// reactive source: the effect reads the list and the rows on screen, so a change of either renders again
			var effect = getter ? R.effect(render) : null;
			if (!getter) render();
			var again = function () { if (effect) effect.run(); else render(); };
			function onScroll() {
				if (frame) return;
				frame = win.requestAnimationFrame(function () { frame = 0; again(); });
			}
			var target = box || win;
			target.addEventListener('scroll', onScroll, { passive: true });
			win.addEventListener('resize', onScroll, { passive: true });

			function scrollTo(index) {
				index = Math.max(0, Math.min(items.length - 1, index | 0));
				var y = offset(index);
				if (box) box.scrollTop = (box === host ? 0 : host.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop) + y;
				else win.scrollTo(win.pageXOffset, host.getBoundingClientRect().top + win.pageYOffset + y);
				again();
			}
			// keyboard: rows that can take focus are walked with the arrow keys; the next row is rendered first
			function onKey(e) {
				var at = focusedIndex();
				if (at < 0 || e.altKey || e.ctrlKey || e.metaKey) return;
				var row = null;
				rows.forEach(function (r) { if (r.index === at) row = r; });
				var first = row && row.nodes.filter(function (x) { return x.nodeType === 1; })[0];
				if (!first || first !== doc.activeElement || !first.hasAttribute('tabindex')) return;
				var page = Math.max(1, end - start - 2 * overscan);
				var to = { ArrowDown: at + 1, ArrowUp: at - 1, PageDown: at + page, PageUp: at - page, Home: 0, End: items.length - 1 }[e.key];
				if (to === undefined) return;
				e.preventDefault();
				to = Math.max(0, Math.min(items.length - 1, to));
				if (to < start + 1 || to >= end - 1) scrollTo(to);
				rows.forEach(function (r) {
					if (r.index !== to) return;
					var el = r.nodes.filter(function (x) { return x.nodeType === 1; })[0];
					if (el) { if (el.scrollIntoView) el.scrollIntoView({ block: 'nearest' }); el.focus({ preventScroll: true }); }
				});
			}
			host.addEventListener('keydown', onKey);

			return {
				update: function (list) { if (!getter) items = Array.isArray(list) ? list : []; again(); },
				scrollTo: scrollTo,
				range: function () { return [start, end, items.length]; },
				destroy: function () {
					gone = true;
					if (effect) effect.stop();
					if (frame) win.cancelAnimationFrame(frame);
					target.removeEventListener('scroll', onScroll);
					win.removeEventListener('resize', onScroll);
					host.removeEventListener('keydown', onKey);
				}
			};
		}

		// data-virtual alone (without data-each) needs nothing: the core and the part "table" call mount()
		return { mount: mount, bind: function () { } };
	});
})();
