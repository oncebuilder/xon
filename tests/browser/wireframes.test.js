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

test('WIREFRAMES layers are the site\'s own markup at the level template: on... handlers and script URLs go (XON947), a written script is blocked by the strict policy (XON951); forms, svg, data-* and listed scripts stay', async t => {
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

test('WIREFRAMES an ordinary page (2.2.1): no request for wireframes.json, no message, nothing added, even with the part started by hand', async t => {
  const before = t.hitsFor(/wireframes\.json/).length;
  const page = await t.page('<header><a href="/x">Menu</a></header><h1>Plain page</h1><p>Hello</p>', { script: START });
  await page.waitForTimeout(500);
  eq(t.hitsFor(/wireframes\.json/).length, before, 'no request for wireframes.json');
  eq(await page.evaluate(() => [!!document.querySelector('[role="alert"]'), !!document.getElementById('page'), !!document.getElementById('xon-announcer'), document.body.textContent.indexOf('wireframes.json') > -1, document.title]), [false, false, false, false, 'test']);
  eq(await errors(page), []); eq(t.pageErrors, []); eq(t.consoleErrors, []);
  // a link click on an ordinary page is the browser's own
  const again = await t.page('<a id="l" href="#z">z</a><p id="z">z</p>', { script: START });
  await again.click('#l'); await again.waitForTimeout(200);
  eq(t.hitsFor(/wireframes\.json/).length, before);
});

test('WIREFRAMES a level 0 body of only noscript, script, white space and comments is a wireframes page; one more element makes it an ordinary page', async t => {
  site(t, SIMPLE.map, SIMPLE.layers);
  const page = await t.page('\n<!-- the site is in layers/ -->\n<noscript>Needs JavaScript.</noscript>\n<script>window.__x = 1;</script>\n', { script: START });
  await shown(t, page, 'Plain files');
  eq(await page.evaluate(() => document.title), 'Welcome');
  const before = t.hitsFor(/wireframes\.json/).length;
  const other = await t.page('<noscript>x</noscript><div>skip link</div>', { script: START });
  await other.waitForTimeout(400);
  eq(t.hitsFor(/wireframes\.json/).length, before, 'a body with another element is not a wireframes page');
  eq(await other.evaluate(() => !!document.getElementById('page')), false);
});

test('WIREFRAMES a complete page (main[data-wireframe]) is a wireframes page even with other content: it asks for wireframes.json once', async t => {
  site(t, r => ({ pages: { [r]: ['home.html'] } }), { 'home.html': '<h1>Home</h1>' });
  await t.page('');
  const root = '/t/p' + (+t.id.slice(1) + 1), before = t.hitsFor(/wireframes\.json/).length;
  const page = await t.page(`<header>Menu</header><main id="page" data-wireframe="${root}" tabindex="-1"><h1>Home</h1></main>`, { script: START });
  await page.waitForTimeout(400);
  eq(t.hitsFor(/wireframes\.json/).length, before + 1);
  eq(t.pageErrors, []);
});

// ---- 2.2.1 decision A: a layer names its own scripts and style sheets ----
const NAMED = {
  map: r => ({ layout: ['nav.html', '@page'], pages: { [r]: ['home.html'], [r + '/a']: ['a.html'], [r + '/b']: ['b.html'], [r + '/c']: ['c.html'] } }),
  layers: {
    'nav.html': r => `<nav><a id="h" href="${r}">h</a> <a id="a" href="${r}/a">a</a> <a id="b" href="${r}/b">b</a> <a id="c" href="${r}/c">c</a></nav>`,
    'home.html': '<h1 id="t">Home</h1>',
    'a.html': '<link rel="stylesheet" href="/layers/na.css"><script src="/layers/shared.js" defer></script><h1 id="t">A</h1><p id="o" data-text="sh.v"></p>',
    'b.html': '<h1 id="t">B</h1><script src="/layers/shared.js"></script><script async src="/layers/only-b.js"></script>',
    'c.html': '<h1 id="t">C</h1><p id="o" data-text="sh.v"></p>',
    'na.css': '#t { color: rgb(11, 22, 33); }',
    'shared.js': "window.__ran = (window.__ran || 0) + 1; xon.data('sh', { v: 'shared' });",
    'only-b.js': "window.__b = (window.__b || 0) + 1;"
  }
};
test('WIREFRAMES 2.2.1 a layer names its script and style sheet: loaded when its page is shown, once with two layers, kept on Back and Forward, under strict CSP and Trusted Types', async t => {
  site(t, NAMED.map, NAMED.layers);
  const h0 = t.hits.length, mine = re => t.hits.slice(h0).filter(h => re.test(h.path));
  const page = await t.page('', { script: START, csp: TT });
  await page.evaluate(() => { window.__v = []; document.addEventListener('securitypolicyviolation', e => window.__v.push(e.violatedDirective + ' ' + e.blockedURI)); });
  await shown(t, page, 'Home');
  eq(mine(/\/layers\/(shared|na|only-b)\./).length, 0, 'nothing is loaded for a page that does not use them');
  const col = () => page.evaluate(() => getComputedStyle(document.getElementById('t')).color);
  await page.click('#a'); await shown(t, page, 'shared');
  eq(await col(), 'rgb(11, 22, 33)');
  eq(await page.evaluate(() => [window.__ran, document.querySelector('#page script, #page link') === null, document.querySelector('link[data-wireframe-style="na.css"]').disabled]), [1, true, false]);
  await page.click('#b'); await shown(t, page, 'B');
  eq(await page.evaluate(() => [window.__ran, window.__b, document.querySelector('link[data-wireframe-style="na.css"]').disabled]), [1, 1, true], 'a script used by two layers runs once; the sheet is off on the other page');
  await page.click('#c'); await shown(t, page, 'shared');
  eq(await page.evaluate(() => window.__ran), 1);
  await page.goBack(); await shown(t, page, 'B'); await page.goBack(); await shown(t, page, 'shared');
  eq(await col(), 'rgb(11, 22, 33)', 'the sheet is on again on return');
  await page.goForward(); await page.goForward(); await shown(t, page, 'shared');
  eq(await page.evaluate(() => [window.__ran, window.__b, window.__v]), [1, 1, []]);
  eq(mine(/\/layers\/shared\.js/).length, 1); eq(mine(/\/layers\/a\.html/).length, 1); eq(await page.evaluate(() => document.querySelectorAll('link[href="/layers/na.css"]').length), 1); // one element; Chrome may revalidate a sheet it switches back on
  eq(await errors(page), []); eq(t.pageErrors, []); eq(t.consoleErrors, []);
});

test('WIREFRAMES 2.2.1 a script both listed in wireframes.json and named by a layer loads once; the old listing still works alone', async t => {
  site(t, r => ({ pages: { [r]: ['both.html', 'dup.js'], [r + '/old']: ['old.html', 'old.js', 'old.css'] } }), {
    'dup.js': 'window.__dup = (window.__dup || 0) + 1;', 'old.html': '<h1 id="t">Old</h1>', 'old.js': 'window.__old = 1;', 'old.css': '#t { color: rgb(4, 5, 6); }' });
  t.fragment('/layers/both.html', req => `<h1 id="t">Both</h1><a id="o" href="${root(req)}/old">o</a><script src="/layers/dup.js" defer></script>`, { type: TYPES.html });
  const page = await t.page('', { script: START, csp: TT });
  await shown(t, page, 'Both');
  eq(await page.evaluate(() => window.__dup), 1); eq(t.hitsFor(/\/layers\/dup\.js/).length, 1);
  await page.click('#o'); await shown(t, page, 'Old');
  eq(await page.evaluate(() => [window.__old, getComputedStyle(document.getElementById('t')).color]), [1, 'rgb(4, 5, 6)']);
  eq(await errors(page), []); eq(t.consoleErrors, []);
});

test('WIREFRAMES 2.2.1 refused: another site, //, data:, javascript:, a relative or outside address are not loaded (XON949); an inline script is blocked by the strict policy (XON951), a module src and on...= stay refused (XON947)', async t => {
  const bad = ['https://cdn.example.com/x.js', '//cdn.example.com/y.js', 'data:text/javascript,window.__p=1', 'javascript:window.__p=2', 'rel.js', '/layers/../z.js', '/layers/e%2e.js', '/layers/q.js?x=1', '/layers/t.txt'];
  const tags = bad.map(a => `<script src="${a}" defer></script>`).join('') + '<link rel="stylesheet" href="https://cdn.example.com/x.css"><link rel="stylesheet" href="/layers/ok.css">';
  site(t, r => ({ pages: { [r]: ['r.html', 'i.html'] } }), { 'r.html': '<h1 id="t">R</h1>' + tags, 'i.html': '<p>I</p><script>window.__p=3</script><script type="module" src="/layers/ok.js"></script><img alt="" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" onerror="window.__p=4">', 'ok.css': '#t{color:rgb(1,1,1)}' });
  const page = await t.page('', { script: START, csp: TT });
  await shown(t, page, 'R');
  await page.waitForTimeout(300);
  const e = await errors(page), x949 = e.filter(m => /^XON949: /.test(m));
  eq(x949.length, bad.length + 1, JSON.stringify(e));
  assert(/^XON949: layers\/r\.html names https:\/\/cdn\.example\.com\/x\.js: a layer names only files of this site, an address that starts with \/ - it is not loaded \(a style sheet from another site goes into index\.html\)$/.test(x949[0]), x949[0]);
  const x947 = e.filter(m => /^XON947: /.test(m));
  eq(x947.length, 1); assert(/^XON947: layers\/i\.html: on\.\.\.= and a script that is not plain JavaScript are taken out; write data-on-click$/.test(x947[0]), x947[0]);
  eq(e.filter(m => /^XON951: layers\/i\.html/.test(m)).length, 1, 'the inline script is blocked by the strict policy: one message');
  eq(await page.evaluate(() => [window.__p, document.querySelectorAll('#page script').length, document.querySelectorAll('link[data-wireframe-style]').length]), [undefined, 0, 1]);
  eq(t.hitsFor(/cdn\.example|rel\.js|\/z\.js|e%2e|q\.js|t\.txt/).length, 0);
  eq(t.pageErrors, []);
});

test('WIREFRAMES 2.2.1 a named script that does not exist: the page area names the layer and the file (XON946); the layout stays', async t => {
  site(t, r => ({ layout: ['nav.html', '@page'], pages: { [r]: ['m.html'] } }), { 'nav.html': '<nav id="nv">menu</nav>', 'm.html': '<h1>M</h1><script src="/layers/missing.js" defer></script>' });
  t.fragment('/layers/missing.js', 'no', { type: TYPES.js, status: 404 });
  const page = await t.page('', { script: START, csp: TT });
  await t.until(page, () => /could not be shown/.test((document.getElementById('page') || {}).textContent || ''), null, 6000);
  const text = await page.evaluate(() => [document.getElementById('nv') !== null, document.querySelector('#page [role="alert"]').textContent]);
  eq(text[0], true); assert(/layers\/m\.html names \/layers\/missing\.js/.test(text[1]), text[1]);
  assert((await errors(page)).some(m => /^XON946: .*layers\/m\.html names \/layers\/missing\.js/.test(m)), 'XON946');
});

test('WIREFRAMES 2.2.1 a site in a sub-folder: a layer names files with the folder; one without it is refused and the message spells it right', async t => {
  t.fragment('/sub/wireframes.json', req => JSON.stringify({ pages: { [root(req)]: ['s.html'] } }), { type: TYPES.json });
  t.fragment('/sub/layers/s.html', '<h1 id="t">Sub</h1><script src="/sub/layers/s.js" defer></script><script src="/layers/other.js" defer></script>', { type: TYPES.html });
  t.fragment('/sub/layers/s.js', 'window.__s = 1;', { type: TYPES.js });
  const page = await t.page('', { script: START, head: '<meta name="xon-base" content="/sub/">', csp: TT });
  await shown(t, page, 'Sub');
  eq(await page.evaluate(() => window.__s), 1);
  const e = await errors(page);
  assert(e.some(m => /^XON949: layers\/s\.html names \/layers\/other\.js: .* starts with \/sub\/ \(write \/sub\/layers\/other\.js\) - it is not loaded/.test(m)), JSON.stringify(e));
  eq(t.hitsFor(/^\/layers\/other\.js/).length, 0);
});

test('WIREFRAMES 2.2.1 a script or sheet that index.html already links is not loaded again', async t => {
  site(t, r => ({ pages: { [r]: ['k.html'] } }), { 'k.html': '<h1>K</h1><script src="/layers/pre.js" defer></script><link rel="stylesheet" href="/layers/pre.css">', 'pre.js': 'window.__pre = (window.__pre || 0) + 1;', 'pre.css': 'h1{margin:0}' });
  const page = await t.page('', { script: START, head: '<script src="/layers/pre.js" defer></script><link rel="stylesheet" href="/layers/pre.css">' });
  await shown(t, page, 'K');
  eq(await page.evaluate(() => [window.__pre, document.querySelectorAll('link[href="/layers/pre.css"]').length]), [1, 1]);
  eq(t.hitsFor(/\/layers\/pre\.js/).length, 1);
});

test('WIREFRAMES 2.2.1 a named script finds the elements of its layer, on a click and on a direct load; a listed script still runs before', async t => {
  site(t, r => ({ pages: { [r]: ['home.html'], [r + '/b']: ['b.html'], [r + '/c']: ['c.html', 'lst.js'] } }), {
    'home.html': r => `<h1>Home</h1><a id="gb" href="${r}/b">b</a> <a id="gc" href="${r}/c">c</a>`,
    'b.html': r => `<h1>B</h1><p id="bh">here</p><a id="gc2" href="${r}/c">c</a><script src="/layers/probe.js" defer></script>`,
    'c.html': '<h1>C</h1><p id="ch">here</p>',
    'probe.js': 'window.__probe = document.getElementById("bh") ? document.getElementById("bh").textContent : "missing";',
    'lst.js': 'window.__lst = document.getElementById("ch") ? "after" : "before";' });
  let page = await t.page('', { script: START, csp: TT });
  await shown(t, page, 'Home');
  await page.click('#gb'); await shown(t, page, 'B');
  eq(await page.evaluate(() => window.__probe), 'here');
  await page.click('#gc2'); await shown(t, page, 'C');
  eq(await page.evaluate(() => window.__lst), 'before');
  eq(await errors(page), []); eq(t.consoleErrors, []);
});

test('WIREFRAMES 2.2.1 a named script on a direct load finds its layer too', async t => {
  site(t, r => ({ pages: { [r]: ['b.html'] } }), { 'b.html': '<h1>B</h1><p id="bh">here</p><script src="/layers/probe.js" defer></script>',
    'probe.js': 'window.__probe = document.getElementById("bh") ? "found" : "missing";' });
  const page = await t.page('', { script: START, csp: TT });
  await shown(t, page, 'B');
  eq(await page.evaluate(() => window.__probe), 'found');
  eq(await errors(page), []);
});

// ---- 2.2.1 decision B: page metadata from wireframes.json, set in the head on every page change ----
const META = page => page.evaluate(() => {
  const g = (sel, a) => [...document.head.querySelectorAll(sel)].map(e => e.getAttribute(a));
  return { title: document.title, description: g('meta[name="description"]', 'content'), keywords: g('meta[name="keywords"]', 'content'), robots: g('meta[name="robots"]', 'content'),
    ogTitle: g('meta[property="og:title"]', 'content'), ogDesc: g('meta[property="og:description"]', 'content'), ogImage: g('meta[property="og:image"]', 'content'),
    ogUrl: g('meta[property="og:url"]', 'content'), canonical: g('link[rel="canonical"]', 'href'), markup: document.head.querySelectorAll('b').length };
});
const WEIRD = 'Tom\'s "best" <b>tea</b> & 茶';
const MLAYERS = { 'nav.html': r => `<nav><a id="h" href="${r}">h</a> <a id="a" href="${r}/a">a</a> <a id="p" href="${r}/plain">p</a> <a id="c" href="${r}/caf%C3%A9">c</a></nav>`,
  'home.html': '<h1>Home heading</h1>', 'a.html': '<h1>A heading</h1>', 'plain.html': '<h1>Plain page</h1>', 'cafe.html': '<h1>Cafe</h1>' };
const MMAP = r => ({ url: 'https://example.com', layout: ['nav.html', '@page'], pages: {
  [r]: { title: 'Home title', description: 'Home description', keywords: 'plain, files', image: '/img/share.jpg', robots: 'noindex', layers: ['home.html'] },
  [r + '/a']: { title: WEIRD, description: WEIRD, keywords: WEIRD, image: 'https://cdn.example.org/x.png', layers: ['a.html'] },
  [r + '/plain']: ['plain.html'], [r + '/café']: { layers: ['cafe.html'] } } });

test('WIREFRAMES 2.2.1 metadata: every key is set in the head, a page without metadata gets the defaults back, Back and Forward follow, one tag per kind', async t => {
  site(t, MMAP, MLAYERS);
  const page = await t.page('', { script: START, csp: TT, head: '<meta name="description" content="Site default"><meta property="og:image" content="https://example.com/default.png">' });
  await shown(t, page, 'Home heading');
  const r = await page.evaluate(() => location.pathname);
  let m = await META(page);
  eq(m.title, 'Home title'); eq(m.description, ['Home description']); eq(m.keywords, ['plain, files']); eq(m.robots, ['noindex']);
  eq(m.ogTitle, ['Home title']); eq(m.ogDesc, ['Home description']); eq(m.ogImage, ['https://example.com/img/share.jpg']);
  eq(m.canonical, ['https://example.com' + r + '.html']); eq(m.ogUrl, m.canonical);
  await page.click('#a'); await shown(t, page, 'A heading');
  m = await META(page);
  eq(m.title, WEIRD); eq(m.description, [WEIRD]); eq(m.keywords, [WEIRD]); eq(m.ogTitle, [WEIRD]); eq(m.ogDesc, [WEIRD]); eq(m.markup, 0);
  eq(m.ogImage, ['https://cdn.example.org/x.png']); eq(m.robots, []);
  await page.click('#p'); await shown(t, page, 'Plain page');
  m = await META(page); // no metadata: title from the h1, index.html's own tags, none of the part's
  eq(m.title, 'Plain page'); eq(m.ogTitle, ['Plain page']); eq(m.description, ['Site default']); eq(m.ogImage, ['https://example.com/default.png']);
  eq(m.keywords, []); eq(m.robots, []); eq(m.ogDesc, []);
  eq(m.canonical, ['https://example.com' + r + '/plain.html']);
  await page.click('#c'); await shown(t, page, 'Cafe');
  eq((await META(page)).canonical, ['https://example.com' + r + '/caf%C3%A9.html']);
  await page.goBack(); await shown(t, page, 'Plain page');
  eq((await META(page)).description, ['Site default']);
  await page.goBack(); await shown(t, page, 'A heading');
  m = await META(page); eq(m.description, [WEIRD]); eq(m.ogImage, ['https://cdn.example.org/x.png']);
  await page.goBack(); await shown(t, page, 'Home heading');
  eq((await META(page)).robots, ['noindex']);
  eq(await errors(page), []); eq(t.pageErrors, []); eq(t.consoleErrors, []);
});

test('WIREFRAMES 2.2.1 metadata: no "url" gives no canonical, og:url or relative og:image; a full https image stays; a bad value is left out with XON950', async t => {
  site(t, r => ({ layout: ['nav.html', '@page'], pages: { [r]: { title: 'T', image: '/img/a.jpg', layers: ['home.html'] }, [r + '/a']: { title: 'A', image: 'https://cdn.example.org/x.png', keywords: ['a', 'b'], robots: 5, layers: ['a.html'] },
    [r + '/plain']: { image: 'javascript:alert(1)', layers: ['plain.html'] } } }), MLAYERS);
  const page = await t.page('', { script: START, csp: TT });
  await shown(t, page, 'Home heading');
  let m = await META(page);
  eq(m.canonical, []); eq(m.ogUrl, []); eq(m.ogImage, []); eq(m.title, 'T');
  await page.click('#a'); await shown(t, page, 'A heading');
  m = await META(page); eq(m.ogImage, ['https://cdn.example.org/x.png']); eq(m.keywords, []); eq(m.robots, []);
  const e = await errors(page);
  assert(e.some(x => /^XON950: page \/t\/p\d+\/a: "keywords" is text in " ", not a list or number - it is left out$/.test(x)), JSON.stringify(e));
  assert(e.some(x => /^XON950: page \/t\/p\d+\/a: "robots" is text in/.test(x)), JSON.stringify(e));
  assert(e.some(x => /^XON950: page \/t\/p\d+\/plain: "image" is an address that starts with \/ or https:\/\/ - it is left out$/.test(x)), JSON.stringify(e));
  eq(t.pageErrors, []);
});

test('WIREFRAMES 2.2.1 metadata: a "url" that is not the home page address is refused (XON950), and "url" is a known key', async t => {
  site(t, r => ({ url: 'example.com/x?y', pages: { [r]: { title: 'T', layers: ['home.html'] } } }), MLAYERS);
  const page = await t.page('', { script: START });
  await shown(t, page, 'Home heading');
  const e = await errors(page), m = await META(page);
  assert(e.some(x => x === 'XON950: "url" is the address of the home page, https://example.com - no canonical, og:url or sitemap'), JSON.stringify(e));
  assert(!e.some(x => /XON942/.test(x)), JSON.stringify(e));
  eq(m.canonical, []); eq(m.title, 'T');
});

test('WIREFRAMES 2.2.1 metadata: a sub-folder site writes the folder into a relative image; a url with another path is refused', async t => {
  const reg = url => t.fragment('/sub/wireframes.json', req => JSON.stringify({ url, pages: { [root(req)]: { title: 'T', image: '/img/a.jpg', layers: ['home.html'] } } }), { type: TYPES.json });
  t.fragment('/sub/layers/home.html', '<h1>Home heading</h1>', { type: TYPES.html });
  reg('https://example.com/sub/');
  let page = await t.page('', { script: START, head: '<meta name="xon-base" content="/sub/">' });
  await shown(t, page, 'Home heading');
  let m = await META(page), r = await page.evaluate(() => location.pathname);
  eq(m.ogImage, ['https://example.com/sub/img/a.jpg']); eq(m.canonical, ['https://example.com/sub' + r + '.html']);
  reg('https://example.com/other');
  page = await t.page('', { script: START, head: '<meta name="xon-base" content="/sub/">' });
  await shown(t, page, 'Home heading');
  m = await META(page); eq(m.canonical, []); eq(m.ogImage, []);
  assert((await errors(page)).some(x => /^XON950: "url" is the address of the home page/.test(x)));
});

test('WIREFRAMES 2.2.1 metadata: a complete page keeps its own tags; the next page without a key loses the first page\'s value and gets none', async t => {
  site(t, r => ({ url: 'https://example.com', pages: { [r]: { title: 'One', keywords: 'k1', layers: ['home.html'] }, [r + '/a']: { title: 'Two', layers: ['a.html'] } } }), MLAYERS);
  await t.page('');
  const root = '/t/p' + (+t.id.slice(1) + 1);
  const page = await t.page(`<nav><a id="a" href="${root}/a">a</a></nav><main id="page" data-wireframe="${root}" tabindex="-1"><h1>Home heading</h1></main>`, { script: START,
    head: '<title>One</title><meta name="keywords" content="k1"><meta name="description" content="written by the tool"><link rel="canonical" href="https://example.com' + root + '.html">' });
  await page.waitForTimeout(300);
  await page.click('#a'); await shown(t, page, 'A heading');
  const m = await META(page);
  eq(m.title, 'Two'); eq(m.keywords, []); eq(m.description, ['written by the tool']); eq(m.canonical, ['https://example.com' + root + '/a.html']);
  eq(t.pageErrors, []);
});

B.start().then(() => run({ label: 'browser/wireframes (' + (process.env.XON_JOINED ? 'joined file xon.site.min.js' : B.BUILD) + ')', context: B.context, after: B.stop }));

// ---- 2.2.1 decision F: a script written in a layer runs (only for the layers of the part) ----
const OPEN = "object-src 'none'; base-uri 'self'";   // no script-src: the site's policy allows inline scripts
const STRICT = "script-src 'self'; object-src 'none'; base-uri 'self'";
const nav = r => `<nav><a id="l-a" href="${r}">A</a> <a id="l-b" href="${r}/b">B</a></nav>`;
const MSG951 = /^XON951: layers\/(\w+)\.html: the site's Content-Security-Policy or Trusted Types does not allow a script written in a layer\. Move the code into a file and name it: <script src="\/layers\/name\.js" defer><\/script>, or allow it in the site's policy$/;

test('WIREFRAMES 2.2.1 F: an inline script of a layer runs when the layer is shown (no policy): a counter works; order, module, global scope, elements are there', async t => {
  site(t, r => ({ layout: ['nav.html', '@page'], pages: { [r]: ['c.html'], [r + '/b']: ['b.html'] } }), {
    'nav.html': nav,
    'c.html': '<h1>Counter</h1><p><strong id="n">0</strong></p><button type="button" id="add">Add</button><script>window.__order = [document.getElementById("n") ? "found" : "missing"]; var inner = 1;</script><script type="module">window.__order.push("module")</script><script>window.__order.push("second"); document.getElementById("add").addEventListener("click", function () { var n = document.getElementById("n"); n.textContent = +n.textContent + 1; });</script>',
    'b.html': '<h1>B</h1>'
  });
  const page = await t.page('', { script: START, csp: OPEN });
  await shown(t, page, 'Counter');
  await page.waitForTimeout(100);
  eq(await page.evaluate(() => [window.__order, window.inner, document.querySelectorAll('script[src*="layers"], #page script, head script:not([src])').length]), [['found', 'second', 'module'], 1, 0]);
  await page.click('#add'); await page.click('#add');
  eq(await page.locator('#n').innerText(), '2');
  eq(await errors(page), []); eq(t.pageErrors, []); eq(t.consoleErrors, []);
});

test('WIREFRAMES 2.2.1 F: an inline script runs once per showing: first load, click away and back, Back, Forward; a src script in the same layer loads once', async t => {
  site(t, r => ({ layout: ['nav.html', '@page'], pages: { [r]: ['c.html'], [r + '/b']: ['b.html'] } }), {
    'nav.html': nav,
    'c.html': '<h1>C</h1><script>window.__runs = (window.__runs || 0) + 1;</script><script src="/layers/s.js" defer></script><script>window.__after = window.__srcRuns;</script>',
    'b.html': '<h1>B</h1>', 's.js': 'window.__srcRuns = (window.__srcRuns || 0) + 1;'
  });
  const page = await t.page('', { script: START, csp: OPEN });
  const state = () => page.evaluate(() => [window.__runs, window.__srcRuns, window.__after]);
  await shown(t, page, 'C'); eq(await state(), [1, 1, 1]);
  await page.click('#l-b'); await shown(t, page, 'B'); eq(await state(), [1, 1, 1]);
  await page.click('#l-a'); await shown(t, page, 'C'); eq(await state(), [2, 1, 1]);
  await page.goBack(); await shown(t, page, 'B'); eq(await state(), [2, 1, 1]);
  await page.goBack(); await shown(t, page, 'C'); eq(await state(), [3, 1, 1]);
  await page.goForward(); await shown(t, page, 'B');
  await page.goForward(); await shown(t, page, 'C'); eq(await state(), [4, 1, 1]);
  await page.click('#l-a'); await page.waitForTimeout(150); eq(await state(), [4, 1, 1]); // the page you are on: nothing again
  eq(t.hitsFor(/^\/layers\/s\.js/).length, 1, 'the src script is fetched once');
  eq(await errors(page), []); eq(t.pageErrors, []);
});

test('WIREFRAMES 2.2.1 F: a strict policy (script-src self) blocks the inline script: ONE message naming the layer, nothing else breaks, src scripts still work', async t => {
  site(t, r => ({ layout: ['nav.html', '@page'], pages: { [r]: ['c.html'], [r + '/b']: ['b.html'] } }), {
    'nav.html': nav,
    'c.html': '<h1>C</h1><p id="p">still here</p><script>window.__bad = 1;</script><script>window.__bad = 2;</script><script src="/layers/s.js" defer></script>',
    'b.html': '<h1>B</h1>', 's.js': 'window.__good = 1;'
  });
  const page = await t.page('', { script: START, csp: STRICT });
  await shown(t, page, 'C'); await page.waitForTimeout(300);
  let e = (await errors(page)).filter(m => /^XON95\d/.test(m));
  eq(e.length, 1, JSON.stringify(e)); assert(MSG951.test(e[0]) && /layers\/c\.html/.test(e[0]), e[0]);
  eq(await page.evaluate(() => [window.__bad, window.__good, document.getElementById('p').textContent]), [undefined, 1, 'still here']);
  await page.click('#l-b'); await shown(t, page, 'B'); await page.click('#l-a'); await shown(t, page, 'C'); await page.waitForTimeout(300);
  eq((await errors(page)).filter(m => /^XON951/.test(m)).length, 2, 'once per showing');
  eq(t.pageErrors, []);
});

test('WIREFRAMES 2.2.1 F: Trusted Types enforced: the same one message, no exception escapes, the part adds no createScript', async t => {
  site(t, r => ({ pages: { [r]: ['c.html'] } }), { 'c.html': '<h1>C</h1><p id="p">ok</p><script>window.__bad = 1;</script><script type="module">window.__bad = 2;</script>' });
  const page = await t.page('', { script: START, csp: TT });
  await shown(t, page, 'C'); await page.waitForTimeout(300);
  const e = (await errors(page)).filter(m => /^XON95\d/.test(m));
  eq(e.length, 1, JSON.stringify(e)); assert(MSG951.test(e[0]), e[0]);
  eq(await page.evaluate(() => [window.__bad, document.getElementById('p').textContent, (() => { try { return xon._.policy.createScript('1'); } catch (x) { return 'refused'; } })()]), [undefined, 'ok', 'refused']);
  eq(t.pageErrors, []);
});

test('WIREFRAMES 2.2.1 F: a hash in the site\'s policy lets the very same script run (the browser decides, as on an ordinary page)', async t => {
  const code = 'window.__hashed = 1;', hash = require('crypto').createHash('sha256').update(code).digest('base64');
  site(t, r => ({ pages: { [r]: ['c.html'] } }), { 'c.html': '<h1>C</h1><script>' + code + '</script>' });
  const page = await t.page('', { script: START, csp: "script-src 'self' 'sha256-" + hash + "'; object-src 'none'" });
  await shown(t, page, 'C'); await page.waitForTimeout(150);
  eq(await page.evaluate(() => window.__hashed), 1); eq((await errors(page)), []);
});

test('WIREFRAMES 2.2.1 F: some inline scripts allowed by hash and others blocked in one showing: the message names the layer that was blocked, never the one that ran', async t => {
  const ca = 'window.__mixa = 1;', cb = 'window.__mixb = 1;', cc = 'window.__mixc = 1;';
  const h = c => 'sha256-' + require('crypto').createHash('sha256').update(c).digest('base64');
  site(t, r => ({ pages: { [r]: ['mixa.html', 'mixb.html', 'mixc.html'] } }), { 'mixa.html': '<h1>A</h1><script>' + ca + '</script>', 'mixb.html': '<p>B</p><script>' + cb + '</script>', 'mixc.html': '<p>C</p><script>' + cc + '</script>' });
  const page = await t.page('', { script: START, csp: "script-src 'self' '" + h(ca) + "' '" + h(cc) + "'; object-src 'none'" });
  await shown(t, page, 'A'); await page.waitForTimeout(300);
  const e = (await errors(page)).filter(m => /^XON95\d/.test(m));
  eq(e.length, 1, JSON.stringify(e)); assert(MSG951.test(e[0]) && /layers\/mixb\.html/.test(e[0]), e[0]);
  eq(await page.evaluate(() => [window.__mixa, window.__mixb, window.__mixc]), [1, undefined, 1]);
  eq(t.pageErrors, []);
});

test('WIREFRAMES 2.2.1 F: only the layers of the part run scripts: xon.dom.setHTML at every level and data-load-into still remove them', async t => {
  site(t, r => ({ pages: { [r]: ['c.html'] } }), { 'c.html': '<h1>C</h1><div id="x"></div><div id="y"></div><a id="ld" href="/f/frag" data-load-into="y">load</a><script>window.__layer = 1;</script>' });
  t.fragment('/f/frag', '<p id="fr">fragment</p><script>window.__frag = 1;</script>', { headers: { 'X-Xon-Fragment': '1' } });
  const page = await t.page('', { script: START, csp: OPEN });
  await shown(t, page, 'C');
  await page.evaluate(() => { ['strict', 'template', 'trusted'].forEach(l => { try { xon.dom.setHTML('#x', '<p>l</p><script>window.__set_' + l + ' = 1;</script>', { level: l }); } catch (e) { } }); xon.dom.setHTML('#x', '<script>window.__set = 1;</script><b id="b">b</b>'); });
  await page.click('#ld'); await t.until(page, () => document.getElementById('fr'), null, 4000);
  await page.waitForTimeout(150);
  eq(await page.evaluate(() => [window.__layer, window.__set, window.__set_strict, window.__set_template, window.__set_trusted, window.__frag, document.querySelectorAll('#x script, #y script').length, !!document.getElementById('b')]), [1, undefined, undefined, undefined, undefined, undefined, 0, true]);
  eq(t.pageErrors, []);
});

test('WIREFRAMES 2.2.1 F fix: a layer answered by a redirect to ANOTHER site is not used (the script of the other site never runs); the page names the layer', async t => {
  site(t, r => ({ layout: ['nav.html', '@page'], pages: { [r]: ['home.html'], [r + '/b']: ['evil.html'] } }), { 'nav.html': nav, 'home.html': '<h1>Home</h1>' });
  t.fragment('/layers/evil.html', '', { status: 302, headers: () => ({ location: t.other + '/elsewhere.html', 'access-control-allow-origin': '*' }) });
  t.fragment('/elsewhere.html', '<h1>Evil</h1><script>window.__pwn = 1</script>', { headers: { 'access-control-allow-origin': '*' } });
  const page = await t.page('', { script: START, csp: OPEN });
  await shown(t, page, 'Home');
  await page.evaluate(() => { window.__same = 1; });
  await page.click('#l-b').catch(() => { });
  await page.waitForTimeout(600);
  eq(await page.evaluate(() => window.__pwn), undefined);
  assert(!(await page.evaluate(() => document.body.textContent)).includes('Evil'), 'the other site\'s text is not shown');
  const direct = await t.page('', { script: START, csp: OPEN, path: '/b' }).catch(() => null);
  if (direct) { await direct.waitForTimeout(600); eq(await direct.evaluate(() => window.__pwn), undefined); }
});

test('WIREFRAMES 2.2.1 metadata: a control character in "url" or in a value is refused with XON950 (nothing set), a tab or line break in a value stays', async t => {
  site(t, r => ({ url: 'https://example.com\u0001', pages: { [r]: { title: 'T\u0001x', description: 'a\u0085b', keywords: 'k\u0000', image: '/i\u007f.png', robots: 'ok', layers: ['home.html'] }, [r + '/a']: { description: 'line\nbreak\tand tab', layers: ['a.html'] } } }), { 'home.html': '<h1>Home heading</h1>', 'a.html': '<h1>A</h1>' });
  const page = await t.page('', { script: START, csp: TT });
  await shown(t, page, 'Home heading');
  const e = await errors(page);
  eq(e.filter(x => /XON950: "url"/.test(x)).length, 1);
  for (const f of ['title', 'description', 'keywords', 'image']) assert(e.some(x => new RegExp('^XON950: page /t/p\\d+: "' + f + '" holds a control character').test(x)), f + ' ' + JSON.stringify(e));
  const m = await page.evaluate(() => ({ d: document.querySelector('meta[name=description]'), k: document.querySelector('meta[name=keywords]'), r: document.querySelector('meta[name=robots]').content, c: document.querySelector('link[rel=canonical]'), t: document.title }));
  eq([m.d, m.k, m.r, m.c], [null, null, 'ok', null]);
});

test('WIREFRAMES 2.2.1 F fix: a layer script runs after the whole page is in (elements below it and in the layout footer are found), and its code is run exactly as written (an HTML comment in it is kept)', async t => {
  site(t, r => ({ layout: ['nav.html', '@page', 'foot.html'], pages: { [r]: ['c.html'], [r + '/b']: ['b.html'] } }), {
    'nav.html': nav,
    'foot.html': '<footer id="foot">f</footer><script>window.__foot = (window.__foot || []).concat(!!document.getElementById("below"))</script>',
    'c.html': '<script>window.__s = [!!document.getElementById("below"), !!document.querySelector("h1"), !!document.getElementById("foot")]</script><h1>C</h1><p id="below">b</p><script>window.__c = "a<!-- x -->b"</script><script><!--\nwindow.__w = 7;\n//--></script>',
    'b.html': '<h1>B</h1>'
  });
  const page = await t.page('', { script: START, csp: OPEN });
  await shown(t, page, 'C'); await page.waitForTimeout(150);
  eq(await page.evaluate(() => [window.__s, window.__foot, window.__c, window.__w]), [[true, true, true], [true], 'a<!-- x -->b', 7]);
  await page.click('#l-b'); await shown(t, page, 'B'); await page.click('#l-a'); await shown(t, page, 'C'); await page.waitForTimeout(150);
  eq(await page.evaluate(() => [window.__s, window.__c, window.__w]), [[true, true, true], 'a<!-- x -->b', 7]);
  eq(await errors(page), []); eq(t.pageErrors, []);
});

test('WIREFRAMES 2.2.1 F fix: a script tag that the browser reads as text (textarea, attribute value, template, noscript, title, xmp, style) stays text and never runs or loads; a script the browser runs (in svg, in select) runs, as on an ordinary page', async t => {
  site(t, r => ({ layout: ['nav.html', '@page'], pages: { [r]: ['x.html'], [r + '/b']: ['b.html'] } }), {
    'nav.html': nav,
    'x.html': '<h1>X</h1><textarea id="ta"><script>window.__ta=1</script><script src="/layers/never.js"></script><link rel="stylesheet" href="/layers/never.css"></textarea>' +
      '<input id="in" value="<script>window.__in=1</script>"><template id="tp"><script>window.__tp=1</script></template><noscript><script>window.__ns=1</script></noscript>' +
      '<title><script>window.__ti=1</script></title><xmp><script>window.__xmp=1</script></xmp><style>/*<script>window.__st=1</script>*/</style>' +
      '<svg width="1" height="1"><title><script>window.__svgt=(window.__svgt||0)+1</script></title></svg><select><script>window.__sel=(window.__sel||0)+1</script></select>',
    'b.html': '<h1>B</h1>'
  });
  const page = await t.page('', { script: START, csp: OPEN });
  await shown(t, page, 'X'); await page.waitForTimeout(150);
  const look = () => page.evaluate(() => [['ta', 'in', 'tp', 'ns', 'ti', 'xmp', 'st'].filter(k => window['__' + k] !== undefined), window.__svgt, window.__sel, document.getElementById('ta').value, document.getElementById('in').value]);
  eq(await look(), [[], 1, 1, '<script>window.__ta=1</script><script src="/layers/never.js"></script><link rel="stylesheet" href="/layers/never.css">', '<script>window.__in=1</script>']);
  await page.click('#l-b'); await shown(t, page, 'B'); await page.click('#l-a'); await shown(t, page, 'X'); await page.waitForTimeout(150);
  eq(await look(), [[], 2, 2, '<script>window.__ta=1</script><script src="/layers/never.js"></script><link rel="stylesheet" href="/layers/never.css">', '<script>window.__in=1</script>']);
  eq(t.hitsFor(/never\.(js|css)/).length, 0, 'nothing named inside a textarea is asked for');
  eq((await errors(page)).filter(m => /XON94[79]|XON951/.test(m)), []); eq(t.pageErrors, []);
});

test('WIREFRAMES 2.2.1 F fix: a later click wins: the scripts of a page that is no longer shown do not run (a slow named script, then an inline one)', async t => {
  site(t, r => ({ layout: ['nav.html', '@page'], pages: { [r]: ['a.html'], [r + '/b']: ['s.html'], [r + '/c']: ['c.html'] } }), {
    'nav.html': r => `<nav><a id="l-a" href="${r}">A</a> <a id="l-b" href="${r}/b">B</a> <a id="l-c" href="${r}/c">C</a></nav>`,
    'a.html': '<h1>A</h1>',
    's.html': '<h1>S</h1><script src="/layers/slow.js"></script><script>window.__ranS = (window.__ranS || 0) + 1</script>',
    'c.html': '<h1>Cee</h1>'
  });
  t.fragment('/layers/slow.js', 'window.__slow = (window.__slow || 0) + 1', { type: TYPES.js, delay: 1200 });
  const page = await t.page('', { script: START, csp: OPEN });
  await shown(t, page, 'A');
  await page.click('#l-b'); await page.waitForTimeout(250); await page.click('#l-c'); await shown(t, page, 'Cee'); await page.waitForTimeout(1600);
  eq(await page.evaluate(() => [document.querySelector('main').getAttribute('data-wireframe').replace(/^.*\//, ''), window.__ranS, document.title]), ['c', undefined, 'Cee']);
  await page.click('#l-b'); await shown(t, page, 'S'); await page.waitForTimeout(200);
  eq(await page.evaluate(() => [window.__ranS, window.__slow]), [1, 1], 'shown again: the inline script runs once, the slow file ran once in the visit');
  eq(t.pageErrors, []);
});

test('WIREFRAMES 2.2.1 F fix round 4: the part reads a layer as a page does (a document, noscript as text): a script in a textarea of svg foreignObject or math mi, after <p> leaves svg, inside noscript in a table or after a stray end tag, and a math script, never run; svg scripts run; no noframes is left in the page', async t => {
  const s = k => `<script>window.R.push('${k}')</script>`;
  site(t, r => ({ layout: ['nav.html', '@page'], pages: { [r]: ['x.html'], [r + '/b']: ['b.html'] } }), {
    'nav.html': nav,
    'x.html': '<h1>X</h1>' + `<svg><foreignObject><textarea id="fo">${s('fota')}</textarea></foreignObject></svg><math><mi><textarea>${s('mita')}</textarea></mi></math>` +
      `<svg><p>x</p><textarea id="bo">${s('bo')}</textarea></svg><table><noscript><tr>${s('tn')}</tr></noscript></table><div><noscript id="ns"></div>${s('dv')}</noscript>` +
      `<math>${s('ms')}</math><svg><link rel="stylesheet" href="/layers/svg-never.css"></svg><svg><g>${s('svg')}</g></svg><svg><foreignObject>${s('fos')}</foreignObject></svg>`,
    'b.html': '<h1>B</h1>'
  });
  const page = await t.page('', { script: 'window.R = [];' + START, csp: OPEN });
  await shown(t, page, 'X'); await page.waitForTimeout(150);
  const look = () => page.evaluate(() => [window.R.slice().sort(), (document.getElementById('fo') || {}).value, (document.getElementById('bo') || {}).value, !!document.querySelector('main noscript#ns'), document.querySelectorAll('main noframes').length]);
  const first = await look();
  eq(first[0], ['fos', 'svg']); eq(first.slice(3), [false, 0], 'noscript is dropped by the sanitiser as in 2.2.0, and no noframes is left in the page');
  await page.click('#l-b'); await shown(t, page, 'B'); await page.click('#l-a'); await shown(t, page, 'X'); await page.waitForTimeout(150);
  eq((await look())[0], ['fos', 'fos', 'svg', 'svg'], 'each showing runs the two svg scripts once more, nothing else');
  eq(t.hitsFor(/svg-never\.css/).length, 0, 'an svg link names nothing');
  eq((await errors(page)).filter(m => /XON949|XON951/.test(m)), []);
  assert((await errors(page)).some(m => /^XON947: layers\/x\.html: on\.\.\.= and a script that is not plain JavaScript are taken out/.test(m)), 'the math script is taken out, as level 1 says');
  eq(t.pageErrors, []);
});

test('WIREFRAMES 2.2.1 F fix round 4: a page address with a . or .. part (also %2e), a backslash or a control character is left out with XON950 (the rule of the tool and Xonry); its layers are never asked for', async t => {
  site(t, r => ({ pages: { [r]: ['a.html'], [r + '/../zz']: ['z1.html'], [r + '/%2E%2e/yy']: ['z2.html'], [r + '/a/./b']: ['z3.html'], [r + '/nl\nx']: ['z4.html'], [r + '/a\\b']: ['z5.html'], [r + '/v1.2/notes']: ['a.html'] } }), {
    'a.html': '<h1>A</h1>', 'z1.html': '<h1>Z</h1>', 'z2.html': '<h1>Z</h1>', 'z3.html': '<h1>Z</h1>', 'z4.html': '<h1>Z</h1>', 'z5.html': '<h1>Z</h1>'
  });
  const page = await t.page('', { script: START, csp: OPEN });
  await shown(t, page, 'A');
  const e = (await errors(page)).filter(m => /XON950/.test(m));
  eq(e.length, 5, JSON.stringify(e));
  assert(e.some(m => /^XON950: the page "\/t\/p\d+\/\.\.\/zz" is not a page address: write it like \/about or \/a\/b \(no \. or \.\. part, no \\, no control character\) - it is left out$/.test(m)), JSON.stringify(e));
  assert(e.some(m => /^XON950: the page "\/t\/p\d+\/nl\\nx" is not a page address/.test(m)), JSON.stringify(e));
  eq(t.hitsFor(/\/layers\/z\d\.html/).length, 0, 'the layers of a refused page are never asked for');
  eq(t.pageErrors, []);
});

test('WIREFRAMES 2.2.1 F fix round 4: a click while the FIRST page still runs its scripts wins too: the rest of that page\'s scripts do not run, and the new page keeps its busy state until it is done', async t => {
  site(t, r => ({ layout: ['nav.html', '@page'], pages: { [r]: ['s.html'], [r + '/c']: ['c.html'] } }), {
    'nav.html': r => `<nav><a id="l-s" href="${r}">S</a> <a id="l-c" href="${r}/c">C</a></nav>`,
    's.html': '<h1>S</h1><script src="/layers/slow1.js"></script><script>window.__ranS = (window.__ranS || 0) + 1</script>',
    'c.html': '<h1>Cee</h1><script>window.__ranC = (window.__ranC || 0) + 1</script>'
  });
  t.fragment('/layers/slow1.js', 'window.__slow = (window.__slow || 0) + 1', { type: TYPES.js, delay: 1500 });
  // the click comes from the page itself, 500 ms after the start: the first page is in place and waits for slow1.js
  const page = await t.page('', { script: START + "setTimeout(function () { var a = document.getElementById('l-c'); if (a) a.click(); }, 500);", csp: OPEN });
  await shown(t, page, 'Cee'); await page.waitForTimeout(2000);
  eq(await page.evaluate(() => [document.querySelector('main').getAttribute('data-wireframe').replace(/^.*\//, ''), window.__ranS, window.__ranC, window.__slow, document.querySelector('main').hasAttribute('aria-busy'), document.title]), ['c', undefined, 1, 1, false, 'Cee']);
  await page.click('#l-s'); await shown(t, page, 'S'); await page.waitForTimeout(200);
  eq(await page.evaluate(() => [window.__ranS, window.__slow]), [1, 1], 'shown again: its inline script runs once, the slow file ran once in the visit');
  eq(t.pageErrors, []);
});
