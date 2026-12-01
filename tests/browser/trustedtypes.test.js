// Trusted Types (2.1.1): the one policy "xon" is narrow, on every build (source | min | dashboard | core | boot).
// Every page here is served with  require-trusted-types-for 'script'; trusted-types xon  - the browser then refuses
// every string that reaches innerHTML, DOMParser, script.src or script.text without the policy.
//   - createHTML / createScript: only what XON's own sanitizer / sink hands over at that moment - anything else XON255
//   - createScriptURL: only http(s) addresses of this site or of the xon script's site - anything else XON256
// and every normal feature still works under it (lists, includes, components, setHTML at every level, the
// sanitizer, entities, parts, boosted navigation).
const { test, run, assert, eq } = require('../lib/harness');
const B = require('../lib/browser');
const TT = "script-src 'self'; object-src 'none'; base-uri 'self'; require-trusted-types-for 'script'; trusted-types xon";
const MARK = { headers: { 'X-Xon-Fragment': '1' } };
const ready = (t, page) => t.until(page, () => window.xon && xon.initialized, null, 6000);

test('TT refused: markup and script text the policy was not handed by XON (XON255), other sites\' script addresses (XON256)', async t => {
  const page = await t.page('<p id="p">x</p>', { csp: TT, script: '' });
  await ready(t, page);
  const r = await page.evaluate(other => {
    const p = xon._.policy, out = {};
    const tryIt = f => { try { const v = f(); return 'ok:' + String(v); } catch (e) { return String(e && e.message || e).slice(0, 6); } };
    out.active = [xon.security.trustedTypes, !!p];
    out.html = tryIt(() => p.createHTML('<img src=x onerror="window.pwn=1">'));
    out.script = tryIt(() => p.createScript('window.pwn = 2'));
    out.cross = tryIt(() => p.createScriptURL(other + '/x.js'));
    out.js = tryIt(() => p.createScriptURL('javascript:window.pwn=3'));
    out.data = tryIt(() => p.createScriptURL('data:text/javascript,window.pwn=4'));
    out.blob = tryIt(() => p.createScriptURL('blob:' + location.origin + '/x'));
    out.same = tryIt(() => p.createScriptURL('/parts/xon.morph.js'));
    out.abs = tryIt(() => p.createScriptURL(location.origin + '/a.js'));
    // after XON used the policy (a sink ran), its hand-over is used up: the same string is still refused
    xon.dom.setHTML('#p', '<b>sanitized</b>');
    out.after = tryIt(() => p.createHTML('<b>sanitized</b>'));
    // the page can not make a second policy "xon" (or any other one: the directive names only xon)
    out.second = tryIt(() => trustedTypes.createPolicy('xon', { createHTML: s => s }));
    out.own = tryIt(() => trustedTypes.createPolicy('mine', { createHTML: s => s }));
    // and a plain string never reaches a sink
    out.raw = tryIt(() => { document.getElementById('p').innerHTML = '<i>raw</i>'; });
    out.pwn = window.pwn;
    return out;
  }, t.other);
  eq(r.active, [true, true]);
  eq([r.html, r.script, r.after], ['XON255', 'XON255', 'XON255']);
  eq([r.cross, r.js, r.data, r.blob], ['XON256', 'XON256', 'XON256', 'XON256']);
  eq([r.same, r.abs], ['ok:/parts/xon.morph.js', 'ok:' + t.base + '/a.js']);
  assert(r.second.indexOf('ok:') !== 0 && r.own.indexOf('ok:') !== 0 && r.raw.indexOf('ok:') !== 0, JSON.stringify(r));
  eq(r.pwn, undefined);
});

test('TT without the CSP directive: the policy keeps its rules (Chrome has trustedTypes anyway); a parts folder of another site is ignored (XON225), nothing is asked of it', async t => {
  const page = await t.page('<p>x</p>', { script: '' });
  const r = await page.evaluate(other => {
    const p = xon._.policy, tryIt = f => { try { return 'ok:' + String(f()); } catch (e) { return String(e.message).slice(0, 6); } };
    xon.config({ parts: other + '/evil/' });
    return xon.part('nothing-here-' + Date.now()).then(() => 'loaded', e => e.message.slice(0, 6)).then(m => [
      p ? [tryIt(() => p.createHTML('<b>x</b>')), tryIt(() => p.createScriptURL(other + '/x.js'))] : 'no policy', window.__errors[0] && window.__errors[0].message.slice(0, 6)]);
  }, t.other);
  // (a browser without Trusted Types has no policy: xon._.policy is null)
  if (r[0] !== 'no policy') eq(r[0], ['XON255', 'XON256']);
  eq(r[1], 'XON225');
  eq(t.hitsFor(/\/evil\//).length, 0);
});

test('TT a trusted include: same-site scripts run, another site\'s <script src> is refused (XON256, reported), the rest is inserted', async t => {
  t.fragment('/f/tt-ok.js', 'window.ttOk = (window.ttOk || 0) + 1;', { type: 'application/javascript' });
  const page = await t.page('<div id="a"></div>', { csp: TT, script: '' });
  await ready(t, page);
  await page.evaluate(other => xon.dom.setHTML('#a', '<p id="in">trusted</p><script src="/f/tt-ok.js"></script><script src="' + other + '/f/tt-ok.js"></script>', { level: 'trusted', scripts: true }), t.other);
  await t.until(page, () => window.ttOk === 1, null, 3000);
  await page.waitForTimeout(200);
  const r = await page.evaluate(() => [window.ttOk, document.getElementById('in').textContent, window.__errors.map(e => e.phase + ' ' + e.message.slice(0, 6))]);
  eq(r, [1, 'trusted', ['security XON256']]);
  eq(t.hitsFor(/tt-ok\.js/).length, 1, 'the other site was never asked');
  eq(t.pageErrors, []);
});

test('TT every normal feature works under require-trusted-types-for: lists, sanitizer, setHTML levels, entities, includes, parts', async t => {
  t.fragment('/f/tt-frag', '<b id="frag">FRAG <i>ok</i></b><img src="x" onerror="window.pwn=1">', MARK);
  t.fragment('/frag/tt-card.html', '<button id="cb" type="button" data-xon="@click$hello(\'card\')">card</button>', MARK);
  const page = await t.page(
    '<ul id="l" data-each="s.items" data-each-key="id"><li>{n}</li></ul>' +
    '<div id="load" data-load="/f/tt-frag"></div>' +
    '<div id="card" data-xon="#frag/tt-card"></div>' +
    '<p id="strict"></p><p id="tpl"></p><p id="tru"></p>' +
    '<button id="inc" type="button" data-on-click="add">add</button>',
    { csp: TT, script: "var s = xon.data('s', { items: [{ id: 1, n: 'a & b' }, { id: 2, n: '<i>two</i>' }] }); xon.use(function add() { s.items.push({ id: 3, n: 'three' }); }); xon.register('hello', function (w) { window.said = w; });" });
  await ready(t, page);
  await t.until(page, () => !!document.getElementById('frag') && !!document.getElementById('cb'), null, 4000);
  await page.click('#inc');
  await page.click('#cb');
  await t.until(page, () => document.querySelectorAll('#l li').length === 3 && window.said === 'card', null, 3000);
  const r = await page.evaluate(() => {
    xon.dom.setHTML('#strict', '<b>s</b><img src="x" onerror="window.pwn=2"><script>window.pwn=3</script>');
    xon.dom.setHTML('#tpl', '<span data-text="s.items.length">?</span>', { level: 'template' });
    xon.dom.setHTML('#tru', '<em id="tr">t</em>', { level: 'trusted' });
    const doc = xon._.parse('<title>T</title><p id="x">parsed</p><script>window.pwn=4</script>');
    return {
      rows: [].map.call(document.querySelectorAll('#l li'), li => li.innerHTML),
      frag: document.getElementById('frag').textContent, fragImg: document.querySelector('#load img') ? document.querySelector('#load img').hasAttribute('onerror') : 'no img',
      strict: document.getElementById('strict').innerHTML, tru: !!document.getElementById('tr'),
      sanitized: xon.security.sanitizeHTML('<a href="javascript:x()">l</a><b onclick="x()">b</b>'),
      entities: xon.security.decodeEntities('R&amp;D &lt;3'),
      parsed: [doc.title, doc.getElementById('x').textContent],
      pwn: window.pwn
    };
  });
  eq(r.rows, ['a &amp; b', '&lt;i&gt;two&lt;/i&gt;', 'three']);
  eq([r.frag, r.fragImg], ['FRAG ok', false]);
  eq([r.strict, r.tru], ['<b>s</b><img src="x">', true]);
  eq([r.sanitized, r.entities, r.parsed, r.pwn], ['<a>l</a><b>b</b>', 'R&D <3', ['T', 'parsed'], undefined]);
  await t.until(page, () => document.querySelector('#tpl span') && document.querySelector('#tpl span').textContent === '3', null, 2000);
  // a part is a script: loaded through the policy (same site)
  const part = await page.evaluate(() => xon.part('morph').then(p => typeof p, e => 'failed ' + e.message));
  eq(part, 'object');
  eq(await page.evaluate(() => window.__errors.map(e => e.message)), []);
  eq(t.pageErrors, []);
});

test('TT boosted navigation (the router reads the answer through the policy into an inert document)', async t => {
  const body = n => `<main id="main"><h1 id="h${n}">Page ${n}</h1></main>`;
  const page = await t.page(`<nav data-xon-boost="#main"><a id="l2" href="/t/SELF/p2">two</a></nav>${body(1)}`, { csp: TT, htmlAttrs: 'data-xon-layout="app"', title: 'One' });
  await ready(t, page);
  const self = t.id;
  t.fragment('/t/' + self + '/p2', `<!doctype html><html data-xon-layout="app"><head><title>Two</title></head><body><nav></nav>${body(2)}<script>window.pwn = 1;</script></body></html>`, { headers: { 'X-Xon-Layout': 'app' } });
  await page.evaluate(id => { document.getElementById('l2').setAttribute('href', '/t/' + id + '/p2'); window.kept = 1; }, self);
  await page.click('#l2');
  await page.waitForSelector('#h2');
  eq(await page.evaluate(() => [location.pathname.split('/').pop(), document.title, window.kept, window.pwn]), ['p2', 'Two', 1, undefined]);
  eq(t.pageErrors, []);
});

B.start().then(() => run({ label: 'browser/trustedtypes (' + B.BUILD + ')', context: B.context, after: B.stop }));
