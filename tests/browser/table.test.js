// The table part (parts/xon.table.js): sorting, filtering and paging of a real <table> - from an xon.data
// list, from the server (data-table-src) or from the rows the server already rendered.
// Tests named [pending-blank] need the {name} blanks of the template engine; [pending-virtual] the virtual part.
const { test, run, assert, eq } = require('../lib/harness');
const B = require('../lib/browser');
const JSONT = { type: 'application/json; charset=utf-8' };

const HEAD = `<caption>Orders</caption><thead><tr><th data-sort="id" data-type="number">No.</th><th data-sort="customer">Customer</th>
  <th data-sort="total" data-type="number">Total</th><th data-sort="day" data-type="date">Day</th><th>Note</th></tr></thead>`;
const ROW = `<tr><td>{$id}</td><td>{$customer}</td><td>{$total}</td><td>{$day}</td><td>{$note}</td></tr>`;
const table = (attrs, body) => `<table id="tb" data-table="orders" ${attrs || ''}>${HEAD}<tbody>${body || ROW}</tbody></table>
  <input id="q" type="search" data-table-filter="orders" aria-label="Filter orders"><nav id="pg" data-table-pager="orders" aria-label="Orders pages"></nav><p id="st" data-table-status="orders"></p>`;
const DATA = `xon.data('orders', [
  { id: 1, customer: 'zoe', total: '10', day: '2024-03-01', note: 'first' },
  { id: 2, customer: 'Adam', total: '9.5', day: '2023-12-24', note: 'gift' },
  { id: 3, customer: 'Émile', total: '1,200', day: '2024-01-15', note: 'big' },
  { id: 4, customer: 'adam', total: '100', day: '2025-06-30', note: 'gift wrap' },
  { id: 5, customer: 'Bea', total: '', day: '', note: '' }
]);`;
const many = n => `var list = []; for (var i = 1; i <= ${n}; i++) list.push({ id: i, customer: 'c' + i, total: i * 2, day: '2024-01-01', note: i % 2 ? 'odd' : 'even' }); xon.data('orders', list);`;
const ready = (t, page) => t.until(page, () => !!(window.xon && xon.parts.table && xon.parts.table.get('orders')) && document.querySelector('#tb th[aria-sort]') !== null);
const col = (page, n) => page.evaluate(n => { xon.flush(); return [...document.querySelectorAll('#tb tbody tr')].map(r => r.cells[n].textContent).join(','); }, n);
const sortOf = page => page.evaluate(() => [...document.querySelectorAll('#tb thead th')].map(th => th.getAttribute('aria-sort')).join(','));
const errors = page => page.evaluate(() => window.__errors.map(e => e.phase + ' ' + e.message));

test('TABLE sorts numbers, text and dates in both directions and says so with aria-sort', async t => {
  const page = await t.page(table(), { script: DATA, htmlAttrs: 'lang="fr"' });
  await ready(t, page);
  eq(await col(page, 0), '1,2,3,4,5', 'the order of the list until a header is pressed');
  eq(await sortOf(page), 'none,none,none,none,', 'sortable headers say "none", the plain one says nothing');
  await page.click('#tb th:nth-child(3) button');
  eq(await col(page, 0), '2,1,4,3,5', 'numbers: 9.5 < 10 < 100 < 1,200 - the row without a value comes last');
  eq(await sortOf(page), 'none,none,ascending,none,');
  await page.click('#tb th:nth-child(3) button');
  eq(await col(page, 0), '3,4,1,2,5', 'descending - the empty row still comes last');
  eq(await sortOf(page), 'none,none,descending,none,');
  await page.click('#tb th:nth-child(2) button');
  eq(await col(page, 1), 'Adam,adam,Bea,Émile,zoe', 'text is compared the way the language does (Intl.Collator): É next to E, case does not matter');
  eq(await sortOf(page), 'none,ascending,none,none,', 'only one header is the sorted one');
  await page.click('#tb th:nth-child(2) button');
  eq(await col(page, 1), 'zoe,Émile,Bea,Adam,adam');
  await page.click('#tb th:nth-child(4) button');
  eq(await col(page, 0), '2,3,1,4,5', 'dates: oldest first');
  await page.click('#tb th:nth-child(4) button');
  eq(await col(page, 0), '4,1,3,2,5');
  eq(await sortOf(page), 'none,none,none,descending,');
  eq(await errors(page), []);
});

test('TABLE sort is stable: rows that compare equal keep their order in both directions', async t => {
  const page = await t.page(table(), { script: `xon.data('orders', [{ id: 1, customer: 'b', total: 5 }, { id: 2, customer: 'a', total: 5 }, { id: 3, customer: 'b', total: 1 }, { id: 4, customer: 'a', total: 1 }, { id: 5, customer: 'b', total: 5 }]);` });
  await ready(t, page);
  await page.click('#tb th:nth-child(3) button');
  eq(await col(page, 0), '3,4,1,2,5');
  await page.click('#tb th:nth-child(3) button');
  eq(await col(page, 0), '1,2,5,3,4', 'descending is not the ascending list backwards: equal rows stay in list order');
  await page.click('#tb th:nth-child(2) button');
  eq(await col(page, 0), '2,4,1,3,5');
});

test('TABLE headers: real buttons with names, scope="col", keyboard sort with Enter and Space, no grid role', async t => {
  const page = await t.page(`<a id="before" href="#x">before</a>` + table(), { script: DATA });
  await ready(t, page);
  const a = await page.evaluate(() => { const ths = [...document.querySelectorAll('#tb thead th')]; return {
    scope: ths.map(th => th.getAttribute('scope')).join(), buttons: ths.map(th => th.querySelectorAll('button[type=button]').length).join(),
    names: ths.map(th => th.querySelector('button') ? th.querySelector('button').getAttribute('aria-label') : '-').join('|'),
    text: ths[2].querySelector('button').textContent.trim(), roles: document.querySelectorAll('#tb[role], #tb [role]').length, tabindex: document.querySelectorAll('#tb [tabindex]').length }; });
  eq(a, { scope: 'col,col,col,col,col', buttons: '1,1,1,1,0', names: 'No., sort ascending|Customer, sort ascending|Total, sort ascending|Day, sort ascending|-', text: 'Total', roles: 0, tabindex: 0 });
  await page.focus('#before');
  await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); await page.keyboard.press('Tab');
  eq(await page.evaluate(() => document.activeElement.closest('th').getAttribute('data-sort')), 'total', 'Tab walks the header buttons');
  await page.keyboard.press('Enter');
  eq(await col(page, 0), '2,1,4,3,5');
  eq(await page.evaluate(() => [document.activeElement.getAttribute('aria-label'), document.activeElement.closest('th').getAttribute('aria-sort')]), ['Total, sort descending', 'ascending'], 'focus stays; the name says what the next press does');
  await page.keyboard.press('Space');
  eq(await col(page, 0), '3,4,1,2,5');
  eq(await sortOf(page), 'none,none,descending,none,');
});

test('TABLE filter box narrows the rows (debounced), resets to page 1 and the status line says what is shown', async t => {
  const page = await t.page(table('data-page-size="2"'), { script: DATA });
  await ready(t, page);
  eq(await page.evaluate(() => [st.getAttribute('role'), st.textContent]), ['status', 'Page 1 of 3, 5 rows']);
  await page.click('#pg [data-table-go="2"]');
  eq(await page.evaluate(() => st.textContent), 'Page 2 of 3, 5 rows');
  await page.fill('#q', 'GIFT');
  await t.until(page, () => document.querySelectorAll('#tb tbody tr').length === 2 && /of 3 rows|2 of 5/.test(st.textContent));
  eq(await col(page, 0), '2,4', 'case does not matter');
  eq(await page.evaluate(() => [st.textContent, pg.hidden, xon.parts.table.get('orders').total]), ['Page 1 of 1, 2 of 5 rows', true, 2]);
  await page.fill('#q', 'gift adam wrap');
  await t.until(page, () => document.querySelectorAll('#tb tbody tr').length === 1);
  eq(await col(page, 0), '4', 'every word must be found, in any field');
  await page.fill('#q', 'nothing like this');
  await t.until(page, () => document.querySelectorAll('#tb tbody tr').length === 0);
  eq(await page.evaluate(() => st.textContent), 'No rows match');
  await page.fill('#q', '');
  await t.until(page, () => document.querySelectorAll('#tb tbody tr').length === 2);
  eq(await page.evaluate(() => st.textContent), 'Page 1 of 3, 5 rows');
  eq(await errors(page), []);
});

test('TABLE data-filter-fields limits the filter to the listed fields', async t => {
  const page = await t.page(table('data-filter-fields="customer, note"'), { script: DATA });
  await ready(t, page);
  await page.fill('#q', '2024');
  await t.until(page, () => document.querySelectorAll('#tb tbody tr').length === 0);
  await page.fill('#q', 'adam');
  await t.until(page, () => document.querySelectorAll('#tb tbody tr').length === 2);
  eq(await col(page, 0), '2,4');
});

test('TABLE paging: real buttons, aria-current="page", Previous / Next, "Page 2 of 7" in the status, keyboard focus is kept', async t => {
  const page = await t.page(table('data-page-size="20"'), { script: many(137) });
  await ready(t, page);
  const pager = () => page.evaluate(() => ({ labels: [...pg.children].map(b => b.tagName === 'BUTTON' ? b.textContent : '~').join(' '), current: [...pg.querySelectorAll('[aria-current]')].map(b => b.textContent + '=' + b.getAttribute('aria-current')).join(),
    off: [...pg.querySelectorAll('[aria-disabled="true"]')].map(b => b.textContent).join(), rows: document.querySelectorAll('#tb tbody tr').length, first: document.querySelector('#tb tbody td').textContent, status: st.textContent, focus: document.activeElement.getAttribute('data-table-go') }));
  let s = await pager();
  eq(s, { labels: 'Previous 1 2 3 4 5 6 7 Next', current: '1=page', off: 'Previous', rows: 20, first: '1', status: 'Page 1 of 7, 137 rows', focus: null });
  eq(await page.evaluate(() => [...pg.querySelectorAll('button')].every(b => b.type === 'button') && pg.querySelector('[data-table-go="3"]').getAttribute('aria-label')), 'Page 3');
  await page.click('#pg [data-table-go="2"]');
  s = await pager(); eq([s.current, s.first, s.status, s.off], ['2=page', '21', 'Page 2 of 7, 137 rows', '']);
  await page.focus('#pg [data-table-go="next"]');
  for (let i = 0; i < 5; i++) await page.keyboard.press('Enter');
  s = await pager(); eq([s.current, s.first, s.rows, s.status, s.off, s.focus], ['7=page', '121', 17, 'Page 7 of 7, 137 rows', 'Next', 'next'], 'Enter on Next five times: the focus never left the button');
  await page.keyboard.press('Enter');
  s = await pager(); eq(s.current, '7=page', 'Next on the last page does nothing');
  await page.click('#pg [data-table-go="prev"]');
  s = await pager(); eq([s.current, s.first], ['6=page', '101']);
  // sorting goes back to the first page
  await page.click('#tb th:nth-child(1) button'); await page.click('#tb th:nth-child(1) button');
  s = await pager(); eq([s.current, s.first], ['1=page', '137']);
  eq(await errors(page), []);
});

test('TABLE long pagers show the first, the last and the pages around the current one', async t => {
  const page = await t.page(table('data-page-size="5"'), { script: many(100) });
  await ready(t, page);
  const labels = () => page.evaluate(() => [...pg.children].map(b => b.tagName === 'BUTTON' ? b.textContent : '~').join(' '));
  eq(await labels(), 'Previous 1 2 3 4 ~ 20 Next');
  await page.evaluate(() => xon.parts.table.page('orders', 10));
  eq(await labels(), 'Previous 1 ~ 9 10 11 ~ 20 Next');
  eq(await page.evaluate(() => pg.querySelector('span').getAttribute('aria-hidden')), 'true');
  await page.evaluate(() => xon.parts.table.page('orders', 20));
  eq(await labels(), 'Previous 1 ~ 17 18 19 20 Next');
});

test('TABLE follows its xon.data list: add, change and remove re-render; data-row-key keeps the row elements', async t => {
  const page = await t.page(table('data-row-key="id" data-page-size="10"'), { script: DATA });
  await ready(t, page);
  await page.click('#tb th:nth-child(1) button'); // by id, ascending
  await page.evaluate(() => { window.keep = document.querySelector('#tb tbody tr:nth-child(2)'); xon.data('orders').push({ id: 0, customer: 'New', total: 7, day: '', note: 'x' }); });
  eq(await col(page, 0), '0,1,2,3,4,5', 'the new row is sorted in');
  eq(await page.evaluate(() => [window.keep.isConnected, window.keep.cells[0].textContent, st.textContent]), [true, '2', 'Page 1 of 1, 6 rows'], 'the row of id 2 is the same element');
  await page.evaluate(() => { xon.data('orders')[1].customer = 'Renamed'; });
  eq(await col(page, 1), 'New,zoe,Renamed,Émile,adam,Bea');
  eq(await page.evaluate(() => window.keep.cells[1].textContent), 'Renamed', 'patched in place');
  await page.evaluate(() => { xon.data('orders').splice(0, 2); });
  eq(await col(page, 0), '0,3,4,5');
  await page.evaluate(() => { xon.data('orders', [{ id: 9, customer: 'Only', total: 1, day: '', note: '' }]); });
  eq(await col(page, 1), 'Only', 'a replaced list is followed too');
  eq(await errors(page), []);
});

test('TABLE cell values are text: markup in the data is shown, never run', async t => {
  const page = await t.page(table(), { script: `xon.data('orders', [{ id: 1, customer: '<img src=x onerror="window.hacked=1">', total: 1, day: '', note: '<b>bold</b>' }]);` });
  await ready(t, page);
  eq(await page.evaluate(() => [document.querySelector('#tb tbody td:nth-child(2)').textContent, document.querySelectorAll('#tb tbody img, #tb tbody b').length, window.hacked]), ['<img src=x onerror="window.hacked=1">', 0, undefined]);
});

test('TABLE [pending-blank] the row is written with {name} blanks', async t => {
  const page = await t.page(`<table id="tb" data-table="orders"><caption>Orders</caption><thead><tr><th data-sort="id" data-type="number">No.</th><th data-sort="customer">Customer</th></tr></thead>
    <tbody><tr><td>{id}</td><td>{customer}</td></tr></tbody></table>`, { script: DATA });
  await ready(t, page);
  eq(await col(page, 1), 'zoe,Adam,Émile,adam,Bea');
  await page.click('#tb th:nth-child(1) button'); await page.click('#tb th:nth-child(1) button');
  eq(await col(page, 0), '5,4,3,2,1');
});

test('TABLE the symbol spellings do the same: $xon.table.sort / page / filter', async t => {
  const page = await t.page(table('data-page-size="2"') + `<button id="s" data-xon="@click$xon.table.sort('orders', 'total')">sort</button><button id="p" data-xon="@click$xon.table.page('orders', 2)">p2</button>
    <button id="n" data-xon="@click$xon.table.page('orders', 'next')">next</button><input id="f" data-xon="@input$xon.table.filter('orders', $this.value)" aria-label="f">`, { script: DATA });
  await ready(t, page);
  await page.click('#s');
  eq([await col(page, 0), await sortOf(page)], ['2,1', 'none,none,ascending,none,']);
  await page.click('#s');
  eq([await col(page, 0), await sortOf(page)], ['3,4', 'none,none,descending,none,']);
  await page.click('#p'); eq(await col(page, 0), '1,2');
  await page.click('#n'); eq(await col(page, 0), '5');
  await page.fill('#f', 'gift'); eq(await col(page, 0), '4,2');
  eq(await page.evaluate(() => { const r = xon.registry.resolve('xon.table.sort'); return [typeof r.fn, r.auto]; }), ['function', true]);
  eq(await errors(page), []);
});

test('TABLE API: get(name) and refresh(name); an unknown table is reported with the fix', async t => {
  const page = await t.page(table('data-page-size="2"'), { script: DATA });
  await ready(t, page);
  await page.evaluate(() => xon.parts.table.sort('orders', 'total', 'desc'));
  const g = await page.evaluate(() => xon.parts.table.get('orders'));
  eq([g.page, g.pages, g.sort, g.dir, g.total, g.rows.map(r => r.id).join()], [1, 3, 'total', 'desc', 5, '3,4']);
  eq(await page.evaluate(() => xon.parts.table.refresh('orders').then(v => v)), true);
  eq(await page.evaluate(() => [xon.parts.table.get('nope'), xon.parts.table.page('nope', 2)]), [null, false]);
  assert((await errors(page)).some(m => /XON820/.test(m) && /nope/.test(m)), 'XON820 names the missing table');
  await page.evaluate(() => xon.parts.table.words({ previous: 'Wstecz', next: 'Dalej', status: 'Strona {0} z {1}, wierszy: {2}' }));
  eq(await page.evaluate(() => [pg.firstChild.textContent, pg.lastChild.textContent, st.textContent]), ['Wstecz', 'Dalej', 'Strona 1 z 3, wierszy: 5']);
});

test('TABLE plain rows (no blanks, no list): the rows the server rendered are sorted, filtered and paged in place', async t => {
  const page = await t.page(table('data-page-size="2"', `<tr><td>1</td><td>zoe</td><td>10</td><td>1 March 2024</td><td>first</td></tr><tr><td>2</td><td>Adam</td><td>9.5</td><td data-value="2023-12-24">Christmas Eve</td><td>gift</td></tr>
    <tr><td>3</td><td>Bea</td><td>1,200</td><td>15 January 2024</td><td><a href="/o/3">open</a></td></tr>`));
  await ready(t, page);
  eq([await col(page, 0), await page.evaluate(() => st.textContent)], ['1,2', 'Page 1 of 2, 3 rows']);
  await page.evaluate(() => { window.keep = document.querySelector('#tb tbody tr'); });
  await page.click('#tb th:nth-child(3) button'); await page.click('#tb th:nth-child(3) button');
  eq(await col(page, 0), '3,1');
  await page.click('#tb th:nth-child(4) button');
  eq(await col(page, 0), '2,3', 'data-value on a cell is the value that is sorted');
  await page.click('#pg [data-table-go="2"]');
  eq(await page.evaluate(() => [document.querySelector('#tb tbody tr') === window.keep, document.querySelectorAll('#tb tbody tr').length]), [true, 1], 'the same <tr> elements are moved, not rebuilt');
  await page.fill('#q', 'bea');
  await t.until(page, () => /1 of 3/.test(st.textContent));
  eq(await page.evaluate(() => [document.querySelector('#tb tbody a').getAttribute('href'), st.textContent]), ['/o/3', 'Page 1 of 1, 1 of 3 rows']);
  eq(await errors(page), []);
});

test('TABLE server mode: sends sort, dir, page, size and q; shows the rows as text; aria-busy while loading', async t => {
  const all = []; for (let i = 1; i <= 45; i++) all.push({ id: i, customer: i === 3 ? '<img src=x onerror="window.hacked=1">' : 'c' + i, total: i, day: '', note: 'n' });
  t.fragment('/srv-a.json', (req, url) => JSON.stringify({ rows: all.slice((+url.searchParams.get('page') - 1) * 20, +url.searchParams.get('page') * 20), total: 45 }), Object.assign({ delay: 150 }, JSONT));
  const page = await t.page(table('data-table-src="/srv-a.json?shop=7" data-page-size="20"'));
  await t.until(page, () => document.querySelector('#tb').getAttribute('aria-busy') === 'true');
  await t.until(page, () => document.querySelectorAll('#tb tbody tr').length === 20);
  eq(await page.evaluate(() => [tb.hasAttribute('aria-busy'), st.textContent, document.querySelector('#tb tbody tr:nth-child(3) td:nth-child(2)').textContent, document.querySelectorAll('#tb tbody img').length, window.hacked]),
    [false, 'Page 1 of 3, 45 rows', '<img src=x onerror="window.hacked=1">', 0, undefined]);
  await page.click('#tb th:nth-child(3) button'); await t.until(page, () => !tb.hasAttribute('aria-busy'));
  await page.click('#tb th:nth-child(3) button'); await t.until(page, () => !tb.hasAttribute('aria-busy'));
  await page.click('#pg [data-table-go="2"]'); await t.until(page, () => document.querySelector('#tb tbody td').textContent === '21');
  await page.fill('#q', 'some text'); await t.until(page, () => xon.parts.table.get('orders').filter === 'some text' && !tb.hasAttribute('aria-busy'));
  const hits = t.hitsFor(/^\/srv-a\.json/);
  eq(hits.map(h => h.path), ['/srv-a.json?shop=7&page=1&size=20', '/srv-a.json?shop=7&sort=total&dir=asc&page=1&size=20', '/srv-a.json?shop=7&sort=total&dir=desc&page=1&size=20',
    '/srv-a.json?shop=7&sort=total&dir=desc&page=2&size=20', '/srv-a.json?shop=7&sort=total&dir=desc&page=1&size=20&q=some+text']);
  assert(hits.every(h => h.method === 'GET' && h.headers['x-csrf-token'] === undefined && /json/.test(h.headers.accept)), 'GET only, asks for JSON');
  eq(await sortOf(page), 'none,none,descending,none,');
  eq(await errors(page), []);
});

test('TABLE server mode: the last request wins', async t => {
  t.fragment('/srv-b.json', (req, url) => JSON.stringify({ rows: [{ id: url.searchParams.get('page'), customer: 'page ' + url.searchParams.get('page') }], total: 60 }),
    Object.assign({ delay: 0 }, JSONT));
  const page = await t.page(table('data-table-src="/srv-b.json" data-page-size="20"'));
  await t.until(page, () => document.querySelectorAll('#tb tbody tr').length === 1);
  t.fragment('/srv-b.json?page=2&size=20', JSON.stringify({ rows: [{ id: 'slow', customer: 'slow answer' }], total: 60 }), Object.assign({ delay: 500 }, JSONT));
  await page.evaluate(() => { xon.parts.table.page('orders', 2); xon.parts.table.page('orders', 3); });
  await t.until(page, () => document.querySelector('#tb tbody td').textContent === '3');
  await page.waitForTimeout(700);
  eq(await page.evaluate(() => [document.querySelector('#tb tbody td').textContent, st.textContent, tb.hasAttribute('aria-busy')]), ['3', 'Page 3 of 3, 60 rows', false], 'the slow answer for page 2 never replaced page 3');
  eq(await errors(page), []);
});

test('TABLE server mode: bad JSON and a failing server are reported and told in the status line; cross-origin is refused', async t => {
  t.fragment('/srv-bad.json', '{ rows: [oops', JSONT);
  let page = await t.page(table('data-table-src="/srv-bad.json"'));
  await t.until(page, () => window.__errors.length > 0);
  eq(await page.evaluate(() => [st.textContent, document.querySelectorAll('#tb tbody td').length > 0]), ['The rows could not be read. Try again.', true]);
  let e = await errors(page);
  assert(e.some(m => /^request XON812/.test(m) && /"rows"/.test(m) && /"total"/.test(m)), 'XON812 says what the server must send: ' + e.join(' / '));

  t.fragment('/srv-shape.json', '[1,2,3]', JSONT);
  page = await t.page(table('data-table-src="/srv-shape.json"'));
  await t.until(page, () => window.__errors.length > 0);
  assert((await errors(page)).some(m => /XON812/.test(m)), 'a JSON list without "rows" is refused too');

  t.fragment('/srv-500.json', 'boom <b>html</b>', { status: 500 });
  page = await t.page(table('data-table-src="/srv-500.json"'));
  await t.until(page, () => window.__errors.length > 0);
  eq(await page.evaluate(() => [st.textContent, st.children.length]), ['The rows could not be loaded (error 500). Try again.', 0]);
  assert((await errors(page)).some(m => /^request XON811/.test(m) && /500/.test(m)));

  const before = t.hits.length;
  page = await t.page(table(`data-table-src="${t.other}/srv-other.json"`));
  await t.until(page, () => window.__errors.length > 0);
  await page.waitForTimeout(150);
  assert((await errors(page)).some(m => /^security XON815/.test(m)), 'XON815');
  eq(t.hits.slice(before).filter(h => /srv-other/.test(h.path)).length, 0, 'nothing was asked from the other site');
  page = await t.page(table('data-table-src="javascript:alert(1)"'));
  await t.until(page, () => window.__errors.length > 0);
  assert((await errors(page)).some(m => /XON815/.test(m)));
});

test('TABLE server mode: rows the server rendered next to a <template> stay until the first request (data-total)', async t => {
  t.fragment('/srv-c.json', JSON.stringify({ rows: [{ id: 21, customer: 'from json' }], total: 40 }), JSONT);
  const before = t.hits.length;
  const page = await t.page(table('data-table-src="/srv-c.json" data-page-size="20" data-total="40"', `<template>${ROW}</template><tr><td>1</td><td>rendered</td><td>5</td><td></td><td></td></tr>`));
  await ready(t, page);
  await page.waitForTimeout(150);
  eq([await col(page, 1), await page.evaluate(() => st.textContent), t.hits.slice(before).filter(h => /srv-c/.test(h.path)).length], ['rendered', 'Page 1 of 2, 40 rows', 0]);
  await page.click('#pg [data-table-go="2"]');
  await t.until(page, () => document.querySelector('#tb tbody td:nth-child(2)').textContent === 'from json');
});

test('TABLE a missing <caption> is reported with the fix; so are a bad name and a list that does not exist', async t => {
  let page = await t.page(`<table id="tb" data-table="orders"><thead><tr><th data-sort="id">No.</th></tr></thead><tbody><tr><td>{$id}</td></tr></tbody></table>`, { script: `xon.data('orders', [{ id: 1 }]);` });
  await ready(t, page);
  let e = await errors(page);
  assert(e.some(m => /XON810/.test(m) && /<caption>/.test(m)), 'XON810: ' + e.join(' / '));
  eq(await col(page, 0), '1', 'the table still works');
  page = await t.page(`<table id="tb" data-table="no such list!"><caption>x</caption><tbody><tr><td>{$id}</td></tr></tbody></table><table id="t2" data-table="ghosts"><caption>y</caption><tbody><tr><td>{$id}</td></tr></tbody></table>
    <div id="dv" data-table="orders"></div>`);
  await t.until(page, () => window.__errors.length >= 2);
  await page.waitForTimeout(150);
  e = await errors(page);
  assert(e.some(m => /XON801/.test(m)) && e.some(m => /XON803/.test(m) && /xon\.data\('ghosts'/.test(m)), e.join(' / '));
  // (2.1.2: data-table on a <div> is another library's - a debug note XON800, not an error)
  eq(e.filter(m => /XON800/.test(m)), [], 'data-table on a <div> is left to other scripts');
});

test('TABLE the part file is only requested by a page that has a data-table', async t => {
  let before = t.hits.length;
  let page = await t.page(`<table><caption>Plain</caption><thead><tr><th>A</th></tr></thead><tbody><tr><td>1</td></tr></tbody></table><p data-text="x.y"></p>`, { script: `xon.data('x', { y: 1 });` });
  await page.waitForTimeout(200);
  eq(t.hits.slice(before).filter(h => /\/parts\//.test(h.path) && !/xon\.engine\./.test(h.path)).length, 0, 'no part was downloaded'); // (the boot build's engine is the core)
  eq(await page.evaluate(() => [typeof xon.parts.table, document.querySelectorAll('th button').length]), ['undefined', 0]);
  before = t.hits.length;
  page = await t.page(table(), { script: DATA });
  await ready(t, page);
  eq(t.hits.slice(before).filter(h => /\/parts\//.test(h.path) && !/xon\.engine\./.test(h.path)).map(h => h.path), ['/parts/xon.table.js'], 'exactly one request, for the table part');
  eq(await page.evaluate(() => Object.keys(window.__timers.intervals).length), 0, 'no timer runs while the table is idle');
});

test('TABLE without JavaScript it is a plain table: the rows the server rendered stay readable', async t => {
  const html = table('data-table-src="/srv-nojs.json" data-total="2"', `<template>${ROW}</template><tr><td>1</td><td>Ada</td><td>10</td><td>2024-03-01</td><td>first</td></tr><tr><td>2</td><td>Grace</td><td>20</td><td>2024-03-02</td><td>second</td></tr>`);
  const withJs = await t.page(html);
  const browser = await require('playwright').chromium.launch({ channel: 'chrome', headless: true, args: ['--no-sandbox'] });
  try {
    const ctx = await browser.newContext({ javaScriptEnabled: false });
    const page = await ctx.newPage();
    await page.goto(t.base + '/t/' + t.id);
    eq(await page.locator('#tb tbody tr').count(), 2);
    eq(await page.locator('#tb tbody tr').allInnerTexts(), ['1\tAda\t10\t2024-03-01\tfirst', '2\tGrace\t20\t2024-03-02\tsecond']);
    eq(await page.locator('#tb caption').innerText(), 'Orders');
    eq(await page.locator('#tb thead th').allInnerTexts(), ['No.', 'Customer', 'Total', 'Day', 'Note']);
    eq(await page.locator('#tb button').count(), 0, 'no sort buttons without the script: plain headers');
    assert(!/\{\$?\w+\}/.test(await page.locator('#tb').innerText()), 'the row with the blanks sits in a <template> and is not shown');
  } finally { await browser.close(); }
  await ready(t, withJs);
  eq(await withJs.evaluate(() => document.querySelectorAll('#tb tbody tr').length), 2, 'with JavaScript the same rows are there');
});

test('TABLE [pending-virtual] data-table-virtual hands a long list to the virtual part - or pages it when the part is missing', async t => {
  const page = await t.page(`<div style="height:300px;overflow:auto">` + table('data-table-virtual data-row-key="id"') + `</div>`, { script: many(2000) });
  await t.until(page, () => !!(xon.parts.table && xon.parts.table.get('orders')) && document.querySelectorAll('#tb tbody tr').length > 0, null, 6000);
  const s = await page.evaluate(() => ({ virtual: !!(xon.parts.virtual && typeof xon.parts.virtual.mount === 'function'), rows: document.querySelectorAll('#tb tbody tr').length, pagerHidden: pg.hidden, status: st.textContent, total: xon.parts.table.get('orders').total }));
  eq(s.total, 2000);
  assert(s.rows < 2000, 'never 2000 rows in the page (got ' + s.rows + ')');
  if (s.virtual) { eq([s.pagerHidden, s.status], [true, '2000 rows'], 'virtual: no pager, one long list'); }
  else { eq([s.rows, s.pagerHidden, s.status], [50, false, 'Page 1 of 40, 2000 rows'], 'no virtual part: pages of 50'); }
  await page.click('#tb th:nth-child(1) button'); await page.click('#tb th:nth-child(1) button');
  eq(await page.evaluate(() => { xon.flush(); return document.querySelector('#tb tbody tr:not([data-virtual-spacer]) td').textContent; }), '2000', 'sorting works on the whole list');
});

test('TABLE a filter box, pager and status line made after the table are linked with bind(el); the server is not asked again', async t => {
  let asked = 0;
  t.fragment('/f/late-rows', (req, url) => { asked++; return JSON.stringify({ rows: [{ id: 1, customer: 'Ada', total: 1, day: '2024-01-01', note: '' }, { id: 2, customer: 'Bo', total: 2, day: '2024-01-02', note: '' }], total: 3 }); }, JSONT);
  const page = await t.page(`<table id="tb" data-table="orders" data-table-src="/f/late-rows" data-page-size="2">${HEAD}<tbody>${ROW}</tbody></table>`);
  await t.until(page, () => document.querySelectorAll('#tb tbody tr').length === 2);
  await page.evaluate(() => { ['filter', 'status', 'pager'].forEach(function (k) { const el = document.createElement(k === 'filter' ? 'input' : k === 'pager' ? 'nav' : 'p'); el.id = 'late-' + k; el.setAttribute('data-table-' + k, 'orders'); if (k === 'filter') el.setAttribute('aria-label', 'Filter'); document.body.appendChild(el); xon.parts.table.bind(el); }); });
  eq(await page.evaluate(() => [document.getElementById('late-status').textContent, document.getElementById('late-status').getAttribute('role'), document.querySelectorAll('#late-pager button').length]), ['Page 1 of 2, 3 rows', 'status', 4]);
  eq(asked, 1, 'linking asked nothing');
  eq(await page.evaluate(() => window.__errors.length), 0);
});

B.start().then(() => run({ label: 'browser/table (' + B.BUILD + ')', context: B.context, after: B.stop }));
