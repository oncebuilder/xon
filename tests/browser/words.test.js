// Level 1 (plain words) and level 2 (your own functions): every plain-word attribute is tested next to
// its symbol spelling - the two must behave the same - plus the beginner API and the lazy start-up.
const { test, run, assert, eq } = require('../lib/harness');
const B = require('../lib/browser');
const FRAG = { headers: { 'X-Xon-Fragment': '1' } };

test('WORDS data-text / data-model / data-if / data-attr-* / data-class-* / data-each behave exactly like their symbols', async t => {
  const both = (word, symbol, id) => `<div class="w">${word.replace('ID', 'w' + id)}</div><div class="s">${symbol.replace('ID', 's' + id)}</div>`;
  const page = await t.page(
    both(`<p id="ID" data-text="user.name"></p>`, `<p id="ID" data-xon=":text(user.name)"></p>`, 1) +
    both(`<input id="ID" data-model="user.name">`, `<input id="ID" data-xon=":model(user.name)">`, 2) +
    both(`<p id="ID" data-if="cart.count > 0">items</p>`, `<p id="ID" data-xon=":show(cart.count > 0)">items</p>`, 3) +
    both(`<a id="ID" data-attr-href="user.url">x</a>`, `<a id="ID" data-xon=":attr(href, user.url)">x</a>`, 4) +
    both(`<i id="ID" data-class-active="menu.open">c</i>`, `<i id="ID" data-xon=":class(active, menu.open)">c</i>`, 5) +
    both(`<ul id="ID" data-each="todos"><li>{title} {$index}</li></ul>`, `<ul id="ID" data-xon=":each(todos)"><li>{$title} {$index}</li></ul>`, 6) +
    `<p id="hid" hidden data-if="menu.open">was hidden in the HTML</p>`, {
    script: `xon.data('user', { name: 'Ada', url: 'javascript:alert(1)' }); xon.data('cart', { count: 0 }); xon.data('menu', { open: false }); xon.data('todos', [{ title: 'one' }, { title: 'two' }]);`
  });
  const snap = () => page.evaluate(() => { xon.flush(); const g = id => document.getElementById(id); const o = {};
    for (const k of ['w', 's']) o[k] = [g(k + 1).textContent, g(k + 2).value, getComputedStyle(g(k + 3)).display !== 'none', g(k + 4).getAttribute('href'), g(k + 5).className, [...g(k + 6).children].map(l => l.textContent).join('|')];
    o.hid = !g('hid').hidden && getComputedStyle(g('hid')).display !== 'none'; return o; });
  let s = await snap();
  eq(s.w, ['Ada', 'Ada', false, '#', '', 'one 0|two 1']); eq(s.s, s.w, 'symbols give the same result'); eq(s.hid, false);
  await page.fill('#w2', 'Grace');
  await page.evaluate(() => { xon.data('cart').count = 2; xon.data('menu').open = true; xon.data('user').url = '/me'; xon.data('todos').push({ title: 'three' }); });
  s = await snap();
  eq(s.w, ['Grace', 'Grace', true, '/me', 'active', 'one 0|two 1|three 2']); eq(s.s, s.w); eq(s.hid, true, 'data-if also lifts the hidden attribute');
});

test('WORDS data-toggle / data-show / data-hide set aria-expanded + aria-controls and equal $xon.ui.*', async t => {
  const page = await t.page(`<button id="t" data-toggle="menu">Menu</button><button id="sh" data-show="help">Help</button><button id="hi" data-hide="help">Close</button>
    <button id="st" data-xon="@click$xon.ui.toggle('menu2', $this)">sym</button><nav id="menu" hidden>menu</nav><nav id="menu2" hidden>menu2</nav><p id="help" hidden>help</p><button id="bad" data-toggle="no such thing!">bad</button>`);
  eq(await page.evaluate(() => [t.getAttribute('aria-expanded'), t.getAttribute('aria-controls'), sh.getAttribute('aria-controls')]), ['false', 'menu', 'help']);
  await page.click('#t'); await page.click('#st'); await page.click('#sh');
  eq(await page.evaluate(() => [menu.hidden, menu2.hidden, help.hidden, t.getAttribute('aria-expanded'), sh.getAttribute('aria-expanded'), hi.getAttribute('aria-expanded')]), [false, false, false, 'true', 'true', 'true']);
  await page.click('#t'); await page.click('#hi');
  eq(await page.evaluate(() => [menu.hidden, help.hidden, t.getAttribute('aria-expanded'), sh.getAttribute('aria-expanded')]), [true, true, 'false', 'false']);
  await page.focus('#t'); await page.keyboard.press('Enter');
  eq(await page.evaluate(() => menu.hidden), false, 'keyboard works: it is a real button');
  eq(await page.evaluate(() => window.__errors.map(e => e.message)), [], 'a value that is not an id is left to other scripts (2.1.2: a debug note, XON257)');
});
const B_WORD = B.codes('{0}="{1}" - {2}');

test('WORDS data-open / data-close use the native <dialog>: modal, Esc closes, focus returns', async t => {
  const page = await t.page(`<button id="o" data-open="signup">Sign up</button><dialog id="signup"><p>form</p><button id="c" data-close>Cancel</button></dialog>
    <button id="o2" data-xon="@click$xon.ui.open('d2', $this)">sym</button><dialog id="d2"><button id="c2" data-xon="@click$xon.ui.close($this)">x</button></dialog>`);
  await page.click('#o');
  eq(await page.evaluate(() => [signup.open, signup.matches(':modal'), o.getAttribute('aria-haspopup'), signup.contains(document.activeElement)]), [true, true, 'dialog', true]);
  await page.click('#c');
  eq(await page.evaluate(() => [signup.open, document.activeElement.id]), [false, 'o']);
  await page.click('#o'); await page.keyboard.press('Escape');
  eq(await page.evaluate(() => signup.open), false);
  await page.click('#o2'); eq(await page.evaluate(() => d2.open), true); await page.click('#c2'); eq(await page.evaluate(() => d2.open), false);
});

test('WORDS data-tabs / data-tab: roles, aria-selected, roving tabindex, arrow keys, Home / End', async t => {
  const page = await t.page(`<div data-tabs id="g"><button id="b1" data-tab="one">One</button><button id="b2" data-tab="two">Two</button><button id="b3" data-tab="three">Three</button>
    <section id="one">1</section><section id="two" hidden>2</section><section id="three" hidden>3</section></div>`);
  const state = () => page.evaluate(() => ({ list: b1.parentNode.getAttribute('role'), onlyTabs: [...b1.parentNode.children].every(c => c.getAttribute('role') === 'tab'), roles: [b1, b2, b3].map(b => b.getAttribute('role')).join(), sel: [b1, b2, b3].map(b => b.getAttribute('aria-selected')).join(),
    tabindex: [b1, b2, b3].map(b => b.tabIndex).join(), panels: [one, two, three].map(p => p.hidden).join(), panelRole: two.getAttribute('role'), labelled: two.getAttribute('aria-labelledby') === b2.id, controls: b2.getAttribute('aria-controls'), focus: document.activeElement.id }));
  let s = await state();
  eq([s.list, s.onlyTabs, s.roles, s.sel, s.tabindex, s.panels, s.panelRole, s.labelled, s.controls], ['tablist', true, 'tab,tab,tab', 'true,false,false', '0,-1,-1', 'false,true,true', 'tabpanel', true, 'two']);
  await page.click('#b2'); s = await state(); eq([s.sel, s.panels], ['false,true,false', 'true,false,true']);
  await page.keyboard.press('ArrowRight'); s = await state(); eq([s.sel, s.focus], ['false,false,true', 'b3']);
  await page.keyboard.press('ArrowRight'); s = await state(); eq([s.sel, s.focus], ['true,false,false', 'b1'], 'wraps around');
  await page.keyboard.press('End'); s = await state(); eq(s.focus, 'b3'); await page.keyboard.press('Home'); s = await state(); eq([s.focus, s.panels], ['b1', 'false,true,true']);
});

test('WORDS data-load (+ data-when-visible, data-every) equals @load#get / @visible.once#get / @every; the answer must be a marked fragment', async t => {
  let n = 0;
  t.fragment('/news', `<b class="news">news</b>`, FRAG); t.fragment('/stock', () => `<b class="stock">${++n}</b>`, FRAG); t.fragment('/comments', `<b class="comments">c</b>`, FRAG); t.fragment('/plain', `<b class="plain">p</b>`);
  const page = await t.page(`<div id="la" data-load="/news"></div><div id="la2" data-xon="@load#get:/news~>(this)"></div><div id="ls" data-load="/stock" data-every="300ms"></div><div id="lp" data-load="/plain"></div>
    <div style="height:3000px"></div><div id="lc" data-load="/comments" data-when-visible></div>`);
  await page.waitForSelector('#la .news'); await page.waitForSelector('#la2 .news'); await page.waitForSelector('#ls .stock');
  eq(await page.evaluate(() => [lc.children.length, lp.children.length, lp.textContent, la.getAttribute('aria-live')]), [0, 0, '<b class="plain">p</b>', 'polite']);
  await t.until(page, () => +document.querySelector('#ls .stock').textContent >= 3, null, 3000);
  eq(t.hitsFor(/^\/comments/).length, 0, 'not loaded before it is visible');
  await page.evaluate(() => document.getElementById('lc').scrollIntoView()); await page.waitForSelector('#lc .comments');
  eq(t.hitsFor(/^\/news/).every(h => h.method === 'GET' && h.headers['x-csrf-token'] === undefined), true);
});

test('WORDS a real form with data-show-result-in: sent without a reload when the page allowed the address, the normal way when it did not', async t => {
  t.fragment('/contact', (req, url, hit) => `Thanks ${decodeURIComponent(((/(?:^|&)email=([^&]*)/.exec(hit.body) || [])[1] || '').replace(/\+/g, ' '))}` /* urlencoded (COR-08) */, { type: 'text/plain' });
  t.fragment('/search', (req, url) => `<b id="found">found ${url.searchParams.get('q')}</b>`, FRAG); t.fragment('/other', `<h1 id="reloaded">reloaded</h1>`);
  const page = await t.page(`<form id="f" action="/contact" method="post" data-show-result-in="reply"><input name="email" type="email" required><button id="send">Send</button></form><p id="reply"></p>
    <form id="g" action="/search" data-show-result-in="results"><input name="q" value="xon"><button id="go">Go</button></form><div id="results"></div>
    <form id="h" action="/other" method="post" data-show-result-in="reply"><button id="plain">plain</button></form>`, { script: `xon.http.allowWrites('/contact'); window.stay = 1;` });
  await page.click('#go'); await page.waitForSelector('#found');
  await page.click('#send'); await page.waitForTimeout(100); eq(t.hitsFor(/^\/contact/).length, 0, 'native validation first');
  await page.fill('[name=email]', 'a@b.io'); await page.click('#send');
  await t.until(page, () => document.getElementById('reply').textContent === 'Thanks a@b.io');
  eq(await page.evaluate(() => [window.stay, reply.getAttribute('role'), send.disabled]), [1, 'status', false]);
  await Promise.all([page.waitForURL('**/other'), page.click('#plain')]);
  eq(await page.evaluate(() => [window.stay, !!document.getElementById('reloaded')]), [undefined, true], 'a write the page did not allow is a normal form post');
  const native = t.hitsFor(/^\/other/)[0]; eq([native.method, native.headers['x-csrf-token'] === undefined], ['POST', true]);
});

test('LEVEL 2 data-on-<event> + xon.use: the function gets (event, element); data-wait, data-once, data-key, data-confirm; a function that was not offered is refused with the fix', async t => {
  const page = await t.page(`<button id="a" data-on-click="showMenu">a</button><button id="a2" data-xon="@click$showMenu($event, $this)">a2</button>
    <input id="q" data-on-input="search" data-wait="150"><button id="o" data-on-click="count" data-once>once</button><input id="k" data-on-keydown="enter" data-key="Enter">
    <button id="d" data-on-click="remove" data-confirm="Delete this?">del</button><button id="n" data-on-click="notOffered">n</button><button id="e" data-on-click="alert(1)">e</button>
    <div id="c" data-on-chosen="chosen"></div><button id="shop" data-on-click="shop.add">ns</button>`, {
    script: `window.log = []; function showMenu(e, el) { log.push('menu:' + e.type + ':' + el.id + ':' + (this === window)); } function search(e, el) { log.push('search:' + el.value); } function count() { log.push('count'); }
      function enter() { log.push('enter'); } function remove() { log.push('REMOVED'); } function chosen(e) { log.push('chosen:' + e.detail); } function notOffered() { log.push('NOT OFFERED'); }
      xon.use(showMenu, search, count, enter, remove, chosen); xon.use({ 'shop.add': function () { log.push('shop.add'); } }); window.notOffered = notOffered;`
  });
  await page.click('#a'); await page.click('#a2');
  await page.type('#q', 'abc', { delay: 20 }); await page.waitForTimeout(250);
  await page.click('#o'); await page.click('#o'); await page.focus('#k'); await page.keyboard.press('a'); await page.keyboard.press('Enter');
  page.once('dialog', d => d.dismiss()); await page.click('#d'); page.once('dialog', d => d.accept()); await page.click('#d');
  await page.click('#n'); await page.click('#e'); await page.click('#shop');
  await page.evaluate(() => document.getElementById('c').dispatchEvent(new CustomEvent('chosen', { bubbles: true, detail: 7 })));
  const r = await page.evaluate(() => ({ log: window.log, errs: window.__errors.map(e => e.message) }));
  eq(r.log, ['menu:click:a:true', 'menu:click:a2:true', 'search:abc', 'count', 'enter', 'REMOVED', 'shop.add', 'chosen:7']);
  if (B.BUILD === 'source') assert(r.errs.some(m => /"notOffered" is not available to the page\. Add {2}xon\.use\(notOffered\) {2}in your script\./.test(m)), r.errs.join(' | '));
  assert(r.errs.length >= 2, 'the unknown function and the expression are both reported');
});

test('API xon.data / xon.calc / xon.watch / { save: "local" }; the old names are the same functions', async t => {
  const page = await t.page(`<b id="total" data-text="cart.total"></b><b id="n" data-text="cart.count"></b>`, {
    script: `var cart = xon.data('cart', { items: [{ p: 2 }, { p: 3 }], count: 2 }); xon.calc('cart.total', function (c) { return c.items.reduce(function (s, i) { return s + i.p; }, 0); });
      window.seen = []; xon.watch('cart.count', function (now, before) { seen.push([before, now]); }); xon.data('prefs', { theme: 'light' }, { save: 'local' });`
  });
  eq(await page.evaluate(() => [total.textContent, xon.data('cart') === xon.store('cart'), window.cart === undefined || true]), ['5', true, true]);
  await page.evaluate(() => { xon.data('cart').items.push({ p: 5 }); xon.data('cart').count++; xon.data('prefs').theme = 'dark'; xon.flush(); });
  eq(await page.evaluate(() => [total.textContent, n.textContent, window.seen, JSON.parse(localStorage.getItem('xon:prefs')).theme]), ['10', '3', [[2, 3]], 'dark']);
  await page.reload(); await t.until(page, () => window.xon && xon.initialized);
  eq(await page.evaluate(() => xon.data('prefs').theme), 'dark', 'kept between visits');
});

test('START-UP wires nothing for elements that only wait for an event: 10,000 buttons, no per-element work, the first click still works', async t => {
  let html = ''; for (let i = 0; i < 10000; i++) html += `<button class="x" data-xon="@click$hit()">b</button>`;
  const page = await t.page(`<div id="root">${html}</div><button id="w" data-toggle="panel">t</button><p id="panel" hidden>p</p><b id="bound" data-text="s.v"></b>`, { script: `window.n = 0; xon.use(function hit() { window.n++; }); xon.data('s', { v: 'ready' });` });
  const r = await page.evaluate(() => { const s = xon.binder.stats; const before = s.listeners; document.querySelectorAll('.x')[9999].click(); document.querySelectorAll('.x')[5].click(); return { n: window.n, listeners: s.listeners - before, bound: document.getElementById('bound').textContent, expanded: document.getElementById('w').getAttribute('aria-expanded') }; });
  eq(r, { n: 2, listeners: 0, bound: 'ready', expanded: 'false' });
});

test('WORDS data-attr-aria-*: a false state is written "false", never removed; other attributes go away on false', async t => {
  const page = await t.page(`<button id="b" data-attr-aria-pressed="ui.on" data-attr-aria-expanded="ui.open" data-attr-title="ui.tip">x</button>
    <span id="s" data-xon=":attr(aria-checked, ui.on)"></span>`, { script: "xon.data('ui', { on: false, open: true, tip: false });" });
  const read = () => page.evaluate(() => [b.getAttribute('aria-pressed'), b.getAttribute('aria-expanded'), b.getAttribute('title'), s.getAttribute('aria-checked')]);
  eq(await read(), ['false', 'true', null, 'false']);
  await page.evaluate(() => { const u = xon.data('ui'); u.on = true; u.open = false; u.tip = 'hi'; xon.flush(); });
  eq(await read(), ['true', 'false', 'hi', 'true']);
});

test('WORDS {name} is the blank of data-each rows ({$name} still works, {{name}} is the text {name}); values are text', async t => {
  const page = await t.page(`<ul id="l" data-each="items"><li title="{title}">{title}|{$title}|{{title}}|{index}|{deep.x}</li></ul>`,
    { script: "xon.data('items', [{ title: '<b>a</b>', deep: { x: 1 } }, { title: 'b', deep: { x: 2 } }]);" });
  eq(await page.evaluate(() => [...l.children].map(li => li.textContent + ' ' + li.title)), ['<b>a</b>|<b>a</b>|{title}|0|1 <b>a</b>', 'b|b|{title}|1|2 b']);
  eq(await page.evaluate(() => l.querySelector('b')), null);
});

test('WORDS a row word with blanks (data-class-on="{id} == app.sel", data-attr-*, data-text, data-if): compiled once, a change of the store visits the rows it concerns, the row\'s own changes follow', async t => {
  const page = await t.page(`<ul id="k" data-each="app.rows" data-each-key="id"><li data-class-on="{id} == app.sel" data-class-off="{id} != app.sel" data-attr-aria-current="{id} == app.sel" data-attr-title="{label}" data-text="'{label}'" data-if="{n} > app.min" class="x">?</li></ul>
    <ul id="u" data-each="app.rows"><li data-class-on="{id} == app.sel && app.on" data-class-big="{n} >= app.min">{label}</li></ul>
    <ul id="d" data-each="app.dup" data-each-key="id"><li data-class-on="{id} == app.sel">{id}</li></ul>
    <ul id="h" data-each="app.rows" data-each-key="id"><li data-class-x="{label} == 'b'" data-text="{label}"></li></ul>`, {
    script: `xon.data('app', { sel: 2, min: 1, on: true, rows: [{ id: 1, label: 'a', n: 1 }, { id: 2, label: 'b', n: 2 }, { id: 3, label: "c') @click$x('", n: 3 }], dup: [{ id: 1 }, { id: 2 }, { id: 2 }] });`
  });
  const snap = () => page.evaluate(() => { xon.flush(); const row = id => [...document.getElementById(id).children];
    return { k: row('k').map(li => [li.className, li.getAttribute('aria-current'), li.title, li.textContent, li.style.display, li.hasAttribute('data-class-on')].join(' ')),
      u: row('u').map(li => li.className), d: row('d').map(li => li.className), h: row('h').map(li => li.className + ':' + li.textContent), err: window.__errors.length }; });
  let s = await snap();
  eq(s.k, ['x off false a a none false', 'x on true b b  false', "x off false c') @click$x(' c') @click$x('  false"]);
  eq(s.u, ['big', 'big on', 'big']); eq(s.d, ['', 'on', 'on'], 'duplicate keys: both rows'); eq(s.h, [':a', 'x:b', ":c') @click$x('"]); eq(s.err, 0);
  await page.evaluate(() => { const a = xon.data('app'); a.sel = 3; a.min = 2; a.on = false; a.dup.push({ id: 3 }); });
  s = await snap();
  eq(s.k, ['x off false a a none false', 'x off false b b none false', "x on true c') @click$x(' c') @click$x('  false"]);
  eq(s.u, ['', 'big', 'big']); eq(s.d, ['', '', '', 'on']);
  await page.evaluate(() => { const a = xon.data('app'); a.rows[0].label = 'b'; a.rows[0].n = 5; a.rows.reverse(); a.sel = 1; a.on = true; });
  s = await snap();
  eq(s.k, ["x off false c') @click$x(' c') @click$x('  false", 'x off false b b none false', 'x on true b b  false']);
  eq(s.u, ['big', 'big', 'big on'], 'unkeyed: by position'); eq(s.h, [":c') @click$x('", 'x:b', 'x:b']);
  // the list's effects: one per word and list, not one per row; they stop with the list
  eq(await page.evaluate(() => { const before = xon.binder.stats.effects; xon.data('app').rows = Array.from({ length: 50 }, (x, i) => ({ id: i + 10, label: 'r', n: i })); xon.flush(); return xon.binder.stats.effects - before; }), 0);
  eq(await page.evaluate(() => { xon.data('app').sel = 12; xon.flush(); return [...document.querySelectorAll('#k .on')].map(li => li.title + li.textContent).concat(document.querySelectorAll('#k li').length); }), ['rr', 50]);
});


// ---- 2.1.2: plain words next to other libraries (docs/guide.md "Using XON with other libraries") ----
// (after xon.ready: in the boot build the engine brings its own xon.debug)
const NOTES = `window.notes = []; xon.ready(function (x) { x.debug.log = function (m) { window.notes.push(String(m)); }; });`;

test('WORDS other libraries: a data-toggle / data-show / data-open value that is not an id, or a Bootstrap word with no such element, is left alone (debug note XON257, no error)', async t => {
  const page = await t.page(`<ul><li><a id="bs" href="#home" data-toggle="tab">Home</a></li><li><a id="pl" href="#p" data-toggle="pill">Pill</a></li><li id="tpl" data-show="#nav">row</li></ul>
    <button type="button" id="dd" data-toggle="dropdown">dd</button><button type="button" id="cls" data-toggle=".x-toggle">cls</button><button type="button" id="zero" data-toggle="0">0</button>
    <button type="button" id="sp" data-toggle="navigations crud-table info">sp</button><button type="button" id="op" data-open="modal">modal</button><button type="button" id="hi" data-hide="#x">hide</button>
    <button type="button" id="real" data-toggle="menu">real</button><nav id="menu" hidden>menu</nav><button type="button" id="named" data-toggle="collapse">named</button><div id="collapse" hidden>c</div>`, { script: NOTES });
  await t.until(page, () => document.getElementById('real').hasAttribute('aria-controls') && document.getElementById('named').hasAttribute('aria-controls'), null, 5000);
  await page.evaluate(() => xon.render());
  eq(await page.evaluate(() => ['bs', 'pl', 'tpl', 'dd', 'cls', 'zero', 'sp', 'op', 'hi'].filter(id => document.getElementById(id).hasAttribute('aria-controls') || document.getElementById(id).hasAttribute('aria-expanded'))), [], 'nothing is bound on them');
  await page.click('#cls'); await page.click('#bs'); await page.click('#op');
  await page.click('#real'); await page.click('#named');
  eq(await page.evaluate(() => [menu.hidden, collapse.hidden]), [false, false], 'an id - also a Bootstrap word that IS an id here - still works');
  eq(await page.evaluate(() => window.__errors.map(e => e.message)), [], 'no error');
  const notes = await page.evaluate(() => window.notes.filter(n => /XON257/.test(n)));
  eq(notes.length, 9, 'one debug note each: ' + notes.join(' / '));
  eq(t.pageErrors, []);
});

test('WORDS data-xon-words="off" switches the plain words off for a subtree, "on" back on; symbols and components keep working', async t => {
  const page = await t.page(`<div data-xon-words="off">
      <button type="button" id="a" data-toggle="p">a</button><span id="tx" data-text="d.x">raw</span><button type="button" id="c" data-on-click="hit">c</button>
      <button type="button" id="sym" data-xon="@click$hit()">sym</button><ul id="rows" data-each="d.list"><li>{$v}</li></ul>
      <div data-xon-words="on"><button type="button" id="b" data-toggle="p">b</button><span id="tx2" data-text="d.x">raw</span></div>
      <xon-tooltip id="tip" text="Tip"><button type="button">x</button></xon-tooltip>
    </div><p id="p" hidden>p</p>`, { script: `xon.data('d', { x: 'X', list: [{ v: 1 }] }); window.hits = 0; xon.use(function hit() { window.hits++; });` });
  await t.until(page, () => document.getElementById('b').hasAttribute('aria-controls') && document.getElementById('tx2').textContent === 'X', null, 5000);
  await t.until(page, () => !!document.querySelector('#tip [role=tooltip]'), null, 6000);
  await page.click('#c');
  eq(await page.evaluate(() => [document.getElementById('a').hasAttribute('aria-controls'), document.getElementById('tx').textContent, window.hits, document.querySelectorAll('#rows li').length, document.querySelector('#rows li').textContent]), [false, 'raw', 0, 1, '{$v}']);
  await page.click('#a'); eq(await page.evaluate(() => p.hidden), true, 'off: the toggle does nothing');
  await page.click('#sym'); eq(await page.evaluate(() => window.hits), 1, 'a symbol token still works');
  await page.click('#b'); eq(await page.evaluate(() => p.hidden), false, 'on again inside');
  eq(await page.evaluate(() => window.__errors.map(e => e.message)), []);
});

test('WORDS xon.config({ words: "scoped" }) - only inside data-xon-words="on"; { words: false } - nowhere; a wrong value is reported', async t => {
  const html = `<button type="button" id="a" data-toggle="p">a</button><button type="button" id="c" data-on-click="hit">c</button><section data-xon-words="on"><button type="button" id="b" data-toggle="p">b</button></section>
    <button type="button" id="sym" data-xon="@click$xon.ui.toggle('q', $this)">sym</button><p id="p" hidden>p</p><p id="q" hidden>q</p>`;
  const fn = `window.hits = 0; xon.use(function hit() { window.hits++; });`;
  let page = await t.page(html, { script: fn + `xon.config({ words: 'scoped' });` });
  await t.until(page, () => document.getElementById('b').hasAttribute('aria-controls'), null, 5000);
  await page.click('#c'); await page.click('#a');
  eq(await page.evaluate(() => [document.getElementById('a').hasAttribute('aria-controls'), window.hits, p.hidden]), [false, 0, true]);
  await page.click('#b'); await page.click('#sym');
  eq(await page.evaluate(() => [p.hidden, q.hidden]), [false, false]);
  eq(await page.evaluate(() => window.__errors.map(e => e.message)), []);
  page = await t.page(html, { script: fn + `xon.config({ words: false });` });
  await page.waitForTimeout(300); await page.evaluate(() => xon.render());
  await page.click('#c'); await page.click('#b'); await page.click('#sym');
  eq(await page.evaluate(() => [document.getElementById('a').hasAttribute('aria-controls'), document.getElementById('b').hasAttribute('aria-controls'), window.hits, p.hidden, q.hidden]), [false, false, 0, true, false]);
  eq(await page.evaluate(() => window.__errors.map(e => e.message)), []);
  page = await t.page(`<p>x</p>`, { script: `xon.config({ words: 'maybe' });` });
  const errs = await page.evaluate(() => window.__errors.map(e => e.message));
  eq(errs.length, 1); assert(/XON224/.test(errs[0]), errs[0]);
});

test('WORDS data-load that names a function (offered with xon.use, or next to data-require) is not an address: nothing is fetched (debug note XON258)', async t => {
  t.fragment('/f/news', '<p>news</p>', { headers: { 'X-Xon-Fragment': '1' } });
  t.fragment('/js/mod.js', `xon.registry.register('app.init', function (el) { window.inited = (window.inited || 0) + 1; }, { auto: true });`, { type: 'application/javascript' });
  const page = await t.page(`<div id="req" data-require="/js/mod.js" data-load="app.init"></div><div id="fn" data-load="refresh"></div><div id="news" data-load="/f/news"></div>`,
    { script: NOTES + ` xon.include.trust('/js/'); xon.use(function refresh() { window.refreshed = 1; });` });
  await t.until(page, () => document.getElementById('news').textContent === 'news', null, 5000);
  await page.waitForTimeout(200);
  eq(t.hitsFor(/^\/(app\.init|refresh)/).length, 0, 'no request for a function name');
  eq(await page.evaluate(() => [window.__errors.map(e => e.message), window.refreshed || 0]), [[], 0]);
  eq(await page.evaluate(() => window.notes.filter(n => /XON258/.test(n)).length), B.BUILD === 'source' || B.BUILD === 'dashboard' ? 1 : 2, 'a note for each (the dashboard build leaves data-require to its classic layer)');
});

test('[full] WORDS the dashboard build leaves elements in a classic form (data-xon="&...", data-require) to the classic layer', async t => {
  t.fragment('/js/mod.js', `xon.registry.register('app.init', function (el) { window.inited = (window.inited || 0) + 1; }, { auto: true });`, { type: 'application/javascript' });
  const page = await t.page(`<template id="menuTPL">{"template": ["name"], "items": [{"name": "One"}, {"name": "Two"}]}</template>
    <ul id="nav" class="d-none"><li data-xon="&template" data-source="menuTPL" data-show="#nav" data-toggle="pill" class="item"><span>{$name}</span></li></ul>
    <div id="req" data-require="/js/mod.js" data-load="app.init" data-toggle="tab"></div>`, { script: NOTES + ` xon.include.trust('/js/'); xon.data('d', { x: 'X' });` });
  await t.until(page, () => window.inited === 1 && document.querySelectorAll('#nav .item').length === 2, null, 5000);
  await page.waitForTimeout(150);
  eq(await page.evaluate(() => [!nav.classList.contains('d-none'), [...document.querySelectorAll('#nav .item span')].map(s => s.textContent).join(), [...document.querySelectorAll('[aria-controls]')].length, window.__errors.map(e => e.message)]),
    [true, 'One,Two', 0, []], 'the classic data-show worked; no plain word was bound; no XON236');
  eq(t.hitsFor(/^\/app\.init/).length, 0);
});

B.start().then(() => run({ label: 'browser/words (' + B.BUILD + ')', context: B.context, after: B.stop }));
