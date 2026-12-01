// THE BOOT BUILD (dist/xon.boot.min.js + dist/parts/xon.engine.min.js): what happens BEFORE the engine is there.
// Runs on XON_BUILD=boot only (the other builds print "skipped"); every other browser test also runs on it.
//   - an event on XON markup before the engine is queued, never run unchecked; it runs once the engine is there,
//     judged by the facts of its moment: a person's real click may write (to an allowed address), a script's may not
//   - the default action of a link / form XON may take over is held back (data-confirm, boosted forms)
//   - the API calls made before the engine (xon.use, xon.data, allowWrites ...) are made on it, in order
//   - budgets: boot size, eval + start of the boot on an empty page, first click (idle-loaded / cold engine)
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { test, run, assert, eq } = require('../lib/harness');
const B = require('../lib/browser');
const BUDGET = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'budget.json'), 'utf8'));
const ON = B.BUILD === 'boot';
const INLINE = "script-src 'self' blob: 'unsafe-inline'";
const FR = { headers: { 'X-Xon-Fragment': '1' } };
const median = a => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];
function check(name, value, unit) {
  const b = BUDGET[name], limit = b.limit !== undefined ? b.limit : b.target * (b.margin || 2);
  console.log('     budget ' + name + ': ' + (Math.round(value * 100) / 100) + ' ' + unit + '  (target ' + b.target + ', fails above ' + limit + ')' + (value > b.target ? '  ABOVE TARGET' : ''));
  assert(value <= limit, name + ' = ' + value + ' ' + unit + ' is above the limit ' + limit);
}
const COLD = 'data-engine="use"';
let mark = 0;
const engineHits = t => t.hits.slice(mark).filter(h => /\/parts\/xon\.engine\.js/.test(h.path)).length;
const fresh = t => { mark = t.hits.length; };

test('BOOT budget: size of the boot file (min + gzip)', async () => {
  check('bootGzipBytes', zlib.gzipSync(fs.readFileSync(path.join(B.ROOT, 'dist', 'xon.boot.min.js')), { level: 9 }).length, 'bytes');
});

test('BOOT budget: size of the engine part (min + gzip) - the core plus the hand-over glue', async () => {
  check('engineGzipBytes', zlib.gzipSync(fs.readFileSync(path.join(B.ROOT, 'dist', 'parts', 'xon.engine.min.js')), { level: 9 }).length, 'bytes');
});
test('BOOT the engine is the core: same source, same build (only the hand-over blocks differ)', async () => {
  const engine = fs.readFileSync(path.join(B.ROOT, 'dist', 'parts', 'xon.engine.min.js'), 'utf8'), core = fs.readFileSync(path.join(B.ROOT, 'dist', 'xon.min.js'), 'utf8');
  assert(engine.length > core.length && engine.length - core.length < 2048, 'engine ' + engine.length + ' vs core ' + core.length);
  assert(/__boot/.test(engine) && !/__boot/.test(core), 'the hand-over is in the engine only');
});

test('BOOT budget: eval + start of the boot on an empty page (engine not loaded)', async t => {
  fresh(t);
  const page = await t.page('<p>empty</p>', { csp: INLINE, attrs: COLD });
  eq(await page.evaluate(() => [!!xon.boot, xon.initialized]), [true, false], 'data-engine="use": an empty page never needs the engine');
  eq(engineHits(t), 0);
  // compile + run of a fresh copy, as an inline script (it runs inside appendChild: no network, no blob in the number);
  // the copy in the page is moved aside, so the copy really starts. The same for the engine alone (= the core, which
  // then starts as the core does) - printed for comparison.
  const evalOnce = (file) => page.evaluate(file => fetch(file).then(r => r.text()).then(text => {
    const keep = window.xon; delete window.xon;
    const s = document.createElement('script'); s.setAttribute('data-engine', 'use'); s.textContent = text;
    const t0 = performance.now(); document.head.appendChild(s); const ms = performance.now() - t0;
    s.remove(); window.xon = keep; return ms;
  }), file);
  const runs = [], core = [];
  for (let i = 0; i < 9; i++) runs.push(await evalOnce('/xon.js'));
  for (let i = 0; i < 9; i++) core.push(await evalOnce('/parts/xon.engine.min.js'));
  console.log('     (the engine = the core, the same way: ' + median(core).toFixed(2) + ' ms)');
  check('bootEvalEmptyMs', median(runs), 'ms');
});

test('BOOT default: the engine loads by itself once the page is idle; the API calls made before run on it, in order', async t => {
  fresh(t);
  const page = await t.page('<b id="n" data-text="s.n"></b><ul id="l" data-each="s.items"><li>{$name}</li></ul><button id="b" data-on-click="hit">b</button>', {
    script: "window.log = []; var s = xon.data('s', { n: 1, items: [] }); s.n = 2; s.items.push({ name: 'a' }); xon.use(function hit() { log.push('hit'); s.n++; }); window.s = s;"
  });
  await t.until(page, () => xon.initialized && !xon.boot);
  eq(engineHits(t), 1);
  eq(await page.evaluate(() => [document.getElementById('n').textContent, document.querySelectorAll('#l li').length]), ['2', 1]);
  await page.click('#b');
  // the object the page got before the engine is the store now: writes through it are seen
  await page.evaluate(() => { s.n = 10; s.items.push({ name: 'b' }); xon.flush(); });
  eq(await page.evaluate(() => [document.getElementById('n').textContent, document.querySelectorAll('#l li').length, log]), ['10', 2, ['hit']]);
  eq(await page.evaluate(() => xon.ready().then(x => x === window.xon)), true);
});

test('BOOT cold engine: a click before the engine is queued, the engine loads on it, the handler runs once', async t => {
  fresh(t);
  const page = await t.page('<button id="b" data-on-click="hit">b</button><button id="c">plain</button>', { attrs: COLD, script: "window.n = 0; xon.use(function hit(e) { window.n++; window.trusted = e.isTrusted; });" });
  eq(await page.evaluate(() => [xon.initialized, window.n]), [false, 0]);
  await page.click('#c');
  eq(engineHits(t), 0, 'a click on markup without XON does not load the engine');
  await page.click('#b');
  await t.until(page, () => window.n === 1);
  await page.waitForTimeout(100);
  eq(await page.evaluate(() => [window.n, window.trusted, xon.initialized]), [1, true, true]);
  await page.click('#b');
  eq(await page.evaluate(() => window.n), 2);
});

test('BOOT security: a person\'s click before the engine writes (allowed address); a script\'s click before the engine does not', async t => {
  t.fragment('/api/w', 'ok', FR);
  const page = await t.page('<button id="own" data-xon="@click#post:/api/w?own~>#out">own</button><button id="fake" data-xon="@click#post:/api/w?fake~>#out">fake</button><div id="out"></div>', { attrs: COLD, script: "xon.http.allowWrites('/api/');" });
  eq(await page.evaluate(() => xon.initialized), false);
  // a script clicks first (isTrusted false): queued, loads the engine, but it is nobody's gesture
  await page.evaluate(() => document.getElementById('fake').click());
  await t.until(page, () => xon.initialized);
  await page.waitForTimeout(300);
  eq(t.hitsFor(/fake/).length, 0, 'no write from a script\'s click made before the engine');
  const page2 = await t.page('<button id="own" data-xon="@click#post:/api/w?own~>#out">own</button><div id="out"></div>', { attrs: COLD, script: "xon.http.allowWrites('/api/');" });
  eq(await page2.evaluate(() => xon.initialized), false);
  await page2.click('#own');
  await t.until(page2, () => document.getElementById('out').textContent === 'ok');
  eq(t.hitsFor(/own/).length, 1, 'the person\'s own click before the engine wrote once');
});

test('BOOT security: without xon.http.allowWrites a queued click writes nothing', async t => {
  t.fragment('/api/w', 'ok', FR);
  const page = await t.page('<button id="own" data-xon="@click#post:/api/w?na~>#out">own</button><div id="out"></div>', { attrs: COLD });
  await page.click('#own');
  await t.until(page, () => xon.initialized);
  await page.waitForTimeout(300);
  eq(t.hitsFor(/na/).length, 0);
});

test('BOOT a link with data-confirm before the engine: the navigation is held; refused confirm = no navigation', async t => {
  t.fragment('/gone', '<p id="gone">gone</p>');
  const page = await t.page('<a id="del" href="/gone" data-confirm="Sure?" data-on-click="del">delete</a>', { attrs: COLD, script: "window.dels = 0; xon.use(function del() { window.dels++; });" });
  let asked = 0;
  page.on('dialog', d => { asked++; d.dismiss(); });
  await page.click('#del');
  await t.until(page, () => xon.initialized);
  await page.waitForTimeout(300);
  eq(asked, 1, 'the engine asked');
  eq(await page.evaluate(() => [location.pathname.indexOf('/t/') === 0, window.dels]), [true, 0]);
});

test('BOOT a plain link inside XON markup before the engine still navigates (the engine did not take it)', async t => {
  t.fragment('/next', '<!doctype html><title>n</title><p id="next">next</p>');
  const page = await t.page('<div data-on-click="seen"><a id="go" href="/next">next</a></div>', { attrs: COLD, script: "xon.use(function seen() { });" });
  await page.click('#go');
  await page.waitForURL('**/next');
  eq(await page.evaluate(() => !!document.getElementById('next')), true);
});

test('BOOT a form before the engine (slow network): held, then sent by the engine\'s rules (data-show-result-in)', async t => {
  t.fragment('/api/f', '<b id="res">done</b>', FR);
  t.slowPart('engine', 1500);
  const page = await t.page('<form id="f" action="/api/f" method="post" data-show-result-in="out"><input name="a" value="1"><button id="s">send</button></form><div id="out"></div>', { noWait: true, script: "xon.http.allowWrites('/api/');" });
  await t.until(page, () => window.xon && document.readyState === 'complete');
  eq(await page.evaluate(() => xon.initialized), false, 'the engine is still on its way');
  await page.click('#s');
  await t.until(page, () => !!document.getElementById('res'), null, 6000);
  eq(await page.evaluate(() => location.pathname.indexOf('/t/') === 0), true, 'no page load');
  eq(t.hitsFor(/\/api\/f/).length, 1);
});

test('BOOT a script\'s requestSubmit before the engine (slow network) is no gesture: refused and reported, as with the core', async t => {
  t.fragment('/api/g', '<b id="res">done</b>', FR);
  t.slowPart('engine', 1500);
  const page = await t.page('<form id="f" action="/api/g" method="post" data-show-result-in="out"><input name="a" value="1"><button id="s">send</button></form><div id="out"></div>', { noWait: true, script: "xon.http.allowWrites('/api/');" });
  await t.until(page, () => window.xon && document.readyState === 'complete');
  eq(await page.evaluate(() => [xon.initialized, !!document.getElementById('f').requestSubmit()]), [false, false]);
  // as with the core: not a person's submit - refused and reported, nothing is sent
  await t.until(page, () => xon.initialized && window.__errors.some(e => e.phase === 'security'), null, 6000);
  await page.waitForTimeout(300);
  eq(await page.evaluate(() => [location.pathname.indexOf('/t/') === 0, !!document.getElementById('res')]), [true, false]);
  eq(t.hitsFor(/\/api\/g/).length, 0);
});

// ---- XON 2.1.0 audits: S21-04/06/07 (security), C21-02/03/04/05/07/08/09/13 (correctness) --------------------
const TT = "script-src 'self'; object-src 'none'; require-trusted-types-for 'script'; trusted-types xon";
test('S21-04 the hand-over is the engine\'s only: a page script calling xon.__boot() gets nothing, the engine keeps the Trusted Types policy', async t => {
  t.fragment('/f/tt', '<b id="ttf">FRAG</b>', FR);
  t.slowPart('engine', 600);
  const page = await t.page('<div data-load="/f/tt"></div><ul id="l" data-each="s.items"><li>{n}</li></ul>', { noWait: true, csp: TT,
    script: "window.H = xon.__boot(); window.KEYS = Object.keys(xon).indexOf('__boot'); xon.data('s', { items: [{ n: 'row' }] });" });
  await t.until(page, () => !!document.getElementById('ttf') && document.querySelectorAll('#l li').length === 1, null, 5000);
  eq(await page.evaluate(() => [window.H, window.KEYS, xon.initialized, xon.security.trustedTypes, document.querySelector('#l li').textContent]), [null, -1, true, true, 'row']);
  eq(t.pageErrors, []);
});

test('S21-06 before the engine: a write through an object that inherits from a store lands on that object (as with the core)', async t => {
  const page = await t.page('<b>x</b>', { attrs: COLD, script: "var s = xon.data('s', { n: 'store' }); var child = Object.create(s); child.n = 'child'; window.R = [s.n, child.n, Object.prototype.hasOwnProperty.call(child, 'n')];" });
  eq(await page.evaluate(() => [xon.initialized, window.R]), [false, ['store', 'child', true]]);
});

test('S21-07 / C21-05 every function of the documented API (xon.d.ts) is there before the engine, and calling one does not throw', async t => {
  // the API interface of xon.d.ts: each method, with the namespace blocks it sits in
  const dts = fs.readFileSync(path.join(B.ROOT, 'xon.d.ts'), 'utf8'), body = dts.slice(dts.indexOf('interface Api {'), dts.indexOf('declare const xon'));
  const stack = [], paths = ['native.transition', 'native.yield'];
  body.split('\n').slice(1).forEach(line => {
    let m;
    if ((m = /^\s*(\w+)\??: (?:\(\(.*& )?\{\s*$/.exec(line))) stack.push(m[1]);
    else if (/^\s*\};?\s*$/.test(line)) stack.pop();
    else if ((m = /^\s*(\w+)\??(?:<[^>]*>)?\(/.exec(line))) paths.push(stack.concat(m[1]).join('.'));
  });
  assert(paths.length > 80 && paths.indexOf('http.request') > -1 && paths.indexOf('ui.open') > -1 && paths.indexOf('use.auto') > -1, 'parsed: ' + paths.length);
  const page = await t.page('<b id="b" data-on-click="x">b</b>', { attrs: COLD, script: '' });
  const r = await page.evaluate(paths => {
    const missing = paths.filter(p => typeof p.split('.').reduce((o, k) => o && o[k], window.xon) !== 'function');
    const out = { init: xon.initialized, missing, errors: [] };
    const tries = [() => xon.validate('<b>'), () => xon.http.request({ url: '/x' }), () => xon.ui.open('nope'), () => xon.security.setCsrfToken('t'), () => xon.native.transition(() => { }), () => xon.router.go('/t/'), () => xon.dom.show('#b'), () => typeof xon.native.reducedMotion];
    tries.forEach(f => { try { const v = f(); if (v && typeof v.then === 'function') v.then(undefined, () => { }); } catch (e) { out.errors.push(String(e)); } });
    return out;
  }, paths);
  eq(r, { init: false, missing: [], errors: [] });
});

test('C21-02 what the person typed and ticked before the engine stays (data-model takes it, it is not wiped)', async t => {
  t.slowPart('engine', 1500);
  const page = await t.page('<input id="nm" data-model="b.name"><input id="ok" type="checkbox" data-model="b.ok"><select id="sz" data-model="b.size"><option>s</option><option>m</option></select><b id="out" data-text="b.name"></b>', { noWait: true, script: "xon.data('b', { name: '', ok: false, size: 's' });" });
  await t.until(page, () => window.xon && document.readyState === 'complete');
  eq(await page.evaluate(() => xon.initialized), false);
  await page.fill('#nm', 'hello'); await page.check('#ok'); await page.selectOption('#sz', 'm');
  await t.until(page, () => xon.initialized, null, 6000);
  await page.waitForTimeout(150);
  eq(await page.evaluate(() => [document.getElementById('nm').value, document.getElementById('ok').checked, document.getElementById('sz').value, document.getElementById('out').textContent, xon.data('b').name, xon.data('b').ok, xon.data('b').size]),
    ['hello', true, 'm', 'hello', 'hello', true, 'm']);
});

test('C21-03 / C21-07 no engine (404): held links and forms work as plain HTML, reported once (xon:error, xon.onError)', async t => {
  t.slowPart('engine', 'missing');
  t.fragment('/f/next', '<!doctype html><title>n</title><p id="next">next</p>');
  const page = await t.page('<div data-on-click="seen"><a id="go" href="/f/next">next</a></div>', { noWait: true, attrs: 'data-parts="/nowhere/"', script: "window.seenErr = []; xon.onError(function (e) { seenErr.push(e.message); }); xon.use(function seen() { });" });
  await t.until(page, () => window.__errors.length > 0, null, 5000);
  eq(await page.evaluate(() => [window.__errors.length, window.seenErr.length, /XON233/.test(window.__errors[0].message)]), [1, 1, true]);
  await page.click('#go');
  await page.waitForURL('**/f/next');
  // a form held before the failure is sent the normal way when the engine can not come
  t.slowPart('engine', 'missing');
  t.fragment('/f/sent', '<!doctype html><title>s</title><p id="sent">sent</p>');
  const p2 = await t.page('<form id="f" action="/f/sent" data-show-result-in="out"><input name="a" value="1"><button id="s">send</button></form><div id="out"></div>', { noWait: true, attrs: COLD, script: '' });
  await t.until(p2, () => window.xon && document.readyState === 'complete');
  await p2.click('#s');
  await p2.waitForURL('**/f/sent?a=1');
  eq(await p2.evaluate(() => !!document.getElementById('sent')), true);
});

test('C21-04 a full queue drops no click: typing is kept per field, a click and a held link after 120 key events still run', async t => {
  t.slowPart('engine', 2500);
  t.fragment('/f/inner', '<!doctype html><title>i</title><p id="inner">inner</p>');
  const page = await t.page('<input id="nm" data-on-input="typed"><button id="inc" data-on-click="inc">+</button><div data-on-click="seen"><a id="lnk" href="/f/inner">in</a></div>', { noWait: true, script: "window.n = 0; window.typedN = 0; xon.use(function inc() { window.n++; }, function typed() { window.typedN++; }, function seen() { });" });
  await t.until(page, () => window.xon && document.readyState === 'complete');
  await page.click('#nm'); await page.keyboard.type('x'.repeat(40));
  await page.click('#inc');
  eq(await page.evaluate(() => xon.initialized), false, 'all of it before the engine');
  await t.until(page, () => xon.initialized && window.n === 1, null, 8000);
  eq(await page.evaluate(() => [window.n, document.getElementById('nm').value.length]), [1, 40]);
  await page.click('#lnk');
  await page.waitForURL('**/f/inner');
});

test('C21-08 a person\'s form held while the engine takes longer than 10 s is sent the normal way (not lost)', async t => {
  t.slowPart('engine', 10600);
  t.fragment('/api/late', '<!doctype html><title>l</title><p id="late">late</p>');
  const page = await t.page('<form id="f" action="/api/late" method="post" data-show-result-in="out"><input name="a" value="1"><button id="s">send</button></form><div id="out"></div>', { noWait: true, script: "xon.http.allowWrites('/api/');" });
  await t.until(page, () => window.xon && document.readyState === 'complete');
  await page.click('#s');
  await page.waitForURL('**/api/late', { timeout: 15000 });
  eq(await page.evaluate(() => !!document.getElementById('late')), true);
  eq(t.hitsFor(/\/api\/late/).map(h => h.method), ['POST'], 'one POST, by the browser');
});

test('BOOT a browser with no idle scheduling (Safari): the engine searches the page in slices and wires everything', async t => {
  fresh(t);
  // (no requestIdleCallback, no scheduler.postTask: the boot loads after a frame, the engine's search goes in slices)
  const head = '<script>window.requestIdleCallback = undefined; window.scheduler = undefined;</script>';
  let many = ''; for (let i = 0; i < 3000; i++) many += '<i data-on-click="hit" title="a &amp; &quot;b&quot;">x</i>';
  const page = await t.page('<div id="big">' + many + '</div><b id="n" data-text="s.n"></b><p id="c" data-class-on="s.on" data-attr-title="s.t">c</p><ul id="l" data-each="s.items"><li>{$name}</li></ul><span id="w" data-on-chosen="hit">w</span>', {
    csp: INLINE, head, noWait: true,
    script: "window.hits = 0; var s = xon.data('s', { n: 1, on: true, t: 'tt', items: [{ name: 'a' }] }); xon.use(function hit() { window.hits++; });"
  });
  await t.until(page, () => xon.initialized && !xon.boot, null, 5000);
  await t.until(page, () => document.getElementById('n').textContent === '1' && document.getElementById('c').classList.contains('on'), null, 3000);
  eq(await page.evaluate(() => [document.getElementById('c').title, document.querySelectorAll('#l li').length, document.querySelector('#l li').textContent]), ['tt', 1, 'a']);
  await page.evaluate(() => { document.getElementById('w').dispatchEvent(new CustomEvent('chosen', { bubbles: true })); document.querySelectorAll('#big i')[2999].click(); });
  eq(await page.evaluate(() => window.hits), 2);
  eq(t.pageErrors, []);
});

test('C21-09 / C21-13 before the engine: data-if content and row markup are not shown, a toggle says aria-expanded', async t => {
  t.slowPart('engine', 1200);
  const page = await t.page('<p id="if" data-if="w.show">secret</p><ul id="l" data-each="w.items"><li>{v}</li></ul><button id="tog" data-toggle="menu">m</button><nav id="menu" hidden>menu</nav>', { noWait: true, script: "xon.data('w', { show: true, items: [{ v: 'one' }] });" });
  await t.until(page, () => window.xon && document.readyState === 'complete');
  const vis = () => page.evaluate(() => [getComputedStyle(document.getElementById('if')).visibility, getComputedStyle(document.querySelector('#l li')).visibility, document.getElementById('tog').getAttribute('aria-expanded'), document.getElementById('tog').getAttribute('aria-controls'), xon.initialized]);
  await t.until(page, () => document.getElementById('tog').hasAttribute('aria-expanded'), null, 1000); // (set when the page is idle)
  eq(await vis(), ['hidden', 'hidden', 'false', 'menu', false]);
  await t.until(page, () => xon.initialized, null, 5000);
  await page.waitForTimeout(100);
  eq(await vis(), ['visible', 'visible', 'false', 'menu', true]);
  eq(await page.evaluate(() => document.querySelector('#l li').textContent), 'one');
});

test('BOOT budget: first click on the last of 1,000 elements, engine loaded in idle time', async t => {
  let html = ''; for (let i = 0; i < 1000; i++) html += '<button class="x" data-on-click="hit">b</button>';
  const page = await t.page(html, { csp: INLINE, script: 'window.n = 0; xon.use(function hit() { window.n++; });' });
  await t.until(page, () => xon.initialized);
  const r = await page.evaluate(() => { const b = document.querySelectorAll('.x'), t0 = performance.now(); b[999].click(); return [performance.now() - t0, window.n]; });
  eq(r[1], 1); check('bootFirstClickIdleMs', r[0], 'ms');
});

test('BOOT budget: first click on the last of 1,000 elements, cold engine (fetch + run + start + the queued click)', async t => {
  let html = ''; for (let i = 0; i < 1000; i++) html += '<button class="x" data-on-click="hit">b</button>';
  const runs = [];
  for (let k = 0; k < 5; k++) {
    const page = await t.page(html, { csp: INLINE, attrs: COLD, script: 'window.n = 0; xon.use(function hit() { window.n++; window.t1 = performance.now(); });' });
    eq(await page.evaluate(() => xon.initialized), false);
    await page.evaluate(() => { window.t0 = performance.now(); document.querySelectorAll('.x')[999].click(); });
    await t.until(page, () => window.n === 1);
    runs.push(await page.evaluate(() => window.t1 - window.t0));
    await page.close();
  }
  check('bootFirstClickColdMs', median(runs), 'ms');
});

if (ON) B.start().then(() => run({ label: 'browser/boot (' + B.BUILD + ')', context: B.context, after: B.stop }));
else console.log('browser/boot (' + B.BUILD + '): skipped (XON_BUILD=boot only)');
