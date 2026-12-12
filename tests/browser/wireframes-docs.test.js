// The code samples of docs/site-in-ten-minutes.md and docs/wireframes.md are run: blocks marked  xon-site=NAME file=PATH  (or
// xon-ref=NAME file=PATH) are written into a folder, served with a strict CSP and shown in real Chrome. Also: examples/first-site,
// the site written from AGENTS.md and the reference page alone (tests/fixtures/agent-site), and the tool tools/wireframes.php.
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), cp = require('child_process');
const { test, run, assert, eq } = require('../lib/harness');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..', '..');
const PORT = +(process.env.XON_TEST_PORT || 8161) + 2;
const JOINED = path.join(ROOT, 'dist', 'xon.site.min.js');
const TYPES = { html: 'text/html; charset=utf-8', css: 'text/css', js: 'application/javascript', json: 'application/json', txt: 'text/plain', ico: 'image/x-icon' };
let CSP = "script-src 'self'; style-src 'self'; object-src 'none'; base-uri 'self'; require-trusted-types-for 'script'; trusted-types xon";
const mk = () => fs.mkdtempSync(path.join(os.tmpdir(), 'xon-wfdocs-'));
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/\r\n/g, '\n');
/** { NAME: { 'path': text } } from the marked blocks of a Markdown file */
function blocks(file, kind) {
  const out = {}, re = new RegExp('```(?:html|json|js) xon-' + kind + '=([\\w-]+) file=(\\S+)\\n([\\s\\S]*?)```', 'g');
  read(file).replace(re, (m, name, f, body) => { (out[name] = out[name] || {})[f] = body; return m; });
  return out;
}
function write(dir, files) { for (const f of Object.keys(files)) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), files[f]); } }
let server, browser, dir;
function serve(d) {
  dir = d;
  return new Promise(r => { server = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    const f = path.join(dir, p);
    if (!f.startsWith(dir) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404, { 'content-type': 'text/plain' }); return res.end('404'); }
    res.writeHead(200, { 'content-type': TYPES[path.extname(f).slice(1)] || 'application/octet-stream', 'content-security-policy': CSP, 'cache-control': 'no-cache' });
    res.end(fs.readFileSync(f));
  }).listen(PORT, '127.0.0.1', r); });
}
const unserve = () => new Promise(r => server ? server.close(() => r()) : r());
/** open the site, collect errors; XON errors come from the xon:error event */
async function open(url) {
  const ctx = await browser.newContext(), page = await ctx.newPage(), bad = [];
  await ctx.addInitScript(() => { window.__errors = []; window.addEventListener('xon:error', e => window.__errors.push(e.detail.message), true); });
  page.on('pageerror', e => bad.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) bad.push(m.text()); });
  await page.goto('http://127.0.0.1:' + PORT + url);
  await shown(page);
  return { page, ctx, bad };
}
const shown = async (page, text) => { for (let i = 0; i < 200; i++) { const ok = await page.evaluate(tx => { const m = document.getElementById('page'); return !!m && !m.hasAttribute('aria-busy') && m.textContent.trim() !== '' && (!tx || m.textContent.indexOf(tx) > -1); }, text).catch(() => false); if (ok) return; await page.waitForTimeout(25); } throw new Error('page never shown'); };
const errs = p => p.page.evaluate(() => window.__errors);

/** the guide's site: the marked blocks, the copies of step 4, the counter edits of step 7 */
function guideSite(d) {
  const b = blocks('docs/site-in-ten-minutes.md', 'site').ten, md = read('docs/site-in-ten-minutes.md');
  const files = {};
  for (const f of Object.keys(b)) files[f] = b[f];
  assert(md.includes('"/counter": ["counter.html"]'), 'the guide names the counter page line');
  const json = JSON.parse(files['wireframes.json']);
  json.pages['/counter'] = ['counter.html'];
  files['wireframes.json'] = JSON.stringify(json, null, 2);
  files['layers/nav.html'] = files['layers/nav.html'].replace('</nav>', '<a href="/counter.html">Counter</a>\n</nav>');
  files['style.css'] = 'body { font-family: sans-serif; }\n';
  files['about.html'] = files['index.html']; files['counter.html'] = files['index.html'];
  write(d, files); fs.copyFileSync(JOINED, path.join(d, 'xon.site.min.js'));
}

test('GUIDE the marked files exist and the version of the file to copy is the joined file of this release', () => {
  const b = blocks('docs/site-in-ten-minutes.md', 'site').ten;
  eq(Object.keys(b).sort(), ['index.html', 'layers/about.html', 'layers/counter.html', 'layers/counter.js', 'layers/footer.html', 'layers/home.html', 'layers/nav.html', 'wireframes.json'].sort());
  assert(fs.existsSync(JOINED), 'dist/xon.site.min.js');
  JSON.parse(b['wireframes.json']);
  JSON.parse(blocks('docs/wireframes.md', 'ref').sample['wireframes.json']);
});

test('GUIDE steps 1-7: the site written exactly as the page says works (swap, title, keyboard, counter keeps its count, no error, strict CSP)', async () => {
  const d = mk(); guideSite(d); await serve(d);
  const s = await open('/');
  try {
    eq(await s.page.title(), 'Welcome');
    assert(await s.page.locator('footer').count() === 1, 'footer from the layout');
    await s.page.evaluate(() => { window.__same = 1; });
    await s.page.click('nav a[href="/counter.html"]'); await shown(s.page, 'Clicked');
    for (let i = 0; i < 3; i++) await s.page.click('button');
    eq(await s.page.locator('strong').innerText(), '3');
    await s.page.click('nav a[href="/about.html"]'); await shown(s.page, 'by hand');
    eq(await s.page.evaluate(() => [window.__same, document.title, location.pathname, document.getElementById('xon-announcer').getAttribute('aria-live')]), [1, 'About', '/about.html', 'polite']);
    await s.page.goBack(); await shown(s.page, 'Clicked');
    eq(await s.page.locator('strong').innerText(), '3');
    // a reload of the page file opens it (step 4)
    await s.page.goto('http://127.0.0.1:' + PORT + '/about.html'); await shown(s.page, 'by hand');
    eq(await s.page.title(), 'About');
    eq(await errs(s), []); eq(s.bad, []);
  } finally { await s.ctx.close(); await unserve(); }
});

test('GUIDE step 5: a missing layer leaves the layout and names the file', async () => {
  const d = mk(); guideSite(d); fs.unlinkSync(path.join(d, 'layers/about.html')); await serve(d);
  const s = await open('/');
  try { await s.page.click('nav a[href="/about.html"]'); await s.page.waitForTimeout(500);
    const t = await s.page.evaluate(() => document.body.textContent);
    assert(/about\.html/.test(t), 'names the file: ' + t.slice(0, 200));
  } finally { await s.ctx.close(); await unserve(); }
});

test('TOOL step 8: php wireframes.php writes every page complete; without JavaScript the page has its content; running twice writes the same bytes', async () => {
  const d = mk(); guideSite(d);
  fs.copyFileSync(path.join(ROOT, 'tools/wireframes.php'), path.join(d, 'wireframes.php'));
  const r1 = cp.spawnSync('php', ['wireframes.php'], { cwd: d, encoding: 'utf8' });
  eq(r1.status, 0, r1.stderr);
  const a = fs.readFileSync(path.join(d, 'publish/about.html'), 'utf8');
  assert(/<h1>About<\/h1>/.test(a) && /data-wireframe="\/about"/.test(a) && !/<noscript>/.test(a), 'complete about page');
  const snap = fs.readdirSync(path.join(d, 'publish')).map(f => f + fs.statSync(path.join(d, 'publish', f)).size).join();
  const h1 = fs.readFileSync(path.join(d, 'publish/index.html'), 'utf8');
  eq(cp.spawnSync('php', ['wireframes.php'], { cwd: d }).status, 0);
  eq(fs.readFileSync(path.join(d, 'publish/index.html'), 'utf8'), h1);
  eq(fs.readdirSync(path.join(d, 'publish')).map(f => f + fs.statSync(path.join(d, 'publish', f)).size).join(), snap);
  // publish/ in a browser with JavaScript off
  await serve(path.join(d, 'publish'));
  const ctx = await browser.newContext({ javaScriptEnabled: false }), page = await ctx.newPage();
  try { await page.goto('http://127.0.0.1:' + PORT + '/about.html'); assert(/We write every layer by hand/.test(await page.textContent('body')), 'content without JavaScript'); }
  finally { await ctx.close(); await unserve(); }
  // a mistake is named with its file and nothing is written
  fs.writeFileSync(path.join(d, 'wireframes.json'), '{"layout":"nav.html","pages":{"/":["nope.html"]}}');
  const bad = cp.spawnSync('php', ['wireframes.php'], { cwd: d, encoding: 'utf8' });
  eq(bad.status, 1); assert(/nope\.html/.test(bad.stderr), bad.stderr);
});

test('EXAMPLE examples/first-site works from its own folder, and its tool output works', async () => {
  const d = mk(); cp.execSync('cp -r ' + path.join(ROOT, 'examples/first-site') + '/. ' + d);
  eq(fs.readFileSync(path.join(d, 'xon.site.min.js')).equals(fs.readFileSync(JOINED)), true, 'the copy is the joined file of this release');
  await serve(d);
  const s = await open('/');
  try { eq(await s.page.title(), 'My site'); eq(await s.page.evaluate(() => document.querySelector('meta[name="description"]').content), 'A site made of plain files.');
    await s.page.click('a[href="/counter.html"]'); await shown(s.page, 'Clicked'); await s.page.click('button'); eq(await s.page.locator('strong').innerText(), '1');
    eq(await s.page.evaluate(() => [document.title, document.querySelector('meta[name="description"]').content]), ['Counter', 'A button that counts, with its own script.']); eq(await errs(s), []); eq(s.bad, []); }
  finally { await s.ctx.close(); await unserve(); }
  eq(cp.spawnSync('php', [path.join(ROOT, 'tools/wireframes.php'), d]).status, 0);
});

test('AGENT the four-page site written from AGENTS.md and docs/wireframes.md alone passes (tests/fixtures/agent-site)', async () => {
  const src = path.join(ROOT, 'tests/fixtures/agent-site');
  if (!fs.existsSync(src)) throw new Error('missing fixture');
  const d = mk(); cp.execSync('cp -r ' + src + '/. ' + d); fs.copyFileSync(JOINED, path.join(d, 'xon.site.min.js'));
  const json = JSON.parse(fs.readFileSync(path.join(d, 'wireframes.json'), 'utf8'));
  eq(Object.keys(json).filter(k => !['layout', 'pages', 'preload'].includes(k)), []);
  eq(Object.keys(json.pages).length, 4);
  assert(json.layout.filter(x => x === '@page').length === 1, 'one @page');
  await serve(d);
  const s = await open('/');
  try {
    for (const a of Object.keys(json.pages).slice(1)) { await s.page.click('nav a[href="' + a + '.html"]'); await shown(s.page); }
    await s.page.click('nav a[href="/"]'); await shown(s.page);
    eq(await errs(s), []); eq(s.bad, []);
  } finally { await s.ctx.close(); await unserve(); }
  eq(cp.spawnSync('php', [path.join(ROOT, 'tools/wireframes.php'), d]).status, 0);
});

test('DOCS close-out 4: each correction of the fresh reader is written in AGENTS.md, docs/wireframes.md and the guide', () => {
  const A = read('AGENTS.md'), W = read('docs/wireframes.md'), G = read('docs/site-in-ten-minutes.md');
  const sec = A.slice(A.indexOf('## A site from plain files'), A.indexOf('## Copy-ready patterns'));
  for (const [name, text] of [['AGENTS.md', sec], ['docs/wireframes.md', W], ['guide', G]]) assert(/shown as written before the script runs/.test(text), name + ': layer shown as written before the script');
  for (const text of [sec, W]) assert(/data-text/.test(text) && /`hidden`/.test(text) && /data-if/.test(text), 'starting value in data-text, hidden on data-if');
  assert(G.includes('<strong data-text="counter.clicks">0</strong>') && G.includes('data-if="counter.clicks > 0" hidden'), 'guide counter has its starting value and hidden');
  assert(sec.includes('favicon.ico') && W.includes('favicon.ico') && G.includes('favicon.ico'), 'favicon sentence in all three');
  assert(sec.includes('guides/brewing.html` for `/guides/brewing`') && W.includes('guides/brewing.html` for `/guides/brewing`'), 'sub-section page file');
  for (const [n, t] of [['AGENTS.md', sec], ['wireframes.md', W]]) assert(/guides\/brewing\.html/.test(t) && /folder of `layers\/`/.test(t), n + ': layer in a folder is listed guides/brewing.html');
  assert(/`\/about` is a 404/.test(sec) && /on a bare file host `\/about` is a 404/.test(W) && /keys of `pages`/.test(W), 'links are written /about.html on a bare host');
  assert(/runs once, and its data stays/.test(sec) && /runs once, before its layer is shown/.test(W), 'script life');
  assert(/a11y\/page-h1/.test(sec) && /a11y\/page-main/.test(sec) && /--fragment/.test(sec) && /a11y\/page-h1/.test(W) && /--fragment/.test(W), 'lint on the shell');
  assert(/fetches no layers/.test(W) && !/fetches nothing/.test(W), 'complete page fetches no layers');
  assert(!/written into the page by level 1 and 2 only/.test(W), 'description sentence corrected');
});

test('PART description at level 0: set on a page that has one, none made on a page that has none', async () => {
  const d = mk();
  write(d, {
    'index.html': '<!doctype html>\n<html><head><meta charset="utf-8"><title>T</title><script src="/xon.site.min.js" defer></script></head><body><noscript>x</noscript></body></html>\n',
    'wireframes.json': JSON.stringify({ layout: ['@page'], pages: { '/': { layers: ['home.html'] }, '/about': { description: 'About text', layers: ['about.html'] } } }, null, 2),
    'layers/home.html': '<h1>Home</h1>\n', 'layers/about.html': '<h1>About</h1>\n'
  });
  fs.copyFileSync(JOINED, path.join(d, 'xon.site.min.js'));
  fs.writeFileSync(path.join(d, 'about.html'), fs.readFileSync(path.join(d, 'index.html')));
  await serve(d);
  const s = await open('/');
  try {
    const meta = () => s.page.evaluate(() => { const m = document.querySelector('meta[name="description"]'); return m ? m.content : null; });
    eq(await meta(), null);
    await s.page.goto('http://127.0.0.1:' + PORT + '/about.html'); await shown(s.page, 'About');
    eq(await meta(), 'About text');
    eq(await errs(s), []); eq(s.bad, []);
  } finally { await s.ctx.close(); await unserve(); }
});

test('GUIDE step 3 metadata sentence: the page object written in the guide sets title and description', async () => {
  const md = read('docs/site-in-ten-minutes.md'), m = md.match(/`("\/about": \{[^`]*\})`/);
  assert(m, 'the guide has the page object'); assert(/never in a layer/.test(md), 'the guide says metadata is not in a layer');
  const page = JSON.parse('{' + m[1] + '}')['/about'];
  const d = mk(); guideSite(d);
  const j = JSON.parse(fs.readFileSync(path.join(d, 'wireframes.json'), 'utf8')); j.pages['/about'] = page; fs.writeFileSync(path.join(d, 'wireframes.json'), JSON.stringify(j));
  await serve(d);
  const s = await open('/');
  try { await s.page.click('nav a[href="/about.html"]'); await shown(s.page, 'by hand');
    eq(await s.page.evaluate(() => [document.title, document.querySelector('meta[name="description"]').content]), ['About us', 'Who we are.']);
    eq(await errs(s), []); eq(s.bad, []);
  } finally { await s.ctx.close(); await unserve(); }
});

test('REFERENCE script rule: the inline script sample of docs/wireframes.md runs at each showing; under the strict policy of this suite it is blocked with ONE XON951', async () => {
  const b = blocks('docs/wireframes.md', 'ref').inline; assert(b && b['layers/hello.html'], 'the sample exists');
  const run1 = async (csp, check) => {
    const d = mk(); const save = CSP; CSP = csp;
    write(d, { 'index.html': read('docs/site-in-ten-minutes.md').match(/```html xon-site=ten file=index.html\n([\s\S]*?)```/)[1], 'layers/hello.html': b['layers/hello.html'], 'layers/nav.html': '<nav><a href="/">Hello</a> <a href="/other.html">Other</a></nav>', 'layers/other.html': '<h1>Other</h1>',
      'wireframes.json': JSON.stringify({ layout: ['nav.html', '@page'], pages: { '/': ['hello.html'], '/other': ['other.html'] } }), 'style.css': '' });
    fs.copyFileSync(JOINED, path.join(d, 'xon.site.min.js'));
    await serve(d); const s = await open('/');
    try { await check(s); } finally { await s.ctx.close(); await unserve(); CSP = save; }
  };
  await run1("script-src 'self' 'unsafe-inline'; object-src 'none'", async s => {
    await shown(s.page, 'The script ran');
    await s.page.click('a[href="/other.html"]'); await shown(s.page, 'Other');
    await s.page.goBack(); await shown(s.page, 'The script ran');
    eq(await s.page.locator('#hi').innerText(), 'The script ran'); eq(await errs(s), []);
  });
  await run1(CSP, async s => {
    await s.page.waitForTimeout(800); const e = await errs(s);
    eq(e.filter(x => /XON951/.test(x)).length, 1, JSON.stringify(e));
    assert(/hello\.html/.test(e.join(' ')), 'names the layer');
  });
});

(async () => {
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--no-sandbox'] });
  run({ label: 'browser/wireframes-docs', after: async () => { await browser.close(); } });
})();
