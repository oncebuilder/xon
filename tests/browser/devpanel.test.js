// The debug panel (parts/xon.devpanel.js): loaded only in debug mode, text only, keyboard-operable,
// no layout shift, nothing running while it is closed. The panel lives in an open shadow root of
// #xon-devpanel; Playwright selectors pierce it, page.evaluate goes through `sr()`.
const { test, run, assert, eq } = require('../lib/harness');
const B = require('../lib/browser');
const FRAG = { headers: { 'X-Xon-Fragment': '1' } };
const LOAD = "xon.part('devpanel').then(function (p) { window.__panel = p; });";
const ready = (t, page) => t.until(page, () => !!(window.__panel && document.getElementById('xon-devpanel') && document.getElementById('xon-devpanel').shadowRoot));
// helpers that run inside the page (no closures: the CSP forbids eval)
const body = (page, tab) => page.evaluate(tab => document.getElementById('xon-devpanel').shadowRoot.getElementById('xdp-body-' + tab).textContent, tab);
const focusId = page => page.evaluate(() => { const sr = document.getElementById('xon-devpanel').shadowRoot; return sr.activeElement ? sr.activeElement.id : (document.activeElement ? document.activeElement.id || document.activeElement.tagName : ''); });

test('DEVPANEL debug mode shows the panel button; a page without debug never asks for the file', async t => {
  const before = t.hitsFor(/xon\.devpanel/).length;
  const plain = await t.page('<p data-text="a.b">x</p>', { script: "xon.data('a', { b: 1 });" });
  await plain.waitForTimeout(150);
  eq(t.hitsFor(/xon\.devpanel/).length, before, 'not requested without debug');
  eq(await plain.evaluate(() => [!!document.getElementById('xon-devpanel'), !!xon.parts.devpanel]), [false, false]);

  const page = await t.page('<p>hello</p>', { attrs: 'data-debug', script: LOAD });
  await ready(t, page);
  assert(t.hitsFor(/xon\.devpanel/).length > before, 'requested in debug mode');
  const s = await page.evaluate(() => { const host = document.getElementById('xon-devpanel'), sr = host.shadowRoot, b = sr.getElementById('xdp-toggle');
    return { last: document.body.lastElementChild === host, ignore: host.hasAttribute('data-xon-ignore'), tag: b.tagName, expanded: b.getAttribute('aria-expanded'), panel: !!sr.getElementById('xdp-panel'),
      position: getComputedStyle(host).position, api: ['open', 'close', 'toggle', 'watch', 'highlight'].every(k => typeof xon.parts.devpanel[k] === 'function') && Array.isArray(xon.parts.devpanel.log) }; });
  eq(s, { last: true, ignore: true, tag: 'BUTTON', expanded: 'false', panel: false, position: 'fixed', api: true }, 'closed: only a button, the panel is not even built');
  await page.click('#xdp-toggle');
  eq(await page.evaluate(() => { const sr = document.getElementById('xon-devpanel').shadowRoot; return [sr.getElementById('xdp-toggle').getAttribute('aria-expanded'), sr.getElementById('xdp-panel').hidden, sr.querySelectorAll('[role=tab]').length]; }), ['true', false, 6]);
  await page.evaluate(() => { xon.parts.devpanel.close(); });
  eq(await page.evaluate(() => document.getElementById('xon-devpanel').shadowRoot.getElementById('xdp-panel').hidden), true, 'console helper close()');
  await page.evaluate(() => { xon.parts.devpanel.open('speed'); });
  assert(/Event listeners made/.test(await body(page, 'speed')), 'open(tab) from the console');
});

test('DEVPANEL an error with markup in its message, token and URL is shown as text: nothing runs, nothing is parsed', async t => {
  const evil = '<img src=x onerror="window.__pwned=1"><script>window.__pwned=2</script>';
  const page = await t.page('<button id="b" class="save" data-on-click="boom" title=\'' + evil.replace(/'/g, '&#39;') + '\'>go</button>', { attrs: 'data-debug', script: LOAD +
    "xon.use(function boom() { throw new Error('handler said: ' + document.getElementById('b').title); });" +
    "window.addEventListener('load', function () { setTimeout(function () { xon.report('run', document.getElementById('b').title, { element: document.getElementById('b'), token: document.getElementById('b').title, url: '/x?' + document.getElementById('b').title, status: 500 }); window.__reported = 1; }, 0); });" });
  await ready(t, page);
  await t.until(page, () => window.__reported === 1);
  await page.click('#b');
  eq(await page.evaluate(() => { const sr = document.getElementById('xon-devpanel').shadowRoot; return [sr.querySelector('.badge').textContent, sr.querySelector('.badge').hidden, sr.getElementById('xdp-toggle').getAttribute('aria-label')]; }), ['2', false, 'XON debug panel, 2 errors'], 'count badge on the closed panel');
  await page.click('#xdp-toggle');
  const s = await page.evaluate(() => { const sr = document.getElementById('xon-devpanel').shadowRoot, list = sr.querySelectorAll('#xdp-body-errors li');
    return { n: list.length, first: list[0].textContent, last: list[1].textContent, imgs: sr.querySelectorAll('img,script').length, pwned: window.__pwned, live: sr.querySelector('#xdp-body-errors ol').getAttribute('aria-live'), el: list[1].querySelector('button.el').textContent }; });
  eq([s.n, s.imgs, s.pwned === undefined, s.live, s.el], [2, 0, true, 'off', '<button#b.save>']);
  assert(s.first.indexOf('handler said: <img src=x onerror="window.__pwned=1">') > -1, 'newest first, the markup is visible as text: ' + s.first);
  assert(s.last.indexOf(evil) > -1 && /HTTP 500/.test(s.last) && /run/.test(s.last), 'phase, message, token, URL and status are listed');
  eq(await page.evaluate(() => xon.parts.devpanel.log.filter(e => e.kind === 'error').length), 2, 'the log keeps what the panel recorded');
});

test('DEVPANEL keyboard: Tab reaches the button, Enter opens, arrows / Home / End change tabs, Esc closes and focus returns', async t => {
  const page = await t.page('<button id="first">first</button>', { attrs: 'data-debug', script: LOAD });
  await ready(t, page);
  await page.focus('#first');
  await page.keyboard.press('Tab');
  eq(await focusId(page), 'xdp-toggle', 'the panel button is in the tab order');
  await page.keyboard.press('Enter');
  eq(await focusId(page), 'xdp-tab-errors', 'opening moves the focus to the selected tab');
  const tabs = () => page.evaluate(() => { const sr = document.getElementById('xon-devpanel').shadowRoot; const all = [...sr.querySelectorAll('[role=tab]')];
    return { list: all[0].parentNode.getAttribute('role'), sel: all.map(b => b.getAttribute('aria-selected') === 'true' ? 1 : 0).join(''), idx: all.map(b => b.tabIndex).join(), shown: [...sr.querySelectorAll('[role=tabpanel]')].filter(p => !p.hidden).map(p => p.id).join(),
      wired: all.every(b => sr.getElementById(b.getAttribute('aria-controls')).getAttribute('aria-labelledby') === b.id) }; });
  eq(await tabs(), { list: 'tablist', sel: '100000', idx: '0,-1,-1,-1,-1,-1', shown: 'xdp-body-errors', wired: true });
  await page.keyboard.press('ArrowRight');
  eq([await focusId(page), (await tabs()).sel, (await tabs()).shown], ['xdp-tab-bindings', '010000', 'xdp-body-bindings']);
  await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft');
  eq(await focusId(page), 'xdp-tab-speed', 'wraps around');
  await page.keyboard.press('Home'); eq(await focusId(page), 'xdp-tab-errors');
  await page.keyboard.press('End'); eq([await focusId(page), (await tabs()).idx], ['xdp-tab-speed', '-1,-1,-1,-1,-1,0']);
  await page.keyboard.press('Tab');
  eq(await focusId(page), 'xdp-body-speed', 'Tab leaves the tab list for the tab panel');
  await page.keyboard.press('Escape');
  eq(await page.evaluate(() => { const sr = document.getElementById('xon-devpanel').shadowRoot; return [sr.getElementById('xdp-panel').hidden, sr.getElementById('xdp-toggle').getAttribute('aria-expanded')]; }), [true, 'false']);
  eq(await focusId(page), 'xdp-toggle', 'focus returns to the button that opened the panel');
  await page.keyboard.press('Space');
  eq(await focusId(page), 'xdp-tab-speed', 'Space opens too; the last tab is remembered');
  // opened from the page's own control: focus goes back there
  await page.keyboard.press('Escape'); await page.focus('#first');
  await page.evaluate(() => { xon.parts.devpanel.open(); }); await page.keyboard.press('Escape');
  eq(await focusId(page), 'first');
});

test('DEVPANEL Bindings tab: read on demand, grouped, plain words with their symbol spelling; click outlines the element', async t => {
  let filler = ''; for (let i = 0; i < 60; i++) filler += '<p>line ' + i + '</p>';
  const page = await t.page('<button id="m" data-toggle="menu">Menu</button><nav id="menu" hidden>nav</nav><p id="n" data-text="user.name"></p><a id="l" data-attr-href="user.url">me</a>' +
    '<input id="q" data-on-keyup="search" data-wait="200" data-key="Enter"><div id="news" data-load="/f/news" data-every="30s">old</div>' +
    '<form id="f" action="/f/save" method="post" data-show-result-in="out"><button>Save</button></form><p id="out"></p><span id="sym" data-xon=":text(user.name) @click$hello(\'a b\')">s</span>' + filler + '<p id="far" data-text="user.name"></p>',
    { attrs: 'data-debug', script: LOAD + "xon.data('user', { name: 'Ada', url: '/me' }); xon.use(function search() {}, function hello() {});" });
  t.fragment('/f/news', '<b>news</b>', FRAG);
  await ready(t, page);
  await page.click('#xdp-toggle'); await page.click('#xdp-tab-bindings');
  const text = await body(page, 'bindings');
  for (const part of ['Events (', 'Bindings (', 'Loads (1)', 'Forms (1)', 'data-toggle="menu"', "the same in symbols: @click$xon.ui.toggle('menu', $this)", 'the same in symbols: :text(user.name)', 'the same in symbols: :attr(href, user.url)',
    'the same in symbols: @keyup.debounce(200).enter$search($event, $this)', 'the same in symbols: @load#get:/f/news~>(this) @every(30s)#get:/f/news~>(this)', 'the same in symbols: @submit#post:/f/save~>#out', 'data-xon=":text(user.name)"', 'data-xon="@click$hello(\'a b\')"'])
    assert(text.indexOf(part) > -1, 'missing in the Bindings tab: ' + part + '\n' + text.slice(0, 900));
  assert(text.indexOf('xdp-') === -1 && text.indexOf('xon-devpanel') === -1, 'the panel does not list itself');
  // added later: seen after Refresh only (the tab reads the page on demand)
  await page.evaluate(() => { const p = document.createElement('p'); p.id = 'late'; p.setAttribute('data-if', 'user.name'); document.body.insertBefore(p, document.body.firstChild); });
  assert((await body(page, 'bindings')).indexOf('data-if') === -1);
  await page.click('#xdp-refresh');
  assert((await body(page, 'bindings')).indexOf('the same in symbols: :show(user.name)') > -1, 'Refresh reads the page again');
  // highlight: the far element is scrolled to and outlined
  eq(await page.evaluate(() => window.scrollY), 0);
  await page.evaluate(() => { const sr = document.getElementById('xon-devpanel').shadowRoot; [...sr.querySelectorAll('#xdp-body-bindings button.el')].filter(b => b.textContent === '<p#far>')[0].click(); });
  await t.until(page, () => { const r = document.getElementById('far').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && window.scrollY > 0; });
  await page.waitForTimeout(400);
  const hl = await page.evaluate(() => { const sr = document.getElementById('xon-devpanel').shadowRoot, ring = sr.querySelector('.ring'), a = ring.getBoundingClientRect(), b = document.getElementById('far').getBoundingClientRect();
    return { hidden: ring.hidden, over: Math.abs(a.left - (b.left - 3)) < 2 && Math.abs(a.top - (b.top - 3)) < 2 && Math.abs(a.width - (b.width + 6)) < 2, label: ring.textContent, events: getComputedStyle(ring).pointerEvents, said: sr.querySelector('.status').textContent }; });
  eq(hl, { hidden: false, over: true, label: '<p#far>', events: 'none', said: 'Outlined <p#far> in the page.' });
  eq(await page.evaluate(() => { const el = document.getElementById('late'); el.remove(); return xon.parts.devpanel.highlight(el); }), false, 'an element that left the page is not outlined');
  await page.keyboard.press('Escape').catch(() => {});
});

test('DEVPANEL Data tab: stores used by the page as a tree that follows the data only while the tab is on screen', async t => {
  const page = await t.page('<p data-text="cart.count"></p><ul data-each="todos"><li>{title}</li></ul><p data-xon=":text(user.name)"></p>', { attrs: 'data-debug', script: LOAD +
    "xon.data('cart', { count: 1, note: '<img src=x onerror=\"window.__pwned=1\">', items: [{ id: 7 }] }); xon.data('todos', [{ title: 'one' }]); xon.data('user', { name: 'Ada' }); xon.data('hiddenStore', { secret: 42 });" });
  await ready(t, page);
  const effects = () => page.evaluate(() => xon.binder.stats.effects);
  await page.click('#xdp-toggle'); await page.click('#xdp-tab-data');
  let text = await body(page, 'data');
  assert(/cart\s+\{3 keys\}/.test(text) && /count: 1/.test(text) && /todos\s+\[1 item\]/.test(text) && /name: "Ada"/.test(text), 'the stores named by the bindings are listed: ' + text);
  assert(text.indexOf('<img src=x onerror=') > -1 && await page.evaluate(() => window.__pwned === undefined && !document.getElementById('xon-devpanel').shadowRoot.querySelector('img')), 'values are text');
  assert(text.indexOf('secret') === -1, 'a store no attribute uses is not found by itself');
  eq(await page.evaluate(() => document.getElementById('xon-devpanel').shadowRoot.querySelector('#xdp-body-data .tree').getAttribute('aria-live')), 'off');
  await page.evaluate(() => { xon.data('cart').count = 5; xon.data('todos').push({ title: 'two' }); xon.flush(); });
  await t.until(page, () => /count: 5/.test(document.getElementById('xon-devpanel').shadowRoot.getElementById('xdp-body-data').textContent));
  assert(/todos\s+\[2 items\]/.test(await body(page, 'data')), 'the tree followed the change');
  // collapsible with the keyboard: a closed branch shows no children, opening it reads them
  assert((await body(page, 'data')).indexOf('id: 7') === -1, 'nested branches start closed');
  await page.evaluate(() => { const sr = document.getElementById('xon-devpanel').shadowRoot; [...sr.querySelectorAll('#xdp-body-data summary')].filter(s => /^items/.test(s.textContent))[0].focus(); });
  await page.keyboard.press('Enter');
  await t.until(page, () => /0\s+\{1 key\}/.test(document.getElementById('xon-devpanel').shadowRoot.getElementById('xdp-body-data').textContent));
  assert(/^items/.test(await page.evaluate(() => document.getElementById('xon-devpanel').shadowRoot.activeElement.textContent)), 'focus stays on the branch that was opened');
  // watch() adds a store by name
  await page.evaluate(() => { xon.parts.devpanel.watch('hiddenStore'); });
  assert(/secret: 42/.test(await body(page, 'data')));
  // another tab, or closed: the tree is not updated (no effect is left running)
  await page.click('#xdp-tab-errors');
  await page.evaluate(() => { xon.data('cart').count = 9; xon.flush(); });
  await page.waitForTimeout(60);
  assert(/count: 5/.test(await body(page, 'data')), 'not updated while another tab is on screen');
  await page.click('#xdp-tab-data');
  assert(/count: 9/.test(await body(page, 'data')), 'fresh when the tab is opened again');
  await page.keyboard.press('Escape');
  await page.evaluate(() => { xon.data('cart').count = 11; xon.flush(); });
  await page.waitForTimeout(60);
  assert(/count: 9/.test(await body(page, 'data')), 'not updated while the panel is closed');
  eq(typeof await effects(), 'number');
});

test('DEVPANEL Requests tab: method, address, status, duration, marked fragment or not, target; failures too', async t => {
  t.fragment('/f/dp-ok', '<b id="got">fresh</b>', Object.assign({ delay: 60 }, FRAG));
  t.fragment('/f/dp-plain', '<b>not marked</b>', {});
  t.fragment('/f/dp-bad', 'nope', { status: 500 });
  const page = await t.page('<button id="a" data-xon="@click#get:/f/dp-ok~>#out">a</button><button id="b" data-xon="@click#get:/f/dp-plain~>#out2">b</button><button id="c" data-xon="@click#get:/f/dp-bad~>#out3">c</button>' +
    '<div id="out"></div><div id="out2"></div><div id="out3"></div>', { attrs: 'data-debug', script: LOAD });
  await ready(t, page);
  await page.click('#a'); await t.until(page, () => !!document.getElementById('got'));
  await page.click('#b'); await t.until(page, () => /not marked/.test(document.getElementById('out2').textContent));
  await page.click('#c'); await t.until(page, () => window.__errors.some(e => e.phase === 'request'));
  await page.click('#xdp-toggle'); await page.click('#xdp-tab-requests');
  const rows = await page.evaluate(() => [...document.getElementById('xon-devpanel').shadowRoot.querySelectorAll('#xdp-body-requests tbody tr')].map(tr => [...tr.children].map(td => td.textContent)));
  eq(rows.length, 3);
  eq(rows.map(r => r[0] + ' ' + r[1]), ['GET /f/dp-bad', 'GET /f/dp-plain', 'GET /f/dp-ok'].map((s, i) => rows[i][1].indexOf('http') === 0 ? s.replace(' ', ' ' + t.base) : s), 'newest first');
  assert(/^500 \(failed\)$/.test(rows[0][2]), 'failed request shows its status: ' + rows[0][2]);
  eq([rows[1][2], rows[1][4], rows[1][5]], ['200', 'no - shown as text', '<div#out2>']);
  eq([rows[2][2], rows[2][4], rows[2][5]], ['200', 'yes', '<div#out>']);
  for (const r of rows) assert(/^\d+(\.\d)? ms$/.test(r[3]), 'duration: ' + r[3]);
  assert(parseFloat(rows[2][3]) >= 55, 'the delayed answer took its time: ' + rows[2][3]);
  eq(await page.evaluate(() => document.getElementById('xon-devpanel').shadowRoot.querySelector('#xdp-body-requests table').getAttribute('aria-live')), 'off');
  // only the last 50 are kept
  await page.evaluate(() => { for (let i = 0; i < 60; i++) document.dispatchEvent(new CustomEvent('xon:before-request', { detail: { url: '/f/none' + i, method: 'GET' } })); });
  await page.click('#xdp-refresh');
  eq(await page.evaluate(() => document.getElementById('xon-devpanel').shadowRoot.querySelectorAll('#xdp-body-requests tbody tr').length), 50);
});

test('DEVPANEL Accessibility tab: runs xon.validate when opened, lists live warnings (not a button, missing target, lost focus)', async t => {
  t.fragment('/f/dp-swap', '<p>replaced</p>', FRAG);
  const page = await t.page('<img id="pic" src="data:image/gif;base64,R0lGODlhAQABAAAAACw="><div id="fake" data-on-click="hit">click me</div><button id="real" data-on-click="hit">fine</button>' +
    '<button id="ghost" data-toggle="nowhere">ghost</button><div id="box"><button id="inner" data-xon="@click#get:/f/dp-swap~>#box">reload</button></div>', { attrs: 'data-debug', script: LOAD + "xon.use(function hit() {});" +
    "window.__lintRuns = 0; xon.part('lint', function () { return { check: function (root) { window.__lintRuns++; var host = document.getElementById('xon-devpanel');" +
    " return [{ rule: 'img-alt', level: 'error', message: 'XON901: <img> has no alt text <img src=x onerror=\"window.__pwned=1\">', fix: 'Add alt=\"what the picture shows\"', element: document.getElementById('pic') }," +
    " { rule: 'self', level: 'warning', message: 'about the panel itself', fix: '', element: host }]; } }; });" });
  await ready(t, page);
  eq(await page.evaluate(() => window.__lintRuns), 0, 'no checks before the tab is opened');
  await page.click('#fake'); await page.click('#real'); await page.click('#ghost');
  await page.click('#inner'); await t.until(page, () => /replaced/.test(document.getElementById('box').textContent));
  await page.click('#xdp-toggle');
  eq(await page.evaluate(() => window.__lintRuns), 0);
  await page.click('#xdp-tab-a11y');
  await t.until(page, () => window.__lintRuns === 1 && /img-alt/.test(document.getElementById('xon-devpanel').shadowRoot.getElementById('xdp-body-a11y').textContent));
  const text = await body(page, 'a11y');
  assert(text.indexOf('<img> has no alt text <img src=x onerror=') > -1 && text.indexOf('Fix: Add alt="what the picture shows"') > -1, 'the known problem of the fixture is listed with its fix: ' + text);
  assert(text.indexOf('about the panel itself') === -1, 'the panel is excluded from the page\'s warnings');
  assert(/XON910: <div#fake> reacts to a click \(data-on-click\) but it is not a button/.test(text) && /Use a <button type="button">/.test(text), 'click on a non-button: ' + text);
  assert(!/<button#real>/.test(text), 'a real button is fine');
  assert(/XON911: data-toggle="nowhere" on <button#ghost> names an element that is not in the page/.test(text), 'toggle without a target');
  assert(/XON912: The new content of <div#box> replaced the element that had the keyboard focus/.test(text), 'focus lost after a swap');
  eq(await page.evaluate(() => [window.__pwned === undefined, document.getElementById('xon-devpanel').shadowRoot.querySelectorAll('img').length]), [true, 0]);
  await page.evaluate(() => { const sr = document.getElementById('xon-devpanel').shadowRoot; [...sr.querySelectorAll('#xdp-body-a11y button.el')].filter(b => b.textContent === '<img#pic>')[0].click(); });
  eq(await page.evaluate(() => document.getElementById('xon-devpanel').shadowRoot.querySelector('.ring').textContent), '<img#pic>', 'click outlines the element');
  await page.click('#xdp-refresh');
  await t.until(page, () => window.__lintRuns === 2);
});

test('DEVPANEL Accessibility tab says "checks not available" when the checker cannot be loaded, without adding an error', async t => {
  const page = await t.page('<p>x</p>', { attrs: 'data-debug', script: LOAD + "xon.validate = function () { xon.report('request', 'XON233: the optional part xon.lint.js could not be loaded', { url: '/parts/xon.lint.js' }); return Promise.reject(new Error('no lint')); };" });
  await ready(t, page);
  await page.evaluate(() => { xon.parts.devpanel.open('a11y'); });
  await t.until(page, () => /Checks not available/.test(document.getElementById('xon-devpanel').shadowRoot.getElementById('xdp-body-a11y').textContent));
  eq(await page.evaluate(() => document.getElementById('xon-devpanel').shadowRoot.querySelector('.badge').hidden), true, 'the panel\'s own probe is not counted as an error of the page');
});

test('DEVPANEL Speed tab: counts from the binder, xon:* marks and measures', async t => {
  const page = await t.page('<button data-on-click="hit">a</button><p data-text="a.b"></p>', { attrs: 'data-debug', script: LOAD + "xon.use(function hit() {}); xon.data('a', { b: 1 }); performance.mark('xon:test:mark'); performance.mark('other:mark');" });
  await ready(t, page);
  await page.evaluate(() => { xon.parts.devpanel.open('speed'); });
  const text = await body(page, 'speed');
  for (const part of ['Event listeners made', 'Data bindings made', 'Elements wired now', 'Wiring still waiting', 'Long tasks', 'xon:test:mark', 'xon:init'])
    assert(text.indexOf(part) > -1, 'missing in the Speed tab: ' + part + '\n' + text);
  assert(text.indexOf('other:mark') === -1, 'only xon:* entries');
  assert(/Parts loaded.*devpanel/.test(text));
});

test('DEVPANEL costs the page nothing: no layout shift, no XON bindings, no timers; works with a style CSP and Trusted Types', async t => {
  let filler = ''; for (let i = 0; i < 80; i++) filler += '<p data-text="a.b">line</p>';
  const html = '<main id="m">' + filler + '</main>';
  const size = page => page.evaluate(() => { xon.flush(); const d = document.documentElement; return [d.scrollWidth, d.scrollHeight, document.body.scrollWidth, document.body.scrollHeight, document.getElementById('m').getBoundingClientRect().height]; });
  const plain = await t.page(html, { script: "xon.data('a', { b: 1 });" });
  const base = await size(plain);
  const baseStats = await plain.evaluate(() => [xon.binder.stats.listeners, xon.binder.stats.effects, xon.binder.live()]);
  const csp = "script-src 'self'; style-src 'self'; object-src 'none'; base-uri 'self'; require-trusted-types-for 'script'; trusted-types xon";
  const page = await t.page(html, { attrs: 'data-debug', csp, script: LOAD + "xon.data('a', { b: 1 });" });
  await ready(t, page);
  await page.waitForTimeout(100);
  eq(await size(page), base, 'closed: the document is exactly as large as without the panel');
  eq(await page.evaluate(() => [xon.binder.stats.listeners, xon.binder.stats.effects, xon.binder.live()]), baseStats, 'closed: no XON listeners, effects or wired elements were added');
  eq(await page.evaluate(() => Object.keys(window.__timers.intervals).length), 0, 'no intervals');
  await page.click('#xdp-toggle');
  for (const tab of ['bindings', 'data', 'requests', 'a11y', 'speed', 'errors']) await page.click('#xdp-tab-' + tab);
  eq(await size(page), base, 'open: still no layout shift (the panel is an overlay)');
  const look = await page.evaluate(() => { const host = document.getElementById('xon-devpanel'), sr = host.shadowRoot, p = sr.getElementById('xdp-panel'), r = p.getBoundingClientRect();
    return { styled: getComputedStyle(p).display === 'flex' && getComputedStyle(p).borderTopStyle === 'solid', inView: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, noStyleTag: !sr.querySelector('style'), xonAttrs: sr.querySelectorAll('[data-xon],[data-text],[data-on-click],[data-toggle],[data-tab],[data-tabs]').length }; });
  eq(look, { styled: true, inView: true, noStyleTag: true, xonAttrs: 0 }, 'styled through a constructed stylesheet; no XON attributes inside');
  await page.keyboard.press('Escape');
  await page.evaluate(() => { xon.data('a').b = 2; xon.flush(); });
  eq(await page.evaluate(() => [xon.binder.stats.listeners, xon.binder.stats.effects, xon.binder.live()]), baseStats, 'after a full tour and closing: nothing of XON is left bound');
  eq(await page.evaluate(() => Object.keys(window.__timers.intervals).length), 0);
  eq(t.pageErrors, [], 'no script errors');
  eq(t.consoleErrors.filter(e => /Content Security Policy|TrustedHTML|Trusted Type/i.test(e)), [], 'no CSP or Trusted Types violation');
  // narrow screen: the panel fits
  await page.setViewportSize({ width: 320, height: 480 });
  await page.click('#xdp-toggle');
  eq(await page.evaluate(() => { const r = document.getElementById('xon-devpanel').shadowRoot.getElementById('xdp-panel').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0; }), true, 'fits a 320px wide screen');
  eq((await size(page))[0] <= 320, true);
});

test('DEVPANEL can be included with a plain script tag and follows the colour scheme of the system', async t => {
  // the page adds the tag itself (the fixture puts the core last in <body>); debug mode is off
  const page = await t.page('<p>x</p>', { script: "var s = document.createElement('script'); s.src = '/parts/xon.devpanel.js'; document.body.appendChild(s);" });
  await t.until(page, () => !!(xon.parts.devpanel && document.getElementById('xon-devpanel')));
  await page.click('#xdp-toggle');
  const bg = () => page.evaluate(() => getComputedStyle(document.getElementById('xon-devpanel').shadowRoot.getElementById('xdp-panel')).backgroundColor);
  await page.emulateMedia({ colorScheme: 'light' }); const light = await bg();
  await page.emulateMedia({ colorScheme: 'dark' }); const dark = await bg();
  eq([light, dark], ['rgb(255, 255, 255)', 'rgb(22, 25, 29)']);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  eq(await page.evaluate(() => getComputedStyle(document.getElementById('xon-devpanel').shadowRoot.querySelector('.ring')).transitionDuration), '0s', 'no motion when the system asks for less');
});

B.start().then(() => run({ label: 'browser/devpanel (' + B.BUILD + ')', context: B.context, after: B.stop }));
