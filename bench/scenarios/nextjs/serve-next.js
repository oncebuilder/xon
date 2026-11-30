// Node side of the Next.js scenario (used by bench/serve.js). Serves the static export in ./out
// (`next build` with output: 'export'; the app's source is in ./app-src).
//
//   /p/<lib>/<sc>?...      lib = nextjs | nextjs-noprefetch: redirect to the exported page of that scenario,
//                          /nx/<route>?...&_lib=<lib>&_sc=<sc> (the Next router needs the page at its own URL)
//   /nx/<route>            the exported HTML page, served like every other library's page: the head (with the
//                          harness + adapter injected first, and Next's own preload links), then the server HOLDS
//                          the end of the document until the browser has downloaded every JS file the page needs,
//                          then sends <mark s0> + Next's <script async> tags + <mark s1; BENCH.main()>. So "start"
//                          is compile + run + hydration, not network, as for the other libraries. ("script" = s0..s1
//                          means nothing here: the scripts are async and run after s1.)
//   /nx/....txt            RSC payloads (client-side navigation / prefetch): counted in state.hits like /frag,
//                          and so are the HEAD requests Next sends on a page before it prefetches it
//   /_next/...             JS / CSS files of the export (recorded in state.served as scenarios/nextjs/out/_next/...)
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const OUT = path.join(__dirname, 'out');
const ROOT = path.join(__dirname, '..', '..');
const TYPES = { '.js': 'text/javascript; charset=utf-8', '.html': 'text/html; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.svg': 'image/svg+xml' };
const ROUTE = {
  nextjs: { eval: () => 'eval', startup: P => 'startup/' + (+P.n || 1000), bind: () => 'bind', list: () => 'list', mem: () => 'mem', nav: () => 'nav', warm: () => 'nav' },
  'nextjs-noprefetch': { eval: () => 'eval', startup: P => 'startup/' + (+P.n || 1000), bind: () => 'bind', list: () => 'list', mem: () => 'mem', nav: () => 'navnp', warm: () => 'navnp' }
};
const gzCache = new Map();
const gz = file => { const st = fs.statSync(file), k = file + ':' + st.mtimeMs + ':' + st.size; if (!gzCache.has(k)) gzCache.set(k, zlib.gzipSync(fs.readFileSync(file), { level: 9 })); return gzCache.get(k); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

function resolve(p) {
  if (p.includes('..') || p.includes('\0')) return null;
  const base = path.join(OUT, p);
  for (const f of [base, base + '.html', path.join(base, 'index.html')]) { try { if (fs.statSync(f).isFile()) return f; } catch (e) { } }
  return null;
}

function handles(url) { return /^\/p\/nextjs(-noprefetch)?\//.test(url.pathname) || url.pathname.startsWith('/nx/') || url.pathname === '/nx' || url.pathname.startsWith('/_next/'); }

function handle(req, res, url, state) {
  let m;
  if ((m = /^\/p\/(nextjs(?:-noprefetch)?)\/([\w-]+)$/.exec(url.pathname))) {
    const P = Object.fromEntries(url.searchParams.entries()), r = ROUTE[m[1]][m[2]];
    if (!r) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('scenario not available for Next.js'); }
    const q = new URLSearchParams(Object.assign({}, P, { _lib: m[1], _sc: m[2] }));
    res.writeHead(302, { Location: '/nx/' + r(P) + '?' + q, 'Cache-Control': 'no-store' });
    return res.end();
  }
  const file = resolve(decodeURIComponent(url.pathname));
  if (!file) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('not found'); }
  // the page a run opens (the runner's redirect adds _sc): served with the held tail
  if (file.endsWith('.html') && req.method === 'GET' && url.searchParams.has('_sc')) return page(req, res, url, file, state).catch(e => { try { res.end('<pre>' + String(e.stack) + '</pre>'); } catch (x) { } });
  // everything the Next router asks for after the page loaded counts as a navigation request (like /frag):
  // RSC payloads / segment files (.txt), and the HEAD request on the target page that Next 16 sends before a
  // prefetch in output: 'export' mode (and a full-page GET, if the router ever fell back to one)
  if (!file.endsWith('.js') && !file.endsWith('.css')) { const k = req.method === 'HEAD' ? 'head' : file.endsWith('.txt') ? 'rsc' : 'html'; state.hits[k] = (state.hits[k] || 0) + 1; state.hits.total = (state.hits.total || 0) + 1; }
  const raw = fs.statSync(file).size, body = gz(file), useGz = /\bgzip\b/.test(req.headers['accept-encoding'] || '');
  const rel = path.relative(ROOT, file).split(path.sep).join('/');
  // JS/CSS: no-cache like the other libraries' files; RSC payloads: cacheable for 60 s like /fragc
  res.writeHead(200, Object.assign({ 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': file.endsWith('.txt') ? 'private, max-age=60' : 'no-cache' }, useGz ? { 'Content-Encoding': 'gzip', 'Content-Length': body.length } : { 'Content-Length': raw }));
  if (req.method === 'HEAD') return res.end();
  res.end(useGz ? body : fs.readFileSync(file), () => {
    state.served.push({ file: rel, raw, gzip: body.length });
    state.waiters = state.waiters.filter(w => !w());
  });
}

function waitServed(state, urls, timeout) {
  return new Promise(resolve => {
    const want = urls.map(u => path.relative(ROOT, path.join(OUT, u.split('?')[0])).split(path.sep).join('/'));
    const done = () => want.every(w => state.served.some(s => s.file === w));
    if (done()) return resolve(true);
    const t = setTimeout(() => resolve(false), timeout);
    state.waiters.push(() => { if (done()) { clearTimeout(t); resolve(true); return true; } return false; });
  });
}

async function page(req, res, url, file, state) {
  let html = fs.readFileSync(file, 'utf8');
  const P = Object.fromEntries(url.searchParams.entries());
  const lib = /^nextjs(-noprefetch)?$/.test(P._lib || '') ? P._lib : 'nextjs';
  // Next's script tags (<script src="/_next/..." async>): moved to the held tail, in document order, unchanged
  // (still async: they all reach the DOM in the same chunk before the first one runs, as in Next's own page,
  // so Next's chunk loader finds them and does not load them a second time). Next's own <link rel="preload" as="script"> for them stay in the head; one is
  // added for any script that has none, so all of them are downloading while the server holds the tail.
  const scripts = [];
  html = html.replace(/<script\b([^>]*?)\ssrc="(\/_next\/[^"]+)"([^>]*)><\/script>/g, (all, a, src, b) => {
    const attrs = a + b;
    scripts.push({ src, attrs }); return '';
  });
  const nomod = s => /nomodule/i.test(s.attrs), need = scripts.filter(s => !nomod(s));   // legacy polyfills: the browser skips them
  const pre = need.filter(s => !html.includes('href="' + s.src + '"')).map(s => '<link rel="preload" as="script" href="' + s.src + '"/>').join('');
  const inject = '<script src="/client/harness.js"></script><script src="/scenarios/' + lib + '/adapter.js"></script><script>BENCH.before()</script>';
  html = html.replace(/<head>/, '<head>' + inject + pre);
  const cut = html.lastIndexOf('</body>');
  const headPart = html.slice(0, cut), endPart = html.slice(cut);
  state.served = [];
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
  res.write(headPart);
  await waitServed(state, need.map(s => s.src), 5000);
  await sleep(+(P.hold || 120));
  let tail = '<script>BENCH.mark("s0")</script>';
  for (const s of scripts) tail += '<script src="' + s.src + '"' + s.attrs + '></script>';
  tail += '<script>BENCH.mark("s1");BENCH.main()</script>';
  res.end(tail + endPart);
}

module.exports = { handles, handle };
