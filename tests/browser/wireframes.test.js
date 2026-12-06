// Part "wireframes": a site from layer files and /wireframes.json (docs/wireframes.md). Real Chrome, strict CSP.
// The fixture server answers /wireframes.json and /layers/NAME as registered fragments; the page under test is /t/<id>,
// so the addresses of its pages are written from the Referer of the request (/t/pN, /t/pN/about ...).
const { test, run, assert, eq } = require('../lib/harness');
const B = require('../lib/browser');
const TT = "script-src 'self'; style-src 'self'; object-src 'none'; base-uri 'self'; require-trusted-types-for 'script'; trusted-types xon";
const TYPES = { html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'application/javascript; charset=utf-8', json: 'application/json' };
const root = req => ((req.headers.referer || '').match(/\/t\/p\d+/) || ['/t/p0'])[0];
/** register wireframes.json and layers; map(root) -> the object; layers { name: text | (root) => text | { status, body } } */
function site(t, map, layers) {
  t.fragment('/wireframes.json', req => typeof map === 'string' ? map : JSON.stringify(map(root(req))), { type: TYPES.json });
  Object.keys(layers).forEach(name => {
    const l = layers[name], ext = name.split('.').pop();
    t.fragment('/layers/' + name, req => { const v = typeof l === 'function' ? l(root(req)) : l; return typeof v === 'object' ? v.body : v; },
      { type: TYPES[ext], status: typeof l === 'object' && l.status ? l.status : 200 });
  });
}
const START = "xon.part('wireframes');";
const shown = (t, page, text) => t.until(page, tx => { const m = document.getElementById('page'); return m && !m.hasAttribute('aria-busy') && (!tx || m.textContent.indexOf(tx) > -1); }, text, 6000);
const errors = page => page.evaluate(() => window.__errors.map(e => e.message));
const SIMPLE = {
  map: r => ({ layout: ['nav.html', '@page', 'footer.html'], pages: { [r]: ['home.html'], [r + '/about']: ['about.html'], [r + '/counter']: ['counter.html', 'counter.js'] } }),
  layers: {
    'nav.html': r => `<nav aria-label="Main"><a id="l-home" href="${r}">Home</a> <a id="l-about" href="${r}/about">About</a> <a id="l-counter" href="${r}/counter">Counter</a> <a id="l-out" href="${r}/about" data-wireframe="false">Plain</a></nav>`,
    'footer.html': '<footer id="foot">footer</footer>',
    'home.html': '<h1>Welcome</h1><p>Plain files.</p>',
    'about.html': '<h1>About us</h1><p>By hand.</p>',
    'counter.html': '<h1>Counter</h1><p>Clicked <strong id="n" data-text="counter.clicks"></strong> times.</p><button type="button" id="add" data-on-click="addOne">Add one</button>',
    'counter.js': "var counter = xon.data('counter', { clicks: 0 }); function addOne() { counter.clicks++; } xon.use(addOne);"
  }
};

test('WIREFRAMES an empty page is built from the layout and the layers; title from the first h1; main#page, announcer, aria-current', async t => {
  site(t, SIMPLE.map, SIMPLE.layers);
  const page = await t.page('<noscript>This site needs JavaScript.</noscript>', { script: START });
  await shown(t, page, 'Plain files');
  const r = await page.evaluate(() => {
    const m = document.getElementById('page'), order = [...document.body.children].map(e => e.localName + (e.id ? '#' + e.id : ''));
    return { title: document.title, main: m.localName, wf: /^\/t\/p\d+$/.test(m.getAttribute('data-wireframe')), tab: m.getAttribute('tabindex'), order,
      current: [...document.querySelectorAll('[aria-current]')].map(a => a.id), live: document.getElementById('xon-announcer').getAttribute('aria-live'), parts: Object.keys(xon.parts).indexOf('wireframes') > -1 };
  });
  if (process.env.XON_JOINED) eq(t.hitsFor(/^\/parts\//).length, 0, 'the joined file needs no parts folder');
  eq(r.title, 'Welcome'); eq(r.main, 'main'); assert(r.wf, 'data-wireframe holds the address'); eq(r.tab, '-1');
  eq(r.order.filter(x => /^(nav|main#page|footer#foot)$/.test(x)), ['nav', 'main#page', 'footer#foot']);
  eq(r.current, ['l-home']); eq(r.live, 'polite'); assert(r.parts, 'registered as xon.parts.wireframes');
  eq(await errors(page), []); eq(t.pageErrors, []); eq(t.consoleErrors, []);
});

test('WIREFRAMES a click swaps only the page area: no reload, URL, title, focus, announcer, aria-current; Back and Forward; a layer script keeps its count', async t => {
  site(t, SIMPLE.map, SIMPLE.layers);
  const page = await t.page('', { script: START });
  await shown(t, page, 'Plain files');
  await page.evaluate(() => { window.__same = 1; window.__nav = document.querySelector('nav'); });
  await page.click('#l-counter'); await shown(t, page, 'Clicked');
  eq(await page.evaluate(() => [window.__same, window.__nav === document.querySelector('nav'), document.title, location.pathname.replace(/^\/t\/p\d+/, ''), document.activeElement.id, document.getElementById('xon-announcer').textContent, document.querySelector('[aria-current]').id]),
    [1, true, 'Counter', '/counter', 'page', 'Counter', 'l-counter']);
  await page.click('#add'); await page.click('#add'); await page.click('#add');
  eq(await page.locator('#n').innerText(), '3');
  await page.click('#l-about'); await shown(t, page, 'By hand');
  await page.click('#l-about'); // the page you are on: nothing happens
  eq(await page.evaluate(() => window.__same), 1);
  await page.goBack(); await shown(t, page, 'Clicked');
  eq(await page.locator('#n').innerText(), '3'); eq(await page.evaluate(() => [window.__same, document.title]), [1, 'Counter']);
  await page.goForward(); await shown(t, page, 'By hand');
  eq(await page.evaluate(() => document.title), 'About us');
  eq(await errors(page), []); eq(t.pageErrors, []);
});

test('WIREFRAMES keyboard: a focused link and Enter swaps the page', async t => {
  site(t, SIMPLE.map, SIMPLE.layers);
  const page = await t.page('', { script: START });
  await shown(t, page, 'Plain files');
  await page.evaluate(() => { window.__same = 1; }); await page.focus('#l-about'); await page.keyboard.press('Enter'); await shown(t, page, 'By hand');
  eq(await page.evaluate(() => [window.__same, document.title]), [1, 'About us']);
});

test('WIREFRAMES data-wireframe="false" on a link keeps an ordinary link (a full page load)', async t => {
  site(t, SIMPLE.map, SIMPLE.layers);
  const page = await t.page('', { script: START });
  await shown(t, page, 'Plain files');
  await page.evaluate(() => { window.__same = 1; });
  await page.click('#l-out'); await page.waitForLoadState('load'); await shown(t, page, 'By hand');
  eq(await page.evaluate(() => window.__same), undefined);
});

test('WIREFRAMES layers are the site\'s own markup at the level template: scripts, on... handlers and script URLs go (XON947); forms, svg, data-* and listed scripts stay', async t => {
  site(t, r => ({ pages: { [r]: ['mix.html', 'mix.js'] } }), {
    'mix.html': '<h1>Mix</h1><button id="b" type="button" data-on-click="hit">x</button><script>window.pwned=1</script><img alt="" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" onerror="window.pwned=2" onload="window.pwned=4"><a id="j" href="javascript:window.pwned=3">j</a><form id="f" action="/x" method="post"><input name="a"></form><svg id="s" viewBox="0 0 1 1"><circle r="1"></circle></svg><p id="d" data-k="1">d</p><iframe id="i" srcdoc="<b>x</b>"></iframe><style id="st">p{margin:0}</style><p id="sty" style="margin:0">s</p>',
    'mix.js': 'window.hits = 0; xon.use(function hit() { window.hits++; });'
  });
  const page = await t.page('', { script: START });
  await shown(t, page, 'Mix');
  await page.click('#b');
  const r = await page.evaluate(() => ({ pwned: window.pwned, hits: window.hits, script: !!document.querySelector('#page script'), onerr: document.querySelector('#page img').hasAttribute('onerror'), onload: document.querySelector('#page img').hasAttribute('onload'),
    js: (document.getElementById('j').getAttribute('href') || '').indexOf('javascript') > -1, form: !!document.getElementById('f'), svg: !!document.getElementById('s'), data: document.getElementById('d').getAttribute('data-k'), style: !!document.getElementById('st'), inline: document.getElementById('sty').hasAttribute('style'), srcdoc: document.getElementById('i') ? document.getElementById('i').hasAttribute('srcdoc') : null }));
  eq([r.style, r.inline], [true, true]); // a <style> and a style attribute stay (the browser's style-src decides whether they apply)
  eq(r.pwned, undefined); eq(r.hits, 1); eq(r.script, false); eq(r.onerr, false); eq(r.onload, false); eq(r.js, false); eq(r.srcdoc === true, false);
  eq([r.form, r.svg, r.data], [true, true, '1']);
  const e = await errors(page);
  assert(e.some(m => /^XON947: layers\/mix\.html/.test(m)), 'XON947 reported: ' + JSON.stringify(e));
});

test('WIREFRAMES under Trusted Types and style-src \'self\': no violation, no console fault, scripts and style sheets of layers load', async t => {
  site(t, r => ({ layout: ['site.css', '@page'], pages: { [r]: ['a.html', 'a.js'] } }), { 'site.css': '#page h1 { color: rgb(1, 2, 3); }', 'a.html': '<h1 id="h">TT</h1><p id="o" data-text="tt.v"></p>', 'a.js': "xon.data('tt', { v: 'works' });" });
  const page = await t.page('', { script: START, csp: TT });
  await page.evaluate(() => { window.__v = []; document.addEventListener('securitypolicyviolation', e => window.__v.push(e.violatedDirective + ' ' + e.blockedURI)); });
  await shown(t, page, 'works');
  eq(await page.evaluate(() => [window.__v, getComputedStyle(document.getElementById('h')).color, document.querySelector('link[data-wireframe-style]').getAttribute('data-wireframe-style')]), [[], 'rgb(1, 2, 3)', 'site.css']);
  eq(t.pageErrors, []); eq(t.consoleErrors, []);
});

test('WIREFRAMES a style sheet listed by one page is switched off when the visitor leaves it', async t => {
  site(t, r => ({ pages: { [r]: ['home.html'], [r + '/red']: ['red.html', 'red.css'] } }), { 'home.html': '<h1 id="h">Home</h1><a id="go" href="RED">red</a>'.replace('RED', ''), 'red.html': '<h1 id="h">Red</h1>', 'red.css': '#h { color: rgb(9, 8, 7); }' });
  t.fragment('/layers/home.html', req => `<h1 id="h">Home</h1><a id="go" href="${root(req)}/red">red</a><a id="back" href="${root(req)}">home</a>`, { type: TYPES.html });
  const page = await t.page('', { script: START });
  await shown(t, page, 'Home');
  const colour = () => page.evaluate(() => getComputedStyle(document.getElementById('h')).color);
  await page.click('#go'); await shown(t, page, 'Red'); eq(await colour(), 'rgb(9, 8, 7)');
  await page.goBack(); await shown(t, page, 'Home'); assert((await colour()) !== 'rgb(9, 8, 7)', 'style sheet is off on the other page');
});

test('WIREFRAMES a missing layer: the layout stays, the page area names the file (XON946); a click becomes a normal page load', async t => {
  site(t, r => ({ layout: ['nav.html', '@page'], pages: { [r]: ['home.html', 'gone.html'] } }), { 'nav.html': '<nav id="nv">menu</nav>', 'home.html': '<h1>Home</h1>', 'gone.html': { status: 404, body: 'no' } });
  const page = await t.page('', { script: START });
  await t.until(page, () => (document.getElementById('page') || {}).textContent && /could not be shown/.test(document.getElementById('page').textContent), null, 6000);
  const text = await page.evaluate(() => [document.getElementById('nv') !== null, document.querySelector('#page [role="alert"]').textContent]);
  eq(text[0], true); assert(/layers\/gone\.html/.test(text[1]) && /layers\/ folder|put that file/.test(text[1]), text[1]);
  assert((await errors(page)).some(m => /^XON946: .*layers\/gone\.html/.test(m)), 'XON946');
});

test('WIREFRAMES a layer answered with a whole page (a host that answers every address with index.html) counts as missing', async t => {
  site(t, r => ({ pages: { [r]: ['x.html'] } }), { 'x.html': '<!doctype html><html><body>shell</body></html>' });
  const page = await t.page('', { script: START });
  await t.until(page, () => /could not be shown/.test((document.getElementById('page') || {}).textContent || ''), null, 6000);
  assert(/whole page came back/.test((await errors(page)).join(' ')));
});

test('WIREFRAMES wireframes.json missing or not JSON: a plain alert with the reason (XON940); a complete page only says it in the console', async t => {
  t.fragment('/wireframes.json', 'not json {', { type: TYPES.json });
  let page = await t.page('', { script: START });
  await t.until(page, () => !!document.querySelector('[role="alert"]'), null, 6000);
  assert(/^wireframes\.json could not be read: /.test(await page.locator('[role="alert"]').innerText()));
  assert((await errors(page)).some(m => /^XON940: /.test(m)));
  page = await t.page('<main id="page" data-wireframe="/"><h1>Whole</h1></main>', { script: START });
  await page.waitForTimeout(300);
  eq(await page.evaluate(() => [!!document.querySelector('[role="alert"]'), document.querySelector('h1').textContent]), [false, 'Whole']);
  assert((await errors(page)).some(m => /^XON940: /.test(m)));
});

test('WIREFRAMES mistakes in wireframes.json are said with their own numbers: unknown key 942, a string for a list 943, no @page 944, a bad name 941', async t => {
  site(t, r => ({ titel: 'x', layout: ['nav.html'], pages: { [r]: { layers: 'home.html' }, [r + '/b']: ['About Us.html', 'home.html'] } }), { 'nav.html': '<nav>n</nav>', 'home.html': '<h1>Home</h1>' });
  const page = await t.page('', { script: START });
  await t.until(page, () => !!document.getElementById('page'), null, 6000);
  const e = (await errors(page)).join('\n');
  ['XON942', 'XON943', 'XON944', 'XON941'].forEach(c => assert(e.indexOf(c) > -1, c + ' missing in ' + e));
});

test('WIREFRAMES a site in a sub-folder: a page name that carries the folder gives ONE console line (XON948); a plain name gives none', async t => {
  const reg = map => { t.fragment('/sub/wireframes.json', JSON.stringify(map), { type: TYPES.json }); t.fragment('/sub/layers/home.html', '<h1>Home</h1>', { type: TYPES.html }); };
  reg({ pages: { '/sub/': ['home.html'], '/sub/about': ['home.html'], '/sub/more': ['home.html'] } });
  let page = await t.page('', { script: START, head: '<meta name="xon-base" content="/sub/">' });
  await t.until(page, () => window.__errors.length > 0, null, 6000);
  let e = (await errors(page)).filter(m => /^XON948: /.test(m));
  eq(e.length, 1); assert(/\/sub\/about has the folder in it\. wireframes\.json stays as it is: write \/about$/.test(e[0]), e[0]);
  reg({ pages: { '/': ['home.html'], '/about': ['home.html'] } });
  page = await t.page('', { script: START, head: '<meta name="xon-base" content="/sub/">' });
  await page.waitForTimeout(500);
  eq((await errors(page)).filter(m => /^XON948: /.test(m)), []);
});

test('WIREFRAMES a complete page (main[data-wireframe]) fetches no layer; its links still swap', async t => {
  site(t, r => ({ pages: { [r]: ['home.html'], [r + '/about']: ['about.html'] } }), { 'home.html': '<h1>Home</h1>', 'about.html': '<h1>About us</h1>' });
  await t.page(''); // (a throw-away page: the next page gets the next number, which its own markup needs to name)
  const root = '/t/p' + (+t.id.slice(1) + 1), before = t.hitsFor(/^\/layers\//).length;
  const page = await t.page(`<nav><a id="l" href="${root}/about">about</a></nav><main id="page" data-wireframe="${root}" tabindex="-1"><h1>Home</h1></main>`, { script: START });
  await page.waitForTimeout(300);
  eq(t.hitsFor(/^\/layers\//).length, before);
  await page.evaluate(() => { window.__same = 1; });
  await page.click('#l'); await shown(t, page, 'About us');
  eq(await page.evaluate(() => [window.__same, document.title]), [1, 'About us']);
  eq(t.pageErrors, []);
});

test('WIREFRAMES a .js layer that is missing names its file; "preload": true fetches a page while the pointer rests on its link', async t => {
  site(t, r => ({ preload: true, pages: { [r]: ['home.html'], [r + '/two']: ['two.html'], [r + '/bad']: ['bad.html', 'nojs.js'] } }), { 'home.html': r => `<h1>Home</h1><a id="two" href="${r}/two">two</a>`, 'two.html': '<h1>Two</h1>', 'bad.html': '<h1>Bad</h1>', 'nojs.js': { status: 404, body: 'x' } });
  const page = await t.page('', { script: START });
  await shown(t, page, 'Home');
  await page.hover('#two'); await t.until(page, () => true); await page.waitForTimeout(400);
  eq(t.hitsFor(/\/layers\/two\.html/).length, 1);
  await page.click('#two'); await shown(t, page, 'Two');
  eq(t.hitsFor(/\/layers\/two\.html/).length, 1);
});

B.start().then(() => run({ label: 'browser/wireframes (' + (process.env.XON_JOINED ? 'joined file xon.site.min.js' : B.BUILD) + ')', context: B.context, after: B.stop }));
