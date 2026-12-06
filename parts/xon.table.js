/*! XON 2.2.0 part: table | MIT */
/**
 * Data tables in plain words. The markup is a real <table>:
 *
 *   <table data-table="orders" data-page-size="20">
 *     <caption>Orders</caption>
 *     <thead><tr><th data-sort="id">No.</th><th data-sort="total" data-type="number">Total</th></tr></thead>
 *     <tbody><tr><td>{id}</td><td>{total}</td></tr></tbody>
 *   </table>
 *   <input type="search" data-table-filter="orders" aria-label="Filter orders">
 *   <nav data-table-pager="orders" aria-label="Orders pages"></nav>
 *   <p data-table-status="orders"></p>
 *
 * Where the rows come from (decided once, from the markup):
 *   - data-table-src="/orders.json"  SERVER: the server sorts, filters and pages; the part asks
 *                                    ?sort=total&dir=desc&page=2&size=20&q=text and expects
 *                                    { "rows": [...], "total": 137 } (strict JSON, shown as text);
 *   - a row with blanks (or a <template> in the <tbody>)   STORE: data-table names an xon.data
 *                                    array ("orders" or "shop.orders"); the table follows it;
 *   - plain rows, no blanks          PAGE: the rows the server already rendered are sorted,
 *                                    filtered and paged in place (data-table is only the name).
 *
 * The plain words are spellings of the symbol engine: a sort button is bound with
 * @click$xon.table.sort('orders', 'total'), a pager button with @click$xon.table.page('orders', 2),
 * the filter box with @input.debounce(250)$xon.table.filter('orders', $this.value).
 *
 * Messages of this part: XON800 - XON849.
 */
(function () {
	'use strict';
	window.xon.part('table', function (xon) {
		var S = xon.security, B = xon.binder, R = xon.reactivity;
		var NAME = /^[A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*)*$/; // a store name or store.path
		var FIELD = /^[A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z0-9_]+)*$/;          // a field of a row
		var UNSAFE = /^(__proto__|constructor|prototype)$/;
		var BLANK = /\{!?\$?[A-Za-z_][\w.]*\}/;
		var MAX_SIZE = 1000, FALLBACK_SIZE = 50;

		var tables = new Map();   // name -> state
		var bound = new WeakMap(); // <table> -> state

		// every text the part shows or speaks; change them with xon.parts.table.words({ ... })
		var words = {
			sortAscending: '{0}, sort ascending',
			sortDescending: '{0}, sort descending',
			previous: 'Previous',
			next: 'Next',
			page: 'Page {0}',
			status: 'Page {0} of {1}, {2} rows',
			statusOne: 'Page {0} of {1}, 1 row',
			statusFiltered: 'Page {0} of {1}, {2} of {3} rows',
			all: '{0} rows',
			allOne: '1 row',
			empty: 'No rows',
			emptyFiltered: 'No rows match',
			failed: 'The rows could not be loaded (error {0}). Try again.',
			offline: 'The rows could not be loaded. Check the connection and try again.',
			unreadable: 'The rows could not be read. Try again.'
		};
		function say(text) {
			var args = arguments;
			return String(text).replace(/\{(\d)\}/g, function (m, n) { return args[+n + 1] === undefined ? '' : String(args[+n + 1]); });
		}
		function warn(message, el, phase, extra) {
			var detail = extra || {};
			detail.element = el || null;
			xon.report(phase || 'parse', message, detail);
		}

		// ---- values ------------------------------------------------------------

		/** row.field or row.nested.field - own properties only, never the prototype chain */
		function valueOf(row, field) {
			if (row === null || typeof row !== 'object') return field === 'value' ? row : undefined;
			if (field.indexOf('.') === -1) return Object.prototype.hasOwnProperty.call(row, field) ? row[field] : undefined;
			var parts = field.split('.'), v = row;
			for (var i = 0; i < parts.length; i++) {
				if (v === null || typeof v !== 'object' || UNSAFE.test(parts[i]) || !Object.prototype.hasOwnProperty.call(v, parts[i])) return undefined;
				v = v[parts[i]];
			}
			return v;
		}
		/** "1,200.50" / "EUR 12" / 12 -> a number; NaN when there is none */
		function toNumber(v) {
			if (typeof v === 'number') return v;
			if (v === null || v === undefined || typeof v === 'object') return NaN;
			var text = String(v).replace(/\u2212/g, '-').replace(/[^0-9.eE+-]/g, '');
			return text === '' ? NaN : parseFloat(text);
		}
		function toTime(v) {
			if (v instanceof Date) return v.getTime();
			if (typeof v === 'number') return v;
			if (v === null || v === undefined || v === '') return NaN;
			return Date.parse(String(v));
		}
		function toText(v) { return (v === null || v === undefined || typeof v === 'object' || typeof v === 'function') ? '' : String(v); }

		var collators = {};
		function collator(el) {
			var holder = el.closest('[lang]'), lang = holder ? holder.getAttribute('lang') : '';
			if (!collators[lang]) {
				try { collators[lang] = new Intl.Collator(lang || undefined, { numeric: true, sensitivity: 'base' }); }
				catch (e) { collators[lang] = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' }); }
			}
			return collators[lang];
		}
		/**
		 * A sorted COPY of rows. Stable: rows that compare equal keep the order they had
		 * (in both directions); rows without a value come last (in both directions).
		 */
		function sortRows(state, rows) {
			var field = state.sort, type = state.types[field] || 'text', down = state.dir === 'desc';
			var compare = type === 'text' ? collator(state.table).compare : null;
			var keyed = rows.map(function (row, i) {
				var raw = valueOf(row, field), key = type === 'number' ? toNumber(raw) : (type === 'date' ? toTime(raw) : toText(raw));
				return { row: row, at: i, key: key, none: compare ? key === '' : key !== key };
			});
			keyed.sort(function (a, b) {
				if (a.none || b.none) return a.none === b.none ? a.at - b.at : (a.none ? 1 : -1);
				var c = compare ? compare(a.key, b.key) : a.key - b.key;
				if (c === 0) return a.at - b.at;
				return down ? -c : c;
			});
			return keyed.map(function (k) { return k.row; });
		}
		/** rows that hold every word of the filter text in one of their fields (case does not matter) */
		function filterRows(state, rows) {
			var needles = state.filter.toLocaleLowerCase().split(/\s+/).filter(Boolean);
			if (!needles.length) return rows;
			var fields = state.filterFields;
			return rows.filter(function (row) {
				var hay = '', i, k;
				if (fields) for (i = 0; i < fields.length; i++) hay += toText(valueOf(row, fields[i])) + '\n';
				else if (row !== null && typeof row === 'object') { for (k in row) if (Object.prototype.hasOwnProperty.call(row, k)) hay += toText(row[k]) + '\n'; }
				else hay = toText(row);
				hay = hay.toLocaleLowerCase();
				for (i = 0; i < needles.length; i++) if (hay.indexOf(needles[i]) === -1) return false;
				return true;
			});
		}

		// ---- the parts of a table: headers, filter box, pager, status ------------

		function linked(kind, state) { return document.querySelectorAll('[data-table-' + kind + '="' + state.name + '"]'); }

		function wireHeaders(state) {
			var table = state.table, head = table.tHead, cells = head ? head.querySelectorAll('th') : [];
			for (var i = 0; i < cells.length; i++) {
				var th = cells[i];
				if (!th.hasAttribute('scope')) th.setAttribute('scope', 'col');
				var field = th.getAttribute('data-sort');
				if (field === null) continue;
				field = field.trim();
				if (!FIELD.test(field) || field.split('.').some(function (p) { return UNSAFE.test(p); })) {
					warn('XON806: data-sort="' + field + '" - write the name of one field of a row, like data-sort="total"', th);
					continue;
				}
				var type = (th.getAttribute('data-type') || 'text').trim().toLowerCase();
				if (type !== 'number' && type !== 'date' && type !== 'text') {
					warn('XON807: data-type="' + type + '" - write data-type="number", data-type="date" or leave it out for text', th);
					type = 'text';
				}
				state.types[field] = type;
				// an author who wrote aria-sort="descending" in the HTML chose the first order
				var first = th.getAttribute('aria-sort');
				if (!state.sort && (first === 'ascending' || first === 'descending')) { state.sort = field; state.dir = first === 'ascending' ? 'asc' : 'desc'; }
				var button = th.querySelector('button');
				if (!button) {
					// a real button: Tab reaches it, Enter and Space press it
					button = document.createElement('button');
					button.type = 'button';
					while (th.firstChild) button.appendChild(th.firstChild);
					th.appendChild(button);
				}
				var label = (button.textContent || '').replace(/\s+/g, ' ').trim() || field;
				var arrow = document.createElement('span');
				arrow.setAttribute('aria-hidden', 'true');
				arrow.setAttribute('data-table-arrow', '');
				button.appendChild(arrow);
				B.bindTokens(button, '@click$xon.table.sort(\'' + state.name + '\', \'' + field + '\')', 'table-sort');
				state.headers.push({ th: th, button: button, arrow: arrow, field: field, label: label });
			}
		}
		function paintHeaders(state) {
			for (var i = 0; i < state.headers.length; i++) {
				var h = state.headers[i], on = h.field === state.sort, down = on && state.dir === 'desc';
				var value = on ? (down ? 'descending' : 'ascending') : 'none';
				if (h.th.getAttribute('aria-sort') !== value) h.th.setAttribute('aria-sort', value);
				// the name says what pressing the button does next
				var name = say(on && !down ? words.sortDescending : words.sortAscending, h.label);
				if (h.button.getAttribute('aria-label') !== name) h.button.setAttribute('aria-label', name);
				var mark = on ? (down ? ' \u2193' : ' \u2191') : '';
				if (h.arrow.textContent !== mark) h.arrow.textContent = mark;
			}
		}

		function wireFilters(state) {
			var boxes = linked('filter', state);
			for (var i = 0; i < boxes.length; i++) {
				var box = boxes[i];
				if (state.filters.indexOf(box) > -1) continue;
				state.filters.push(box);
				if (!('value' in box)) { warn('XON808: data-table-filter belongs on a text field, like <input type="search" data-table-filter="' + state.name + '" aria-label="Filter">', box); continue; }
				var wait = parseInt(box.getAttribute('data-wait'), 10);
				if (!(wait >= 0)) wait = 250;
				if (state.table.id && !box.hasAttribute('aria-controls')) box.setAttribute('aria-controls', state.table.id);
				if (!state.filterFields && box.hasAttribute('data-filter-fields')) state.filterFields = fieldList(box.getAttribute('data-filter-fields'), box);
				if (box.value && !state.filter) state.filter = String(box.value).trim();
				B.bindTokens(box, '@input' + (wait ? '.debounce(' + wait + ')' : '') + '$xon.table.filter(\'' + state.name + '\', $this.value)', 'table-filter');
			}
		}
		function fieldList(text, el) {
			var out = String(text || '').split(',').map(function (f) { return f.trim(); }).filter(Boolean);
			var good = out.filter(function (f) { return FIELD.test(f) && !f.split('.').some(function (p) { return UNSAFE.test(p); }); });
			if (good.length !== out.length) warn('XON809: data-filter-fields="' + text + '" - write field names with commas between them, like data-filter-fields="customer,note"', el);
			return good.length ? good : null;
		}

		/** which page buttons to show: all of them up to 7, else first, last and the ones around the current page */
		function pageList(page, pages) {
			var out = [], i;
			if (pages <= 7) { for (i = 1; i <= pages; i++) out.push(i); return out; }
			var from = Math.max(2, page - 1), to = Math.min(pages - 1, page + 1);
			if (page <= 3) to = 4;
			if (page >= pages - 2) from = pages - 3;
			out.push(1);
			if (from > 2) out.push(0);
			for (i = from; i <= to; i++) out.push(i);
			if (to < pages - 1) out.push(0);
			out.push(pages);
			return out;
		}
		function pagerButton(state, pool, go) {
			var b = pool[go];
			if (!b) {
				b = pool[go] = document.createElement('button');
				b.type = 'button';
				b.setAttribute('data-table-go', go);
				B.bindTokens(b, '@click$xon.table.page(\'' + state.name + '\', ' + (typeof go === 'number' ? go : '\'' + go + '\'') + ')', 'table-page');
			}
			return b;
		}
		function paintPagers(state) {
			var navs = linked('pager', state), page = state.page, pages = state.pages;
			var signature = page + '/' + pages + '/' + words.previous + '/' + words.next + '/' + words.page;
			for (var n = 0; n < navs.length; n++) {
				var nav = navs[n], pool = state.pools.get(nav);
				if (!pool) { pool = {}; state.pools.set(nav, pool); state.painted.delete(nav); }
				var show = pages > 1 && !state.virtualOn;
				if (nav.hidden !== !show) nav.hidden = !show;
				if (state.painted.get(nav) === signature) continue;
				state.painted.set(nav, signature);
				// the focused button stays the focused button (Next, Next, Next with the keyboard)
				var active = document.activeElement, focus = active && nav.contains(active) ? active.getAttribute('data-table-go') : null;
				var list = pageList(page, pages), box = document.createDocumentFragment(), b, i;
				b = pagerButton(state, pool, 'prev');
				b.textContent = words.previous;
				if (page <= 1) b.setAttribute('aria-disabled', 'true'); else b.removeAttribute('aria-disabled');
				box.appendChild(b);
				for (i = 0; i < list.length; i++) {
					if (!list[i]) {
						var gap = document.createElement('span');
						gap.setAttribute('aria-hidden', 'true');
						gap.textContent = '\u2026';
						box.appendChild(gap);
						continue;
					}
					b = pagerButton(state, pool, list[i]);
					b.textContent = String(list[i]);
					b.setAttribute('aria-label', say(words.page, list[i]));
					if (list[i] === page) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
					box.appendChild(b);
				}
				b = pagerButton(state, pool, 'next');
				b.textContent = words.next;
				if (page >= pages) b.setAttribute('aria-disabled', 'true'); else b.removeAttribute('aria-disabled');
				box.appendChild(b);
				nav.textContent = '';
				nav.appendChild(box);
				if (focus !== null) {
					var again = pool[focus] && pool[focus].parentNode === nav ? pool[focus] : pool[String(page)];
					if (again && again.parentNode === nav) again.focus();
				}
				// buttons of pages that are not shown any more are let go
				for (var key in pool) if (pool[key].parentNode !== nav && key !== 'prev' && key !== 'next') { xon.destroy(pool[key]); delete pool[key]; }
			}
		}

		function statusText(state) {
			if (state.error) return state.error;
			var total = state.total, all = state.all;
			if (!total) return state.filter ? words.emptyFiltered : words.empty;
			if (state.virtualOn || (state.pages <= 1 && !state.size)) return total === 1 ? words.allOne : say(words.all, total);
			if (state.mode !== 'server' && state.filter && all !== total) return say(words.statusFiltered, state.page, state.pages, total, all);
			return total === 1 ? say(words.statusOne, state.page, state.pages) : say(words.status, state.page, state.pages, total);
		}
		function wireStatus(state) {
			var list = linked('status', state);
			// the live region exists BEFORE its text changes, so the change is announced (politely)
			for (var i = 0; i < list.length; i++) if (!list[i].hasAttribute('role') && !list[i].hasAttribute('aria-live')) list[i].setAttribute('role', 'status');
		}
		function paintStatus(state) {
			var list = linked('status', state), text = statusText(state);
			for (var i = 0; i < list.length; i++) if (list[i].textContent !== text) list[i].textContent = text;
		}
		function paint(state) {
			paintHeaders(state);
			paintPagers(state);
			paintStatus(state);
		}

		// ---- rows --------------------------------------------------------------

		function clampPage(state, total) {
			var size = state.virtualOn ? 0 : (state.size || (state.virtualWanted && state.virtualOn === false ? FALLBACK_SIZE : 0));
			state.pages = size ? Math.max(1, Math.ceil(total / size)) : 1;
			if (state.page > state.pages) state.page = state.pages;
			if (state.page < 1) state.page = 1;
			return size;
		}
		/** put rows into the <tbody>: through the virtual part, or as text through the template engine */
		function draw(state, rows) {
			if (state.virtualOn) {
				try {
					if (state.virtualHandle && typeof state.virtualHandle.update === 'function') state.virtualHandle.update(rows);
					else {
						if (!state.virtualHandle) state.body.textContent = ''; // the row with the blanks is the markup now, not a row
						state.virtualHandle = state.virtual.mount(state.body, state.markup, rows, { key: state.key || undefined }) || true;
					}
					return;
				} catch (error) {
					// the virtual part could not take this table: page it instead
					state.virtualOn = false;
					warn(error, state.table, 'run');
				}
			}
			xon.template.each(state.body, state.markup, rows, { key: state.key || undefined });
		}

		/** STORE and PAGE mode: sort, filter and cut the page here in the browser */
		function renderLocal(state) {
			var rows, i;
			if (state.mode === 'page') rows = state.domRows.slice();
			else {
				var list = R.read(state.name); // tracked: the table follows the data
				if (list && !Array.isArray(list) && Array.isArray(list.items)) list = list.items;
				if (!Array.isArray(list)) {
					if (!state.missing) {
						state.missing = true;
						warn('XON803: data-table="' + state.name + '" - there is no list with this name yet. Make it before the table is used: xon.data(\'' + state.name.split('.')[0] + '\', [ ... ]). To load the rows from the server write data-table-src="/address.json" instead.', state.table, 'bind');
					}
					return; // rows the server rendered stay as they are
				}
				rows = [];
				for (i = 0; i < list.length; i++) rows.push(list[i]);
			}
			state.all = rows.length;
			if (state.filter) rows = filterRows(state, rows);
			if (state.sort) rows = sortRows(state, rows);
			state.total = rows.length;
			var size = clampPage(state, rows.length);
			if (size) rows = rows.slice((state.page - 1) * size, state.page * size);
			state.rows = rows;
			if (state.mode === 'page') {
				var box = document.createDocumentFragment();
				for (i = 0; i < rows.length; i++) box.appendChild(rows[i].tr);
				state.body.textContent = '';
				state.body.appendChild(box);
			} else {
				draw(state, rows);
			}
			paint(state);
		}

		/** SERVER mode: ask the server for one page; the last request wins */
		function load(state) {
			var u = new window.URL(state.src.href);
			if (state.sort) { u.searchParams.set('sort', state.sort); u.searchParams.set('dir', state.dir); }
			u.searchParams.set('page', String(state.page));
			u.searchParams.set('size', String(state.size));
			if (state.filter) u.searchParams.set('q', state.filter);
			var address = u.origin === window.location.origin ? u.pathname + u.search : u.href;
			var turn = ++state.turn;
			return xon.http.request({ url: address, method: 'GET', target: state.table, headers: { Accept: 'application/json' } }).then(function (result) {
				if (turn !== state.turn || result.aborted || result.cancelled || state.gone) return false;
				var fail = function (text, message, phase) {
					state.error = text;
					paint(state);
					warn(message, state.table, phase || 'request', { url: address, status: result.status });
					return false;
				};
				if (!result.ok) {
					return fail(result.status ? say(words.failed, result.status) : words.offline,
						'XON811: the rows of the table "' + state.name + '" could not be loaded from ' + address + ' (' + (result.status ? 'the server answered ' + result.status : 'no answer') + ')');
				}
				var data = null, rows = null;
				try { data = S.parseJSON(result.text); } catch (e) { data = null; }
				if (data && typeof data === 'object' && !Array.isArray(data) && Array.isArray(data.rows)) rows = data.rows;
				if (!rows) {
					return fail(words.unreadable,
						'XON812: ' + address + ' did not answer with the JSON a table needs. The server must send { "rows": [ { ... }, { ... } ], "total": 137 } with Content-Type: application/json');
				}
				var total = typeof data.total === 'number' && isFinite(data.total) && data.total >= 0 ? Math.floor(data.total) : -1;
				if (total < 0) {
					total = (state.page - 1) * state.size + rows.length;
					warn('XON813: ' + address + ' sent no "total" (the number of all rows, a number) - the table can not know how many pages there are. Send { "rows": [...], "total": 137 }', state.table, 'request', { url: address });
				}
				xon.http.mark(state.table, null);
				state.error = '';
				state.total = state.all = total;
				state.pages = Math.max(1, Math.ceil(total / state.size));
				if (state.page > state.pages && total > 0) { state.page = state.pages; return load(state); } // the list got shorter: show its last page
				state.rows = rows;
				xon.template.each(state.body, state.markup, rows, { key: state.key || undefined });
				paint(state);
				return true;
			});
		}

		/** show the table again after its sort, page, filter or data changed */
		function update(state) {
			if (state.gone) return Promise.resolve(false);
			if (state.mode === 'server') { paintHeaders(state); return load(state); }
			if (state.effect) state.effect.run(); // no effect yet: the table is still starting and will show this state
			return Promise.resolve(true);
		}

		// ---- bind ----------------------------------------------------------------

		function sizeOf(table, fallback) {
			var raw = table.getAttribute('data-page-size');
			if (raw === null || raw.trim() === '') return fallback;
			var n = parseInt(raw, 10);
			if (!(n >= 1) || String(n) !== raw.trim()) { warn('XON805: data-page-size="' + raw + '" - write how many rows one page shows, like data-page-size="20"', table); return fallback; }
			return Math.min(n, MAX_SIZE);
		}

		/** a filter box, pager or status line that arrived after its table (a component made it): link it now */
		function link(el) {
			var name = el.getAttribute('data-table-filter') || el.getAttribute('data-table-status') || el.getAttribute('data-table-pager') || '';
			var state = tables.get(name.trim());
			if (!state || state.gone) return; // the table links it when it is bound itself
			wireFilters(state);
			wireStatus(state);
			paint(state);
		}
		function bind(table) {
			if (!table || bound.has(table)) return;
			if (table.tagName !== 'TABLE' && !table.hasAttribute('data-table') && /\bdata-table-(?:filter|status|pager)\b/.test([].map.call(table.attributes, function (a) { return a.name; }).join(' '))) { link(table); return; }
			var name = (table.getAttribute('data-table') || '').trim();
			// (on another element data-table is another library's - Bootstrap, an older script: a debug note, not an error)
			if (table.tagName !== 'TABLE') { xon.debug.log('XON800: data-table on a <' + table.tagName.toLowerCase() + '> is not a XON table (that is <table data-table="orders"> ... </table>) - left to other scripts'); return; }
			if (!NAME.test(name) || name.split('.').some(function (p) { return UNSAFE.test(p); })) {
				warn('XON801: data-table="' + name + '" - give the table a name made of letters, like data-table="orders" (the name of your xon.data list)', table);
				return;
			}
			if (tables.has(name) && tables.get(name).table.isConnected) {
				warn('XON802: two tables are named "' + name + '" - every table needs its own name, because the filter box, the pager and the status line find their table by it', table);
				return;
			}
			var body = table.tBodies[0];
			if (!body) { warn('XON804: the table "' + name + '" has no <tbody> - put one row in it, like <tbody><tr><td>{name}</td></tr></tbody>', table); return; }
			if (!table.caption || !table.caption.textContent.trim()) {
				warn('XON810: the table "' + name + '" has no <caption> - people who use a screen reader hear the caption as the name of the table. Add <caption>Orders</caption> as the first thing inside <table>', table);
			}

			var state = {
				name: name, table: table, body: body, mode: 'store', markup: '', key: '',
				sort: '', dir: 'asc', page: 1, pages: 1, size: 0, filter: '', filterFields: null,
				total: 0, all: 0, rows: [], types: {}, headers: [], filters: [], domRows: null,
				pools: new WeakMap(), painted: new WeakMap(), error: '', missing: false, gone: false,
				src: null, turn: 0, effect: null,
				virtualWanted: false, virtualOn: null, virtual: null, virtualHandle: null
			};
			bound.set(table, state);
			tables.set(name, state);

			var holder = body.querySelector('template'), src = table.getAttribute('data-table-src');
			var markup = (holder ? holder.innerHTML : body.innerHTML).trim();
			state.key = (table.getAttribute('data-row-key') || body.getAttribute('data-row-key') || '').trim();
			if (state.key && !FIELD.test(state.key)) { warn('XON814: data-row-key="' + state.key + '" - write the name of the field that is different in every row, like data-row-key="id"', table); state.key = ''; }
			state.markup = markup;
			if (table.hasAttribute('data-filter-fields')) state.filterFields = fieldList(table.getAttribute('data-filter-fields'), table);

			if (src !== null) {
				state.mode = 'server';
				state.src = S.resolveURL(src.trim(), { base: xon.path });
				if (!state.src) {
					warn('XON815: data-table-src="' + src + '" - the rows can only come from an address on this site, like data-table-src="/orders.json"', table, 'security', { url: src });
					state.gone = true;
					return;
				}
				if (!holder && !BLANK.test(markup)) { warn('XON816: the table "' + name + '" has no row to fill - write one row with blanks in the <tbody>, like <tr><td>{name}</td></tr> (or put it in a <template> next to rows the server rendered)', table); state.gone = true; return; }
				state.size = sizeOf(table, 20);
			} else if (holder || BLANK.test(markup)) {
				state.mode = 'store';
				state.size = sizeOf(table, 0);
				state.virtualWanted = table.hasAttribute('data-table-virtual') || body.hasAttribute('data-virtual');
			} else {
				// plain rows: the rows of the page itself are the data
				state.mode = 'page';
				state.size = sizeOf(table, 0);
			}

			wireHeaders(state);
			wireFilters(state);
			wireStatus(state);
			if (state.mode === 'page') state.domRows = readRows(state);

			B.onDestroy(table, function () {
				state.gone = true;
				if (state.effect) state.effect.stop();
				if (state.virtualHandle && typeof state.virtualHandle.destroy === 'function') { try { state.virtualHandle.destroy(); } catch (e) { /* the part is gone */ } }
				if (tables.get(name) === state) tables.delete(name);
			});

			if (state.mode === 'server') {
				paintHeaders(state);
				// rows the server already rendered, with their total: nothing to ask for yet
				var known = parseInt(table.getAttribute('data-total'), 10);
				if (holder && body.rows.length && known >= 0) {
					state.total = state.all = known;
					state.pages = Math.max(1, Math.ceil(known / state.size));
					paint(state);
				} else load(state);
				return;
			}
			var start = function () {
				if (state.gone) return;
				state.effect = R.effect(function () { renderLocal(state); });
			};
			if (!state.virtualWanted) { start(); return; }
			// large lists: the virtual part keeps only the visible rows in the page. Without it: pages.
			xon.part('virtual').then(function (virtual) {
				state.virtualOn = !!(virtual && typeof virtual.mount === 'function');
				state.virtual = state.virtualOn ? virtual : null;
			}, function () { state.virtualOn = false; }).then(start);
		}

		/** PAGE mode: one data row per <tr>, one field per column (named by data-sort, else c0, c1 ...) */
		function readRows(state) {
			var cells = state.table.tHead ? state.table.tHead.querySelectorAll('th') : [], names = [], out = [], i, c;
			for (i = 0; i < cells.length; i++) {
				var f = (cells[i].getAttribute('data-sort') || '').trim();
				names.push(FIELD.test(f) && !UNSAFE.test(f) && f.indexOf('.') === -1 ? f : 'c' + i);
			}
			var trs = state.body.rows;
			for (i = 0; i < trs.length; i++) {
				var row = { tr: null }, tds = trs[i].cells;
				for (c = 0; c < tds.length; c++) {
					var v = tds[c].getAttribute('data-value');
					row[names[c] || 'c' + c] = v !== null ? v : tds[c].textContent.replace(/\s+/g, ' ').trim();
				}
				// the <tr> itself is kept out of the fields a filter reads
				Object.defineProperty(row, 'tr', { value: trs[i], enumerable: false });
				out.push(row);
			}
			return out;
		}

		// ---- the built-in handlers (what the plain words call) and the API ---------

		function find(name, what) {
			var state = tables.get(String(name));
			if (!state || state.gone) { warn('XON820: ' + what + ' - there is no table named "' + name + '" on this page (the name is the value of data-table)', null, 'run'); return null; }
			return state;
		}
		var api = {
			/** called for every element with data-table (by the core), safe to call twice. Given a
			 *  data-table-filter / -status / -pager element made later, it links it to its table. */
			bind: bind,
			/** sort('orders', 'total') switches ascending / descending; sort('orders', 'total', 'desc') sets it */
			sort: function (name, field, dir) {
				var state = find(name, 'xon.table.sort');
				if (!state) return false;
				field = String(field === undefined || field === null ? '' : field);
				if (field && (!FIELD.test(field) || field.split('.').some(function (p) { return UNSAFE.test(p); }))) { warn('XON821: xon.table.sort - "' + field + '" is not the name of a field', state.table, 'run'); return false; }
				if (dir === 'asc' || dir === 'desc') state.dir = dir;
				else state.dir = (state.sort === field && state.dir === 'asc') ? 'desc' : 'asc';
				state.sort = field;
				state.page = 1;
				update(state);
				return true;
			},
			/** page('orders', 2), page('orders', 'next'), page('orders', 'prev') */
			page: function (name, page) {
				var state = find(name, 'xon.table.page');
				if (!state) return false;
				var n = page === 'next' ? state.page + 1 : (page === 'prev' ? state.page - 1 : parseInt(page, 10));
				if (!(n >= 1)) n = 1;
				if (n > state.pages) n = state.pages;
				if (n === state.page) return false;
				state.page = n;
				update(state);
				return true;
			},
			/** filter('orders', 'text') shows the rows that hold the text; '' shows all rows again */
			filter: function (name, text) {
				var state = find(name, 'xon.table.filter');
				if (!state) return false;
				text = (text === undefined || text === null || typeof text === 'object') ? '' : String(text).trim().slice(0, 200);
				if (text === state.filter) return false;
				state.filter = text;
				state.page = 1;
				update(state);
				return true;
			},
			/** what the table shows now: { rows, page, pages, sort, dir, total, filter } (null: no such table) */
			get: function (name) {
				var state = tables.get(String(name));
				if (!state || state.gone) return null;
				return {
					rows: state.rows.map(function (row) { return state.mode === 'page' ? Object.assign({}, row) : R.toRaw(row); }),
					page: state.page, pages: state.pages, sort: state.sort, dir: state.sort ? state.dir : '', total: state.total, filter: state.filter
				};
			},
			/** show the table again (server mode: ask the server again). Returns a Promise. */
			refresh: function (name) {
				var state = find(name, 'xon.parts.table.refresh');
				if (!state) return Promise.resolve(false);
				wireFilters(state);
				wireStatus(state);
				if (state.mode === 'page' && !state.filter && !state.sort && state.pages <= 1) state.domRows = readRows(state);
				return update(state);
			},
			/** the texts of the part in your language: words({ previous: 'Wstecz', next: 'Dalej' }) */
			words: function (changes) {
				if (changes && typeof changes === 'object') {
					for (var key in changes) if (Object.prototype.hasOwnProperty.call(words, key) && typeof changes[key] === 'string') words[key] = changes[key];
					tables.forEach(function (state) { if (!state.gone && (state.effect || state.mode === 'server')) paint(state); });
				}
				return Object.assign({}, words);
			}
		};
		// the names markup may call: data-sort is a spelling of @click$xon.table.sort('orders', 'total')
		['sort', 'page', 'filter'].forEach(function (fn) {
			xon.registry.register('xon.table.' + fn, api[fn], { auto: true, owner: api });
		});
		return api;
	});
})();
