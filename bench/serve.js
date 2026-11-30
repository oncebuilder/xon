#!/usr/bin/env node
// Static + page server for the benchmark. No dependencies.
//   node bench/serve.js [--port 8271] [--xon ../dist/xon.min.js]
// Pages:      /p/<lib>/<scenario>?n=...      generated from scenarios/<lib>.js (the library's own markup idiom)
// Fragments:  /frag/<lib>/<p1|p2>            server fragments for the navigation scenarios (no-store)
//             /fragc/<lib>/<p1|p2>           the same, cacheable for 60 s (warm navigation / prefetch)
// The page handler HOLDS the end of the document (the library's <script> tags) until the browser has
// downloaded every preloaded library file, so the time between the marks around the <script> tags is
// compile + run, not network. One page at a time: do not point two runners at the same server.
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib'), vm = require('vm');
const ROOT = __dirname;
const TYPES = { '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.css': 'text/css' };

function loadAdapter(lib) {
  const file = path.join(ROOT, 'scenarios', lib, 'adapter.js');
  if (!/^[\w-]+$/.test(lib) || !fs.existsSync(file)) return null;
  let def = null;
  const BENCH = { define: d => { def = d; }, P: {} };
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), { BENCH, window: { BENCH }, console }, { filename: file });
  return def;
}
const gzCache = new Map();
function gz(file) {
  const st = fs.statSync(file), key = file + ':' + st.mtimeMs + ':' + st.size;
  if (!gzCache.has(key)) gzCache.set(key, zlib.gzipSync(fs.readFileSync(file), { level: 9 }));
  return gzCache.get(key);
}

let nextServe = null;
try { if (fs.existsSync(path.join(ROOT, 'scenarios', 'nextjs', 'out'))) nextServe = require('./scenarios/nextjs/serve-next'); } catch (e) { }
function start(opts) {
  opts = opts || {};
  const port = opts.port || 8271;
  const xonFile = path.resolve(opts.xon || path.join(ROOT, '..', 'dist', 'xon.min.js'));
  const xonDir = path.dirname(xonFile), xonBase = path.basename(xonFile);
  const state = { served: [], hits: {}, waiters: [] };
  const esc = s => String(s).replace(/[&<>"]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[m]);

  function fileFor(url) {
    let p = decodeURIComponent(url.pathname);
    if (p.includes('..') || p.includes('\0')) return null;
    if (p.startsWith('/xon/')) return path.join(xonDir, p.slice(5));
    if (p.startsWith('/lib/') || p.startsWith('/client/') || p.startsWith('/scenarios/')) return path.join(ROOT, p);
    return null;
  }
  function sendFile(req, res, file) {
    fs.stat(file, (err, st) => {
      if (err || !st.isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('not found'); }
      const raw = st.size, body = gz(file), useGz = /\bgzip\b/.test(req.headers['accept-encoding'] || '');
      const rel = file.startsWith(xonDir + path.sep) && !file.startsWith(ROOT + path.sep) ? 'xon/' + path.relative(xonDir, file) : path.relative(ROOT, file);
      res.writeHead(200, Object.assign({ 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' }, useGz ? { 'Content-Encoding': 'gzip', 'Content-Length': body.length } : { 'Content-Length': raw }));
      res.end(useGz ? body : fs.readFileSync(file), () => {
        state.served.push({ file: rel.split(path.sep).join('/'), raw, gzip: body.length });
        state.waiters = state.waiters.filter(w => !w());
      });
    });
  }
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  function waitServed(urls, timeout) {
    return new Promise(resolve => {
      const want = urls.map(u => u.replace(/^\//, '').split('?')[0]);
      const done = () => want.every(w => state.served.some(s => s.file === w));
      if (done()) return resolve(true);
      const t = setTimeout(() => { resolve(false); }, timeout);
      state.waiters.push(() => { if (done()) { clearTimeout(t); resolve(true); return true; } return false; });
    });
  }

  function fragment(lib, name, A) {
    const body = A && A.html && A.html.fragment ? A.html.fragment(name) : '<section class="page" data-page="' + esc(name) + '"><h1>Page ' + esc(name) + '</h1></section>';
    return body;
  }

  async function page(req, res, url, lib, sc) {
    const A = loadAdapter(lib);
    if (!A) { res.writeHead(404); return res.end('no such library adapter'); }
    const P = Object.fromEntries(url.searchParams.entries());
    P.sc = sc; P.lib = lib;
    const fix = s => s.replace('/xon/CORE', '/xon/' + xonBase);
    const scripts = (typeof A.scripts === 'function' ? A.scripts(sc, P) : A.scripts || []).map(fix);
    const modules = (A.modules || []).map(fix);
    const htmlFn = A.html && A.html[sc];
    const inner = htmlFn ? htmlFn(+(P.n || 0), P) : '';
    let head = '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>bench ' + esc(lib) + ' ' + esc(sc) + '</title>';
    if (A.importmap) head += '<script type="importmap">' + JSON.stringify({ imports: A.importmap }) + '</script>';
    for (const s of scripts) head += '<link rel="preload" as="script" href="' + esc(s) + '">';
    for (const m of modules) head += '<link rel="modulepreload" href="' + esc(m) + '">';
    head += '<script src="/client/harness.js"></script><script src="/scenarios/' + lib + '/adapter.js"></script><script>BENCH.before()</script></head><body>';
    head += '<div id="app">' + inner + '</div>';
    state.served = [];
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.write(head);
    // hold the tail until the library files are in the browser, then give it time to finish parsing them in
    await waitServed(scripts.concat(modules), 5000);
    await sleep(+(P.hold || 120));
    const attrs = A.scriptAttrs ? ' ' + A.scriptAttrs : '';
    let tail = '<script>BENCH.mark("s0")</script>';
    for (const s of scripts) tail += '<script src="' + esc(s) + '"' + attrs + '></script>';
    // ES-module libraries: an app module (it imports the library) between two module marks; modules run in order
    if (A.app) tail += '<script type="module">BENCH.mark("evalStart")</script><script type="module" src="' + esc(A.app) + '"></script><script type="module">BENCH.mark("evalEnd")</script>';
    tail += '<script>BENCH.mark("s1");BENCH.main()</script></body></html>';
    res.end(tail);
  }

  const server = http.createServer((req, res) => {
    // cross-origin isolation: performance.now() then has 5 microsecond steps instead of 100
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin'); res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
    const url = new URL(req.url, 'http://x');
    // Next.js: a static export with its own URLs (scenarios/nextjs/serve-next.js)
    if (nextServe && nextServe.handles(url)) return nextServe.handle(req, res, url, state);
    let m;
    if ((m = /^\/p\/([\w-]+)\/([\w-]+)$/.exec(url.pathname))) return page(req, res, url, m[1], m[2]).catch(e => { try { res.end('<pre>' + esc(e.stack) + '</pre>'); } catch (x) { } });
    if ((m = /^\/(frag|fragc)\/([\w-]+)\/(p1|p2)$/.exec(url.pathname))) {
      const key = m[1] + '/' + m[3];
      state.hits[key] = (state.hits[key] || 0) + 1; state.hits.total = (state.hits.total || 0) + 1;
      const body = fragment(m[2], m[3], loadAdapterCached(m[2]));
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'X-Xon-Fragment': '1', 'Cache-Control': m[1] === 'fragc' ? 'private, max-age=60' : 'no-store', 'Vary': 'HX-Request, X-Xon-Fragment' });
      return res.end(body);
    }
    if (url.pathname === '/hit') { state.hits.hit = (state.hits.hit || 0) + 1; res.writeHead(200, { 'Content-Type': 'text/html', 'X-Xon-Fragment': '1' }); return res.end('ok'); }
    if (url.pathname === '/__state') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify(state, (k, v) => k === 'waiters' ? undefined : v)); }
    if (url.pathname === '/favicon.ico') { res.writeHead(204); return res.end(); }
    const file = fileFor(url);
    if (!file) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('not found'); }
    sendFile(req, res, file);
  });
  const adapters = new Map();
  function loadAdapterCached(lib) { if (!adapters.has(lib)) adapters.set(lib, loadAdapter(lib)); return adapters.get(lib); }
  return new Promise((resolve, reject) => {
    server.on('error', reject);
    server.listen(port, '127.0.0.1', () => resolve({ port, state, xonFile, xonDir, loadAdapter, close: () => new Promise(r => { server.closeAllConnections && server.closeAllConnections(); server.close(r); }) }));
  });
}
module.exports = { start, loadAdapter };
if (require.main === module) {
  const arg = n => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : undefined; };
  start({ port: +(arg('port') || 8271), xon: arg('xon') }).then(s => console.log('bench server on http://127.0.0.1:' + s.port + '  (XON build: ' + s.xonFile + ')'));
}
