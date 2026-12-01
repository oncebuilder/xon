#!/usr/bin/env node
// Writes bench/RESULTS.md from results/*.json (run.js), results/bytes.json (bytes.js),
// results/budget-test.txt (output of tests/browser/budget.test.js), notes/summary.txt (the hand-written summary) and
// notes/total-time.md + notes/krausest.md (hand-written sections 8 and 9: total time incl. paint, a local js-framework-benchmark run).
//   node bench/report.js
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = __dirname, RES = path.join(ROOT, 'results');
const ORDER = ['vanilla', 'xon', 'xon-boot', 'xon-boot-cold', 'alpine', 'petite-vue', 'htmx', 'vue', 'react', 'preact', 'solid', 'lit', 'xon-prev'];
const rd = f => { try { return JSON.parse(fs.readFileSync(path.join(RES, f), 'utf8')); } catch (e) { return null; } };

function load() {
  const libs = {};
  for (const f of fs.readdirSync(RES).filter(f => /\.json$/.test(f) && !/^(env|bytes)\.json$/.test(f))) { const r = rd(f); if (r && r.lib) libs[r.lib] = r; }
  // XON's row label carries the version the build reports (xon.version)
  if (libs.xon) { const c = libs.xon.configs.find(c => c.runs && c.runs[0] && c.runs[0].info && c.runs[0].info.version); if (c) libs.xon.label = 'XON ' + c.runs[0].info.version; }
  return { env: rd('env.json'), bytes: rd('bytes.json') || {}, libs, order: ORDER.filter(l => libs[l]).concat(Object.keys(libs).filter(l => !ORDER.includes(l))) };
}
const fmt = v => v === undefined || v === null ? '-' : Math.abs(v) >= 100 ? String(Math.round(v)) : Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(2);
const kb = b => b === null || b === undefined ? '-' : (b / 1024).toFixed(1);
const mb = b => b === null || b === undefined ? '-' : (b / 1048576).toFixed(2);

function write() {
  const { env, bytes, libs, order } = load();
  const cfg = (lib, key, thr) => (libs[lib].configs || []).find(c => c.key === key && c.throttle === thr);
  const label = lib => libs[lib].label + (libs[lib].configs.find(c => c.runs && c.runs[0] && c.runs[0].info && c.runs[0].info.version) ? ' ' + libs[lib].configs.find(c => c.runs && c.runs[0] && c.runs[0].info && c.runs[0].info.version).runs[0].info.version : '');
  // one cell: median, or n/a / FAILED
  const cell = (lib, key, thr, metric, range, conv) => {
    const c = cfg(lib, key, thr);
    if (!c) return 'not run';
    if (c.na) return 'n/a';
    if (c.failed) return 'FAILED';
    const a = c.agg && c.agg[metric];
    if (!a) return '-';
    const f = conv || fmt;
    return range ? f(a.median) + ' <sub>' + f(a.min) + '–' + f(a.max) + '</sub>' : f(a.median);
  };
  const L = [];
  const p = s => L.push(s === undefined ? '' : s);
  const table = (head, rows) => { p('| ' + head.join(' | ') + ' |'); p('|' + head.map((h, i) => i ? '---:' : '---').join('|') + '|'); rows.forEach(r => p('| ' + r.join(' | ') + ' |')); p(); };
  const thrs = env.throttles || [1, 4];
  const fails = [];
  for (const lib of order) for (const c of libs[lib].configs) if (c.failed) fails.push(lib + ' ' + c.key + ' @' + c.throttle + 'x: ' + c.failed);

  const xonVer = (() => { const c = libs.xon && libs.xon.configs.find(c => c.runs && c.runs[0] && c.runs[0].info && c.runs[0].info.version); return c ? c.runs[0].info.version : '2.0'; })();
  p('# XON ' + xonVer + ' benchmark: results');
  p();
  p('Measured on ' + env.date.slice(0, 10) + (libs.xon && libs.xon.date && libs.xon.date.slice(0, 10) !== env.date.slice(0, 10) ? ' (XON: ' + libs.xon.date.slice(0, 10) + ')' : '') + ' by `bench/run.js` (Playwright driving Chrome ' + env.chrome + ', headless). Every number on this page was measured by the harness in this folder; nothing is copied from elsewhere. Raw runs: `bench/results/<library>.json`.');
  p();
  const summary = path.join(ROOT, 'notes', 'summary.txt');
  if (fs.existsSync(summary)) { p(fs.readFileSync(summary, 'utf8').trim()); p(); }

  p('## Machine and method');
  p();
  p('- Machine: a desktop-class x64 CPU, ' + env.cores + ' logical cores, ' + env.memoryGB + ' GB RAM, ' + env.os + '. Node ' + env.node + ', Playwright ' + env.playwright + ', Chrome ' + env.chrome + ' (system Chrome, `channel: \'chrome\'`, headless, `--no-sandbox`). Nothing else was meant to run during the runs, but the machine is shared, so outliers are possible: the tables show medians (and min–max where it matters).');
  p('- Runs: every number is the median of ' + env.runs + ' fresh pages (a new browser context per run), at CPU throttle ' + thrs.map(t => t + 'x').join(' and ') + ' (Chrome DevTools `Emulation.setCPUThrottlingRate`). Exceptions: repeated navigation (5 pages, each 200 navigations), memory (5 pages, one throttle: 1x), idle counters (3 pages).');
  p('- Timer: `performance.now()` in a cross-origin-isolated page (COOP + COEP headers), so the clock has 5 µs steps.');
  p('- Loading: the server sends the page head, waits until the browser has downloaded every library file (they are preloaded), and only then sends the `<script>` tags. So the script times are compile + run, not network. ES-module libraries (Preact, Solid, Lit) are loaded with an import map and `modulepreload`; the browser may compile a preloaded module before it runs it, so for them "script" may leave out some compile time.');
  p('- Each library is written in its own documented idiom, without a build step: `bench/scenarios/<library>/` (one adapter per library; `app.mjs` for the ES-module ones). Every adapter is checked for correctness in every run (the right rows in the right order, clicks reach the handler), and a run that fails a check is reported, never timed.');
  p('- "Server HTML" libraries (XON, Alpine, petite-vue, htmx) find their elements in the HTML the server sent. React, Preact, Solid and Lit get an empty root and create the elements themselves (client rendering); Vue compiles the in-page template and renders it again. That is the normal no-build use of each, and it is part of what is measured.');
  p('- Same data for every library: js-framework-benchmark style rows `{ id, label }` from a seeded generator. Row markup: `<tr data-id><td class="id">id</td><td><a class="lbl">label</a></td><td><input class="note"></td><td><a class="rm">x</a></td></tr>`, with a click handler on both links.');
  p('- Differences under about 1.5x between two libraries are within what changes from machine to machine and run to run: treat them as a tie.');
  p();

  p('### Versions');
  p();
  table(['Library', 'Version', 'Files the page loads'], order.map(lib => {
    const b = bytes[lib + ':list'];
    return [libs[lib].label, (label(lib).slice(libs[lib].label.length).trim()) || ({ 'petite-vue': '0.4.1 (npm)' })[lib] || '-', b ? b.files.map(f => '`' + f.file.replace(/^lib\//, '') + '`').join(', ') : '-'];
  }));
  if (libs.xon && libs.xon.xonSha256) { p('XON build measured: `dist/xon.min.js` of XON ' + xonVer + ', ' + libs.xon.xonBytes + ' bytes, SHA-256 `' + libs.xon.xonSha256 + '`' + (libs.xon.xonSha256End === libs.xon.xonSha256 ? ' (unchanged from the start to the end of its run)' : ' (**the file changed during the run**)') + '. This is the ' + xonVer + ' build; it was copied aside with its parts folder before the run and measured from the copy (`run.js --xon`), so it could not change during the run. The other libraries were measured earlier with the same harness, browser and machine; their numbers do not depend on XON. A later XON build can differ: re-run XON before publishing numbers for another build.'); p(); }
  p('React is 18.3.1 because React 19 ships no file that runs in a browser without a bundler (the last UMD build is 18.3.1). Solid is the 1.9 line (`v1-latest` on npm) because Solid 2.0 no longer ships the `solid-js/html` tagged templates that make it usable without a compiler. **Svelte 5.59.2: needs a build step (a `.svelte` file must be compiled by `svelte/compiler`) — not measured.** "no library" is plain DOM code: the floor of what the browser costs, not a competitor. Version numbers come from the libraries themselves where they report one (`xon.version`, `Vue.version`, ...), otherwise from the npm package.');
  p();

  // ---- 1 bytes
  p('## 1. Shipped bytes');
  p();
  p('What the list page downloaded (recorded by the server), in KB (1 KB = 1,024 bytes). "as loaded" is the file the page loads (the minified build where the package has one); gzip at level 9 and brotli at quality 11 of the same bytes; "readable" is the unminified build of the same code where the package ships one.');
  p();
  table(['Library', 'Requests', 'as loaded KB', 'gzip -9 KB', 'brotli -11 KB', 'readable build KB'], order.filter(l => bytes[l + ':list']).map(lib => {
    const b = bytes[lib + ':list'];
    return [libs[lib].label, b.requests, kb(b.bytes), kb(b.gzip9), kb(b.brotli11), kb(b.readableBuildBytes)];
  }));
  const navB = order.filter(l => bytes[l + ':nav']);
  if (navB.length) {
    p('The navigation page (after one in-site navigation):');
    p();
    table(['Library', 'Files', 'as loaded KB', 'gzip -9 KB', 'brotli -11 KB'], navB.map(lib => { const b = bytes[lib + ':nav']; return [libs[lib].label, b.files.map(f => '`' + f.file.replace(/^(lib|xon)\//, '') + '`').join(' + '), kb(b.bytes), kb(b.gzip9), kb(b.brotli11)]; }));
  }

  // ---- 2 eval
  p('## 2. Script evaluation + start on an empty page');
  p();
  p('"script" = from just before the library\'s `<script>` tag(s) to just after them (compile + run). "start" = from the same point until the library says it is ready on a page with nothing to do (its DOMContentLoaded work done, its scheduler flushed). Milliseconds, median <sub>min–max</sub>.');
  p();
  table(['Library'].concat(thrs.flatMap(t => ['script @' + t + 'x', 'start @' + t + 'x'])), order.map(lib => [libs[lib].label].concat(thrs.flatMap(t => [cell(lib, 'eval', t, 't.scriptTag', true), cell(lib, 'eval', t, 't.startup', true)]))));

  // ---- 3 startup
  p('## 3. Start-up with 1,000 and 10,000 interactive elements');
  p();
  p('The page has N buttons with a click handler (in the server HTML, or rendered by the library). "ready" = from before the script tags until the library says it is ready. "1st click" = a `click()` on the LAST button until the handler has run. "all work" = ready + first click + whatever the library had put off for later (XON wires elements in small time slices after it is ready; the harness forces the rest with `xon.flush()` and counts it). Milliseconds.');
  p();
  for (const n of [1000, 10000]) {
    p('**N = ' + n.toLocaleString('en') + '**');
    p();
    table(['Library'].concat(thrs.flatMap(t => ['ready @' + t + 'x', '1st click @' + t + 'x', 'all work @' + t + 'x'])), order.map(lib => [libs[lib].label].concat(thrs.flatMap(t => [cell(lib, 'startup-' + n, t, 't.startup', true), cell(lib, 'startup-' + n, t, 't.firstClick'), cell(lib, 'startup-' + n, t, 't.allWork', true)]))));
  }

  // ---- 4 list
  const OPS = [['create', 'create 1,000'], ['replace', 'replace all'], ['update10th', 'update every 10th'], ['swap', 'swap 2 rows'], ['remove', 'remove 1'], ['append', 'append 1,000'], ['clear', 'clear']];
  p('## 4. List operations on 1,000 rows');
  p();
  p('js-framework-benchmark style operations on a keyed list. Time = script time from the call until the library has updated the DOM (its promise / flush resolved), without layout or paint. Milliseconds.');
  p();
  for (const t of thrs) {
    p('**CPU ' + t + 'x**');
    p();
    table(['Library'].concat(OPS.map(o => o[1])), order.map(lib => [libs[lib].label].concat(OPS.map(o => cell(lib, 'list', t, 'ops.' + o[0] + '.ms', false)))));
  }
  p('DOM mutations per operation (MutationObserver on the `<tbody>`, CPU 1x, median). rows c/m/r = rows created / moved / removed; text = text writes; attr = attribute writes; other = other node inserts/removals inside rows. An update of every 10th row needs 100 text writes; a swap needs 2 moves.');
  p();
  const mm = (lib, op) => { const c = cfg(lib, 'list', 1); if (!c) return 'not run'; if (c.na) return 'n/a'; if (c.failed) return 'FAILED'; const g = k => c.agg['ops.' + op + '.m.' + k] ? c.agg['ops.' + op + '.m.' + k].median : 0; return g('rowsCreated') + '/' + g('rowsMoved') + '/' + g('rowsRemoved') + ' · ' + g('textWrites') + ' · ' + g('attrWrites') + ' · ' + g('otherNodeOps'); };
  table(['Library (rows c/m/r · text · attr · other)'].concat(OPS.map(o => o[1])), order.map(lib => [libs[lib].label].concat(OPS.map(o => mm(lib, o[0])))));
  p('Kept the row the user was typing in (focus, typed value and the same `<tr>` node) through update / swap / remove / append. Moving the focused row itself makes the browser drop focus; React and Preact keep it on swap because they move the other rows instead (React: 997 moves):');
  p();
  table(['Library', 'update every 10th', 'swap', 'remove', 'append'], order.map(lib => [libs[lib].label].concat(['update10th', 'swap', 'remove', 'append'].map(op => {
    const c = cfg(lib, 'list', 1); if (!c || c.na || c.failed) return '-';
    const g = k => c.agg['ops.' + op + '.' + k] ? c.agg['ops.' + op + '.' + k].median : null;
    const f = g('focusKept'), v = g('valueKept'), n = g('rowNodeKept');
    return f === 1 && v === 1 && n === 1 ? 'yes' : !f && v === 1 && n === 1 ? 'row + value kept, focus lost' : 'no (focus ' + f + ', value ' + v + ', same node ' + n + ')';
  }))));

  // ---- 5 bind
  p('## 5. 10,000 state writes shown by 100 bound elements');
  p();
  p('One value is shown by 100 elements; the scenario writes it 10,000 times in a loop and waits for the library to update the DOM. Each library uses its normal way of grouping many writes (its scheduler; React: one `flushSync`; Solid: `batch()`), so every library ends with one DOM update per element. htmx has no client-side state (n/a). Milliseconds.');
  p();
  table(['Library'].concat(thrs.map(t => 'writes @' + t + 'x')), order.map(lib => [libs[lib].label].concat(thrs.map(t => cell(lib, 'bind-100', t, 't.writes', true)))));

  // ---- 6 nav
  p('## 6. In-site navigation');
  p();
  p('Only XON (`data-instant` / router part) and htmx (`hx-boost`) have this built in; for the others it is n/a (a router would be another package). The fragment is a section with 20 buttons in the library\'s idiom; the scenario checks that a button in the new content works. "repeated" = median / p95 of 200 clicks alternating between two links (fragments not cacheable), per page. "cold" = first click on an un-visited link (cacheable answer). "warm" = click after the pointer rested on the link for 400 ms × throttle (XON asks for the page while the pointer rests; plain htmx does not, the htmx `preload` extension does). Milliseconds, local server (no network latency).');
  p();
  const navLibs = order.filter(lib => cfg(lib, 'nav', 1) && !cfg(lib, 'nav', 1).na);
  const navRows = [];
  for (const lib of navLibs) for (const t of thrs) {
    const w = cfg(lib, 'warm', t), wp = cfg(lib, 'warm-preload-ext', t);
    const row = (name, wc) => [name + ' @' + t + 'x', cell(lib, 'nav', t, 't.navMedian'), cell(lib, 'nav', t, 't.navP95'), cell(lib, 'nav', t, 'nav.requestsPerNav'), wc ? fmt(wc.agg && wc.agg['t.coldClick'] && wc.agg['t.coldClick'].median) : '-', wc && wc.agg ? (wc.agg['t.warmClick'] ? fmt(wc.agg['t.warmClick'].median) : 'not prefetched: ' + fmt(wc.agg['t.unprefetchedClick'] && wc.agg['t.unprefetchedClick'].median)) : '-', wc && wc.agg && wc.agg['warm.prefetchRequestsOnHover'] ? wc.agg['warm.prefetchRequestsOnHover'].median : 0];
    navRows.push(row(libs[lib].label, w));
    if (wp) navRows.push(row(libs[lib].label + ' + preload ext', wp).map((v, i) => i >= 1 && i <= 3 ? '' : v));
  }
  table(['Library', 'repeated median', 'repeated p95', 'requests / nav', 'cold click', 'warm click', 'prefetch requests on hover'], navRows);
  const nh = navLibs.map(lib => { const c = cfg(lib, 'nav', 1); return c && c.agg ? libs[lib].label + ': heap slope ' + fmt(c.agg['nav.heapSlopeBytesPerNav'] && c.agg['nav.heapSlopeBytesPerNav'].median) + ' bytes per navigation, DOM node growth ' + fmt(c.agg['nav.nodeGrowth'] && c.agg['nav.nodeGrowth'].median) + ' over 180 navigations' : ''; }).filter(Boolean);
  if (nh.length) { p('Leak check over 200 navigations (1x): ' + nh.join('; ') + '.'); p(); }

  // ---- 7 memory
  p('## 7. Memory');
  p();
  p('JS heap (`Runtime.getHeapUsage` after two forced garbage collections) on the list page: at start, after 2 create(1,000 rows) + clear cycles, and after 200 cycles (Lit: 30, see below). CPU 1x, median of 5 pages (Lit: 3). MB = 1,048,576 bytes.');
  p();
  table(['Library', 'cycles', 'heap at start MB', 'after 2 cycles MB', 'after all cycles MB', 'growth 2→all KB', 'bytes / cycle (2nd half)'], order.map(lib => {
    const c = cfg(lib, 'mem-list', 1); if (!c) return [libs[lib].label, 'not run', '', '', '', '', '']; if (c.failed) return [libs[lib].label, 'FAILED', '', '', '', '', ''];
    const g = k => c.agg['mem.' + k] && c.agg['mem.' + k].median;
    return [libs[lib].label, g('cycles') === 200 ? '200' : '**' + g('cycles') + '**', mb(g('heapAtStart')), mb(g('heapAfter2Cycles')), mb(g('heapAfterAll')), kb(g('growth2toAll')), fmt(g('bytesPerCycleSecondHalf'))];
  }));
  p('Idle cost on the 1,000-button page (listeners counted by wrapping `addEventListener`, timers by wrapping `setInterval` / `setTimeout` / `requestAnimationFrame`; the wrappers cost time, so these pages are not timed):');
  p();
  const idleFloor = (() => { const c = libs.vanilla && cfg('vanilla', 'idle-1000', 1); if (!c || !c.agg) return 0; const g = k => c.agg['c.' + k] ? c.agg['c.' + k].median : 0; return g('idle.intervalTicks') + g('idle.timeoutsFired') + g('idle.rafFired'); })();
  table(['Library', 'listeners on elements', 'listeners on document/window', 'intervals running', 'timer callbacks during 1 s idle, above the no-library page (' + idleFloor + ', the harness itself)'], order.map(lib => {
    const c = cfg(lib, 'idle-1000', 1); if (!c || !c.agg) return [libs[lib].label, c && c.failed ? 'FAILED' : 'not run', '', '', ''];
    const g = k => c.agg['c.' + k] ? c.agg['c.' + k].median : 0;
    return [libs[lib].label, g('afterClick.listeners.element'), g('afterClick.listeners.document') + g('afterClick.listeners.window'), g('idle.intervalsActive'), g('idle.intervalTicks') + g('idle.timeoutsFired') + g('idle.rafFired') - idleFloor];
  }));

  // ---- hand-written sections of other measurements (each starts with its own "## 8. ..." heading)
  for (const f of ['total-time.md', 'krausest.md']) { const n = path.join(ROOT, 'notes', f); if (fs.existsSync(n)) { p(fs.readFileSync(n, 'utf8').trim()); p(); } }

  // ---- budget
  const bf = path.join(RES, 'budget-test.txt');
  const budget = JSON.parse(fs.readFileSync(path.join(ROOT, '..', 'tests', 'budget.json'), 'utf8'));
  const bt = {};
  if (fs.existsSync(bf)) for (const line of fs.readFileSync(bf, 'utf8').split('\n')) { const m = /budget (\w+): ([\d.]+) (\w+)/.exec(line); if (m) bt[m[1]] = { v: +m[2], unit: m[3] }; }
  p('## XON\'s own speed budget (`tests/budget.json`)');
  p();
  p('Two sources: (a) XON\'s own test, `tests/browser/budget.test.js` on the production core (`XON_BUILD=min`; it times differently from this harness, e.g. evaluation from a blob after the page has loaded), and (b) the closest number from this harness at 1x. The test fails only above "limit" (where no limit is given: target × 2).');
  p();
  p('The two kinds of number are not the same thing. The budget test\'s `evalEmptyMs` and `startup10kMs` evaluate a SECOND copy of the core from a blob on a page that has already loaded and started XON (so the browser may reuse compiled code, and the 10,000 elements are already on the page); they are not a cold start. The cold numbers are this harness\'s: section 2 and section 3 (N = 10,000). The budget test\'s list budgets (`create1kRowsMs`, `append1kRowsMs`, `replace1kRowsMs`, `updateEvery10thMs`) use its own small rows, warm, in one page; this harness uses the 4-cell table rows of section 4 (two links with handlers and an input per row), each operation timed once per fresh page.');
  p();
  const x1 = (key, metric) => { if (!libs.xon) return '-'; const c = cfg('xon', key, 1); return c && c.agg && c.agg[metric] ? fmt(c.agg[metric].median) : '-'; };
  const xb = bytes['xon:list'];
  const harness = {
    coreGzipBytes: xb ? xb.gzip9 + ' bytes' : '-',
    evalEmptyMs: 'script ' + x1('eval', 't.scriptTag') + ' / start ' + x1('eval', 't.startup') + ' ms',
    startup10kMs: 'ready ' + x1('startup-10000', 't.startup') + ' / all work ' + x1('startup-10000', 't.allWork') + ' ms',
    writes10kx100Ms: x1('bind-100', 't.writes') + ' ms',
    create1kRowsMs: x1('list', 'ops.create.ms') + ' ms (4-cell rows)',
    updateEvery10thTextWrites: x1('list', 'ops.update10th.m.textWrites') + ' writes',
    updateEvery10thMoves: x1('list', 'ops.update10th.m.rowsMoved') + ' moves',
    swapMoves: x1('list', 'ops.swap.m.rowsMoved') + ' moves',
    append1kRowsMs: x1('list', 'ops.append.ms') + ' ms (4-cell rows)',
    replace1kRowsMs: x1('list', 'ops.replace.ms') + ' ms (4-cell rows)',
    updateEvery10thMs: x1('list', 'ops.update10th.ms') + ' ms (4-cell rows)',
    memory200CyclesBytes: (() => { const c = libs.xon && cfg('xon', 'mem-list', 1); return c && c.agg && c.agg['mem.growth2toAll'] ? 'growth start→200 cycles ' + Math.round(c.agg['mem.heapAfterAll'].median - c.agg['mem.heapAtStart'].median) + ' bytes (medians); heap after 200 cycles ' + Math.round(c.agg['mem.heapAfterAll'].median) + ' bytes' : '-'; })(),
    warmNavigationMs: 'warm ' + x1('warm', 't.warmClick') + ' / repeated ' + x1('nav', 't.navMedian') + ' ms',
    idleTimers: (() => { const c = libs.xon && cfg('xon', 'idle-1000', 1); return c && c.agg ? (c.agg['c.idle.intervalsActive'] ? c.agg['c.idle.intervalsActive'].median : 0) + ' intervals' : '-'; })(),
    resumeStartupWork: '- (not in this harness)'
  };
  table(['Budget', 'target', 'limit', 'XON test (min build)', 'this harness @1x', 'within target?'], Object.keys(budget).map(k => {
    const b = budget[k], lim = b.limit !== undefined ? b.limit : b.target * (b.margin || 2), m = bt[k];
    return ['`' + k + '`', b.target, lim, m ? m.v + ' ' + m.unit : 'not run', harness[k] || '-', m ? (m.v <= b.target ? 'yes' : m.v <= lim ? 'no (under limit)' : '**no (over limit)**') : '-'];
  }));

  if (fails.length) { p('## Failed checks'); p(); fails.forEach(f => p('- ' + f)); p(); }
  p('## Re-running');
  p();
  p('```text');
  p('NODE_PATH=<folder with playwright> node bench/run.js --runs 7 --throttle 1,4 --port 8281 [--xon <copy of the XON folder>/dist/xon.min.js]');
  p('node bench/bytes.js --pkgs <folder with the extracted npm tarballs> [--xondir <copy of the XON folder>]');
  p('XON_TEST_PORT=8288 XON_BUILD=min [XON_MIN=<copy>/dist/xon.min.js] node tests/browser/budget.test.js > bench/results/budget-test.txt');
  p('node bench/report.js');
  p('```');
  p();
  p('Library files are in `bench/lib/` (byte-identical to the npm tarballs of the versions above; licenses in `bench/lib/licenses/`). Last full command: `' + env.command + '` (' + Math.round((env.durationSeconds || 0) / 60) + ' min).' + (env.partialReruns ? ' Partial re-runs merged into the results: ' + env.partialReruns.map(r => '`' + r.command + '`').join(', ') + '.' : ''));
  fs.writeFileSync(path.join(ROOT, 'RESULTS.md'), finish(L.join('\n'), { env, libs, cfg, cell, fmt, thrs, xonVer }));
}

/**
 * What the generic tables can not say on their own: Next.js (its version in the label, "n/a" script time, the
 * prefetch notes and the prefetch={false} rows), when the boot build's engine arrives, which XON builds were measured,
 * and how the extra pieces were made. Every number here is read from results/*.json, like the rest.
 */
function finish(md, X) {
  const { env, libs, cfg, cell, thrs, xonVer } = X;
  const rep = (from, to) => { if (md.indexOf(from) < 0) throw new Error('report: text not found: ' + from.slice(0, 80)); md = md.split(from).join(to); };
  const next = libs.nextjs;
  if (next) {
    const ver = (next.configs.find(c => c.runs && c.runs[0] && c.runs[0].info && c.runs[0].info.version) || { runs: [{ info: {} }] }).runs[0].info;
    const name = 'Next.js ' + ver.version + ' (static export)';
    md = md.replace(/^\| Next\.js 16 \(static export\) \| [^|]+ \| [^\n]*$/m, '| ' + name + ' | ' + ver.version + ' (React ' + (ver.react || '').replace(/-[0-9a-f]{8}-\d{8}$/, '') + ', bundled by Next) | ' + ((next.download && next.download.files.length) || '') + ' chunks from `_next/static/chunks/` (see `results/bytes.json`) |');
    md = md.replace(/^(\| Next\.js 16 \(static export\) \| )`scenarios\/nextjs[^|]*\|/m, '$1' + ((next.downloadNav && next.downloadNav.files.length) || '') + ' chunks from `_next/static/chunks/` (the router is in the main bundle; one more chunk for the nav layout) |');
    // script time: Next's async scripts run after the s1 mark (note ²)
    md = md.replace(/^(\| Next\.js 16 \(static export\) \| )[^|]*<sub>[^|]*\|( [^|]*<sub>[^|]*\|)[^|]*<sub>[^|]*\|( [^|]*<sub>[^|]*\|)$/m, (m, a, st1, st4) => a + 'n/a ² |' + st1 + ' n/a ² |' + st4);
    // navigation: prefetch at page load (³), router cache (⁴), and the prefetch={false} rows
    md = md.replace(/^(\| Next\.js 16 \(static export\) @\dx \| [^|]+\| [^|]+\| )([\d.]+)( \| [^|]+\| )not prefetched: ([\d.]+)( \|.*)$/mg, '$1$2 ⁴$3$4 (prefetched at page load) ³$5');
    const np = [];
    for (const t of thrs) {
      const n = cfg('nextjs', 'nav-noprefetch', t), w = cfg('nextjs', 'warm-noprefetch', t);
      if (!n || !w) continue;
      const g = (c, k) => c.agg[k] ? X.fmt(c.agg[k].median) : '-';
      np.push('| Next.js ' + ver.version + ', `prefetch={false}` @' + t + 'x | ' + g(n, 't.navMedian') + ' | ' + g(n, 't.navP95') + ' | ' + g(n, 'nav.requestsPerNav') + ' ⁴ | ' + g(w, 't.coldClick') + ' | not prefetched: ' + g(w, 't.unprefetchedClick') + ' | 0 |');
    }
    md = md.replace(/((?:^\| Next\.js 16 \(static export\) @\dx \|.*\n)+)/m, '$1' + np.map(r => r + '\n').join(''));
    rep('a router would be another package). The fragment', 'a router would be another package). Next.js has it through `next/link` (client-side navigation between two exported pages; the layout with `<nav>` and `<main>` stays); see notes ³ ⁴ in the summary. The fragment');
    md = md.split('Next.js 16 (static export)').join(name);
  }
  // the boot build: when its engine arrives
  if (libs['xon-boot'] && libs['xon-boot-cold']) {
    const rows = [1000, 10000].map(n => ['' + n.toLocaleString('en') + ' buttons'].concat(thrs.flatMap(t => [cell('xon-boot', 'startup-' + n, t, 't.engineWait', true), cell('xon-boot-cold', 'startup-' + n, t, 't.firstClick', true)])));
    const head = ['Page'].concat(thrs.flatMap(t => ['engine wait, idle @' + t + 'x', '1st click, on use @' + t + 'x']));
    const tbl = ['| ' + head.join(' | ') + ' |', '|' + head.map((h, i) => i ? '---:' : '---').join('|') + '|'].concat(rows.map(r => '| ' + r.join(' | ') + ' |')).join('\n');
    rep('\n## 4. List operations', '\n**XON ' + xonVer + ' boot build: when the engine arrives.** "ready" above is the boot file running with the page\'s calls queued. For the idle engine, the harness waits for the engine before the first click ("engine wait", wall-clock from ready until the engine ran and started); for the engine on use, nothing loads until the click, so "1st click" includes fetching, running and starting the engine and the queued click. Milliseconds, median <sub>min–max</sub>.\n\n' + tbl + '\n\nOn the start-up pages the boot build with the engine on use downloads only the boot file until the first click; the list, writes and navigation pages need the engine at once, so section 1 counts boot + engine for both boot rows.\n\n## 4. List operations');
  }
  // the XON builds measured
  const x = libs.xon, pv = libs['xon-prev'], b = env.xonBoot;
  if (x && x.xonSha256) md = md.replace(/^XON build measured: .*$/m, 'XON builds measured: `dist/xon.min.js` of XON ' + xonVer + ', ' + x.xonBytes + ' bytes, SHA-256 `' + x.xonSha256 + '`' + (x.xonSha256End === x.xonSha256 ? ' (unchanged from the start to the end of its run)' : ' (**the file changed during the run**)') +
    (b ? '; the boot build `dist/xon.boot.min.js` ' + b.bytes + ' bytes, SHA-256 `' + b.sha256 + '`, with its engine `dist/parts/xon.engine.min.js` SHA-256 `' + b.engineSha256 + '`' : '') +
    (pv && pv.xonSha256 ? '; and the reference `dist/xon.min.js` of XON 2.0.1, ' + pv.xonBytes + ' bytes, SHA-256 `' + pv.xonSha256 + '`' : '') +
    '. Each build was copied aside with its parts folder before the run and measured from the copy (`run.js --xon`), so it could not change during the run. XON 2.0.1 was run as `xon` from its own copy just before the full run and stored as `results/xon-prev.json`; the ' + xonVer + ' builds and every other library, Next.js included, come from one full run on the same machine and Chrome (see "Re-running").');
  md += '\n\nBytes: `node bench/bytes.js --pkgs <tarballs> --xondir <copy>` once per build (the XON 2.0.1 entries of `results/bytes.json` are from its own copy). Budget: `budget-test.txt` holds the min-build budget test and the budget lines of `XON_BUILD=boot node tests/browser/boot.test.js`. Sections 8 and 9 are hand-written from other measurements (`notes/total-time.md`, `notes/krausest.md`); everything else is written by `bench/report.js` from `results/`.' +
    (next ? '\n\nNext.js (needs Node and npm only to rebuild; the built `out/` is in the folder): `cd bench/scenarios/nextjs/app-src && npm ci && npx next build && rm -rf ../out && cp -r out ../out`, then `node bench/run.js --libs nextjs --runs 7 --throttle 1,4 --no-report` (part of the full run above), `node bench/run.js --libs nextjs-noprefetch --only nav,warm,download --runs 7 --throttle 1,4 --no-report` (its nav/warm configs are merged into `results/nextjs.json` as `*-noprefetch`), and `node bench/scenarios/nextjs/bytes-next.js` (adds the `nextjs:*` entries to `results/bytes.json`). The Next.js notes in the summary are hand-written.' : '');
  return md;
}
module.exports = { write };
if (require.main === module) { write(); console.log('wrote ' + path.join(ROOT, 'RESULTS.md')); }
