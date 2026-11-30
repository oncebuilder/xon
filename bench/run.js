#!/usr/bin/env node
// Benchmark runner (node + Playwright, Chrome).
//
//   NODE_PATH=<dir with playwright> node bench/run.js [options]
//     --libs xon,alpine,...   only these libraries (default: every adapter in scenarios/)
//     --runs 7                fresh pages per measurement (default 7)
//     --throttle 1|4|1,4      CPU throttle rates (default 1,4)
//     --only startup,list     only these scenarios (eval startup bind list insert nav warm mem download)
//     --xon <file>            the XON build to test (default ../dist/xon.min.js; parts are read from parts/ next to it)
//     --port 8271             port of the built-in server
//     --no-report             do not rewrite RESULTS.md
//
// Writes results/<lib>.json (every raw run), results/env.json, and RESULTS.md (through report.js).
// A partial run (--libs / --only) merges into the existing result files.
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), zlib = require('zlib');
const { start } = require('./serve');
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) {
  console.error('playwright not found. Run with NODE_PATH=<folder that contains playwright>, e.g.\n  NODE_PATH=/path/to/node_modules node bench/run.js'); process.exit(2);
}
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const flag = n => process.argv.includes('--' + n);
const RUNS = +arg('runs', 7), PORT = +arg('port', 8271);
const THROTTLES = String(arg('throttle', '1,4')).split(',').map(Number).filter(Boolean);
const ALL_SC = ['eval', 'startup', 'bind', 'list', 'nav', 'warm', 'mem', 'download'];
const ONLY = arg('only') ? arg('only').split(',') : ALL_SC;
const ORDER = ['vanilla', 'xon', 'xon-boot', 'xon-boot-cold', 'xon-prev', 'alpine', 'petite-vue', 'htmx', 'vue', 'react', 'preact', 'solid', 'lit'];
const RES = path.join(__dirname, 'results');
const available = fs.readdirSync(path.join(__dirname, 'scenarios')).filter(f => fs.existsSync(path.join(__dirname, 'scenarios', f, 'adapter.js'))
  // the previous internal build is not shipped: put it at bench/lib/xon-prev.min.js yourself to compare with it
  && (f !== 'xon-prev' || fs.existsSync(path.join(__dirname, 'lib', 'xon-prev.min.js'))));
const LIBS = (arg('libs') ? arg('libs').split(',') : available).filter(l => available.includes(l) || (console.error('no adapter scenarios/' + l + '.js - skipped'), false))
  .sort((a, b) => (ORDER.indexOf(a) + 100) % 100 - (ORDER.indexOf(b) + 100) % 100);

const median = a => { const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const r3 = x => Math.round(x * 1000) / 1000;
/** numeric leaves of the runs -> { 'a.b': { median, min, max } } */
function aggregate(runs) {
  const acc = {};
  const walk = (o, p) => { for (const k of Object.keys(o || {})) { const v = o[k], q = p ? p + '.' + k : k; if (typeof v === 'number') (acc[q] = acc[q] || []).push(v); else if (typeof v === 'boolean') (acc[q] = acc[q] || []).push(v ? 1 : 0); else if (v && typeof v === 'object' && !Array.isArray(v)) walk(v, q); } };
  runs.forEach(r => walk(r, ''));
  const out = {};
  for (const k of Object.keys(acc)) out[k] = { median: r3(median(acc[k])), min: r3(Math.min(...acc[k])), max: r3(Math.max(...acc[k])), n: acc[k].length };
  return out;
}

(async () => {
  const t00 = Date.now();
  const server = await start({ port: PORT, xon: arg('xon') });
  const BASE = 'http://127.0.0.1:' + PORT;
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--no-sandbox', '--enable-precise-memory-info', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
  const qs = o => Object.entries(o).filter(([, v]) => v !== undefined).map(([k, v]) => k + '=' + encodeURIComponent(v)).join('&');

  async function open(lib, sc, params, thr) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();
    const cdp = await ctx.newCDPSession(page);
    const errors = [];
    page.on('pageerror', e => errors.push(String(e.message).slice(0, 300)));
    if (thr > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: thr });
    const hold = 100 * thr + Math.round((+params.n || 0) / 50) * thr;
    await page.goto(BASE + '/p/' + lib + '/' + sc + '?' + qs(Object.assign({}, params, { hold })), { waitUntil: 'load', timeout: 120000 });
    await page.waitForFunction(() => window.__result, null, { timeout: 180000, polling: 50 });
    const R = await page.evaluate(() => window.__result);
    return { ctx, page, cdp, R, errors };
  }
  const heap = async cdp => { await cdp.send('HeapProfiler.collectGarbage'); await cdp.send('HeapProfiler.collectGarbage'); return (await cdp.send('Runtime.getHeapUsage')).usedSize; };
  const slope = pts => { const n = pts.length, mx = pts.reduce((s, p) => s + p[0], 0) / n, my = pts.reduce((s, p) => s + p[1], 0) / n; return pts.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0) / pts.reduce((s, p) => s + (p[0] - mx) ** 2, 0); };

  // one fresh page = one run
  async function once(lib, sc, params, thr) {
    let o;
    try {
      o = await open(lib, sc, params, thr);
      const { page, cdp, R } = o;
      if (o.errors.length) { R.pageErrors = o.errors; }
      if (R.na || !R.ok) return R;
      if (sc === 'nav') {
        server.state.hits = {};
        const NAVS = +(params.navs || 200), FIRST = 20, samples = [];
        await page.evaluate(k => BENCH.navBatch(k), FIRST);
        samples.push([FIRST, await heap(cdp)]);
        const nodes0 = await page.evaluate(() => BENCH.nodeCount());
        const step = Math.floor((NAVS - FIRST) / 3);
        for (let i = 1; i <= 3; i++) { const k = i === 3 ? NAVS - FIRST - 2 * step : step; const at = await page.evaluate(k => BENCH.navBatch(k), k); samples.push([at, await heap(cdp)]); }
        const times = (await page.evaluate(() => BENCH.navTimes())).slice().sort((a, b) => a - b);
        const bad = await page.evaluate(() => BENCH.navCheck());
        if (bad) { R.ok = false; R.fail = bad; return R; }
        R.t.navMedian = r3(times[times.length >> 1]); R.t.navP95 = r3(times[Math.floor(times.length * 0.95)]); R.t.navMax = r3(times[times.length - 1]);
        R.nav = { navigations: NAVS, requestsPerNav: r3((server.state.hits.total || 0) / NAVS), heapSlopeBytesPerNav: Math.round(slope(samples)), heapSamples: samples, nodesAt20: nodes0, nodesAtEnd: await page.evaluate(() => BENCH.nodeCount()), urlChanged: /\/frag\//.test(page.url()) };
      } else if (sc === 'warm') {
        server.state.hits = {};
        R.t.coldClick = r3(await page.evaluate(() => BENCH.warmClick('#l1', 'p1')));
        const h0 = server.state.hits.total || 0;
        await page.hover('#l2');
        await page.waitForTimeout(400 * thr);
        const h1 = server.state.hits.total || 0;
        R.warm = { prefetchRequestsOnHover: h1 - h0 };
        const ms = r3(await page.evaluate(() => BENCH.warmClick('#l2', 'p2')));
        R.warm.requestsOnClick = (server.state.hits.total || 0) - h1;
        if (h1 - h0 > 0) R.t.warmClick = ms; else R.t.unprefetchedClick = ms;
      } else if (sc === 'mem') {
        // heap of the empty page with the library started, then after 2 / 100 / 200 create(1,000)+clear cycles
        // (an adapter can ask for fewer cycles when each cycle gets slower: Lit, see its adapter)
        const N = params.cycles ? +params.cycles : 200, half = N / 2;
        const hStart = await heap(cdp);
        await page.evaluate(() => BENCH.cycle(2));
        const h2c = await heap(cdp);
        await page.evaluate(k => BENCH.cycle(k), half - 2);
        const hHalf = await heap(cdp);
        const left = await page.evaluate(k => BENCH.cycle(k), half);
        const hN = await heap(cdp);
        if (left !== 0) { R.ok = false; R.fail = 'rows left after clear: ' + left; return R; }
        R.mem = { cycles: N, heapAtStart: hStart, heapAfter2Cycles: h2c, heapAfterHalf: hHalf, heapAfterAll: hN, growth2toAll: hN - h2c, bytesPerCycleSecondHalf: Math.round((hN - hHalf) / half) };
      }
      return R;
    } catch (e) {
      return { lib, sc, ok: false, fail: 'runner: ' + String(e && e.message || e).split('\n')[0].slice(0, 300), t: {}, pageErrors: o && o.errors };
    } finally { if (o) await o.ctx.close().catch(() => { }); }
  }

  async function measure(lib, key, sc, params, thr, runs) {
    const out = { key, sc, params, throttle: thr, runs: [] };
    for (let i = 0; i < runs; i++) {
      const R = await once(lib, sc, params, thr);
      out.runs.push(R);
      if (R.na) { out.na = R.na; break; }
      if (!R.ok) { out.failed = R.fail || 'failed'; break; }   // a failed run is reported, never timed
    }
    if (!out.na && !out.failed) out.agg = aggregate(out.runs.map(r => ({ t: r.t, ops: r.ops, nav: r.nav && { requestsPerNav: r.nav.requestsPerNav, heapSlopeBytesPerNav: r.nav.heapSlopeBytesPerNav, nodeGrowth: r.nav.nodesAtEnd - r.nav.nodesAt20 }, warm: r.warm, mem: r.mem, c: r.c })));
    const show = out.na ? 'n/a (' + out.na + ')' : out.failed ? 'FAILED: ' + out.failed : Object.entries(out.agg).filter(([k]) => /^t\.(startup|writes|navMedian|warmClick|unprefetchedClick|insertTotal)$|^ops\.create\.ms$|^mem\.heapAfterAll$/.test(k)).map(([k, v]) => k.replace(/^t\./, '') + ' ' + v.median).join('  ');
    console.log('  ' + lib.padEnd(11) + (key + ' @' + thr + 'x').padEnd(22) + show);
    return out;
  }

  // ---- what does the XON build under test understand? (the harness keeps working while the core changes)
  const caps = {};
  if (LIBS.includes('xon')) {
    const notes = [];
    let R = await once('xon', 'list', { tpl: 'plain' }, 1);
    if (R.ok) caps.tpl = 'plain';
    else { const why = R.fail; R = await once('xon', 'list', { tpl: 'dollar' }, 1); caps.tpl = 'dollar'; notes.push('row template: {label} did not render in this build (' + String(why).slice(0, 140) + '); {$label} ' + (R.ok ? 'used instead' : 'failed too: ' + String(R.fail).slice(0, 140))); }
    for (const navattr of ['instant', 'boost']) {
      let o;
      try {
        o = await open('xon', 'nav', { navattr }, 1);
        await Promise.race([o.page.evaluate(() => BENCH.navOne()), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 6000))]);
        caps.navattr = navattr;
      } catch (e) { notes.push('navigation: ' + (navattr === 'instant' ? 'data-instant="main"' : 'data-xon-boost="#main"') + ' did not swap a fragment in this build (' + String(e.message).split('\n')[0].slice(0, 100) + ')'); }
      finally { if (o) await o.ctx.close().catch(() => { }); }
      if (caps.navattr) break;
    }
    caps.notes = notes;
    console.log('XON build under test: ' + server.xonFile + '\n  row template syntax: ' + (caps.tpl === 'plain' ? '{label}' : '{$label}') + '   navigation attribute: ' + (caps.navattr === 'instant' ? 'data-instant' : caps.navattr === 'boost' ? 'data-xon-boost (fallback)' : 'none worked'));
    notes.forEach(n => console.log('  note: ' + n));
  }
  // {$label} is the spelling the XON guide teaches first (docs/guide.md: "{title}" is the same thing)
  const extra = lib => /^xon(-boot(-cold)?)?$/.test(lib) ? { tpl: 'dollar', navattr: caps.navattr || 'boost' } : {};

  const ua = await (async () => { const p = await browser.newPage(); const v = await p.evaluate(() => navigator.userAgent); await p.close(); return v; })();
  const env = {
    date: new Date().toISOString(), chrome: browser.version(), userAgent: ua, playwright: require('playwright/package.json').version, node: process.version,
    // no CPU model, kernel or host name: the results are published
    os: os.type() + ' ' + os.arch(), cores: os.cpus().length, memoryGB: Math.round(os.totalmem() / 2 ** 30),
    runs: RUNS, throttles: THROTTLES,
    // a build passed with --xon is a copy outside this folder: record it without its path (the results are published)
    xonBuild: arg('xon') ? 'dist/xon.min.js (snapshot)' : path.relative(path.join(__dirname, '..'), server.xonFile), xonCaps: caps,
    command: 'node bench/run.js ' + process.argv.slice(2).map((a, i, all) => all[i - 1] === '--xon' ? 'dist/xon.min.js' : a).join(' ')
  };
  fs.mkdirSync(RES, { recursive: true });

  for (const lib of LIBS) {
    const A = server.loadAdapter(lib);
    const file = path.join(RES, lib + '.json');
    let prev = null; try { prev = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { }
    const keep = prev && (arg('only') || arg('throttle')) ? prev.configs.filter(c => !ONLY.includes(c.sc) || !THROTTLES.includes(c.throttle)) : [];
    const out = { lib, label: A.label, date: env.date, chrome: env.chrome, xonBuild: lib === 'xon' ? env.xonBuild : undefined, caps: lib === 'xon' ? caps : undefined, configs: keep, download: prev && !ONLY.includes('download') ? prev.download : undefined, downloadNav: prev && !ONLY.includes('download') ? prev.downloadNav : undefined };
    // the XON build is a file that can change while a long run goes on: record its hash before and after
    const sha = () => require('crypto').createHash('sha256').update(fs.readFileSync(server.xonFile)).digest('hex');
    if (lib === 'xon') { out.xonSha256 = sha(); out.xonBytes = fs.statSync(server.xonFile).size; }
    console.log('\n' + A.label);
    const x = extra(lib), has = sc => A.html && A.html[sc];
    for (const thr of THROTTLES) {
      if (ONLY.includes('eval')) out.configs.push(await measure(lib, 'eval', 'eval', x, thr, RUNS));
      if (ONLY.includes('startup')) for (const n of [1000, 10000]) out.configs.push(await measure(lib, 'startup-' + n, 'startup', Object.assign({ n }, x), thr, RUNS));
      if (ONLY.includes('bind')) for (const n of [100]) out.configs.push(A.bind ? await measure(lib, 'bind-' + n, 'bind', Object.assign({ n }, x), thr, RUNS) : { key: 'bind-' + n, sc: 'bind', throttle: thr, na: A.naBind || 'no client-side state in this library', runs: [] });
      if (ONLY.includes('list')) out.configs.push(await measure(lib, 'list', 'list', x, thr, RUNS));
      if (ONLY.includes('insert')) out.configs.push(await measure(lib, 'insert-1000', 'insert', Object.assign({ n: 1000 }, x), thr, RUNS));
      if (ONLY.includes('nav')) out.configs.push(A.nav && has('nav') ? await measure(lib, 'nav', 'nav', x, thr, Math.min(RUNS, 5)) : { key: 'nav', sc: 'nav', throttle: thr, na: 'no navigation feature in this library', runs: [] });
      if (ONLY.includes('warm')) {
        out.configs.push(A.nav && has('warm') ? await measure(lib, 'warm', 'warm', Object.assign({ cache: 1 }, x), thr, RUNS) : { key: 'warm', sc: 'warm', throttle: thr, na: 'no navigation feature in this library', runs: [] });
        if (lib === 'htmx') out.configs.push(await measure(lib, 'warm-preload-ext', 'warm', { cache: 1, preload: 1 }, thr, RUNS));
      }
      fs.writeFileSync(file, JSON.stringify(out, null, 1));
    }
    if (ONLY.includes('mem')) {
      out.configs.push(await measure(lib, 'mem-list', 'mem', Object.assign({ cycles: A.memCycles }, x), 1, Math.min(RUNS, A.memCycles ? 3 : 5)));
      out.configs.push(await measure(lib, 'idle-1000', 'startup', Object.assign({ n: 1000, count: 1 }, x), 1, 3));
    }
    if (ONLY.includes('download')) {
      // what the browser really downloaded for the list page (every file under lib/ or the XON build folder)
      const o = await open(lib, 'list', x, 1).catch(() => null);
      if (o) {
        await o.page.waitForTimeout(300);
        const seen = new Map();
        for (const s of server.state.served) if (/^(lib|xon|scenarios\/nextjs\/out\/_next)\//.test(s.file)) seen.set(s.file, s);
        const files = [...seen.values()];
        out.download = { page: 'list', files, requests: files.length, raw: files.reduce((a, f) => a + f.raw, 0), gzip: files.reduce((a, f) => a + f.gzip, 0) };
        await o.ctx.close();
        console.log('  ' + lib.padEnd(11) + 'download'.padEnd(22) + out.download.gzip + ' bytes gzip -9 (' + out.download.raw + ' raw) in ' + files.length + ' file(s)');
      }
      // the navigation page after one navigation (XON loads its router part on first use)
      if (A.nav && has('nav')) {
        const o2 = await open(lib, 'nav', x, 1).catch(() => null);
        if (o2) {
          await o2.page.evaluate(() => BENCH.navOne()).catch(() => { });
          await o2.page.waitForTimeout(300);
          const seen2 = new Map();
          for (const s of server.state.served) if (/^(lib|xon|scenarios\/nextjs\/out\/_next)\//.test(s.file)) seen2.set(s.file, s);
          const files2 = [...seen2.values()];
          out.downloadNav = { page: 'nav', files: files2, requests: files2.length, raw: files2.reduce((a, f) => a + f.raw, 0), gzip: files2.reduce((a, f) => a + f.gzip, 0) };
          await o2.ctx.close();
          console.log('  ' + lib.padEnd(11) + 'download (nav page)'.padEnd(22) + out.downloadNav.gzip + ' bytes gzip -9 in ' + files2.length + ' file(s)');
        }
      }
    }
    if (lib === 'xon') { out.xonSha256End = sha(); if (out.xonSha256End !== out.xonSha256) console.log('  WARNING: the XON build changed during the run'); }
    fs.writeFileSync(file, JSON.stringify(out, null, 1));
  }
  env.durationSeconds = Math.round((Date.now() - t00) / 1000);
  let prevEnv = null; try { prevEnv = JSON.parse(fs.readFileSync(path.join(RES, 'env.json'), 'utf8')); } catch (e) { }
  const partial = !!(arg('libs') || arg('only') || arg('throttle') || arg('runs'));
  if (!partial || !prevEnv) fs.writeFileSync(path.join(RES, 'env.json'), JSON.stringify(env, null, 1));
  else { prevEnv.partialReruns = (prevEnv.partialReruns || []).concat([{ date: env.date, command: env.command, xonBuild: env.xonBuild, xonCaps: caps, chrome: env.chrome }]); if (LIBS.includes('xon')) { prevEnv.xonCaps = caps; prevEnv.xonBuild = env.xonBuild; } fs.writeFileSync(path.join(RES, 'env.json'), JSON.stringify(prevEnv, null, 1)); }
  await browser.close(); await server.close();
  console.log('\ndone in ' + env.durationSeconds + ' s');
  if (!flag('no-report')) { require('./report').write(); console.log('wrote ' + path.join(__dirname, 'RESULTS.md')); }
})().catch(e => { console.error(e); process.exit(1); });
