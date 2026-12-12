// Level 1 (tools/wireframes.php): the metadata tags, canonical and og:url, the sitemap, and the stops of decision B. Node + php, no browser.
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const { test, run, assert, eq } = require('../lib/harness');
const TOOL = path.join(__dirname, '..', '..', 'tools', 'wireframes.php');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'wf-tool-'));
let n = 0;
const J = o => JSON.stringify(o);
const INDEX = '<!doctype html>\n<html><head><meta charset="utf-8"><title>Site</title></head><body><noscript>x</noscript></body></html>\n';
function site(json, extra = {}, index = INDEX) {
  const d = path.join(TMP, 's' + n++), files = Object.assign({ 'index.html': index, 'wireframes.json': typeof json === 'string' ? json : J(json), 'layers/home.html': '<h1>Home</h1>\n', 'layers/about.html': '<h1>About</h1>\n' }, extra);
  for (const [f, t] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.writeFileSync(path.join(d, f), t); }
  return d;
}
const tool = d => { const r = cp.spawnSync('php', [TOOL, d], { encoding: 'utf8' }); return { code: r.status, out: r.stdout, err: r.stderr }; };
const page = (d, f) => fs.readFileSync(path.join(d, 'publish', f), 'utf8');
const head = h => h.slice(0, h.indexOf('</head>'));
const count = (h, re) => (head(h).match(re) || []).length;
const unesc = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&amp;/g, '&');
const attr = (h, re) => { const m = head(h).match(re); return m ? unesc(m[1]) : null; };
const wellFormed = f => cp.spawnSync('php', ['-r', '$d=new DOMDocument; exit($d->load($argv[1]) ? 0 : 1);', f]).status === 0;
const KINDS = [/<title>/g, /name="description"/g, /name="keywords"/g, /name="robots"/g, /property="og:title"/g, /property="og:description"/g, /property="og:image"/g, /property="og:url"/g, /rel="canonical"/g];

const NASTY = 'Tom\'s "best" <b>tea</b> & 茶';
test('B: every metadata value is escaped, and the value in the head is the JSON text (round trip)', () => {
  const d = site({ url: 'https://example.com', pages: { '/': { title: NASTY, description: NASTY + ' d', keywords: NASTY + ' k', robots: 'noindex, follow', image: '/img/s.jpg', layers: ['home.html'] } } });
  const r = tool(d); eq(r.code, 0, r.err); const h = page(d, 'index.html');
  eq(attr(h, /<title>(.*?)<\/title>/), NASTY);
  eq(attr(h, /name="description" content="([^"]*)"/), NASTY + ' d'); eq(attr(h, /name="keywords" content="([^"]*)"/), NASTY + ' k');
  eq(attr(h, /name="robots" content="([^"]*)"/), 'noindex, follow'); eq(attr(h, /property="og:title" content="([^"]*)"/), NASTY);
  eq(attr(h, /property="og:description" content="([^"]*)"/), NASTY + ' d'); eq(attr(h, /property="og:image" content="([^"]*)"/), 'https://example.com/img/s.jpg');
  eq(attr(h, /rel="canonical" href="([^"]*)"/), 'https://example.com/'); eq(attr(h, /property="og:url" content="([^"]*)"/), 'https://example.com/');
  assert(!/<b>tea/.test(head(h)), 'no raw markup from a value');
});
test('B: no duplicate tags: index.html own tags of a kind are replaced, other kinds kept', () => {
  const idx = '<!doctype html>\n<html><head><meta charset="utf-8"><title>Site</title>\n<meta name="description" content="old > desc"><meta content="old" property="og:title"><META NAME=\'robots\' CONTENT=\'all\'>\n<link rel="canonical" href="https://old.example/"><meta property="og:url" content="https://old.example/"><meta name="author" content="me"></head><body><noscript>x</noscript></body></html>\n';
  const d = site({ url: 'https://example.com', pages: { '/': { description: 'new', layers: ['home.html'] }, '/about': { robots: 'noindex', layers: ['about.html'] } } }, {}, idx);
  eq(tool(d).code, 0);
  for (const f of ['index.html', 'about.html']) { const h = page(d, f); for (const re of KINDS) assert(count(h, re) <= 1, f + ' has two of ' + re); assert(count(h, /name="author"/g) === 1, 'author kept'); assert(count(h, /og:title/g) === 1 && count(h, /canonical/g) === 1 && count(h, /og:url/g) === 1, f); assert(!/old\.example/.test(head(h)), f + ' old canonical'); }
  eq(attr(page(d, 'index.html'), /name="description" content="([^"]*)"/), 'new'); assert(/CONTENT='all'/.test(head(page(d, 'index.html'))), 'robots of index.html kept for the page that has none (about has its own)');
  eq(attr(page(d, 'about.html'), /name="robots" content="([^"]*)"/), 'noindex'); eq(count(page(d, 'about.html'), /name="description"/g), 1);
});
test('B: sitemap: well-formed, in order, no /404, no noindex, UTF-8 percent-encoding, XML-escaped', () => {
  const d = site({ url: 'https://example.com', pages: { '/': ['home.html'], '/zeta': ['about.html'], '/café/x y': ['about.html'], '/p&q': ['about.html'], '/secret': { robots: 'noindex', layers: ['about.html'] }, '/404': ['about.html'] } });
  const r = tool(d); eq(r.code, 0, r.err); const x = page(d, 'sitemap.xml');
  assert(wellFormed(path.join(d, 'publish/sitemap.xml')), 'DOM loads it');
  eq([...x.matchAll(/<loc>(.*?)<\/loc>/g)].map(m => m[1]), ['https://example.com/', 'https://example.com/zeta.html', 'https://example.com/caf%C3%A9/x%20y.html', 'https://example.com/p%26q.html']);
  assert(/^<\?xml version="1.0" encoding="UTF-8"\?>\n<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/.test(x), 'header');
  assert(!/secret|404/.test(x), 'noindex and 404 left out');
  assert(!/<link rel="canonical"/.test(page(d, '404.html')) && !/og:url/.test(page(d, '404.html')), '404 has no canonical');
});
test('B: a "url" with a character XML must escape gives a well-formed sitemap', () => {
  const d = site({ url: 'https://a&b.example.com', pages: { '/': ['home.html'] } }); eq(tool(d).code, 0);
  assert(/<loc>https:\/\/a&amp;b\.example\.com\/<\/loc>/.test(page(d, 'sitemap.xml')) && wellFormed(path.join(d, 'publish/sitemap.xml')));
  assert(/href="https:\/\/a&amp;b\.example\.com\/"/.test(page(d, 'index.html')));
});
test('B: without "url": no sitemap, no canonical, no og:url, one note line; a full https image still gets og:image, a relative one does not', () => {
  const d = site({ pages: { '/': { image: 'https://cdn.example.com/s.jpg', layers: ['home.html'] }, '/about': { image: '/img/s.jpg', layers: ['about.html'] } } });
  const r = tool(d); eq(r.code, 0);
  eq(r.err.split('\n').filter(l => l.startsWith('note:')), ['note: no "url" in wireframes.json, so no sitemap.xml and no canonical, og:url or og:image address (add "url": "https://example.com")']);
  assert(!fs.existsSync(path.join(d, 'publish/sitemap.xml')));
  eq(count(page(d, 'index.html'), /canonical|og:url/g), 0); eq(attr(page(d, 'index.html'), /og:image" content="([^"]*)"/), 'https://cdn.example.com/s.jpg'); eq(count(page(d, 'about.html'), /og:image/g), 0);
});
test('B: a sub-folder site: addresses carry the folder, the image rule, url with the folder or without', () => {
  const idx = INDEX.replace('<title>', '<meta name="xon-base" content="/mysite/"><title>');
  for (const u of ['https://example.com/mysite', 'https://example.com/mysite/']) {
    const d = site({ url: u, pages: { '/': { image: '/mysite/img/a.jpg', layers: ['home.html'] }, '/guides/brew': { image: '/img/b.jpg', layers: ['about.html'] } } }, {}, idx);
    const r = tool(d); eq(r.code, 0, r.err);
    eq(attr(page(d, 'index.html'), /rel="canonical" href="([^"]*)"/), 'https://example.com/mysite/'); eq(attr(page(d, 'index.html'), /og:image" content="([^"]*)"/), 'https://example.com/mysite/img/a.jpg');
    eq(attr(page(d, 'guides/brew.html'), /rel="canonical" href="([^"]*)"/), 'https://example.com/mysite/guides/brew.html'); eq(attr(page(d, 'guides/brew.html'), /og:image" content="([^"]*)"/), 'https://example.com/mysite/img/b.jpg');
    eq([...page(d, 'sitemap.xml').matchAll(/<loc>(.*?)<\/loc>/g)].map(m => m[1]), ['https://example.com/mysite/', 'https://example.com/mysite/guides/brew.html']);
  }
  const d = site({ url: 'https://example.com/other', pages: { '/': ['home.html'] } }, {}, idx); const r = tool(d);
  eq(r.code, 1); assert(/"url" is the address of the home page/.test(r.err));
});
test('B: bad values stop the tool (XON950 texts) and write nothing', () => {
  const bad = [
    [{ url: 'example.com', pages: { '/': ['home.html'] } }, /^wireframes\.json: "url" is the address of the home page, https:\/\/example\.com - no canonical, og:url or sitemap/m],
    [{ url: 5, pages: { '/': ['home.html'] } }, /"url" is the address of the home page/],
    [{ pages: { '/about': { keywords: ['a', 'b'], layers: ['about.html'] } } }, /page \/about: "keywords" is text in " ", not a list or number - it is left out/],
    [{ pages: { '/': { robots: 7, layers: ['home.html'] } } }, /page \/: "robots" is text/],
    [{ pages: { '/': { image: 'data:image/png;base64,AAAA', layers: ['home.html'] } } }, /page \/: "image" is an address that starts with \/ or https:\/\/ - it is left out/],
    [{ pages: { '/': { image: '//cdn.example.com/a.jpg', layers: ['home.html'] } } }, /"image" is an address that starts with/],
    [{ pages: { '/': { image: 'javascript:alert(1)', layers: ['home.html'] } } }, /"image" is an address that starts with/],
  ];
  for (const [j, re] of bad) { const d = site(j), r = tool(d); eq(r.code, 1, J(j)); assert(re.test(r.err), r.err); assert(!fs.existsSync(path.join(d, 'publish')), 'nothing written'); }
  const d = site({ pages: { '/': { keyword: 'x', layers: ['home.html'] } } }); assert(/unknown key "keyword" in page/.test(tool(d).err), 'a misspelt key warns');
  eq(tool(site({ pages: { '/': { keywords: '', description: '', layers: ['home.html'] } } })).code, 0);
});
test('B: an empty text is the same as no key (no empty tag)', () => {
  const d = site({ pages: { '/': { description: '', keywords: '', layers: ['home.html'] } } }); eq(tool(d).code, 0);
  eq(count(page(d, 'index.html'), /name="description"|name="keywords"/g), 0);
});
test('B: a sitemap.xml the person wrote wins: copied, none written, one line says so', () => {
  const d = site({ url: 'https://example.com', pages: { '/': ['home.html'] } }, { 'sitemap.xml': '<mine/>' }); const r = tool(d);
  eq(r.code, 0); eq(page(d, 'sitemap.xml'), '<mine/>'); assert(/note: sitemap\.xml is yours/.test(r.err));
});
test('B: running twice writes the same bytes (sitemap and pages)', () => {
  const d = site({ url: 'https://example.com', pages: { '/': { title: NASTY, layers: ['home.html'] }, '/about': ['about.html'] } }); tool(d);
  const a = ['index.html', 'about.html', 'sitemap.xml'].map(f => page(d, f)); tool(d); eq(['index.html', 'about.html', 'sitemap.xml'].map(f => page(d, f)), a);
});
test('C: an index.html whose body holds more than <noscript> and scripts stops the tool and says what to move', () => {
  const body = b => INDEX.replace('<noscript>x</noscript>', b);
  const r = tool(site({ pages: { '/': ['home.html'] } }, {}, body('<header>H</header><noscript>x</noscript>'))); eq(r.code, 1);
  assert(/^index\.html: the body holds only <noscript>; put <header> into a layer of the layout$/m.test(r.err), r.err);
  assert(/put the text into/.test(tool(site({ pages: { '/': ['home.html'] } }, {}, body('hello'))).err));
  eq(tool(site({ pages: { '/': ['home.html'] } }, {}, body('<!-- c -->\n<noscript>x</noscript>\n<script src="/a.js" defer></script>\n'))).code, 0);
});
test('B: level 2 (check off): a bad value is left out with a warning, never an error; the pages carry the tags', () => {
  const d = site({ url: 'https://example.com', pages: { '/': { keywords: [1], title: 'T', layers: ['home.html'] } } });
  const r = cp.spawnSync('php', ['-r', 'require $argv[1]; $s=wireframes_read($argv[2], false); $p=wireframes_page($s, "/"); echo json_encode([$s["errors"], $s["warnings"], $p["status"], strpos($p["html"], "og:url") !== false, wf_sitemap($s)]);', TOOL, d], { encoding: 'utf8' });
  const o = JSON.parse(r.stdout); eq(o[0], []); assert(/keywords" is text/.test(o[1].join('\n'))); eq(o[2], 200); eq(o[3], true); assert(/<loc>https:\/\/example\.com\/<\/loc>/.test(o[4]));
});
test('B: the tool gives the complete page the one marker the part looks for', () => {
  const d = site({ url: 'https://example.com', pages: { '/': ['home.html'] } }); tool(d); assert(/<main id="page" data-wireframe="\/"/.test(page(d, 'index.html')));
});
const crypto = require('crypto'), sha = c => "'sha256-" + crypto.createHash('sha256').update(c).digest('base64') + "'";
const CSP = '<meta http-equiv="Content-Security-Policy" content="default-src \'self\'; script-src \'self\'">';
test('F: a script written in a layer is kept where it stands, no error, and its sha256 goes into the page policy (script-src only)', () => {
  const c = 'window.a=1', c2 = 'window.b=2';
  const d = site({ pages: { '/': ['home.html'], '/about': ['about.html'] } }, { 'layers/home.html': '<h1>Home</h1><script>' + c + '</script>', 'layers/about.html': '<h1>About</h1><script type="module">' + c2 + '</script>' }, INDEX.replace('</head>', CSP + '</head>'));
  const r = tool(d); eq(r.code, 0, r.err); const h = page(d, 'index.html');
  assert(h.includes('<script>' + c + '</script>'), 'script kept in place'); assert(!/data-wireframe-script/.test(h));
  assert(h.includes("default-src 'self'; script-src 'self' " + sha(c) + ' ' + sha(c2) + '"') || (h.includes(sha(c)) && h.includes(sha(c2)) && /default-src 'self'; script-src/.test(h)), h.split('\n').slice(0, 3).join('|'));
  assert(fs.readFileSync(path.join(d, 'index.html'), 'utf8').indexOf('sha256') < 0, 'the person file is unchanged'); assert(fs.readFileSync(path.join(d, 'layers/home.html'), 'utf8') === '<h1>Home</h1><script>' + c + '</script>');
});
test("F: a policy with 'unsafe-inline' is not changed (a policy with only default-src gets a script-src, CRLF gets both hashes); on...= and a JSON script still stop", () => {
  const mk = (pol, home) => site({ pages: { '/': ['home.html'] } }, { 'layers/home.html': home || '<h1>Home</h1><script>x=1</script>' }, INDEX.replace('</head>', pol + '</head>'));
  let d = mk(CSP.replace("script-src 'self'", "script-src 'self' 'unsafe-inline'")); eq(tool(d).code, 0); assert(page(d, 'index.html').indexOf('sha256') < 0);
  d = mk('<meta http-equiv="Content-Security-Policy" content="default-src \'self\' \'unsafe-inline\'">'); eq(tool(d).code, 0); assert(page(d, 'index.html').indexOf('sha256') < 0);
  d = mk('<meta http-equiv="Content-Security-Policy" content="default-src \'self\'">'); eq(tool(d).code, 0); assert(/default-src 'self'; script-src 'self' 'sha256-/.test(page(d, 'index.html'))); // only default-src: script-src falls back to it, so it gets its sources plus the hashes
  d = mk(CSP, '<h1>Home</h1>\r\n<script>\r\nx=1\r\n</script>'); eq(tool(d).code, 0); assert(page(d, 'index.html').includes(sha('\r\nx=1\r\n')) && page(d, 'index.html').includes(sha('\nx=1\n'))); // CRLF layer: both forms
  d = mk(CSP, '<h1>Home</h1><b onclick="x()">b</b>'); const r = tool(d); eq(r.code, 1); assert(/on\.\.\.= and a script that is not plain JavaScript/.test(r.err));
  d = mk(CSP, '<h1>Home</h1><script type="application/ld+json">{}</script>'); eq(tool(d).code, 1);
});
test('F fix: a control character or a XML-invalid character in "url" or in a value stops the tool (level 2: left out with a warning); a trailing line feed is refused too (D flag); tab and line break in a value stay', () => {
  const bad = [
    [{ url: 'https://example.com\u0001', pages: { '/': ['home.html'] } }, /"url" is the address of the home page/],
    [{ url: 'https://example.com\n', pages: { '/': ['home.html'] } }, /"url" is the address of the home page/],
    [{ url: 'https://exam￿ple.com', pages: { '/': ['home.html'] } }, /"url" is the address of the home page/],
    [{ pages: { '/': { title: 'T\u0001x', layers: ['home.html'] } } }, /page \/: "title" holds a control character/],
    [{ pages: { '/': { description: 'a\u0000b', layers: ['home.html'] } } }, /"description" holds a control character/],
    [{ pages: { '/': { keywords: 'a\u007fb', layers: ['home.html'] } } }, /"keywords" holds a control character/],
    [{ pages: { '/': { robots: 'a\u0085b', layers: ['home.html'] } } }, /"robots" holds a control character/],
    [{ pages: { '/': { image: '/a\u001f.png', layers: ['home.html'] } } }, /"image" holds a control character/],
    [{ pages: { '/': { image: '/a.png\n', layers: ['home.html'] } } }, /"image" is an address that starts with/],
  ];
  for (const [j, re] of bad) {
    const d = site(j), r = tool(d); eq(r.code, 1, J(j)); assert(re.test(r.err), r.err); assert(!fs.existsSync(path.join(d, 'publish')), 'nothing written');
    const o = cp.spawnSync('php', ['-r', 'require $argv[1]; $s = wireframes_read($argv[2], false); echo json_encode([$s["errors"], count($s["warnings"]) > 0, $s["url"]]); if ($s["pages"]) { $h = wireframes_page($s, "/")["html"]; echo "\\n" . (preg_match("~[\\x00-\\x08\\x0b\\x0c\\x0e-\\x1f\\x7f]~", $h) ? "RAW" : "clean"); $m = wf_sitemap($s); if ($m !== null) { $d = new DOMDocument; echo $d->loadXML($m) ? "\\nxml" : "\\nBADXML"; } }', TOOL, d], { encoding: 'utf8' });
    const lines = o.stdout.split('\n'); eq(JSON.parse(lines[0]), [[], true, null], 'level 2: no error, a warning, no url: ' + J(j)); assert(lines[1] === 'clean', 'no raw control byte in the page: ' + o.stdout + o.stderr);
  }
  const d = site({ url: 'https://example.com', pages: { '/': { description: 'line\nbreak\tand tab', layers: ['home.html'] } } }); eq(tool(d).code, 0);
  eq(cp.spawnSync('php', ['-r', 'require $argv[1]; echo wf_ctl("a\\x01") ? 1 : 0, wf_ctl("a\\tb\\n\\r") ? 1 : 0, wf_ctl("\\u{fffe}") ? 1 : 0, wf_ctl("é茶") ? 1 : 0;', TOOL], { encoding: 'utf8' }).stdout, '1010');
  const h1 = site({ pages: { '/': ['home.html'] } }, { 'layers/home.html': '<h1>Ho\u0001me</h1>' }); eq(tool(h1).code, 0); assert(!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(head(page(h1, 'index.html'))), 'a title taken from an h1 carries no control byte');
  const names = site({ pages: { '/': ['home.html\n'] } }); eq(tool(names).code, 1); // a layer name with a trailing line feed is not a usable name
});
test('F fix: the sha256 of a script goes into the policy only for static .html layers, never for what a .php layer prints (a query value in it)', () => {
  const d = site({ pages: { '/': ['home.html', 'dyn.php'] } }, { 'layers/home.html': '<h1>Home</h1><script>window.ok=1</script>', 'layers/dyn.php': '<?php echo "<p>" . $_GET["q"] . "</p>";' }, INDEX.replace('</head>', CSP + '</head>'));
  const evil = 'window.__pwn=1';
  const o = cp.spawnSync('php', ['-r', 'require $argv[1]; $s = wireframes_read($argv[2], false); echo wireframes_page($s, "/", fn($f) => "<p>x</p><script>" . $argv[3] . "</script>")["html"];', TOOL, d, evil], { encoding: 'utf8' }).stdout;
  assert(o.includes('window.__pwn=1</script>'), 'the php output is written where it stands');
  assert(!o.includes(sha(evil)), 'the script a php layer printed has no hash'); assert(o.includes(sha('window.ok=1')), 'the static layer script has its hash');
  // the same for a php layer of ANOTHER page and for one listed in the layout
  const d2 = site({ layout: ['lay.php', '@page'], pages: { '/': ['home.html'], '/b': ['dyn.php'] } }, { 'layers/lay.php': '<?php echo 1;', 'layers/dyn.php': '<?php echo 1;', 'layers/home.html': '<h1>Home</h1><script>window.ok=1</script>' }, INDEX.replace('</head>', CSP + '</head>'));
  const o2 = cp.spawnSync('php', ['-r', 'require $argv[1]; $s = wireframes_read($argv[2], false); foreach (["/", "/b"] as $a) echo wireframes_page($s, $a, fn($f) => "<script>" . $argv[3] . "</script>")["html"];', TOOL, d2, evil], { encoding: 'utf8' }).stdout;
  assert(!o2.includes(sha(evil)) && o2.includes(sha('window.ok=1')));
});
test('F fix: a page with a script written in a layer loads the XON file of the head without defer (XON exists when the script runs); a page without one keeps defer; other deferred scripts stay deferred', () => {
  const idx = INDEX.replace('</head>', '<script src="/xon.site.min.js" defer></script><script defer src=\'/xon/xon.min.js?v=1\' async="async"></script><script src="/own.js" defer></script></head>');
  const d = site({ pages: { '/': ['home.html'], '/about': ['about.html'] } }, { 'layers/home.html': '<h1>Home</h1><script>var c = xon.data("c", {n: 0})</script>' }, idx);
  eq(tool(d).code, 0);
  const h = head(page(d, 'index.html')), a = head(page(d, 'about.html'));
  assert(h.includes('<script src="/xon.site.min.js"></script>') && h.includes("<script src='/xon/xon.min.js?v=1'></script>"), h);
  assert(h.includes('<script src="/own.js" defer></script>'), 'a script of the person keeps its defer');
  assert(a.includes('<script src="/xon.site.min.js" defer></script>') && a.includes('async="async"'), 'a page without a script of its layers is as before: ' + a);
  assert(fs.readFileSync(path.join(d, 'index.html'), 'utf8').includes('defer'), 'the person file is unchanged');
});
test('F fix: scripts written in layers are written at the end of the page (before </body>, after every element, layout included), in the order of level 0 (layout layers, then the page), code as written', () => {
  const c1 = 'window.s1=!!document.getElementById("below")', c2 = 'window.c="a<!-- x -->b"', c3 = '<!--\nwindow.w=7;\n//-->', c4 = 'window.f=!!document.getElementById("foot")';
  const d = site({ layout: ['head.html', '@page', 'foot.html'], pages: { '/': ['home.html'] } }, {
    'layers/head.html': '<header>h</header>', 'layers/foot.html': '<footer id="foot">f</footer><script>' + c4 + '</script>',
    'layers/home.html': '<script>' + c1 + '</script><h1>Home</h1><p id="below">b</p><script type="module">' + c2 + '</script><script>' + c3 + '</script>'
  }, INDEX.replace('</head>', CSP + '</head>'));
  const r = tool(d); eq(r.code, 0, r.err); const h = page(d, 'index.html');
  const at = c => h.indexOf('>' + c + '</script>'), end = h.lastIndexOf('</body>');
  for (const c of [c1, c2, c3, c4]) { assert(at(c) > -1, 'written as it is: ' + c); assert(sha(c) && h.includes(sha(c)), 'hash of the original text: ' + c); }
  assert(at(c1) > h.indexOf('id="foot"') && at(c1) > h.indexOf('id="below"') && at(c4) > h.indexOf('id="below"') && at(c3) < end, 'after every element, before </body>');
  assert(at(c4) < at(c1) && at(c1) < at(c2) && at(c2) < at(c3), 'order of level 0: footer of the layout, then the page scripts in order');
  assert(!/<main[^>]*>[\s\S]*<script>[\s\S]*<\/main>/.test(h), 'no script stays inside the page');
});
test('F fix: a script tag the browser reads as text (textarea, attribute value, template, noscript, title, xmp, style, comment) stays where it is, is not moved, hashed or loaded, and is no XON947; a script the browser runs (in svg, in select) is moved and hashed', () => {
  const text = '<textarea id="ta"><script>window.ta=1</script><script src="/layers/never.js"></script><link rel="stylesheet" href="https://cdn.example/x.css"></textarea>' +
    '<input id="in" value="<script>window.inp=1</script>"><input data-x=\'<script>window.inq=1</script>\'><template><script>window.tp=1</script><template></template><script>window.tp2=1</script></template>' +
    '<noscript><script>window.ns=1</script></noscript><title><script>window.ti=1</script></title><xmp><script>window.xm=1</script></xmp><style>/*<script>window.st=1</script>*/</style><!-- <script>window.cm=1</script> -->';
  const runs = '<svg width="1" height="1"><title><script>window.svgt=1</script></title></svg><select><script>window.sel=1</script></select><script>window.top1=1</script>';
  const d = site({ pages: { '/': ['home.html'] } }, { 'layers/home.html': '<h1>Home</h1>' + text + runs }, INDEX.replace('</head>', CSP + '</head>'));
  const r = tool(d); eq(r.code, 0, r.err); const h = page(d, 'index.html');
  assert(h.includes(text), 'the text stays exactly where it was');
  for (const c of ['window.ta=1', 'window.inp=1', 'window.inq=1', 'window.tp=1', 'window.tp2=1', 'window.ns=1', 'window.ti=1', 'window.xm=1', 'window.st=1', 'window.cm=1']) assert(!h.includes(sha(c)), 'no hash for ' + c);
  for (const c of ['window.svgt=1', 'window.sel=1', 'window.top1=1']) { assert(h.includes(sha(c)), 'hash for ' + c); assert(h.lastIndexOf('<script>' + c + '</script>') > h.indexOf('</main>'), 'moved to the end: ' + c); }
  assert(!/never\.js\?v=|x\.css/.test(head(h)), 'nothing named inside a textarea is written into the page');
});
test('F fix round 4: inside svg and math the tool reads tags as a page does: a textarea or noscript in an HTML integration point (foreignObject, desc, math mi) or after a tag that leaves svg (<p>) is text again; an svg script and one in foreignObject run; a math script never runs (XON947 stop); an svg <link> names nothing', () => {
  const text = '<svg><foreignObject><textarea><script>window.fota=1</script></textarea></foreignObject></svg><math><mi><textarea><script>window.mita=1</script></textarea></mi></math>' +
    '<svg><p>x</p><textarea><script>window.bo=1</script></textarea></svg><svg><desc><noscript><script>window.dn=1</script></noscript></desc></svg>' +
    '<svg><link rel="stylesheet" href="https://cdn.example/svg.css"></svg>';
  const runs = '<svg><g><script>window.svg=1</script></g></svg><svg><foreignObject><script>window.fos=1</script></foreignObject></svg><svg><style><script>window.svs=1</script></style></svg>';
  const d = site({ pages: { '/': ['home.html'] } }, { 'layers/home.html': '<h1>Home</h1>' + text + runs }, INDEX.replace('</head>', CSP + '</head>'));
  const r = tool(d); eq(r.code, 0, r.err); const h = page(d, 'index.html');
  assert(h.includes(text), 'the text stays exactly where it was (and the svg link is no named file, so no XON949 stop)');
  for (const c of ['window.fota=1', 'window.mita=1', 'window.bo=1', 'window.dn=1']) assert(!h.includes(sha(c)), 'no hash for ' + c);
  for (const c of ['window.svg=1', 'window.fos=1', 'window.svs=1']) { assert(h.includes(sha(c)), 'hash for ' + c); assert(h.lastIndexOf('<script>' + c + '</script>') > h.indexOf('</main>'), 'moved to the end: ' + c); }
  const m = site({ pages: { '/': ['home.html'] } }, { 'layers/home.html': '<h1>Home</h1><math><script>window.ms=1</script></math>' }), rm = tool(m);
  eq(rm.code, 1, rm.err); assert(/^layers\/home\.html: on\.\.\.= and a script that is not plain JavaScript are taken out; write data-on-click$/m.test(rm.err), rm.err);
});
test('F fix: a page address with a . or .. part (also written %2e), a backslash or a control character stops the tool, nothing is written anywhere; Xonry (check off) leaves the page out of the pages and of the sitemap', () => {
  for (const bad of ['/../../zz', '/sub/../esc', '/%2e%2e/yy', '/%2E./yy', '/a/./b', 'nl\nx', '/a\\b']) {
    const d = path.join(site({ url: 'https://example.com', pages: { '/': ['home.html'], [bad]: ['about.html'] } }), 'in', 'deep');
    fs.mkdirSync(d, { recursive: true });
    for (const f of ['index.html', 'wireframes.json', 'layers']) fs.renameSync(path.join(d, '..', '..', f), path.join(d, f));
    const before = fs.readdirSync(path.join(d, '..', '..')).concat(fs.readdirSync(path.join(d, '..'))).join(',');
    const r = tool(d); eq(r.code, 1, bad + ': ' + r.err);
    assert(/is not a page address: write it like \/about or \/a\/b \(no \. or \.\. part, no \\, no control character\) - it is left out/.test(r.err), r.err);
    eq(fs.readdirSync(path.join(d, '..', '..')).concat(fs.readdirSync(path.join(d, '..'))).join(','), before, bad + ': nothing written outside the site folder');
    assert(!fs.existsSync(path.join(d, 'publish')), bad + ': nothing published');
    const o = cp.spawnSync('php', ['-r', 'require $argv[1]; $s = wireframes_read($argv[2], false); echo json_encode([array_keys($s["pages"]), wf_sitemap($s), count($s["warnings"]), count($s["errors"])]);', TOOL, d], { encoding: 'utf8' });
    const [keys, map, warn, errs] = JSON.parse(o.stdout);
    eq(keys, ['/'], bad); eq(errs, 0, bad); assert(warn >= 1, bad); assert(!/\.\.|%2e|zz|esc|yy|nl|a\/b/i.test(map.replace('https://example.com/', '')), map);
  }
});
test('F fix: a layer that is a link to a file outside layers/, and a site file that is a link to a file outside the folder, stop the tool; nothing of them is published', () => {
  const secret = path.join(TMP, 'secret-' + n + '.txt'); fs.writeFileSync(secret, 'TOP SECRET');
  let d = site({ pages: { '/': ['home.html', 'leak.html'] } }); fs.symlinkSync(secret, path.join(d, 'layers', 'leak.html'));
  let r = tool(d); eq(r.code, 1, r.err); assert(/^layers\/leak\.html: a link to a file outside layers\/ - put the file itself there$/m.test(r.err), r.err); assert(!fs.existsSync(path.join(d, 'publish')));
  d = site({ pages: { '/': ['home.html'] } }); fs.symlinkSync(secret, path.join(d, 'notes.txt'));
  r = tool(d); eq(r.code, 1, r.err); assert(/^notes\.txt: a link to a file outside the folder - put the file itself there$/m.test(r.err), r.err); assert(!fs.existsSync(path.join(d, 'publish')));
  d = site({ pages: { '/': ['home.html'] } }); fs.writeFileSync(path.join(d, 'real.txt'), 'mine'); fs.symlinkSync(path.join(d, 'real.txt'), path.join(d, 'inside.txt'));
  r = tool(d); eq(r.code, 0, r.err); eq(fs.readFileSync(path.join(d, 'publish', 'inside.txt'), 'utf8'), 'mine', 'a link that stays inside the folder is published as its file');
  // level 2 (Xonry reads with the checks off): a LAYOUT layer that is a link out of layers/ is never read into any page (the page answers 500), nor hashed
  fs.writeFileSync(secret, 'TOP SECRET<script>window.sec=1</script>');
  d = site({ layout: ['nav.html', '@page'], pages: { '/': ['home.html'], '/about': ['about.html', 'leak2.html'] } }, { 'layers/home.html': '<h1>Home</h1><script>window.h=1</script>' }, INDEX.replace('</head>', CSP + '</head>'));
  fs.symlinkSync(secret, path.join(d, 'layers', 'nav.html')); fs.symlinkSync(secret, path.join(d, 'layers', 'leak2.html'));
  const o = cp.spawnSync('php', ['-r', 'require $argv[1]; $s = wireframes_read($argv[2], false); $o = []; foreach (["/", "/about"] as $k) { $p = wireframes_page($s, $k); $o[] = [$p["status"], $p["html"]]; } echo json_encode($o);', TOOL, d], { encoding: 'utf8' });
  for (const [status, html] of JSON.parse(o.stdout)) {
    eq(status, 500, html); assert(!/TOP SECRET/.test(html), 'the text of a file outside the folder is never in a page');
    assert(/layers\/nav\.html is not a file inside layers\//.test(html), 'the page says which layer'); assert(!html.includes(sha('window.sec=1')), 'never hashed');
  }
});
run({ label: 'wireframes tool', after: () => fs.rmSync(TMP, { recursive: true, force: true }) });
