// Which base does the wireframes part join: the core (xon.min.js) or the boot file (xon.boot.min.js + engine)?
// Cold first visit and a click, real Chrome, 9 interleaved rounds, FAST (no throttle) and SLOW PHONE (Fast 4G + 4x CPU).
// Painted = the first h1 is the page's own, then two animation frames.   node bench.js PORT ROUNDS
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib');
const { chromium } = require('playwright');
const PORT = +process.argv[2] || 8891, ROUNDS = +process.argv[3] || 9, V = ['core', 'boot'];
const type = { '.html': 'text/html', '.js': 'application/javascript', '.json': 'application/json' };
const serve = v => http.createServer((req, res) => {   // one server per variant, the site at its root
  let rel = req.url.split('?')[0]; if (rel === '/' || rel === '/about') rel = '/index.html';
  const f = path.join(__dirname, v, rel);
  if (!f.startsWith(path.join(__dirname, v)) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('no'); }
  const body = zlib.gzipSync(fs.readFileSync(f), { level: 9 });
  res.writeHead(200, { 'content-type': type[path.extname(f)] || 'text/plain', 'content-encoding': 'gzip', 'cache-control': 'no-cache', etag: '"' + fs.statSync(f).mtimeMs + '"' }); res.end(body);
});
const srvs = { core: serve('core'), boot: serve('boot') };
const median = a => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];
(async () => {
  await new Promise(r => srvs.core.listen(PORT, '127.0.0.1', r)); await new Promise(r => srvs.boot.listen(PORT + 1, '127.0.0.1', r));
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--no-sandbox'] });
  const out = {};
  for (const profile of ['fast', 'slow']) for (let round = 0; round < ROUNDS; round++) for (const v of (round % 2 ? V.slice().reverse() : V)) {
    const ctx = await browser.newContext(), page = await ctx.newPage();
    // the page is served at /core/ or /boot/ and asks for root files: a Referer-based router above maps them; the part reads /wireframes.json
    if (profile === 'slow') { const c = await ctx.newCDPSession(page); await c.send('Network.enable'); await c.send('Network.emulateNetworkConditions', { offline: false, latency: 165, downloadThroughput: 9e6 / 8 * 0.9, uploadThroughput: 1.5e6 / 8 * 0.9 }); await c.send('Emulation.setCPUThrottlingRate', { rate: 4 }); }
    let bytes = 0, reqs = 0; page.on('response', async r => { reqs++; try { bytes += (await r.body()).length; } catch (e) { } });
    const t0 = Date.now();
    await page.goto('http://127.0.0.1:' + (PORT + (v === 'boot' ? 1 : 0)) + '/', { waitUntil: 'commit' });
    const ok = async txt => { for (;;) { const done = await page.evaluate(t => document.querySelector('main h1') && document.querySelector('main h1').textContent === t, txt).catch(() => false); if (done) return; await page.waitForTimeout(4); } };
    await ok('Welcome'); await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    const first = Date.now() - t0;
    await page.click('nav a[href="/about"]'); const t1 = Date.now(); await ok('About'); await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    const click = Date.now() - t1;
    (out[profile + ':' + v] = out[profile + ':' + v] || { first: [], click: [], reqs: [], bytes: [] }); const o = out[profile + ':' + v];
    o.first.push(first); o.click.push(click); o.reqs.push(reqs); o.bytes.push(bytes);
    await ctx.close();
  }
  for (const k of Object.keys(out)) { const o = out[k]; const f = a => median(a) + ' [' + Math.min(...a) + '-' + Math.max(...a) + ']'; console.log(k, 'first paint ms', f(o.first), '| click ms', f(o.click), '| requests', median(o.reqs), '| wire bytes (body, decoded)', median(o.bytes)); }
  fs.writeFileSync(path.join(__dirname, 'results.json'), JSON.stringify(out, null, 1));
  await browser.close(); srvs.core.close(); srvs.boot.close();
})();
