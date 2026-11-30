// XON 2.0.0 hardening: the cases of the security audit (S2-xx) and of the correctness audit (COR-xx), each
// reproduced as the auditor did it - in Chrome, under CSP script-src 'self', on every build.
const { test, run, assert, eq } = require('../lib/harness');
const B = require('../lib/browser');
const FR = { headers: { 'X-Xon-Fragment': '1' } };

test('S2-01 a write is sent only for a click ON its element: .document / .window / .outside writes are refused when parsed', async t => {
  t.fragment('/api/x', 'ok', FR);
  const p = await t.page('<p id="u">user text</p><a hidden data-xon="@click.document#post:/api/x">x</a><a hidden data-xon="@click.window#delete:/api/x?w">y</a><a href="#" data-xon="@click.outside#post:/api/x?o">o</a>', { script: "xon.http.allowWrites('/api/')" });
  await p.click('#u'); await p.waitForTimeout(300);
  eq(t.hitsFor(/\/api\/x/).length, 0, 'no write');
  const errs = await p.evaluate(() => window.__errors.filter(e => e.phase === 'parse').map(e => e.message));
  assert(errs.length === 3 && errs.every(m => m.indexOf(B.code('can not listen on')) > -1), errs.join(' | '));
});

test('S2-01 a <label for> click on a hidden button, and a click elsewhere, do not write; the person\'s own click does', async t => {
  t.fragment('/api/x', 'ok', FR);
  const p = await t.page('<label for="inj5" style="display:block;width:600px;height:200px">ordinary page text <span id="u5">here</span></label><button id="inj5" hidden data-xon="@click#post:/api/x?t5">x</button><button id="own" data-xon="@click#post:/api/x?own~>#out">own</button><div id="out"></div>', { script: "xon.http.allowWrites('/api/')" });
  await p.click('#u5'); await p.waitForTimeout(300);
  eq(t.hitsFor(/t5/).length, 0, 'label activation refused');
  await p.click('#own'); await t.until(p, () => document.getElementById('out').textContent === 'ok');
  await p.focus('#own'); await p.keyboard.press('Enter'); await p.waitForTimeout(300);
  eq(t.hitsFor(/own/).length, 2, 'a click and the keyboard on the button itself write');
});

test('S2-02 a {blank} inside data-xon / data-on-* can not add tokens or pick the function', async t => {
  t.fragment('/api/x', 'ok', FR);
  const p = await t.page(`<ul id="l" data-each="rows.items"><li><button type="button" class="b" data-xon="@click$pick('{$name}')">{$name}</button><button type="button" class="c" data-on-click="{$h}">c</button></li></ul>`, {
    script: `window.calls = []; xon.data('rows', { items: [{ name: "a') @click$other('MARK1", h: 'other' }, { name: "b') @click#post:/api/x?inj=1 @click$pick('z", h: 'pick' }, { name: 'ok-1.2', h: 'other' }] });
      function pick(v) { calls.push('pick:' + v); } function other(v) { calls.push('OTHER:' + v); } xon.use(pick, other); xon.http.allowWrites('/api/');`
  });
  for (const b of await p.$$('#l button.b')) { await b.click(); await p.waitForTimeout(80); }
  for (const b of await p.$$('#l button.c')) { await b.click(); await p.waitForTimeout(80); }
  const r = await p.evaluate(() => ({ calls: window.calls, attrs: [...document.querySelectorAll('#l .b')].map(b => b.getAttribute('data-xon')), on: [...document.querySelectorAll('#l .c')].map(b => b.getAttribute('data-on-click')), sec: window.__errors.filter(e => e.phase === 'security').length }));
  eq(r.attrs, ["@click$pick('')", "@click$pick('')", "@click$pick('ok-1.2')"]);
  eq(r.on, ['', '', '']);
  eq(r.calls, ['pick:', 'pick:', 'pick:ok-1.2'], 'only the author\'s own call');
  eq(t.hitsFor(/inj=1/).length, 0);
  assert(r.sec >= 5, 'each refusal is reported: ' + r.sec);
});

test('S2-04 window.xonConfig made by markup (DOM clobbering) is ignored; config options are type-checked', async t => {
  t.fragment('/uploads/xon.live.js', 'window.MARKER = 1;', { type: 'application/javascript' });
  t.fragment('/uploads/xon.live.min.js', 'window.MARKER = 1;', { type: 'application/javascript' });
  const p = await t.page('<a id="xonConfig"></a><a id="xonConfig" name="parts" href="/uploads/">profile</a><a id="xonConfig" name="debug" href="/x">d</a><div data-live="/events/none"></div>');
  await p.waitForTimeout(600);
  const r = await p.evaluate(() => ({ base: xon.partsBase || null, marker: window.MARKER || 0, debug: xon.debug.enabled }));
  eq(r, { base: null, marker: 0, debug: false });
  eq(t.hitsFor(/uploads/).length, 0);
  const typed = await p.evaluate(() => {
    xon.config({ debug: 'yes', path: 5, parts: 'https://evil.example/p/', allowOrigins: [document.body] });
    xon.config(document.body);
    return { debug: xon.debug.enabled, path: xon.path, base: xon.partsBase || null, origins: xon.config.allowOrigins.length, errs: window.__errors.filter(e => e.phase === 'security').length };
  });
  eq(typed, { debug: false, path: '', base: null, origins: 0, errs: 5 });
});

test('S2-15 the core reads no window.xonryCsrf: the token the script set is sent', async t => {
  t.fragment('/api/w', 'ok', FR);
  const p = await t.page('<a id="xonryCsrf" href="https://attacker.example/">x</a><button id="b" data-xon="@click#post:/api/w">w</button>', { script: "xon.security.setCsrfToken('REALTOKEN'); xon.http.allowWrites('/api/');" });
  await p.click('#b'); await p.waitForTimeout(300);
  eq(t.hitsFor(/\/api\/w/).map(h => h.headers['x-csrf-token']), ['REALTOKEN']);
});

test('S2-05 the router never trusts a marker in the body: an uploaded page that says data-xon-layout is loaded the normal way', async t => {
  t.fragment('/uploads/page.html', '<!doctype html><html data-xon-layout="app"><body><main id="main"><button data-xon="@load$autoFn()">x</button><b id="mark2">MARK2</b></main></body></html>');
  const p = await t.page('<div data-instant="main"><main id="main"><a id="go" href="/uploads/page.html">link</a></main></div>', { htmlAttrs: 'data-xon-layout="app"', script: "window.autoCalls = 0; xon.use.auto('autoFn', function () { window.autoCalls++; }); window.kept = 1;" });
  await p.click('#go'); await p.waitForURL('**/uploads/page.html'); await p.waitForTimeout(300);
  eq(await p.evaluate(() => [window.kept || 0, window.autoCalls || 0]), [0, 0], 'a normal page load (the script of the page did not survive): nothing was swapped in or bound');
});

test('COR-05 static site: <meta name="xon-layout"> + xon.include.trust(\'/\', { scripts: false }) swaps full pages, <title> becomes the title, one request per click', async t => {
  const page = (n) => `<!doctype html><html><head><meta name="xon-layout" content="site"><title>Page ${n}</title></head><body><nav data-instant="main"><a id="a1" href="/s/one">one</a><a id="a2" href="/s/two">two</a></nav><main id="main"><h1 id="h${n}">Page ${n}</h1><button data-xon="@load$autoFn()">x</button></main></body></html>`;
  t.fragment('/s/two', page(2));
  t.fragment('/f/frag-title', '<title>From the fragment</title><p id="ft">body</p>', FR);
  const p = await t.page('<nav data-instant="main"><a id="a2" href="/s/two">two</a><a id="a3" href="/f/frag-title">three</a><a id="a4" href="/f/frag-title?logout=1">out</a><span data-no-prefetch><a id="a5" href="/s/two?x">np</a></span></nav><main id="main"><h1>Start</h1></main>', {
    head: '<meta name="xon-layout" content="site">', script: "xon.include.trust('/s/', { scripts: false }); window.kept = 1; window.autoCalls = 0; xon.use.auto('autoFn', function () { window.autoCalls++; });"
  });
  await p.hover('#a2'); await p.waitForTimeout(150); await p.click('#a2'); await p.waitForSelector('#h2');
  eq(await p.evaluate(() => [window.kept, document.title, location.pathname, window.autoCalls]), [1, 'Page 2', '/s/two', 1]);
  eq(t.hitsFor(/^\/s\/two$/).length, 1, 'the hover request is the click\'s request');
  await p.click('#a3'); await p.waitForSelector('#ft');
  eq(await p.evaluate(() => [document.title, document.querySelector('main title') === null, document.getElementById('main').textContent]), ['From the fragment', true, 'body']);
  await p.hover('#a4'); await p.hover('#a5'); await p.waitForTimeout(200);
  eq([t.hitsFor(/logout/).length, t.hitsFor(/two\?x/).length], [0, 0], 'no early request for logout-like links or data-no-prefetch');
});

test('COR-05 / COR-19 a page that answers with a normal page costs one request: a fast click does not add the hover request, later clicks are plain links', async t => {
  t.fragment('/plain/about', '<!doctype html><html><head><title>About</title></head><body><main id="main">about</main><a id="back" href="javascript:history.back()">b</a></body></html>');
  const p = await t.page('<nav data-instant="main"><a id="ab" href="/plain/about">about</a></nav><main id="main">home</main>');
  await p.hover('#ab'); await p.click('#ab'); await p.waitForURL('**/plain/about'); await p.waitForTimeout(200);
  const first = t.hitsFor(/plain\/about/).length;
  assert(first <= 2, 'first click: the fetch + the page load (got ' + first + ')');
  await p.goBack(); await p.waitForSelector('#ab'); await p.waitForTimeout(200);
  const before = t.hitsFor(/plain\/about/).length;
  await p.hover('#ab'); await p.waitForTimeout(150); await p.click('#ab'); await p.waitForURL('**/plain/about'); await p.waitForTimeout(200);
  eq(t.hitsFor(/plain\/about/).length - before, 1, 'second click: one request (a plain link)');
});

test('S2-06 a #component sent as text/plain, or as unmarked HTML, is not live; a marked one or a trusted folder is', async t => {
  t.fragment('/uploads/card.html', '<b id="m3" data-xon="@load$autoFn()">MARK3</b>', { type: 'text/plain' });
  t.fragment('/uploads/card2.html', '<b id="m4" data-xon="@load$autoFn()">MARK4</b>');
  t.fragment('/parts2/ok.html', '<b id="m5" data-xon="@load$autoFn()">OK5</b>', FR);
  t.fragment('/mine/ok.html', '<b id="m6" data-xon="@load$autoFn()">OK6</b><script src="/f/never.js"></script>');
  const p = await t.page('<div id="b1" data-xon="@load#uploads/card"></div><div id="b2" data-xon="@load#uploads/card2"></div><div id="b3" data-xon="#parts2/ok"></div><div id="b4" data-xon="#mine/ok"></div>', { script: "window.autoCalls = 0; xon.use.auto('autoFn', function () { window.autoCalls++; }); xon.include.trust('mine/', { scripts: false });" });
  await p.waitForSelector('#m5'); await p.waitForSelector('#m6'); await p.waitForTimeout(200);
  const r = await p.evaluate(() => ({ b1: b1.innerHTML, b2: b2.innerHTML, auto: window.autoCalls, refused: window.__errors.filter(e => e.message.indexOf('XON249') > -1).length }));
  eq([r.b1, r.b2, r.auto, r.refused], ['', '', 2, 2]);
  eq(t.hitsFor(/never\.js/).length, 0, 'markup-only trust runs no script');
});

test('S2-07 data can not declare its own raw keys; {!name} in the markup still asks for (sanitized) HTML', async t => {
  t.fragment('/api/x', 'ok', FR);
  const island = JSON.stringify({ items: [{ n: '<a id="inj1" data-xon="@click#post:/api/x?t1">MARK</a>', h: '<em id="em">fine</em>' }], raw: ['n'] });
  const p = await t.page(`<script type="application/json" id="users">${island}</script><ul data-xon="%users"><li><span class="n">{n}</span><span class="h">{!h}</span></li></ul>`, { script: "xon.http.allowWrites('/api/')" });
  await t.until(p, () => !!document.querySelector('ul .n'));
  eq(await p.evaluate(() => [!!document.getElementById('inj1'), document.querySelector('ul .n').textContent.indexOf('<a') > -1, !!document.getElementById('em')]), [false, true, true]);
});

test('S2-08 a live fragment is bound only where a person acts: no auto call, no request - unless data-live-bind', async t => {
  t.fragment('/api/x', 'ok', FR);
  const stream = (marker) => (req, res) => { res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' }); res.write(`event: fragment\ndata: <i id="${marker}" data-xon="@load$autoFn()">M</i><span data-load="/api/x?${marker}"></span><button id="${marker}b" data-xon="@click$hit()">b</button>\n\n`); setTimeout(() => res.end(), 1500); };
  t.fragment('/events/a', '', { stream: stream('pa') });
  t.fragment('/events/b', '', { stream: stream('pb') });
  const p = await t.page('<div id="fa" data-live="/events/a"></div><div id="fb" data-live="/events/b" data-live-bind></div>', { script: "window.autoCalls = 0; window.hits = 0; xon.use.auto('autoFn', function () { window.autoCalls++; }); xon.use(function hit() { window.hits++; });" });
  await p.waitForSelector('#pab'); await p.waitForSelector('#pbb'); await p.waitForTimeout(400);
  await p.click('#pab');
  eq(await p.evaluate(() => [window.autoCalls, window.hits, document.getElementById('pa').hasAttribute('data-xon')]), [1, 1, false], 'only the opted-in element ran @load; the click works in both');
  eq([t.hitsFor(/\?pa/).length, t.hitsFor(/\?pb/).length], [0, 1]);
});

test('S2-09 a function offered without "auto" runs only for an activation ON its element (not a mouse move, hover, custom event or a click elsewhere)', async t => {
  const p = await t.page('<div id="z" style="height:200px" data-xon="@mousemove.window.once$nonAuto()"></div><span id="hv" data-xon="@mouseover$nonAuto()">hover</span><p id="else">else</p><div id="menu" data-xon="@click.outside$nonAuto() @click.outside$autoOne()">menu</div><button id="own" data-xon="@click$nonAuto()">own</button><input id="in" data-xon="@input$nonAuto()">', { script: "window.na = 0; window.au = 0; xon.use('nonAuto', function () { window.na++; }); xon.use.auto('autoOne', function () { window.au++; });" });
  await p.mouse.move(100, 100); await p.mouse.move(200, 150); await p.hover('#hv'); await p.click('#else'); await p.waitForTimeout(150);
  eq(await p.evaluate(() => [window.na, window.au]), [0, 1], 'hover / mousemove / outside click: only the auto function');
  await p.click('#own'); await p.type('#in', 'a');
  eq(await p.evaluate(() => window.na), 2);
});

test('[full] S2-13 dashboard layer: $computed and &onmouseover call only { auto: true } handlers', async t => {
  const p = await t.page(`<div data-xon='{"$state":{"a":1},"$computed":{"nonAuto":"#x"}}'><span id="x"></span></div><span data-xon="&onmouseover" data-command="nonAuto2" id="hv" style="display:inline-block;width:300px;height:100px">hover</span><span data-xon="&onclick" data-command="nonAuto2" id="ck">click</span>`,
    { script: "window.na = 0; window.na2 = 0; xon.use('nonAuto', function () { window.na++; return 'RAN'; }); xon.use('nonAuto2', function () { window.na2++; });" });
  await p.waitForTimeout(300); await p.hover('#hv'); await p.waitForTimeout(150);
  eq(await p.evaluate(() => [window.na, document.getElementById('x').textContent, window.na2]), [0, '', 0]);
  await p.click('#ck'); eq(await p.evaluate(() => window.na2), 1, 'a click still calls it');
});

test('S2-12 / COR-13 allowWrites prefixes stop at a path segment', async t => {
  const p = await t.page('<p>x</p>', { script: "xon.http.allowWrites('/api/cart', 'orders', '/contact');" });
  eq(await p.evaluate(() => ['/api/cart', '/api/cart/1', '/api/cart?x=1', '/api/cart-admin/delete', '/ordersdelete', '/orders_all/purge', '/orders/1', '/contact', '/contact-fail'].map(u => xon.http.writeAllowed(u))),
    [true, true, true, false, false, false, true, true, false]);
});

test('S2-19 data-every and data-key take only a time / one key name', async t => {
  const p = await t.page('<div id="a" data-load="/f/none" data-every="1s)#post:/x~>(this) @every(1s"></div><button id="k" data-on-keydown="go" data-key="enter.window">k</button>', { script: 'xon.use(function go() {});' });
  await p.waitForTimeout(200);
  const errs = await p.evaluate(() => window.__errors.filter(e => e.phase === 'parse').map(e => e.message).join(' | '));
  assert(errs.indexOf(B.code('write a time, like data-every')) > -1 && errs.indexOf(B.code('write one key name')) > -1, errs);
});

test('S2-20 component scoped CSS drops @import and other at-rules; @media and @keyframes stay', async t => {
  const p = await t.page('<p>x</p>');
  await p.evaluate(() => xon.part('components'));
  const css = await p.evaluate(() => xon.parts.components.scopeCSS('@import url(https://evil.example/x.css); b { color: red } @starting-style { body { color: red } } @font-face { font-family: x } @media (min-width: 1px) { i { color: blue } } @keyframes spin { to { opacity: 1 } } @layer x { body { color: red } } trailing: 1;', 'my-box'));
  eq(css, 'my-box b{color: red}@media (min-width: 1px){my-box i{color: blue}}@keyframes spin{ to { opacity: 1 } }');
});

test('COR-02 keyboard focus stays on the submit button after a data-show-result-in form is sent', async t => {
  t.fragment('/contact', (req, url, hit) => '<p>Thanks</p>', Object.assign({ delay: 150 }, FR));
  const p = await t.page('<form action="/contact" method="post" data-show-result-in="reply"><input name="name" value="Ada"><button id="send">Send</button></form><div id="reply"></div>', { script: "xon.http.allowWrites('/contact');" });
  await p.focus('#send'); await p.keyboard.press('Enter');
  await p.waitForTimeout(40);
  eq(await p.evaluate(() => [document.activeElement.id, send.getAttribute('aria-disabled'), send.disabled]), ['send', 'true', false], 'pending: aria-disabled, not disabled');
  await p.keyboard.press('Enter'); // a second submit while pending is ignored
  await t.until(p, () => reply.textContent === 'Thanks');
  eq(await p.evaluate(() => [document.activeElement.id, send.hasAttribute('aria-disabled')]), ['send', false]);
  eq(t.hitsFor(/^\/contact$/).length, 1);
});

test('COR-08 a form without a file is sent urlencoded (like the browser); with a file it is multipart', async t => {
  t.fragment('/c1', 'ok', FR); t.fragment('/c2', 'ok', FR);
  const p = await t.page('<form action="/c1" method="post" data-show-result-in="o1"><input name="name" value="Ada Lovelace"><button id="s1">s</button></form><div id="o1"></div><form action="/c2" method="post" data-show-result-in="o2"><input name="name" value="x"><input type="file" name="f"><button id="s2">s</button></form><div id="o2"></div>', { script: "xon.http.allowWrites('/c1', '/c2');" });
  await p.click('#s1'); await t.until(p, () => o1.textContent === 'ok');
  await p.click('#s2'); await t.until(p, () => o2.textContent === 'ok');
  const [h1, h2] = [t.hitsFor(/^\/c1$/).pop(), t.hitsFor(/^\/c2$/).pop()];
  eq([/urlencoded/.test(h1.headers['content-type']), h1.body, /multipart/.test(h2.headers['content-type'])], [true, 'name=Ada+Lovelace', true]);
});

test('COR-09 a marked 4xx answer (422 + validation messages) is shown in the target, which keeps its error state', async t => {
  t.fragment('/contact-fail', '<strong id="no">Server says no.</strong>', Object.assign({ status: 422 }, FR));
  t.fragment('/plain-fail', '<strong id="no2">plain</strong>', { status: 422 });
  const p = await t.page('<form action="/contact-fail" method="post" data-show-result-in="r1"><button id="s1">s</button></form><div id="r1"></div><form action="/plain-fail" method="post" data-show-result-in="r2"><button id="s2">s</button></form><div id="r2">before</div>', { script: "xon.http.allowWrites('/contact-fail', '/plain-fail');" });
  await p.click('#s1'); await p.waitForSelector('#no');
  await p.click('#s2'); await t.until(p, () => r2.classList.contains('xon-error-422'));
  eq(await p.evaluate(() => [r1.classList.contains('xon-error-422'), r1.textContent, r2.textContent, !!document.getElementById('no2')]), [true, 'Server says no.', 'before', false]);
});

test('COR-06 the symbol spelling of tabs works like data-tab', async t => {
  const p = await t.page(`<div><button id="ta" data-xon="@click$xon.ui.tab('sa', $this) @keydown$xon.ui.tabKey($event, $this)">A</button><button id="tb" data-xon="@click$xon.ui.tab('sb', $this) @keydown$xon.ui.tabKey($event, $this)">B</button></div><section id="sa">a</section><section id="sb" hidden>b</section>`);
  await p.click('#tb');
  eq(await p.evaluate(() => [sa.hidden, sb.hidden, tb.getAttribute('aria-selected'), ta.getAttribute('aria-selected'), tb.getAttribute('role')]), [true, false, 'true', 'false', 'tab']);
  await p.keyboard.press('ArrowRight');
  eq(await p.evaluate(() => [document.activeElement.id, sa.hidden, sb.hidden]), ['ta', false, true]);
});

test('COR-07 the symbol spelling of data-load-into changes the address with ~/', async t => {
  t.fragment('/frag/c', '<p id="c">c</p>', FR);
  const p = await t.page('<a id="l" href="/frag/c" data-xon="@click#get:/frag/c~>#n22~/">go</a><div id="n22"></div>');
  await p.click('#l'); await p.waitForSelector('#c');
  eq(new URL(p.url()).pathname, '/frag/c');
});

test('BULK lists: 1,000 rows in one pass still wire what they carry (data-on-click, data-text, a custom event) and keep typed text and focus', async t => {
  const page = await t.page('<ul id="l" data-each="rows" data-each-key="id"><li data-id="{id}"><button class="b" data-on-click="hit">{label}</button><b class="t" data-text="s.n"></b><i class="c" data-on-chosen="chose"></i><input class="in"></li></ul>', {
    script: "window.hits = 0; window.chosen = 0; xon.use(function hit() { window.hits++; }, function chose() { window.chosen++; }); xon.data('s', { n: 5 }); var d = []; for (var k = 0; k < 1000; k++) d.push({ id: k, label: 'r' + k }); xon.data('rows', d);"
  });
  await t.until(page, () => document.querySelectorAll('#l > li').length === 1000);
  const b = await page.$$('#l .b'); await b[999].click();
  await page.evaluate(() => document.querySelectorAll('#l .c')[500].dispatchEvent(new CustomEvent('chosen', { bubbles: true })));
  eq(await page.evaluate(() => [window.hits, window.chosen, document.querySelectorAll('#l .t')[999].textContent]), [1, 1, '5']);
  // type into row 3, then update every 10th row and append 1,000: the same input keeps its value and the focus
  const input = (await page.$$('#l .in'))[3]; await input.click(); await input.type('typed');
  await page.evaluate(() => { const r = xon.data('rows'); xon.reactivity.batch(() => { for (let k = 0; k < 1000; k += 10) r[k].label = 'u' + k; for (let k = 0; k < 1000; k++) r.push({ id: 'n' + k, label: 'n' + k }); }); xon.flush(); });
  eq(await page.evaluate(() => { const li = document.querySelectorAll('#l > li'); return [li.length, li[0].querySelector('.b').textContent, li[3].querySelector('.in').value, document.activeElement === li[3].querySelector('.in'), li[1999].querySelector('.b').textContent]; }), [2000, 'u0', 'typed', true, 'n999']);
  await (await page.$$('#l .b'))[1999].click();
  eq(await page.evaluate(() => window.hits), 2, 'an appended row is wired on its first click');
});

// ---- XON 2.1.0 security audit (S21-xx) and correctness audit (C21-xx) -------------------------------------
const MARK_JS = { type: 'application/javascript' };
const marked = t => { for (const f of ['xon.live.js', 'xon.live.min.js', 'xon.devpanel.js', 'xon.devpanel.min.js', 'xon.engine.min.js', 'parts/xon.live.js', 'parts/xon.live.min.js', 'parts/xon.engine.min.js']) t.fragment('/uploads/' + f, 'window.MARK_UPLOAD = (window.MARK_UPLOAD || 0) + 1;', MARK_JS); };
for (const tag of ['<img name="currentScript" src="/x.png" data-parts="/uploads/" data-debug data-path="/uploads">', '<form name="currentScript" data-parts="/uploads/" data-debug></form>']) {
  test('S21-01 markup before the script tag can not stand in for it (' + tag.slice(1, 5) + ' name="currentScript"): parts / engine folder, debug, path stay the script\'s', async t => {
    marked(t);
    t.fragment('/f/ok', '<b id="okf">ok</b>', FR);
    const p = await t.page(tag + '<div id="box" data-load="/f/ok"></div><div data-live="/events/none"></div>', { script: '' });
    await t.until(p, () => !!document.getElementById('okf'), null, 4000).catch(() => {});
    await p.waitForTimeout(400);
    const r = await p.evaluate(() => ({ init: !!(window.xon && xon.initialized), debug: xon.debug.enabled, path: xon.path, mark: window.MARK_UPLOAD || 0, frag: !!document.getElementById('okf') }));
    eq(r, { init: true, debug: false, path: '', mark: 0, frag: true });
    eq(t.hitsFor(/^\/uploads\/(parts\/)?xon\./).map(h => h.path), [], 'nothing is asked from the folder the markup named');
  });
}

test('S21-02 a URL attribute is checked as a WHOLE: two blanks, a blank before literal text, SVG animation values, srcdoc', async t => {
  // row 1: direct form (text and plain attributes only); row 2: the markup form (a CSS blank forces it)
  const row = '<li><a class="ab" href="{a}{b}">x</a><a class="as" href="{a}script:window.MARK_S=1">y</a><a class="ok" href="/u/{a}?q={b}">z</a>' +
    '<svg><a class="sv"><set attributeName="href" to="{b}"/></a><set class="an" attributeName="{n}" to="x"/></svg><iframe class="fr" srcdoc="{h}"></iframe></li>';
  const p = await t.page('<ul id="d" data-each="s.items">' + row + '</ul><ul id="m" data-each="s.items">' + row.replace('<li>', '<li style="color: {c}">') + '</ul>' +
    '<a id="attr1" data-attr-href="s.items.0.b">a</a><svg><set id="attr2" attributeName="href" data-attr-to="s.items.1.b"/></svg>', {
    script: "xon.data('s', { items: [{ a: '', b: 'javascript:window.MARK_A=1', n: 'href', h: '<script src=/x.js><\\/script>', c: 'red' }, { a: 'java', b: 'script:window.MARK_B=1', n: 'onclick', h: '<b>x</b>', c: 'red' }] });"
  });
  const r = await p.evaluate(() => {
    const all = s => [...document.querySelectorAll(s)].map(e => e.getAttribute(e.localName === 'set' ? 'to' : (e.localName === 'iframe' ? 'srcdoc' : 'href')));
    return { ab: all('.ab'), as: all('.as'), ok: all('.ok'), sv: all('.sv set'), an: [...document.querySelectorAll('.an')].map(e => e.getAttribute('attributeName')), fr: all('.fr'), attr: [document.getElementById('attr1').getAttribute('href'), document.getElementById('attr2').getAttribute('to')] };
  });
  const scriptURL = v => /^\s*(java|vb)script:/i.test(String(v).replace(/[\u0000- ]/g, ''));
  for (const k of ['ab', 'as', 'sv', 'attr']) assert(r[k].every(v => !scriptURL(v)), k + ': ' + JSON.stringify(r[k]));
  eq(r.ok, ['/u/?q=javascript:window.MARK_A=1', '/u/java?q=script:window.MARK_B=1', '/u/?q=javascript:window.MARK_A=1', '/u/java?q=script:window.MARK_B=1'], 'a blank after the scheme is free');
  assert(r.an.every(v => v === ''), 'attributeName never comes from data: ' + r.an);
  assert(r.fr.every(v => v === ''), 'srcdoc never comes from data: ' + r.fr);
});

test('S21-03 :attr / data-attr-* may not set an attribute XON reads (data-on-*, data-load, data-each ...)', async t => {
  t.fragment('/api/u', 'loaded', FR);
  const p = await t.page('<button id="a" data-xon=":attr(data-on-click, s.h)">a</button><button id="b" data-attr-data-on-click="s.h">b</button><div id="c" data-attr-data-load="s.u"></div><div id="d" data-attr-data-each="s.l"></div>', {
    script: "window.calls = []; xon.use(function other() { calls.push('OTHER'); }); xon.data('s', { h: 'other', u: '/api/u', l: 's.x' });"
  });
  await p.click('#a'); await p.click('#b'); await p.waitForTimeout(300);
  const r = await p.evaluate(() => ({ calls: window.calls, on: ['a', 'b'].map(id => document.getElementById(id).getAttribute('data-on-click')), load: document.getElementById('c').getAttribute('data-load'), each: document.getElementById('d').getAttribute('data-each'), errs: window.__errors.filter(e => e.phase === 'bind').length }));
  eq(r.calls, [], 'data does not pick the function a click calls');
  eq([r.on, r.load, r.each], [[null, null], null, null]);
  eq(t.hitsFor(/\/api\/u/).length, 0);
  assert(r.errs >= 4, 'each refusal is reported: ' + r.errs);
});

test('S21-05 a DOM element named "xon" (DOM clobbering) does not switch XON off', async t => {
  t.fragment('/f/c', '<b id="cf">loaded</b>', FR);
  const p = await t.page('<form id="xon"><input name="version"><input name="binder"><input name="part"></form><div data-load="/f/c"></div>', { script: '' });
  await t.until(p, () => !!document.getElementById('cf'), null, 4000).catch(() => {});
  eq(await p.evaluate(() => [!!document.getElementById('cf'), typeof xon.part, !(xon instanceof Node)]), [true, 'function', true]);
});

test('C21-01 a list made of another store\'s items (filter / [item]) follows a change of an item', async t => {
  const p = await t.page('<ul id="o" data-each="t.open"><li>{title}</li></ul><ul id="s" data-each="t.sel"><li>{title}</li></ul><b id="x" data-text="t.sel.0.title"></b>', {
    script: "var t = xon.data('t', { items: [{ title: 'Tea', done: false }, { title: 'Milk', done: true }], open: [], sel: [] }); t.open = t.items.filter(i => !i.done); t.sel = [t.items[0]]; window.t = t;"
  });
  await p.evaluate(() => { t.items[0].title = 'Green tea'; xon.flush(); });
  eq(await p.evaluate(() => [document.querySelector('#o li').textContent, document.querySelector('#s li').textContent, document.getElementById('x').textContent]), ['Green tea', 'Green tea', 'Green tea']);
});

test('C21-06 xon.ready(fn) works on every build (a page written for the boot build runs on the core)', async t => {
  const p = await t.page('<b id="r"></b>', { script: "xon.ready(function (x) { document.getElementById('r').textContent = x === window.xon ? 'ready' : 'other'; });" });
  await t.until(p, () => document.getElementById('r').textContent !== '', null, 4000).catch(() => {});
  eq(await p.evaluate(() => document.getElementById('r').textContent), 'ready');
});

test('C21-11 a data-on-* that is not a plain name is reported when the page loads, not at the first click', async t => {
  const p = await t.page('<button id="b" data-on-click="hit()">b</button><button data-on-click="fine">c</button>', { script: 'xon.use(function hit() { }, function fine() { });' });
  await t.until(p, () => window.__errors.length > 0, null, 3000).catch(() => {});
  const errs = await p.evaluate(() => window.__errors.map(e => e.phase + ' ' + e.message));
  eq(errs.length, 1, errs.join(' | '));
  assert(/hit\(\)/.test(errs[0]), errs[0]);
});

test('C21-14 e.stopPropagation() in a handler stops an outer data-on-click', async t => {
  const p = await t.page('<div data-on-click="outer"><button id="b" data-on-click="inner">b</button></div>', { script: "window.log = []; xon.use(function inner(e) { log.push('inner'); e.stopPropagation(); }, function outer() { log.push('outer'); });" });
  await p.click('#b');
  eq(await p.evaluate(() => window.log), ['inner']);
});

B.start().then(() => run({ context: B.context, after: B.stop, label: 'browser/hardening (' + B.BUILD + ')' }));
