// Re-verification batch: one test per finding of audit/security-v3.json (S-) and audit/correctness-v3.json (C-),
// plus forms / request methods and the condition grammar of bindings.
const { test, run, assert, eq } = require('../lib/harness');
const B = require('../lib/browser');
const FRAG = { headers: { 'X-Xon-Fragment': '1' } };

test('S-V3-01 allow(ns, {only}) / {except} / deny(): loaders and request helpers are unreachable through any allowed namespace', async t => {
  const page = await t.page(`
    <button id="a" data-xon="@click$app.actions.go('ok')">ok</button><button id="b" data-xon="@click$app.loadScript('/f/evil.js')">gadget</button>
    <button id="c" data-xon="@click$app.util.submitForm('x')">gadget</button><button id="d" data-xon="@click$app.secret()">not listed</button>
    <button id="e" data-xon="@click$lib.fine('x')">except ok</button><button id="f" data-xon="@click$lib.admin.wipe()">excepted</button>
    <button id="g" data-xon="@click$lib.myLoader('/f/evil.js')">denied fn</button><button id="h" data-xon="@click$app.actions.commandURL()">denied name</button>`, {
    script: `window.log = [];
      window.app = { actions: { go: function (x) { log.push(x); }, commandURL: function () { log.push('commandURL'); } }, loadScript: function (u) { log.push('LOADED ' + u); }, util: { submitForm: function () { log.push('SUBMIT'); } }, secret: function () { log.push('SECRET'); } };
      window.lib = { fine: function (x) { log.push('fine'); }, admin: { wipe: function () { log.push('WIPE'); } }, myLoader: function (u) { log.push('MYLOADER'); } };
      xon.allow('app', { only: ['actions.*', 'loadScript', 'util.*'] }); xon.allow('lib', { except: ['admin.*'] }); xon.registry.deny(lib.myLoader);`
  });
  for (const id of 'abcdefgh') await page.click('#' + id);
  const r = await page.evaluate(() => ({ log: window.log, refused: window.__errors.filter(e => e.phase === 'run').length, core: ['xon.loadScript', 'xon.requireScript', 'xon.http.request', 'xon.include.load', 'xon.dom.setHTML'].map(n => { xon.allow('xon'); return !!xon.registry.resolve(n); }), dom: !!xon.registry.resolve('xon.dom.addClass') }));
  eq(r.log, ['ok', 'fine']); eq(r.refused, 6);
  eq(r.core, [false, false, false, false, false], 'even allow("xon") does not expose the core loaders / sinks'); eq(r.dom, true);
});

test('S-V3-03 / C-V3-14 the argument context has no window / document / xon, and cannot walk to them', async t => {
  const page = await t.page(`<button id="b" data-xon="@click$take($window, $document, $xon, $body, $head, $this.ownerDocument.title, $this.ownerDocument.defaultView.name, $event.target.ownerDocument.title, $event.view, $this.id, $event.type)">x</button>`, {
    title: 'secret-title', script: `window.name = 'secret-name'; xon.register('take', function () { window.got = Array.prototype.slice.call(arguments).map(function (a) { return a === window ? 'WINDOW' : (a === document ? 'DOCUMENT' : (a === xon ? 'XON' : (a && a.nodeType ? 'NODE' : a))); }); });`
  });
  await page.click('#b');
  eq(await page.evaluate(() => window.got), [null, null, null, null, null, null, null, null, null, 'b', 'click']);
});

test('S-V3-04 / C-V3-07 a boosted answer is swapped only when it is HTML and marked by the server; everything else is a normal navigation', async t => {
  const page = await t.page(`<nav data-xon-boost="#main"><a id="ok" href="/f/marked">marked</a><a id="un" href="/f/unmarked">unmarked</a><a id="csv" href="/f/data.csv">csv</a></nav><main id="main">start</main>`);
  t.fragment('/f/marked', `<b id="m">marked</b>`, FRAG);
  t.fragment('/f/unmarked', `<b id="u">reflected</b><button data-xon="@click$x()">injected</button>`);
  t.fragment('/f/data.csv', `a,b\n1,2`, { type: 'text/csv', headers: { 'X-Xon-Fragment': '1' } });
  await page.evaluate(() => { window.stay = 1; });
  await page.click('#ok'); await page.waitForSelector('#m');
  eq(await page.evaluate(() => [window.stay, location.pathname]), [1, '/f/marked']);
  await page.goBack(); await t.until(page, () => location.pathname.indexOf('/t/') === 0);
  await page.click('#un'); await page.waitForURL('**/f/unmarked');
  eq(await page.evaluate(() => window.stay), undefined, 'the unmarked answer was loaded as a normal page, not swapped and bound');
  await page.goBack(); await page.waitForSelector('#csv');
  const [download] = await Promise.all([page.waitForEvent('download', { timeout: 4000 }).catch(() => null), page.click('#csv')]);
  await page.waitForTimeout(300);
  eq(await page.evaluate(() => document.getElementById('main') ? document.getElementById('main').textContent.indexOf('1,2') : -1), -1, 'CSV text never became page content');
});

test('C-V3-01 bindings made before their store exists attach when it is created, and follow a re-created store', async t => {
  const page = await t.page(`<span id="n" data-xon=":text(late.n)"></span><input id="name" data-xon=":model(late.name)"><ul id="list" data-xon=":each(late.items)"><li>{$t}</li></ul>
    <span id="echo" data-xon=":text(late.name)"></span><button id="inc" data-xon="@click$late.n++">+</button>`);
  eq(await page.evaluate(() => [n.textContent, list.children.length]), ['', 0]);
  await page.evaluate(() => { xon.store('late', { n: 1, name: 'ann', items: [{ t: 'a' }, { t: 'b' }] }); xon.flush(); });
  eq(await page.evaluate(() => [n.textContent, document.getElementById('name').value, list.children.length]), ['1', 'ann', 2]);
  await page.fill('#name', 'bob'); await page.click('#inc'); await page.evaluate(() => xon.flush());
  eq(await page.evaluate(() => [n.textContent, echo.textContent, xon.store('late').name]), ['2', 'bob', 'bob'], ':model and :text agree');
  await page.evaluate(() => { xon.store('late', { n: 100, name: 'new', items: [] }); xon.flush(); xon.store('late').n++; xon.flush(); });
  eq(await page.evaluate(() => [n.textContent, document.getElementById('name').value, echo.textContent, list.children.length]), ['101', 'new', 'new', 0], 'bindings moved to the new store');
});

test('C-V3-02 a store and a handler namespace share a name: $cart.add() calls the handler, store forms still work, nothing is written by a failed call', async t => {
  const page = await t.page(`<span id="c" data-xon=":text(cart.count)"></span>
    <button id="add" data-id="7" data-xon="@click$cart.add($data.id, 2)">add</button><button id="one" data-xon="@click$cart.add('x')">one arg</button>
    <button id="inc" data-xon="@click$cart.count++">+</button><button id="set" data-xon="@click$cart.count(10)">10</button><button id="push" data-xon="@click$cart.items.push({id: 1})">push</button>
    <button id="typo" data-xon="@click$cart.cuont(5)">typo</button><button id="new" data-xon="@click$cart.note='hello'">new key</button>`, {
    script: `window.log = []; xon.store('cart', { count: 0, items: [] }); xon.register('cart.add', function (id, n) { log.push([id, n]); xon.store('cart').count += (n || 1); });`
  });
  for (const id of ['add', 'one', 'inc', 'set', 'push', 'typo', 'new']) await page.click('#' + id);
  await page.evaluate(() => xon.flush());
  const r = await page.evaluate(() => ({ log: window.log, raw: JSON.stringify(xon.reactivity.toRaw(xon.store('cart'))), c: c.textContent, errs: window.__errors.filter(e => e.phase === 'run').map(e => e.message) }));
  eq(r.log, [['7', 2], ['x', null]]); eq(r.raw, '{"count":10,"items":[{"id":1}],"note":"hello"}'); eq(r.c, '10');
  eq(r.errs.length, 1); assert(r.errs[0].indexOf(B.code('is neither a registered handler nor an existing value')) > -1 && /cart\.cuont/.test(r.errs[0]), r.errs[0]);
});

test('C-V3-03 inside a boost container in-page links, role=button, download, target, modified clicks and prevented clicks are left alone; aria-current only for the real page', async t => {
  const page = await t.page(`<nav data-xon-boost="#main"><a id="h0" href="#">hash</a><a id="h1" href="#sec">anchor</a><a id="hx" href="#" data-xon="@click$hit()">action</a>
      <a id="rb" href="/f/p2" role="button">button</a><a id="dl" href="/f/file" download>dl</a><a id="pv" href="/f/p2" data-xon="@click.prevent$hit()">prevented</a><a id="go" href="/f/p2">go</a><a id="ext" href="http://127.0.0.1:8162/f/p2">ext</a></nav>
    <main id="main"><h2 id="sec">section</h2></main>`, { script: `window.hits = 0; xon.register('hit', function () { window.hits++; });` });
  t.fragment('/f/p2', `<b id="p2">two</b>`, FRAG); t.fragment('/f/file', 'file', { type: 'application/octet-stream', headers: { 'content-disposition': 'attachment' } });
  const before = t.hits.length;
  for (const id of ['h0', 'h1', 'hx', 'pv']) await page.click('#' + id);
  await page.click('#go', { modifiers: ['Control'] }).catch(() => {});
  await page.waitForTimeout(200);
  eq(await page.evaluate(() => [window.hits, !!document.getElementById('p2'), !history.state || !history.state.id || history.state.id === 1]), [2, false, true]);
  eq(t.hits.slice(before).filter(h => /\/f\/p2|\/t\//.test(h.path) && h.headers['x-xon-fragment']).length, 0, 'no fragment request was made');
  await page.click('#go'); await page.waitForSelector('#p2');
  eq(await page.evaluate(() => [...document.querySelectorAll('nav a')].filter(a => a.getAttribute('aria-current')).map(a => a.id)), ['rb', 'pv', 'go']);
});

test('C-V3-05 / C-V3-12 a space before $ does not run the handler at load; unknown modifiers are reported and ignored; .once waits for a matching key', async t => {
  const page = await t.page(`<div id="list" data-xon="@click~>.item $rec('X', $this.id)"><i class="item" id="i1">i</i></div>
    <button id="typo" data-xon="@click.prevnet$rec('typo')">t</button><input id="k" data-xon="@keydown.enter.once$rec('enter')">
    <div id="imm" data-xon="@click$bad( $rec('must not run')"></div>`, { script: `window.log = []; xon.register('rec', function (a, b) { window.log.push(a + (b ? ':' + b : '')); });` });
  eq(await page.evaluate(() => window.log), [], 'nothing ran while binding');
  await page.click('#i1'); await page.click('#typo'); await page.focus('#k');
  for (const k of ['a', 'Enter', 'Enter']) await page.keyboard.press(k);
  const r = await page.evaluate(() => ({ log: window.log, errs: window.__errors.map(e => e.phase + ' ' + e.message) }));
  eq(r.log, ['X:i1', 'typo', 'enter']);
  assert(r.errs.some(e => e.indexOf(B_UNKNOWN) > -1 && /prevnet/.test(e)), r.errs.join(' | '));
});
const B_UNKNOWN = B.code('unknown modifier');

test('FORMS @submit#post:url: FormData body (checkboxes, multi-select, file), CSRF header, validation, buttons disabled while pending, HTML answer swapped', async t => {
  t.fragment('/save', (req, url, hit) => `<li class="saved">${/name="title"\r\n\r\nHello/.test(hit.body) ? 'title ok' : 'no title'}</li>`, { delay: 250, headers: { 'X-Xon-Fragment': '1' } });
  const page = await t.page(`<ul id="list"><li>first</li></ul>
    <form id="f" data-xon="@submit#post:/save~>#list|append"><input name="title" required><input type="checkbox" name="tags" value="a" checked><input type="checkbox" name="tags" value="b"><input type="checkbox" name="tags" value="c" checked>
      <select name="multi" multiple><option selected>x</option><option>y</option><option selected>z</option></select><input type="file" name="doc" id="doc"><button id="send" name="act" value="go">send</button></form>`, {
    script: `xon.security.setCsrfToken('c'.repeat(64)); xon.http.allowWrites('/save');`
  });
  await page.click('#send'); await page.waitForTimeout(150);
  eq(t.hitsFor(/^\/save/).length, 0, 'an invalid form is not sent (checkValidity)');
  await page.fill('[name=title]', 'Hello');
  await page.setInputFiles('#doc', { name: 'note.txt', mimeType: 'text/plain', buffer: Buffer.from('FILE-CONTENT') });
  await page.click('#send');
  await t.until(page, () => document.getElementById('f').getAttribute('aria-busy') === 'true');
  // COR-02: pending buttons are aria-disabled (not disabled: the keyboard focus must not fall to <body>)
  eq(await page.evaluate(() => [send.getAttribute('aria-disabled') === 'true', f.classList.contains('xon-loading')]), [true, true]);
  await page.waitForSelector('.saved');
  const hit = t.hitsFor(/^\/save/)[0];
  eq([hit.method, hit.headers['x-csrf-token'], /multipart\/form-data/.test(hit.headers['content-type'])], ['POST', 'c'.repeat(64), true]);
  eq([(hit.body.match(/name="tags"/g) || []).length, (hit.body.match(/name="multi"/g) || []).length, /FILE-CONTENT/.test(hit.body), /name="act"\r\n\r\ngo/.test(hit.body), /filename="note.txt"/.test(hit.body)], [2, 2, true, true, true]);
  eq(await page.evaluate(() => [[...list.children].map(l => l.textContent), send.disabled, f.getAttribute('aria-busy'), location.pathname.indexOf('/t/') === 0]), [['first', 'title ok'], false, null, true]);
});

test('FORMS get / put / delete, JSON answers go to a registered handler (~>$handler), error answers set distinct states and keep the target', async t => {
  t.fragment('/search', (req, url) => `<i id="res">${url.searchParams.get('q')}|${url.searchParams.get('page')}</i>`, FRAG);
  t.fragment('/api/item/7', (req) => JSON.stringify({ method: req.method, ok: true }), { type: 'application/json' });
  t.fragment('/api/fail', JSON.stringify({ errors: ['Name is taken'] }), { type: 'application/json', status: 422 });
  t.fragment('/broken', 'boom', { status: 500 });
  const page = await t.page(`<form id="s" data-xon="@submit#get:/search?page=2~>#out"><input name="q" value="xon"><button id="go">go</button></form><div id="out">old</div>
    <button id="put" data-xon="@click#put:/api/item/7~>$api.done">put</button><button id="del" data-xon="@click#delete:/api/item/7~>$api.done">del</button>
    <form id="bad" data-xon="@submit#post:/api/fail~>$api.done"><input name="n" value="1"><button id="badgo">x</button></form>
    <button id="b500" data-xon="@click#get:/broken~>#keep">500</button><button id="b404" data-xon="@click#get:/nowhere~>#keep">404</button><div id="keep">precious content</div>`, {
    script: `window.calls = []; window.api = { done: function (data, el, info) { calls.push([data && (data.method || data.errors), el.id, info.status, info.ok]); } }; xon.allow('api'); xon.http.allowWrites('/api/');`
  });
  await page.click('#go'); await page.waitForSelector('#res');
  eq(await page.textContent('#res'), 'xon|2');
  await page.click('#put'); await page.click('#del'); await page.click('#badgo'); await page.click('#b500'); await page.click('#b404');
  await page.waitForTimeout(300);
  const r = await page.evaluate(() => ({ calls: window.calls, keep: keep.textContent, state: keep.getAttribute('data-xon-state'), status: keep.getAttribute('data-xon-status'), cls: keep.className, bad: bad.getAttribute('data-xon-status'), errs: window.__errors.filter(e => e.phase === 'request').length }));
  eq(r.calls, [['PUT', 'put', 200, true], ['DELETE', 'del', 200, true], [['Name is taken'], 'bad', 422, false]]);
  eq([r.keep, r.state, r.status, r.bad], ['precious content', 'error', '404', '422'], 'C-V3-06: the target keeps its content; the state says which error');
  assert(/xon-error-404/.test(r.cls) && !/xon-error-500/.test(r.cls), r.cls); eq(r.errs, 3);
});

test('C-V3-06 offline is its own state; an error template is opt-in (xon.include.errorContent)', async t => {
  const page = await t.page(`<div id="xa" data-xon="#frag/gone">old a</div><button id="xb" data-xon="@click#frag/gone2~>#xc">b</button><div id="xc">old c</div>`);
  await page.waitForTimeout(200);
  eq(await page.evaluate(() => [xa.textContent, xa.getAttribute('data-xon-status')]), ['old a', '404']);
  await page.evaluate(() => { xon.include.errorContent = function (info) { return 'Could not load (' + info.status + ')'; }; });
  await page.route('**/frag/gone2.html', r => r.abort());
  await page.click('#xb'); await page.waitForTimeout(200);
  eq(await page.evaluate(() => [xc.textContent, xc.getAttribute('data-xon-status'), xc.classList.contains('xon-offline')]), ['Could not load (0)', '0', true]);
});

test('FORMS boosted forms: GET puts the fields into the URL, POST sends the body and follows the redirect; an unmarked answer is not swapped', async t => {
  t.fragment('/list', (req, url) => `<p id="q">q=${url.searchParams.get('q')}</p>`, FRAG);
  t.fragment('/create', (req, url, hit) => `<p id="made">${/(^|&)title=New(&|$)/.test(hit.body) ? 'created New' : 'nothing'}</p>`, FRAG);
  t.fragment('/plain', `<p id="plain">plain</p>`);
  const page = await t.page(`<div data-xon-boost="#main"><form id="g" action="/list"><input name="q" value="abc"><button id="gs">search</button></form>
    <form id="p" action="/create" method="post"><input name="title" value="New"><button id="ps">create</button></form>
    <form id="u" action="/plain" method="post"><button id="us">plain</button></form></div><main id="main">start</main>`, { script: `xon.http.allowWrites('/create', '/plain');` });
  await page.evaluate(() => { window.stay = 1; });
  await page.click('#gs'); await page.waitForSelector('#q');
  eq(await page.evaluate(() => [q.textContent, location.pathname + location.search, window.stay]), ['q=abc', '/list?q=abc', 1]);
  await page.click('#ps'); await page.waitForSelector('#made');
  eq(await page.evaluate(() => [made.textContent, window.stay, document.getElementById('ps').disabled]), ['created New', 1, false]);
  eq(t.hitsFor(/^\/create/)[0].headers['x-xon-fragment'], '1');
  await page.click('#us'); await page.waitForTimeout(250);
  eq(await page.evaluate(() => [!!document.getElementById('plain'), window.stay, window.__errors.some(e => e.phase === 'request')]), [false, 1, true]);
});

test('BINDINGS a computed registered as "store.key" is readable from every binding; conditions: == != > && || ! - parsed, never evaluated', async t => {
  const page = await t.page(`<b id="total" data-xon=":text(cart.total)"></b><i id="ia" data-xon=":show(ui.tab == 'orders')">orders</i><i id="ib" data-xon=":show(ui.tab != 'orders' && !ui.locked)">other</i>
    <i id="ic" data-xon=":class(many, cart.total >= 10 || ui.force)">c</i><i id="id" data-xon=":attr(title, ui.tab == 'x')">d</i><i id="ie" data-xon=":text(alert(1))">keep</i><i id="if" data-xon=":show(ui.tab == 'orders' ; alert(1))">f</i>`, {
    script: `var cart = xon.store('cart', { items: [{ p: 4 }, { p: 5 }] }); xon.store('ui', { tab: 'orders', locked: false, force: false });
      xon.reactivity.computed('cart.total', function () { return cart.items.reduce(function (s, i) { return s + i.p; }, 0); });`
  });
  const read = () => page.evaluate(() => ({ total: total.textContent, a: ia.style.display, b: ib.style.display, c: ic.className, e: ie.textContent }));
  eq(await read(), { total: '9', a: '', b: 'none', c: '', e: 'keep' });
  await page.evaluate(() => { xon.store('cart').items.push({ p: 3 }); xon.store('ui').tab = 'home'; xon.flush(); });
  eq(await read(), { total: '12', a: 'none', b: '', c: 'many', e: 'keep' });
  eq(await page.evaluate(() => window.__errors.filter(e => e.phase === 'parse').length), 2, 'not a path / not a condition = a parse error, not text');
});

test('C-V3-04 keyed rows are patched in place: typing in a row-bound input keeps focus; swapping two rows moves two nodes', async t => {
  const page = await t.page(`<ul id="list" data-xon-key="id" data-xon=":each(todo.items)"><li data-id="{$id}"><input class="tx" value="{$text}" data-xon="@input$todo.items[{$index}].text=$value"> <span class="n">{$index}:{$text}</span></li></ul>`, {
    script: `xon.store('todo', { items: [1, 2, 3, 4, 5, 6].map(function (i) { return { id: i, text: 't' + i }; }) });`
  });
  await page.evaluate(() => { window.nodes = [...list.children]; });
  await page.click('li[data-id="2"] .tx'); await page.keyboard.press('End'); await page.keyboard.type('ZZZ', { delay: 20 });
  await page.evaluate(() => xon.flush());
  eq(await page.evaluate(() => ({ store: xon.store('todo').items[1].text, focus: document.activeElement === document.querySelector('li[data-id="2"] .tx'), value: document.querySelector('li[data-id="2"] .tx').value, span: document.querySelector('li[data-id="2"] .n').textContent, same: [...list.children].every((n, i) => n === window.nodes[i]) })),
    { store: 't2ZZZ', focus: true, value: 't2ZZZ', span: '1:t2ZZZ', same: true });
  const moved = await page.evaluate(() => new Promise(resolve => {
    let moves = 0; const mo = new MutationObserver(rs => rs.forEach(r => { if (r.target === list) moves += r.addedNodes.length; }));
    mo.observe(list, { childList: true });
    const items = xon.store('todo').items, a = xon.reactivity.toRaw(items[0]), b = xon.reactivity.toRaw(items[4]);
    xon.reactivity.batch(() => { items[0] = b; items[4] = a; });
    setTimeout(() => { mo.disconnect(); resolve({ moves, order: [...list.children].map(l => l.getAttribute('data-id')), first: list.children[0] === window.nodes[4], index: list.children[0].querySelector('.n').textContent }); }, 30);
  }));
  eq(moved, { moves: 2, order: ['5', '2', '3', '4', '1', '6'], first: true, index: '0:t5' });
  await page.evaluate(() => { xon.store('todo').items.unshift({ id: 9, text: 'new' }); xon.flush(); });
  eq(await page.evaluate(() => [list.children.length, document.querySelector('li[data-id="2"] .tx').value, document.querySelector('li[data-id="2"] .n').textContent]), [7, 't2ZZZ', '2:t2ZZZ']);
});

test('C-V3-10 %name~>target uses the element\'s own row markup; no markup anywhere is an error', async t => {
  const page = await t.page(`<script type="application/json" id="userList">{"items": [{"name": "Ann"}, {"name": "Bob"}]}</script>
    <div data-xon="%userList~>#aside"><li>{$name}</li></div><ul id="aside"></ul><div data-xon="%userList~>#empty"></div><ul id="empty"></ul>`);
  eq(await page.evaluate(() => [[...aside.children].map(l => l.textContent), empty.children.length]), [['Ann', 'Bob'], 0]);
  assert((await page.evaluate(() => window.__errors.map(e => e.message))).some(m => m.indexOf(B_NOROW) > -1));
});
const B_NOROW = B.code('no row markup for the template');

test('C-V3-11 a shared in-flight request is swapped once; C-V3-13 a target without data-xon that leaves the page gets nothing; loader failures reach xon.onError', async t => {
  t.fragment('/slow3.html', `<p class="part">part</p>`, { delay: 200, headers: { 'X-Xon-Fragment': '1' } }); // #slow3 is a component: marked (S2-06)
  const page = await t.page(`<button id="b" data-xon="@click#slow3~>#out|append">go</button><div id="out"></div><div id="wrap"><div id="gone"></div></div><button id="g" data-xon="@click#slow3~>#gone">gone</button>`, {
    script: `window.swaps = 0; document.addEventListener('xon:after-swap', function () { window.swaps++; }); window.seen = []; xon.onError(function (e) { seen.push(e.phase + ' ' + (e.url || '')); });`
  });
  await page.click('#b'); await page.click('#b'); await page.click('#b');
  await page.waitForSelector('.part'); await page.waitForTimeout(150);
  eq([t.hitsFor(/slow3/).length, await page.evaluate(() => window.swaps), await page.evaluate(() => document.querySelectorAll('.part').length)], [1, 1, 1]);
  await page.evaluate(() => { window.goneEl = document.getElementById('gone'); document.getElementById('g').click(); document.getElementById('wrap').remove(); });
  await page.waitForTimeout(400);
  eq(await page.evaluate(() => [window.goneEl.innerHTML, window.swaps]), ['', 1], 'the detached target was not written to');
  await page.evaluate(() => { xon.requireScript('/f/missing-lib.js').catch(function () { }); xon.loadStyle('/f/missing.css'); });
  await page.waitForTimeout(300);
  const seen = await page.evaluate(() => window.seen);
  assert(seen.some(s => /^request .*missing-lib\.js/.test(s)) && seen.some(s => /^request .*missing\.css/.test(s)), seen.join(' | '));
});

test('C-V3-08 Forward restores the scroll position too', async t => {
  const body = n => `<h1 id="h${n}">Page ${n}</h1><div style="height:3000px">tall</div>`;
  const page = await t.page(`<nav data-xon-boost="#main" style="position:fixed;top:0"><a id="l1" href="/f/s1">1</a><a id="l2" href="/f/s2">2</a></nav><main id="main">${body(0)}</main>`);
  t.fragment('/f/s1', body(1), FRAG); t.fragment('/f/s2', body(2), FRAG);
  const click = id => page.evaluate(i => document.getElementById(i).click(), id);
  await click('l1'); await page.waitForSelector('#h1'); await page.evaluate(() => window.scrollTo(0, 700));
  await click('l2'); await page.waitForSelector('#h2'); await page.evaluate(() => window.scrollTo(0, 300));
  await page.goBack(); await page.waitForSelector('#h1'); await t.until(page, () => window.pageYOffset === 700, null, 2000);
  await page.goForward(); await page.waitForSelector('#h2'); await t.until(page, () => window.pageYOffset === 300, null, 2000);
});

test('C-V3-14 checkboxes on one array, $value of a multi-select, nested lists, @load and @visible; @every needs a time', async t => {
  const page = await t.page(`<input type="checkbox" id="ca" value="a" data-xon=":model(f.tags)"><input type="checkbox" id="cb" value="b" data-xon=":model(f.tags)"><input type="checkbox" id="cc" value="c" data-xon=":model(f.tags)">
    <select id="ms" multiple data-xon="@change$got($value)"><option>x</option><option>y</option><option>z</option></select>
    <ul id="groups" data-xon-key="id" data-xon=":each(f.groups)"><li><b>{$name}</b><ol data-xon=":each(f.groups.{$index}.kids)"><li>{{$value}}</li></ol></li></ul>
    <i id="ld" data-xon="@load$mark('load')"></i><div style="height:3000px"></div><i id="vis" data-xon="@visible.once$mark('visible')">v</i><i id="ev" data-xon="@every(soon)$mark('every')"></i>`, {
    script: `window.log = []; xon.register('mark', function (w) { log.push(w); }, { auto: true }); xon.register('got', function (v) { window.multi = v; });
      xon.store('f', { tags: ['a', 'c'], groups: [{ id: 1, name: 'G1', kids: ['k1', 'k2'] }, { id: 2, name: 'G2', kids: ['k3'] }] });`
  });
  eq(await page.evaluate(() => [ca.checked, cb.checked, cc.checked]), [true, false, true]);
  await page.check('#cb'); await page.uncheck('#ca');
  eq(await page.evaluate(() => xon.reactivity.toRaw(xon.store('f')).tags), ['c', 'b']);
  await page.selectOption('#ms', ['x', 'z']);
  eq(await page.evaluate(() => window.multi), ['x', 'z']);
  eq(await page.evaluate(() => [...document.querySelectorAll('#groups > li')].map(li => li.querySelector('b').textContent + ':' + [...li.querySelectorAll('ol li')].map(k => k.textContent).join(','))), ['G1:k1,k2', 'G2:k3']);
  eq(await page.evaluate(() => window.log), ['load']);
  await page.evaluate(() => document.getElementById('vis').scrollIntoView()); await t.until(page, () => window.log.length === 2);
  eq(await page.evaluate(() => [window.log, window.__errors.some(e => /every/.test(e.message + e.token))]), [['load', 'visible'], true]);
});

test('events are delegated: 1000 bound buttons add one document listener, and inserted content costs no per-element listener', async t => {
  const page = await t.page(`<div id="root"></div>`, { script: `window.n = 0; xon.register('hit', function () { window.n++; });` });
  const r = await page.evaluate(() => new Promise(resolve => {
    const before = xon.binder.stats.listeners, t0 = performance.now();
    let html = ''; for (let i = 0; i < 1000; i++) html += '<button class="x" data-xon="@click$hit()">b' + i + '</button>';
    document.getElementById('root').innerHTML = html;
    setTimeout(() => { document.querySelectorAll('.x')[500].click(); document.querySelectorAll('.x')[999].click(); resolve({ added: xon.binder.stats.listeners - before, n: window.n, live: xon.binder.live() }); }, 60);
  }));
  eq(r, { added: 0, n: 2, live: 0 }); // the document already listens for clicks: nothing is added per element
});

test('V3B-01 markup cannot write by itself: non-GET tokens need a real click / submit AND an address the page allowed; GET stays automatic and carries no CSRF token', async t => {
  t.fragment('/w/item', (req) => `<b class="done">${req.method}</b>`, FRAG); t.fragment('/other/item', 'x', FRAG); t.fragment('/r/read', `<i id="read">read</i>`, FRAG);
  const page = await t.page(`<div id="out"></div><div id="r" data-xon="@load#get:/r/read~>#r"></div>
    <i data-xon="@load#post:/w/item?a=load~>#out"></i><i data-xon="@init#delete:/w/item?a=init"></i><i data-xon="@visible#put:/w/item?a=visible"></i><i data-xon="#post:/w/item?a=immediate~>#out"></i>
    <button id="real" data-xon="@click#post:/w/item?a=real~>#out">real</button><button id="syn" data-xon="@click#post:/w/item?a=synthetic~>#out">synthetic</button>
    <div id="div" data-xon="@click#post:/w/item?a=div">not a button</div><button id="far" data-xon="@click#post:/other/item?a=notallowed">elsewhere</button>
    <button id="hover" data-xon="@mouseover#post:/w/item?a=hover">hover</button>
    <form id="f" data-xon="@submit#post:/w/item?a=form~>#out"><input name="n" value="1"><button id="fs">send</button></form>
    <button id="re" data-xon="@click&submit~>#f">re-dispatch submit</button><button id="re2" data-xon="@click&click~>#real">re-dispatch click</button><i data-xon="@load&click~>#real"></i><i data-xon="@load&submit~>#f"></i>
    <div data-xon-boost="#out"><form id="bf" action="/other/boosted" method="post"><input name="n" value="1"><button id="bs">boost</button></form></div>`, {
    script: `xon.security.setCsrfToken('k'.repeat(64)); xon.http.allowWrites('/w/');`
  });
  await page.waitForSelector('#read');
  await page.evaluate(() => { document.getElementById('vis0') || window.scrollTo(0, 99999); document.getElementById('syn').click(); document.getElementById('syn').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    document.getElementById('f').requestSubmit && 0; document.getElementById('f').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
  await page.click('#div'); await page.click('#far'); await page.hover('#hover'); await page.click('#re'); await page.click('#re2');
  await page.waitForTimeout(300);
  const mine = () => t.hits.filter(h => h.method !== 'GET' && /^\/(w|other)\//.test(h.path));
  eq(mine().map(h => h.path), [], 'nothing was written without a person and an allowed address');
  const refused = await page.evaluate(() => window.__errors.filter(e => e.phase === 'security').map(e => e.message));
  assert(refused.filter(m => B_GESTURE.test(m)).length >= 9, 'gesture refusals: ' + refused.join(' | '));
  assert(refused.some(m => B_ADDRESS.test(m)), 'address refusal: ' + refused.join(' | '));
  const read = t.hitsFor(/^\/r\/read/)[0];
  eq([read.method, read.headers['x-csrf-token'] === undefined], ['GET', true], 'GET is automatic and never carries the CSRF token');
  await page.click('#real'); await page.waitForSelector('.done');
  await page.click('#fs'); await t.until(page, () => document.querySelectorAll('.done').length >= 1 && window.__n !== 0);
  await page.waitForTimeout(200);
  const writes = mine();
  eq(writes.map(h => h.path.replace(/^.*a=/, '')), ['real', 'form']); eq(writes.map(h => h.headers['x-csrf-token']), ['k'.repeat(64), 'k'.repeat(64)]);
  // a boosted write to an address the page did not allow is left to the browser: a plain form post, no token header
  await Promise.all([page.waitForURL('**/other/boosted'), page.click('#bs')]);
  const native = t.hitsFor(/^\/other\/boosted/)[0];
  eq([native.method, native.headers['x-csrf-token'] === undefined, native.headers['x-xon-fragment'] === undefined], ['POST', true, true]);
});
const B_GESTURE = B.codes('a write needs a real click'), B_ADDRESS = B.codes('is not an address the page allowed');

test('V3B-02 handlers run by themselves (@load @init @visible, a token without an event, a re-dispatch of those, ~>$handler of an automatic read) only when registered { auto: true }', async t => {
  t.fragment('/r/data', JSON.stringify({ n: 1 }), { type: 'application/json' });
  const page = await t.page(`<i data-xon="@load$del('load')"></i><i data-xon="@init$del('init')"></i><i data-xon="@visible$del('visible')"></i><i data-xon="$del('now')"></i>
    <i data-xon="@load$list('load')"></i><i data-xon="$app.loadList('now')"></i><i data-xon="$app.removeAll('now')"></i><i data-xon="@load$xon.dom.addClass('on', '#cls')"></i><b id="cls"></b>
    <button id="btn" data-xon="@click$del('click')">delete</button><i data-xon="@load&click~>#btn"></i><button id="re" data-xon="@click&click~>#btn">re</button>
    <i data-xon="@load#get:/r/data~>$del"></i><i data-xon="@load#get:/r/data?b~>$list"></i><i data-xon="@load$counter.n=5"></i><b id="n" data-xon=":text(counter.n)"></b>`, {
    script: `window.log = []; xon.store('counter', { n: 0 }); xon.register('del', function (w) { log.push('DEL ' + (w && w.n ? 'answer' : w)); }); xon.register('list', function (w) { log.push('list ' + (w && w.n ? 'answer' : w)); }, { auto: true });
      window.app = { loadList: function (w) { log.push('app.loadList'); }, removeAll: function () { log.push('REMOVE'); } }; xon.allow('app', { only: ['loadList', 'removeAll'], auto: ['loadList'] });`
  });
  await t.until(page, () => window.log.indexOf('list answer') > -1);
  eq(await page.evaluate(() => [window.log.slice().sort(), document.getElementById('cls').className, document.getElementById('n').textContent]), [['app.loadList', 'list answer', 'list load'], 'on', '5']);
  const n = await page.evaluate(() => window.__errors.filter(e => e.phase === 'security').map(e => e.message));
  assert(n.filter(m => B_AUTO.test(m)).length >= 7, n.join(' | '));
  await page.click('#btn'); await page.click('#re');
  eq(await page.evaluate(() => window.log.filter(l => /^DEL/.test(l))), ['DEL click', 'DEL click'], 'a person\'s click (also re-dispatched from a click) runs the handler');
});
const B_AUTO = B.codes('may not run by itself');

test('[full] V3B-02 classic &onload and data-require + data-load run only { auto } handlers', async t => {
  t.fragment('/js/lib.js', `window.libLoaded = 1;`, { type: 'application/javascript' });
  const page = await t.page(`<i id="a" data-xon="&onload" data-command="app.actions.deleteUser" data-delete="true" data-id="1"></i><i id="b" data-xon="&onload" data-command="app.actions.loadList"></i>
    <i id="c" data-require="/js/lib.js" data-load="app.actions.install"></i><i id="d" data-require="/js/lib.js" data-load="app.init"></i><button id="e" data-xon="&onclick" data-command="app.actions.deleteUser">x</button>`, {
    attrs: 'data-autoinit="false" data-trust="js/"',
    script: `window.log = []; window.app = { init: function (el) { log.push('init'); }, actions: { deleteUser: function (el) { log.push('DELETE ' + el.id); }, loadList: function () { log.push('loadList'); }, install: function () { log.push('INSTALL'); } } };
      xon.allow('app', { only: ['init', 'actions.deleteUser', 'actions.loadList', 'actions.install'], auto: ['init', 'actions.loadList'] }); xon.init(); xon.render();`
  });
  await t.until(page, () => window.log.indexOf('init') > -1);
  await page.click('#e');
  eq(await page.evaluate(() => Array.from(new Set(window.log)).sort()), ['DELETE e', 'init', 'loadList']);
  eq(await page.evaluate(() => window.__errors.filter(e => e.phase === 'security').length >= 2), true);
  eq(await page.evaluate(() => window.log.filter(l => /DELETE a|INSTALL/.test(l)).length), 0);
});

test('V3B-03 the answer of a request token is parsed and bound only when the server marked it (or the location is trusted); otherwise it is text', async t => {
  t.fragment('/q/marked', `<b id="m" data-xon="@click$hit()">marked</b>`, FRAG); t.fragment('/q/plain', `<b id="u" data-xon="@click$hit()">reflected</b>`);
  t.fragment('/own/plain', `<b id="o" data-xon="@click$hit()">own</b>`); t.fragment('/q/text', `a < b`, { type: 'text/plain' });
  const page = await t.page(`<button id="b1" data-xon="@click#get:/q/marked~>#o1">1</button><button id="b2" data-xon="@click#get:/q/plain~>#o2">2</button><button id="b3" data-xon="@click#get:/own/plain~>#o3">3</button><button id="b4" data-xon="@click#get:/q/text~>#o4">4</button>
    <div id="o1"></div><div id="o2"></div><div id="o3"></div><div id="o4"></div>`, { attrs: 'data-trust="own/"', script: `window.hits = 0; xon.register('hit', function () { window.hits++; });` });
  for (const id of ['b1', 'b2', 'b3', 'b4']) await page.click('#' + id);
  await t.until(page, () => document.getElementById('o4').textContent.length > 0 && document.getElementById('o') && document.getElementById('m'));
  eq(await page.evaluate(() => [!!document.getElementById('m'), !!document.getElementById('u'), document.getElementById('o2').textContent, !!document.getElementById('o'), document.getElementById('o4').textContent]),
    [true, false, '<b id="u" data-xon="@click$hit()">reflected</b>', true, 'a < b']);
  await page.click('#m'); await page.click('#o'); await page.click('#o2');
  eq(await page.evaluate(() => [window.hits, window.__errors.filter(e => e.phase === 'security').length]), [2, 2]);
  eq(t.hitsFor(/^\/q\/marked/)[0].headers['x-xon-fragment'], '1', 'the request says it wants a fragment');
});

test('V3B-04 a script\'s form.requestSubmit() (a trusted submit event, but no user activation) can not make markup write; a real click can', async t => {
  t.fragment('/f/rs-w', '<b id="ok">saved</b>', { headers: { 'X-Xon-Fragment': '1' } });
  const page = await t.page(`<form id="f" data-xon="@submit#post:/f/rs-w~>#o"><input name="a" value="1"><button id="b">save</button></form><p id="o"></p>
    <form id="g" action="/f/rs-w" method="post" data-show-result-in="o2"><button id="b2">save</button></form><p id="o2"></p>`, {
    script: "xon.http.allowWrites('/f/rs-w'); document.getElementById('g').addEventListener('submit', function (e) { e.preventDefault(); }); " +
      // after the transient activation that Playwright's own calls grant has expired (5 s)
      "setTimeout(function () { window.active = navigator.userActivation ? navigator.userActivation.isActive : null; document.getElementById('f').requestSubmit(); document.getElementById('g').requestSubmit(); window.tried = 1; }, 5600);"
  });
  await page.waitForTimeout(5700);
  await t.until(page, () => window.tried === 1);
  eq(await page.evaluate(() => window.active), false, 'the script had no user activation');
  await page.waitForTimeout(300);
  eq(t.hitsFor(/\/f\/rs-w/).length, 0, 'nothing was sent without a person');
  await page.click('#b');
  await t.until(page, () => !!document.querySelector('#o #ok'));
  eq(t.hitsFor(/\/f\/rs-w/).length, 1);
});

B.start().then(() => run({ label: 'browser/v3 fixes (' + B.BUILD + ')', context: B.context, after: B.stop }));
