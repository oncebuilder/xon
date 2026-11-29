// Includes, the request layer, the router and the lifecycle - in Chrome, under CSP script-src 'self'.
const { test, run, assert, eq } = require('../lib/harness');
const B = require('../lib/browser');
// a component (#name) becomes live markup only when the server marked it (or its folder is trusted by the script)
const MARK = { headers: { 'X-Xon-Fragment': '1' } };

const EVIL = `<p id="frag">fragment <b>content</b></p>
  <script>window.__pwned_frag_inline = 1;</script>
  <img src="/f/none.png" onerror="window.__pwned_frag_onerror = 1">
  <a id="jsl" href="javascript:window.__pwned_frag_href=1">link</a>
  <button id="fb" data-xon="@click$eval('window.__pwned_frag_binding=1')">eval</button>
  <button id="ok" data-xon="@click$hello('from fragment')">ok</button>`;

test('SEC-03 a component include is an author template: its data-xon is bound, nothing in it runs by itself', async t => {
  t.fragment('/frag/widget.html', EVIL, MARK);
  const page = await t.page(`<div id="host" data-xon="#frag/widget"></div>`, { script: `xon.register('hello', function (w) { window.said = w; });` });
  await page.waitForSelector('#frag');
  await page.click('#fb'); await page.click('#ok'); await page.click('#jsl').catch(() => {});
  await page.waitForTimeout(150);
  const r = await page.evaluate(() => ({ inline: window.__pwned_frag_inline, onerror: window.__pwned_frag_onerror, href: window.__pwned_frag_href, binding: window.__pwned_frag_binding, said: window.said,
    scripts: document.querySelectorAll('#host script').length, on: document.querySelector('#host img').hasAttribute('onerror'), jsl: document.getElementById('jsl').getAttribute('href') }));
  eq([r.inline, r.onerror, r.href, r.binding], [undefined, undefined, undefined, undefined], 'nothing executed');
  eq([r.said, r.scripts, r.on, r.jsl], ['from fragment', 0, false, null]);
  eq(t.pageErrors, []);
});

test('a TRUSTED include location runs its scripts (opt-in from application code, not from markup)', async t => {
  t.fragment('/layers/_page.html', `<p id="lp">layer</p><script>window.layerScript = (window.layerScript || 0) + 1;</script><script src="/f/ext.js"></script>`);
  t.fragment('/f/ext.js', `window.extScript = 1;`, { type: 'application/javascript' });
  t.fragment('/other/_page.html', `<p id="op">other</p><script>window.otherScript = 1;</script>`, MARK);
  const page = await t.page(`<div id="a" data-xon="#layers/_page"></div><div id="b" data-xon="#other/_page"></div>`, { attrs: 'data-trust="layers/"' });
  await page.waitForSelector('#lp'); await page.waitForSelector('#op');
  await t.until(page, () => window.extScript === 1, null, 3000).catch(() => {});
  // inline script in a trusted fragment is still subject to the page CSP (script-src 'self'): external scripts run
  eq(await page.evaluate(() => [window.extScript, window.otherScript, document.getElementById('a').getAttribute('data-layer')]), [1, null, 'page'].map(v => v === null ? undefined : v).map(v => v === undefined ? null : v));
});

test('COR-01 a failed include is requested exactly once, marks its host and reports one error', async t => {
  const page = await t.page(`<div id="host" data-xon="#frag/missing"></div><div id="h2" data-xon="#frag/missing2~>#h2"></div><p id="after" data-xon="@click$hi()">after</p>`, { script: `xon.register('hi', function () { window.hi = 1; });` });
  await page.waitForTimeout(700);
  eq(t.hitsFor(/\/frag\/missing\.html/).length, 1, 'one request, not a loop');
  eq(t.hitsFor(/\/frag\/missing2\.html/).length, 1);
  const r = await page.evaluate(() => ({ state: host.getAttribute('data-xon-state'), cls: host.classList.contains('xon-error'), errors: window.__errors.filter(e => e.phase === 'request').length, body: document.body.children.length }));
  eq([r.state, r.cls, r.errors], ['error', true, 2]);
  await page.evaluate(() => { xon.render(); xon.render('#host'); });
  await page.waitForTimeout(300);
  eq(t.hitsFor(/\/frag\/missing\.html/).length, 1, 'rendering again does not retry by itself');
  await page.click('#after'); eq(await page.evaluate(() => window.hi), 1, 'the rest of the page is bound');
});

test('COR-03 / SEC-07 file includes (.html .css .txt) work; content without a target never touches <body>', async t => {
  t.fragment('/part.html', `<b id="pb">part</b><script>window.__pwned_part=1</script><button data-xon="@click$x()" onclick="window.__pwned_part=2">b</button>`);
  t.fragment('/styles.css', `#styled { color: rgb(1, 2, 3); }`, { type: 'text/css' });
  t.fragment('/note.txt', `<i>plain</i> text`, { type: 'text/plain' });
  const page = await t.page(`<p id="keep">keep me</p><p id="styled">styled</p>
    <div data-xon="#part.html~>#slot"></div><div id="slot"></div><div data-xon="#styles.css"></div><div data-xon="#note.txt~>#txt"></div><div id="txt"></div>
    <div id="nt" data-xon="#part.html"></div><div data-xon="#photo.exe~>#slot2"></div><div id="slot2">untouched</div><p id="last" data-xon="@click$ok()">last</p>`, { script: `xon.register('ok', function () { window.ok = 1; });` });
  await page.waitForSelector('#pb');
  await t.until(page, () => getComputedStyle(document.getElementById('styled')).color === 'rgb(1, 2, 3)');
  await t.until(page, () => document.getElementById('txt').textContent.length > 0);
  await page.click('#last');
  const r = await page.evaluate(() => ({ keep: !!document.getElementById('keep'), slot: slot.innerHTML, txt: txt.textContent, slot2: slot2.textContent, ok: window.ok, pwned: window.__pwned_part, errors: window.__errors.map(e => e.phase + ':' + e.message) }));
  assert(r.keep && r.ok === 1, 'page intact and bound');
  assert(/<b id="pb">part<\/b>/.test(r.slot) && !/script|onclick|data-xon|button/i.test(r.slot), 'file content is strictly sanitized: ' + r.slot);
  eq([r.txt, r.slot2, r.pwned], ['<i>plain</i> text', 'untouched', undefined]);
  assert(r.errors.some(e => e.indexOf(B.code('needs a target')) > -1) && r.errors.some(e => B.codes('is not allowed').test(e) && /exe/.test(e)), r.errors.join(' | '));
  eq(t.pageErrors, []);
});

test('SEC-04 includes stay on this origin and inside xon.path: //host, other origins, ../ and odd schemes are refused', async t => {
  t.fragment('/remote.html', `<p id="remote">remote</p><script>window.__pwned_remote=1</script>`);
  t.fragment('/app/in.html', `<p id="in">inside</p>`, MARK);
  t.fragment('/secret.html', `<p id="secret">outside the base</p>`);
  const page = await t.page(`<div id="t0" data-xon="#in"></div>
    <div id="t1" data-xon="#//127.0.0.1:8162/remote"></div><div id="t2" data-xon="#../secret"></div><div id="t3" data-xon="#a/../../secret"></div>
    <div id="t4" data-xon="#/secret"></div><div id="t5"></div>`, { attrs: 'data-path="/app"' });
  await page.waitForSelector('#in');
  const viaApi = await page.evaluate(async (other) => {
    const out = [];
    for (const f of [other + '/remote', 'javascript:alert(1)', 'data:text/html,x', '%2e%2e/secret', 'a\\b']) out.push(await xon.include.load(f, '#t5'));
    xon.api = other + '/{file}.html'; out.push(await xon.include.load('remote', '#t5')); xon.api = '';
    return out.map(x => x === null);
  }, t.other);
  await page.waitForTimeout(200);
  eq(viaApi, [true, true, true, true, true, true]);
  eq(await page.evaluate(() => [!!document.getElementById('remote'), !!document.getElementById('secret'), window.__pwned_remote, window.__errors.filter(e => e.phase === 'security').length >= 4]), [false, false, null, true].map(v => v === null ? undefined : v).map(v => v === undefined ? null : v));
  eq(t.hitsFor(/^\/(remote|secret)/).length, 0, 'nothing outside the base or the origin was even requested');
  // explicit opt-in for another origin
  await page.evaluate((other) => { xon.config({ allowOrigins: [other] }); xon.api = other + '/{file}.html'; }, t.other);
  eq(await page.evaluate(() => xon.include.load('remote', '#t5').then(x => !!x)), false, 'cross-origin fetch without CORS still fails closed');
});

test('SEC-04 script includes need a trusted location; untrusted and cross-origin scripts are refused', async t => {
  t.fragment('/js/ok.js', `window.okLoaded = 1;`, { type: 'application/javascript' });
  t.fragment('/up/evil.js', `window.__pwned_script = 1;`, { type: 'application/javascript' });
  const page = await t.page(`<div data-xon="#up/evil.js"></div><div data-xon="#js/ok.js"></div>`, { attrs: 'data-trust="js/"', script: `xon.requireScript('//127.0.0.1:8162/up/evil.js').catch(function () { });` });
  await t.until(page, () => window.okLoaded === 1);
  eq(await page.evaluate(() => [window.okLoaded, window.__pwned_script === undefined, window.__errors.filter(e => e.phase === 'security').length >= 1]), [1, true, true]);
  eq(t.hitsFor(/evil\.js/).length, 0);
});
test('[full] SEC-04 script includes and data-require need a trusted location; cross-origin scripts are refused', async t => {
  t.fragment('/js/ok.js', `window.okLoaded = 1; window.mod = { init: function (el) { window.modInit = el.id; } };`, { type: 'application/javascript' });
  t.fragment('/up/evil.js', `window.__pwned_script = 1;`, { type: 'application/javascript' });
  const page = await t.page(`<div data-xon="#up/evil.js"></div><div id="r1" data-require="/up/evil.js" data-load="mod.init"></div>
    <div id="r2" data-require="//127.0.0.1:8162/up/evil.js"></div><div id="r3" data-require="/js/ok.js" data-load="mod.init"></div><div data-xon="#js/ok.js"></div>`, { attrs: 'data-trust="js/"', script: `xon.allow('mod', { auto: ['init'] });` });
  await t.until(page, () => window.modInit === 'r3');
  eq(await page.evaluate(() => [window.okLoaded, window.__pwned_script, window.__errors.filter(e => e.phase === 'security').length]), [1, null, 3].map(v => v === null ? undefined : v).map(v => v === undefined ? null : v));
  eq(t.hitsFor(/evil\.js/).length, 0);
});

test('COR-11 one request per target: the last one wins, the same GET is shared, aria-busy while loading, events fire', async t => {
  t.fragment('/slow.html', `<p id="slow">slow</p>`, { delay: 400 });
  t.fragment('/fast.html', `<p id="fast">fast</p>`, { delay: 30 });
  const page = await t.page(`<button id="s" data-xon="@click#slow.html~>#out">slow</button><button id="f" data-xon="@click#fast.html~>#out">fast</button><div id="out">start</div>`, {
    script: `window.ev = []; ['xon:before-request', 'xon:after-swap'].forEach(function (n) { document.addEventListener(n, function (e) { window.ev.push(n + ' ' + e.detail.url.replace(/^.*\\//, '')); }); });`
  });
  await page.click('#s'); await page.click('#s');
  eq(await page.evaluate(() => [out.getAttribute('aria-busy'), out.classList.contains('xon-loading'), s.getAttribute('aria-busy')]), ['true', true, 'true']);
  await page.click('#f');
  await page.waitForSelector('#fast');
  await page.waitForTimeout(600);
  const r = await page.evaluate(() => ({ html: out.textContent, busy: out.getAttribute('aria-busy'), loading: out.classList.contains('xon-loading'), sBusy: s.getAttribute('aria-busy'), ev: window.ev }));
  eq([r.html, r.busy, r.loading, r.sBusy], ['fast', null, false, null], 'the slow answer did not overwrite the newer one');
  eq(t.hitsFor(/slow\.html/).length, 1, 'two identical GETs in flight are one request');
  eq(r.ev.filter(e => /after-swap/.test(e)), ['xon:after-swap fast.html']);
});

test('swap strategies and a cancelable xon:before-request (headers can be added)', async t => {
  t.fragment('/row.html', (req) => `<li class="row">row ${req.headers['x-extra'] || ''}</li>`);
  const page = await t.page(`<ul id="list"><li class="row">first</li></ul><div id="wrap"><span id="rep">replace me</span></div>
    <button id="ap" data-xon="@click#row.html~>#list|append">a</button><button id="pre" data-xon="@click#row.html~>#list|prepend">p</button>
    <button id="bef" data-xon="@click#row.html~>#list|before">b</button><button id="rp" data-xon="@click#row.html~>#rep|replace">r</button>
    <button id="no" data-xon="@click#row.html~>#blocked">n</button><div id="blocked">blocked</div>`, {
    script: `document.addEventListener('xon:before-request', function (e) { if (e.detail.target && e.detail.target.id === 'blocked') e.preventDefault(); e.detail.headers['X-Extra'] = 'x'; });`
  });
  for (const id of ['ap', 'pre', 'bef', 'rp', 'no']) { await page.click('#' + id); await page.waitForTimeout(80); }
  const r = await page.evaluate(() => ({ list: [...document.querySelectorAll('#list li')].map(li => li.textContent), before: list.previousElementSibling.textContent, wrap: wrap.innerHTML, blocked: blocked.textContent }));
  eq(r.list, ['row x', 'first', 'row x']); eq(r.before, 'row x'); eq(r.wrap, '<li class="row">row x</li>'); eq(r.blocked, 'blocked');
  const sent = t.hitsFor(/row\.html/).pop().headers;
  eq([sent['x-xon-request'], sent['x-extra']], ['1', 'x']);
});

test('COR-09 / COR-10 include + "~/" pushes the link\'s href; Back and Forward restore the content', async t => {
  t.fragment('/layers/_home.html', `<h1 id="home">Home</h1>`, MARK); t.fragment('/layers/_features.html', `<h1 id="features">Features</h1>`, MARK); t.fragment('/layers/_play.html', `<h1 id="play">Play</h1>`, MARK);
  const page = await t.page(`<nav><a id="f" href="/features" data-xon="@click#layers/_features~>#content~/">Features</a><a id="p" href="/playground" data-xon="@click#layers/_play~>#content~/play-ground">Play</a></nav>
    <div id="content" data-xon="#layers/_home"></div>`);
  await page.waitForSelector('#home');
  const start = page.url();
  await page.click('#f'); await page.waitForSelector('#features');
  eq(new URL(page.url()).pathname, '/features');
  await page.click('#p'); await page.waitForSelector('#play');
  eq(new URL(page.url()).pathname, '/play-ground');
  await page.goBack(); await page.waitForSelector('#features');
  eq(new URL(page.url()).pathname, '/features');
  await page.goForward(); await page.waitForSelector('#play');
  await page.goBack(); await page.goBack();
  await page.waitForSelector('#home');
  eq(page.url(), start, 'back at the first page (restored by a reload of that URL)');
});

test('COR-10 boosted navigation: fragment request, swap, URL, title, active link, focus, announcement, Back with scroll', async t => {
  const body = n => `<main id="main"><h1 id="h${n}">Page ${n}</h1><div style="height:3000px">tall</div><a id="deep${n}" href="/t/SELF/p${n === 1 ? 2 : 1}">next</a></main>`;
  const shell = n => `<nav id="nav" data-xon-boost="#main"><a id="l1" href="/t/SELF/p1">one</a><a id="l2" href="/t/SELF/p2">two</a><a id="ext" href="https://example.com/">ext</a><a id="blank" href="/t/SELF/p2" target="_blank">blank</a></nav>${body(n)}`;
  const page = await t.page(shell(1), { title: 'Start', htmlAttrs: 'data-xon-layout="app"' });
  const self = t.id;
  // the server answers a boosted request (X-Xon-Fragment) with the fragment only, anything else with a full document
  // p2: the server answers the boosted request with a marked fragment; p1 answers with a full document of the same layout
  t.fragment('/t/' + self + '/p2', (req) => req.headers['x-xon-fragment'] ? body(2).replace(/SELF/g, self) : `<!doctype html><html data-xon-layout="app"><head><title>Two full</title></head><body>${shell(2).replace(/SELF/g, self)}</body></html>`, { headers: { 'X-Xon-Title': encodeURIComponent('Page Two'), 'X-Xon-Fragment': '1' } });
  t.fragment('/t/' + self + '/p1', () => `<!doctype html><html data-xon-layout="app"><head><title>Page One</title></head><body><nav></nav><main id="main"><h1 id="h1">Page 1 again</h1><div style="height:3000px">tall</div></main><script src="/never.js"></script></body></html>`, { headers: { 'X-Xon-Layout': 'app' } });
  await page.evaluate((id) => { document.querySelectorAll('a').forEach(a => a.setAttribute('href', a.getAttribute('href').replace('SELF', id))); window.notReloaded = 1; }, self);
  await page.evaluate(() => window.scrollTo(0, 500));
  await page.click('#l2'); await page.waitForSelector('#h2');
  let r = await page.evaluate(() => ({ path: location.pathname, title: document.title, kept: window.notReloaded, active: document.querySelector('#l2').getAttribute('aria-current'), cls: l2.classList.contains('xon-active'), other: l1.getAttribute('aria-current'), focus: document.activeElement.id, live: (document.getElementById('xon-announcer') || {}).textContent, y: window.pageYOffset }));
  eq(r, { path: '/t/' + self + '/p2', title: 'Page Two', kept: 1, active: 'page', cls: true, other: null, focus: 'main', live: 'Page Two', y: 0 });
  eq(t.hitsFor(new RegExp('/t/' + self + '/p2')).pop().headers['x-xon-fragment'], '1');
  await page.evaluate(() => window.scrollTo(0, 800));
  // a link inside the swapped content is boosted only when it is inside a boost container: this one is not
  await page.evaluate(() => document.getElementById('l1').click()); /* no auto-scroll by the test driver */ await t.until(page, () => !!document.getElementById('h1') && document.getElementById('h1').textContent.indexOf('again') > -1);
  r = await page.evaluate(() => ({ path: location.pathname, title: document.title, kept: window.notReloaded, scripts: document.querySelectorAll('main script').length }));
  eq(r, { path: '/t/' + self + '/p1', title: 'Page One', kept: 1, scripts: 0 }, 'a full-document answer: only the target part is taken');
  await page.goBack(); await page.waitForSelector('#h2');
  await t.until(page, () => window.pageYOffset === 800, null, 2000).catch(() => {});
  eq(await page.evaluate(() => [location.pathname.split('/').pop(), window.pageYOffset, window.notReloaded]), ['p2', 800, 1], 'Back re-requested the page and restored the scroll position');
  eq(t.pageErrors, []);
});

test('router: layout marker mismatch falls back to a full load; a navigate hook can take over; SEC-10 paths are normalized', async t => {
  const page = await t.page(`<nav data-xon-boost="#main"><a id="o" href="/f/otherlayout">other</a><a id="h" href="/f/hooked">hook</a></nav><main id="main">here</main>`, { htmlAttrs: 'data-xon-layout="app"' });
  t.fragment('/f/otherlayout', `<main id="main">other layout</main>`, { headers: { 'X-Xon-Layout': 'admin' } });
  t.fragment('/f/hooked', `<main id="main">never used</main>`);
  const sec = await page.evaluate(() => ({
    a: xon.router.normalize('/..//127.0.0.1:8162/evil'), b: xon.router.normalize('//127.0.0.1:8162/evil'), c: xon.router.normalize('javascript:alert(1)'), d: xon.router.normalize('https://example.com/x'),
    e: xon.router.normalize('/ok/path?x=1#y'), pushed: xon.router.push('//127.0.0.1:8162/evil'), still: location.pathname
  }));
  eq([sec.a, sec.b, sec.c, sec.d, sec.e, sec.pushed], ['/127.0.0.1:8162/evil', null, null, null, '/ok/path?x=1#y', false]);
  await page.evaluate(() => { window.mark = 1; window.navs = []; xon.router.on('navigate', function (nav) { window.navs.push(nav.trigger + ' ' + nav.path); if (/hooked/.test(nav.path)) { document.getElementById('main').textContent = 'loaded by the hook'; return false; } }); });
  await page.click('#h');
  eq(await page.evaluate(() => [main.textContent, location.pathname, window.navs]), ['loaded by the hook', sec.still, ['boost /f/hooked']]);
  eq(t.hitsFor(/\/f\/hooked/).length, 0, 'the hook took the navigation over');
  await page.click('#o'); await page.waitForURL('**/f/otherlayout');
  eq(await page.evaluate(() => [window.mark, location.pathname]), [null, '/f/otherlayout'].map(v => v === null ? undefined : v).map(v => v === undefined ? null : v));
});

test('COR-18 lifecycle: inserted content is bound without a call, removed content is torn down, render and init are idempotent', async t => {
  t.fragment('/slowpart.html', `<p>late</p>`, { delay: 300 });
  const page = await t.page(`<div id="root"></div>`, { script: `window.log = []; xon.register('hi', function (w) { window.log.push(w); }); xon.store('lc', { n: 1 });` });
  await page.evaluate(() => { root.innerHTML = '<button id="dyn" data-xon="@click$hi(\'dyn\')">dyn</button><span id="bound" data-xon=":text(lc.n)"></span><input id="deb" data-xon="@input.debounce(5000)$hi(\'never\')"><div id="pending" data-xon="#slowpart.html~>#pending"></div>'; });
  await page.waitForTimeout(50);
  eq(await page.textContent('#bound'), '1', 'bound by the observer');
  await page.evaluate(() => { xon.init(); xon.init(); xon.render(); xon.render('#root'); xon.mount(document.getElementById('dyn')); });
  await page.click('#dyn');
  eq(await page.evaluate(() => window.log), ['dyn'], 'bound exactly once');
  await page.type('#deb', 'x');
  const before = await page.evaluate(() => ({ live: xon.binder.live(), destroyed: xon.binder.stats.destroyed }));
  assert(before.live >= 2, 'elements that own effects / timers are tracked: ' + before.live);
  await page.evaluate(() => { root.innerHTML = ''; });
  await page.waitForTimeout(500);
  const after = await page.evaluate(() => { xon.store('lc').n = 2; xon.flush(); return { live: xon.binder.live(), destroyed: xon.binder.stats.destroyed, log: window.log }; });
  eq([after.live, after.destroyed - before.destroyed >= 2, after.log], [0, true, ['dyn']], 'effects stopped, the debounce timer cleared');
  eq(t.pageErrors, []);
});

test('COR-18 no leaks over 200 navigations: scopes, listeners and effects stay flat', async t => {
  let n = 0;
  t.fragment('/view.html', () => `<section><h2>view ${++n}</h2><button data-xon="@click$hi()">b</button><span data-xon=":text(nav.count)"></span><i data-xon=":class(on, nav.on) @mouseover.debounce(50)$hi()"></i><input data-xon=":model(nav.q)"></section>`, MARK);
  const page = await t.page(`<button id="go" data-xon="@click#view~>#view">go</button><div id="view"></div>`, { script: `xon.register('hi', function () { }); xon.store('nav', { count: 0, on: true, q: '' });` });
  const sample = () => page.evaluate(() => ({ live: xon.binder.live(), els: document.querySelectorAll('*').length }));
  const cycle = async times => { for (let i = 0; i < times; i++) { await page.evaluate(() => new Promise(r => { document.addEventListener('xon:after-swap', () => r(), { once: true }); document.getElementById('go').click(); })); } await page.waitForTimeout(60); };
  await cycle(10);
  const a = await sample();
  await cycle(200);
  const b = await sample();
  const st = await page.evaluate(() => { xon.store('nav').count++; xon.flush(); return { text: document.querySelector('#view span').textContent, stats: xon.binder.stats }; });
  eq([b.live, b.els], [a.live, a.els], 'same number of live scopes and DOM nodes after 200 more navigations');
  eq(st.text, '1');
  assert(st.stats.destroyed >= 200 * 3, 'old views were torn down: ' + st.stats.destroyed);
});

test('rewriting data-xon rebinds the element (old handlers are removed)', async t => {
  const page = await t.page(`<button id="b" data-xon="@click$hi('one')">b</button>`, { script: `window.log = []; xon.register('hi', function (w) { window.log.push(w); });` });
  await page.click('#b');
  await page.evaluate(() => { b.setAttribute('data-xon', "@click$hi('two')"); xon.render(b); });
  await page.click('#b');
  eq(await page.evaluate(() => window.log), ['one', 'two']);
});

B.start().then(() => run({ label: 'browser/includes (' + (process.env.XON_BUILD || 'source') + ')', context: B.context, after: B.stop }));
