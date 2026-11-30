// Browser-test support: an in-process fixture server + a Playwright context per test.
//
// Every page is served with a strict Content-Security-Policy (script-src 'self' - no
// inline script, no eval), so the whole suite doubles as the CSP test. Pages and their
// scripts are declared by the tests themselves:
//
//   const p = await t.page('<button data-xon="@click$hello()">x</button>', {
//     script: "xon.register('hello', function () { window.clicked = 1; });",   // served as /t/<id>.js
//     attrs: 'data-allow="app"',                                              // on the xon script tag
//     csp: "script-src 'self'; require-trusted-types-for 'script'; trusted-types xon",  // override
//   });
//
// Routes: /xon.js (the core: source, or the min build with XON_BUILD=min), /t/<id> pages,
// /f/<name> fragments registered with t.fragment(name, body, { delay, status, headers }),
// and a second origin (other port) for the cross-origin cases.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..', '..');
const SRC = process.env.XON_SRC || path.join(ROOT, 'xon.js');
const MIN = process.env.XON_MIN || path.join(ROOT, 'dist', 'xon.min.js');
const FULLMIN = MIN.replace(/xon\.min\.js$/, 'xon.dashboard.min.js');
// builds: source (default, full readable file) | min (core for sites) | dashboard (full, minified)
// core = dist/xon.core.js: the readable core (the min code with its messages) - it loads dist/parts like min
const READABLE = MIN.replace(/xon\.min\.js$/, 'xon.core.js');
// boot = dist/xon.boot.min.js: the small boot file; it loads the engine dist/parts/xon.engine.min.js (= the min core)
const BOOT = MIN.replace(/xon\.min\.js$/, 'xon.boot.min.js');
const CORE = process.env.XON_BUILD === 'min' ? MIN : (process.env.XON_BUILD === 'dashboard' ? FULLMIN : (process.env.XON_BUILD === 'core' ? READABLE : (process.env.XON_BUILD === 'boot' ? BOOT : SRC)));
// diagnostics carry a code (XON123); the text exists only in the readable build. code('part of the text') -> 'XON123'
const messages = {};
// the texts of the core and of the parts (a part may use the core's formatter: xon._.fmt(301, 'text'))
[SRC].concat(fs.readdirSync(path.join(ROOT, 'parts')).filter(f => /^xon\.[\w-]+\.js$/.test(f)).map(f => path.join(ROOT, 'parts', f))).forEach(file =>
  fs.readFileSync(file, 'utf8').replace(/\bfmt\((\d+), '((?:[^'\\]|\\.)*)'/g, (m, n, text) => { messages[n] = text.replace(/\\'/g, "'"); return m; }));
function code(phrase) {
  const hit = Object.keys(messages).filter(n => messages[n].indexOf(phrase) > -1);
  if (hit.length !== 1) throw new Error('code(): ' + hit.length + ' messages contain "' + phrase + '"');
  return 'XON' + hit[0];
}
const DEFAULT_CSP = "script-src 'self'; object-src 'none'; base-uri 'self'";

const pages = new Map(), scripts = new Map(), fragments = new Map(), partDelays = {};
const hits = [];
let seq = 0, server, other, browser;
const PORT = +(process.env.XON_TEST_PORT || 8161), OTHER_PORT = PORT + 1;
const BASE = 'http://127.0.0.1:' + PORT, OTHER = 'http://127.0.0.1:' + OTHER_PORT;

function handler(req, res) {
  const url = new URL(req.url, BASE);
  const p = decodeURIComponent(url.pathname);
  const hit = { path: p + url.search, headers: req.headers, method: req.method, body: '' };
  hits.push(hit);
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    const chunks = [];
    req.on('data', c => chunks.push(c));
    req.on('end', () => { hit.body = Buffer.concat(chunks).toString('latin1'); respond(); });
    return;
  }
  respond();
  function respond() {
  const send = (status, type, body, headers) => { res.writeHead(status, Object.assign({ 'content-type': type, 'cache-control': 'no-store' }, headers || {})); res.end(body); };
  if (p === '/favicon.ico') return send(204, 'image/x-icon', '');
  if (p === '/xon.js') return send(200, 'application/javascript; charset=utf-8', fs.readFileSync(CORE));
  // optional parts sit next to the core: readable parts/ for the source build, dist/ for the minified ones
  // (the readable build asks for parts/xon.<name>.js, the built ones for dist/parts/xon.<name>.min.js)
  // (a page may also name the part itself: /parts/xon.<name>.js serves the built file in the built builds;
  //  the recorded hit says xon.<name>.js in every build, so a test can count requests the same way)
  const part = /^\/parts\/(xon\.[a-z-]+)\.(?:min\.)?js$/.exec(p);
  if (part) {
    hit.path = hit.path.replace(/\.min\.js/, '.js');
    const file = path.join(ROOT, CORE === SRC ? 'parts' : 'dist/parts', part[1] + (CORE === SRC ? '.js' : '.min.js'));
    // t.slowPart('engine', 800): that part is answered late (a slow network, for the boot build's queue)
    // (t.slowPart('engine', 'missing'): that part is not there - a 404, as for a parts folder without it)
    const go = () => partDelays[part[1]] !== 'missing' && fs.existsSync(file) ? send(200, 'application/javascript; charset=utf-8', fs.readFileSync(file)) : send(404, 'text/plain', 'no such part');
    return partDelays[part[1]] > 0 ? setTimeout(go, partDelays[part[1]]) : go();
  }
  // the service worker of the offline part must be served from the site root (its scope is its own folder)
  if (p === '/xon.sw.js') { const sw = path.join(ROOT, CORE === SRC ? 'parts' : 'dist', 'xon.sw.js'); return fs.existsSync(sw) ? send(200, 'application/javascript; charset=utf-8', fs.readFileSync(sw)) : send(404, 'text/plain', 'no worker'); }
  const frag = fragments.get(p) || fragments.get(p + url.search);
  if (frag) {
    // a streaming answer (Server-Sent Events ...): the test writes to res itself, over time
    if (typeof frag.stream === 'function') return frag.stream(req, res, url, hit);
    const body = typeof frag.body === 'function' ? frag.body(req, url, hit) : frag.body;
    const headers = typeof frag.headers === 'function' ? frag.headers(req, url) : frag.headers;
    const go = () => send(frag.status || 200, frag.type || 'text/html; charset=utf-8', body, headers);
    return frag.delay ? setTimeout(go, frag.delay) : go();
  }
  // the file components shipped in components/ (a fragment registered for the same path wins)
  const comp = /^\/components\/([a-z0-9-]+)\.(html|js|css|json)$/.exec(p);
  if (comp && fs.existsSync(path.join(ROOT, 'components', comp[1] + '.' + comp[2]))) return send(200, { html: 'text/html', js: 'application/javascript', css: 'text/css', json: 'application/json' }[comp[2]] + '; charset=utf-8', fs.readFileSync(path.join(ROOT, 'components', comp[1] + '.' + comp[2])));
  if (p.startsWith('/t/') && p.endsWith('.js')) {
    const js = scripts.get(p.slice(3, -3));
    return js === undefined ? send(404, 'text/plain', 'no script') : send(200, 'application/javascript; charset=utf-8', js);
  }
  if (p.startsWith('/t/')) {
    const page = pages.get(p.slice(3).split('/')[0]);
    if (!page) return send(404, 'text/plain', 'no page');
    return send(200, 'text/html; charset=utf-8', page.html, { 'content-security-policy': page.csp });
  }
  send(404, 'text/plain', '404 ' + p);
  }
}

async function start() {
  server = http.createServer(handler); other = http.createServer(handler);
  await new Promise(r => server.listen(PORT, '127.0.0.1', r));
  await new Promise(r => other.listen(OTHER_PORT, '127.0.0.1', r));
  // a WebSocket endpoint: t.fragment('/socket', '', { upgrade: (req, socket, head, hit) => { ... } })
  const upgrade = (req, socket, head) => {
    const url = new URL(req.url, BASE), frag = fragments.get(decodeURIComponent(url.pathname));
    const hit = { path: url.pathname + url.search, headers: req.headers, method: req.method, body: '' };
    hits.push(hit);
    if (frag && typeof frag.upgrade === 'function') frag.upgrade(req, socket, head, hit); else socket.destroy();
  };
  server.on('upgrade', upgrade); other.on('upgrade', upgrade);
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--no-sandbox'] });
}
async function stop() {
  if (browser) await browser.close();
  if (server) server.close();
  if (other) other.close();
}

/** context for one test */
async function context() {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  // count intervals / timeouts created by the core, to prove "no polling"
  await ctx.addInitScript(() => {
    const P = window.__timers = { intervals: {}, made: 0 };
    const si = window.setInterval, ci = window.clearInterval;
    window.setInterval = function () { const id = si.apply(this, arguments); P.intervals[id] = String(new Error().stack).split('\n').slice(2, 4).join(' | '); P.made++; return id; };
    window.clearInterval = function (id) { delete P.intervals[id]; return ci.apply(this, arguments); };
    window.__errors = [];
    window.addEventListener('xon:error', e => window.__errors.push({ phase: e.detail.phase, message: e.detail.message, token: e.detail.token }), true);
  });
  const t = {
    base: BASE, other: OTHER, hits, consoleErrors: [], pageErrors: [], consoleLines: 0,
    slowPart(name, ms) { partDelays['xon.' + name] = ms; },
    fragment(name, body, options) { fragments.set(name.startsWith('/') ? name : '/' + name, Object.assign({ body }, options || {})); },
    hitsFor(re) { return hits.filter(h => re.test(h.path)); },
    /** poll fn in the page until it is truthy (page.waitForFunction needs eval for some predicates - not under this CSP) */
    async until(page, fn, arg, timeout) {
      const end = Date.now() + (timeout || 4000);
      for (;;) {
        const v = await page.evaluate(fn, arg).catch(() => false);
        if (v) return v;
        if (Date.now() > end) throw new Error('timed out waiting for ' + String(fn).slice(0, 120));
        await page.waitForTimeout(25);
      }
    },
    async page(html, options) {
      options = options || {};
      const id = 'p' + (++seq);
      if (options.script !== undefined) scripts.set(id, options.script);
      const full = '<!doctype html><html' + (options.htmlAttrs ? ' ' + options.htmlAttrs : '') + '><head><meta charset="utf-8"><title>' + (options.title || 'test') + '</title>' + (options.head || '') + '</head><body>' + html +
        '<script src="/xon.js"' + (options.attrs ? ' ' + options.attrs : '') + '></script>' +
        (options.script !== undefined ? '<script src="/t/' + id + '.js"></script>' : '') + '</body></html>';
      pages.set(id, { html: full, csp: options.csp || DEFAULT_CSP });
      const page = await ctx.newPage();
      page.on('console', m => { t.consoleLines++; if (m.type() === 'error') t.consoleErrors.push(m.text().slice(0, 300)); });
      page.on('pageerror', e => t.pageErrors.push(String(e).slice(0, 300)));
      await page.goto(BASE + '/t/' + id + (options.path || ''));
      // polled with evaluate (waitForFunction may evaluate a string, which this CSP refuses: a page error)
      // (noWait: return at once - the boot build's tests act before its engine is there)
      if (!options.noWait) await t.until(page, () => window.xon && window.xon.initialized && !(window.xon.binder.pending && window.xon.binder.pending()), null, 5000).catch(() => {});
      t.id = id;
      return page;
    },
    /** the same page with JavaScript switched off (progressive-enhancement tests) */
    async noscript(html, options) {
      options = options || {};
      const id = 'p' + (++seq);
      pages.set(id, { html: '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>' + (options.title || 'test') + '</title></head><body>' + html + '<script src="/xon.js" defer></script></body></html>', csp: DEFAULT_CSP });
      const off = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1200, height: 800 } });
      t.extra = (t.extra || []).concat(off);
      const page = await off.newPage();
      await page.goto(BASE + '/t/' + id);
      return page;
    },
    close: async () => { for (const k of Object.keys(partDelays)) delete partDelays[k]; for (const c of (t.extra || [])) await c.close(); return ctx.close(); }
  };
  return t;
}
/** every code whose text contains the phrase, as a RegExp */
function codes(phrase) {
  const hit = Object.keys(messages).filter(n => messages[n].indexOf(phrase) > -1);
  if (!hit.length) throw new Error('codes(): no message contains "' + phrase + '"');
  return new RegExp('XON(?:' + hit.join('|') + ')\\b');
}
module.exports = { ROOT, start, stop, context, code, codes, messages, BASE, OTHER, CORE, SRC, BUILD: process.env.XON_BUILD || 'source' };
