// SPEED BUDGET. Each measure has a target (the published budget) and the test fails when the measured
// median is above target x margin (2x: machines differ; CPU throttle is off). Raw numbers are printed.
// The budget applies to the production core (XON_BUILD=min); the other builds only print their numbers.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { test, run, assert, eq } = require('../lib/harness');
const B = require('../lib/browser');
const BUDGET = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'budget.json'), 'utf8'));
const ENFORCE = B.BUILD === 'min';
const INLINE = "script-src 'self' blob: 'unsafe-inline'"; // the measuring pages need an inline timer; XON itself does not
const median = a => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];
function check(name, value, unit) {
  const b = BUDGET[name], limit = b.limit !== undefined ? b.limit : b.target * (b.margin || 2);
  console.log('     budget ' + name + ': ' + (Math.round(value * 100) / 100) + ' ' + unit + '  (target ' + b.target + ', fails above ' + limit + ')' + (value > b.target ? '  ABOVE TARGET' : ''));
  if (ENFORCE) assert(value <= limit, name + ' = ' + value + ' ' + unit + ' is above the limit ' + limit);
}
// evaluate a second copy of the core from a blob: no network in the number, only compile + run + start
const EVAL = () => fetch('/xon.js').then(r => r.text()).then(text => new Promise(resolve => {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/javascript' })), s = document.createElement('script');
  const t0 = performance.now(); s.onload = () => { const ms = performance.now() - t0; URL.revokeObjectURL(url); s.remove(); resolve(ms); }; s.src = url; document.head.appendChild(s);
}));

test('BUDGET size of the production core (min + gzip)', async () => {
  const file = path.join(B.ROOT, 'dist', 'xon.min.js');
  const gz = zlib.gzipSync(fs.readFileSync(file), { level: 9 }).length;
  check('coreGzipBytes', gz, 'bytes');
});

test('BUDGET size of the part wireframes and of the joined file xon.site.min.js (min + gzip)', async () => {
  const gz = f => zlib.gzipSync(fs.readFileSync(path.join(B.ROOT, 'dist', f)), { level: 9 }).length;
  check('wireframesGzipBytes', gz('parts/xon.wireframes.min.js'), 'bytes');
  check('siteGzipBytes', gz('xon.site.min.js'), 'bytes');
  // decision of 8 Dec 2026: the joined file is not a ceiling of its own; its limit is the core limit plus the part limit
  eq(BUDGET.siteGzipBytes.limit, BUDGET.coreGzipBytes.limit + BUDGET.wireframesGzipBytes.limit, 'siteGzipBytes limit = core limit + part limit');
  // the joined file is the two built files one after the other, and nothing else
  const core = fs.readFileSync(path.join(B.ROOT, 'dist', 'xon.min.js'), 'utf8'), part = fs.readFileSync(path.join(B.ROOT, 'dist', 'parts', 'xon.wireframes.min.js'), 'utf8');
  eq(fs.readFileSync(path.join(B.ROOT, 'dist', 'xon.site.min.js'), 'utf8'), core + '\n' + part + '\n');
});

test('BUDGET script evaluation + start on an empty page', async t => {
  const page = await t.page('<p>empty</p>', { csp: INLINE });
  const runs = []; for (let i = 0; i < 9; i++) runs.push(await page.evaluate(EVAL));
  check('evalEmptyMs', median(runs), 'ms');
});

test('BUDGET start-up with 10,000 interactive elements does no per-element work', async t => {
  let html = ''; for (let i = 0; i < 10000; i++) html += '<button class="x" data-on-click="hit">b</button>';
  const page = await t.page('<div id="root">' + html + '</div>', { csp: INLINE, script: 'window.n = 0; xon.use(function hit() { window.n++; });' });
  const runs = []; for (let i = 0; i < 7; i++) runs.push(await page.evaluate(EVAL));
  const empty = await t.page('<p>empty</p>', { csp: INLINE });
  const base = []; for (let i = 0; i < 7; i++) base.push(await empty.evaluate(EVAL));
  check('startup10kMs', median(runs), 'ms');
  console.log('     (empty page on the same run: ' + median(base).toFixed(2) + ' ms)');
  const click = await page.evaluate(() => { const b = document.querySelectorAll('.x'), t0 = performance.now(); b[9999].click(); return [performance.now() - t0, window.n >= 1]; });
  eq(click[1], true); check('firstClick10kMs', click[0], 'ms');
});

test('BUDGET 10,000 data writes read by 100 bindings', async t => {
  let html = ''; for (let i = 0; i < 100; i++) html += '<b class="b" data-text="s.n"></b>';
  const page = await t.page(html, { script: "xon.data('s', { n: 0 });" });
  const runs = [];
  for (let i = 0; i < 7; i++) runs.push(await page.evaluate(() => { const s = xon.data('s'); xon.flush(); const t0 = performance.now(); for (let k = 1; k <= 10000; k++) s.n = k; xon.flush(); return performance.now() - t0; }));
  eq(await page.evaluate(() => document.querySelectorAll('.b')[99].textContent), '10000');
  check('writes10kx100Ms', median(runs), 'ms');
});

test('BUDGET lists: create 1,000 rows; update every 10th = 100 text writes and no moves; swap two rows = 2 moves', async t => {
  const page = await t.page('<ul id="list" data-each="rows" data-each-key="id"><li><span class="t">{$label}</span></li></ul>', { script: "xon.data('rows', []);" });
  const create = [];
  for (let i = 0; i < 7; i++) create.push(await page.evaluate(() => {
    const rows = xon.data('rows'); rows.splice(0, rows.length); xon.flush();
    const data = []; for (let k = 0; k < 1000; k++) data.push({ id: k, label: 'row ' + k });
    const t0 = performance.now(); xon.reactivity.batch(() => { for (const d of data) rows.push(d); }); xon.flush(); if (xon.template.settle) xon.template.settle(); const ms = performance.now() - t0;
    if (document.querySelectorAll('#list > li').length !== 1000) throw new Error('rows: ' + document.querySelectorAll('#list > li').length); return ms; }));
  check('create1kRowsMs', median(create), 'ms');
  // the bulk paths: append 1,000 to 1,000, replace all 1,000 by new keys; then an update of every 10th row (timed)
  const fill = () => { const rows = xon.data('rows'); rows.splice(0, rows.length); xon.flush(); const data = []; for (let k = 0; k < 1000; k++) data.push({ id: k, label: 'row ' + k }); xon.reactivity.batch(() => { for (const d of data) rows.push(d); }); xon.flush(); };
  const append = [], replace = [], update = [];
  for (let i = 0; i < 7; i++) append.push(await page.evaluate(fill).then(() => page.evaluate(() => {
    const rows = xon.data('rows'), data = []; for (let k = 0; k < 1000; k++) data.push({ id: 'a' + k, label: 'more ' + k });
    const t0 = performance.now(); xon.reactivity.batch(() => { for (const d of data) rows.push(d); }); xon.flush(); const ms = performance.now() - t0;
    if (document.querySelectorAll('#list > li').length !== 2000) throw new Error('append'); return ms; })));
  for (let i = 0; i < 7; i++) replace.push(await page.evaluate(fill).then(() => page.evaluate((round) => {
    const rows = xon.data('rows'), data = []; for (let k = 0; k < 1000; k++) data.push({ id: 'r' + round + ':' + k, label: 'new ' + k });
    const t0 = performance.now(); xon.reactivity.batch(() => { rows.splice(0, rows.length, ...data); }); xon.flush(); const ms = performance.now() - t0;
    if (document.querySelectorAll('#list > li').length !== 1000 || document.querySelector('#list > li').textContent !== 'new 0') throw new Error('replace'); return ms; }, i)));
  await page.evaluate(fill);
  for (let i = 0; i < 7; i++) update.push(await page.evaluate((round) => {
    const rows = xon.data('rows'); const t0 = performance.now(); xon.reactivity.batch(() => { for (let k = 0; k < 1000; k += 10) rows[k].label = 'upd ' + round + ' ' + k; }); xon.flush(); const ms = performance.now() - t0;
    if (document.querySelectorAll('#list > li')[990].textContent !== 'upd ' + round + ' 990') throw new Error('update'); return ms; }, i));
  check('append1kRowsMs', median(append), 'ms'); check('replace1kRowsMs', median(replace), 'ms'); check('updateEvery10thMs', median(update), 'ms');
  await page.evaluate(fill);
  const counts = await page.evaluate(() => new Promise(resolve => {
    const list = document.getElementById('list'), rows = xon.data('rows'); let text = 0, moved = 0, attrs = 0;
    const mo = new MutationObserver(rs => rs.forEach(r => { if (r.type === 'characterData') text++; else if (r.type === 'childList') { if (r.target === list) moved += r.addedNodes.length; else text++; } else attrs++; }));
    mo.observe(list, { childList: true, characterData: true, subtree: true, attributes: true });
    xon.reactivity.batch(() => { for (let k = 0; k < 1000; k += 10) rows[k].label = 'changed ' + k; }); xon.flush();
    setTimeout(() => { const update = { text, moved }; text = 0; moved = 0;
      const a = xon.reactivity.toRaw(rows[1]), b = xon.reactivity.toRaw(rows[998]); xon.reactivity.batch(() => { rows[1] = b; rows[998] = a; }); xon.flush();
      setTimeout(() => { mo.disconnect(); resolve({ update, swap: moved, order: [list.children[1].textContent, list.children[998].textContent] }); }, 30); }, 30);
  }));
  eq(counts.order, ['row 998', 'row 1']);
  check('updateEvery10thTextWrites', counts.update.text, 'writes'); check('updateEvery10thMoves', counts.update.moved, 'moves'); check('swapMoves', counts.swap, 'moves');
  // one swap, one removal on 1,000 rows (timed, median of 7 fresh lists)
  const swap = [], remove = [];
  for (let i = 0; i < 7; i++) {
    await page.evaluate(fill);
    swap.push(await page.evaluate(() => { const rows = xon.data('rows'), t0 = performance.now(); const a = rows[1]; rows[1] = rows[998]; rows[998] = a; xon.flush(); return performance.now() - t0; }));
    remove.push(await page.evaluate(() => { const rows = xon.data('rows'), t0 = performance.now(); rows.splice(500, 1); xon.flush(); const ms = performance.now() - t0; if (document.querySelectorAll('#list > li').length !== 999) throw new Error('remove'); return ms; }));
  }
  check('swap1kMs', median(swap), 'ms'); check('remove1kMs', median(remove), 'ms');
});

// memory: the method of bench scenario 7 - JS heap (two forced collections, then Runtime.getHeapUsage) of a list
// page at start (XON started, list empty) and after 200 create(1,000 keyed rows) + clear cycles; then a heap
// snapshot must hold no detached DOM node (a cleared row kept alive by a map, a closure or a mark)
test('BUDGET memory: 200 create(1,000 rows) + clear cycles leave the heap where it started, no detached nodes', async t => {
  const ROW = '<tr data-id="{id}"><td class="id">{id}</td><td><a class="lbl" data-on-click="hit">{label}</a></td><td><input class="note"></td><td><a class="rm" data-on-click="hit">x</a></td></tr>';
  const page = await t.page('<table><tbody id="tbody" data-each="bench.rows" data-each-key="id">' + ROW + '</tbody></table>', { csp: INLINE, script: "xon.use(function hit() { }); window.st = xon.data('bench', { rows: [] });" });
  const cdp = await page.context().newCDPSession(page);
  const heap = async () => { await cdp.send('HeapProfiler.collectGarbage'); await cdp.send('HeapProfiler.collectGarbage'); return (await cdp.send('Runtime.getHeapUsage')).usedSize; };
  // as the bench: every step is awaited, so the page's own microtasks (the document observer) run in between
  const cycles = k => page.evaluate(async k => {
    let id = window.nextId || 1; const A = ['pretty', 'large', 'big', 'small', 'tall'], N = ['table', 'chair', 'house', 'bbq', 'desk'];
    for (let c = 0; c < k; c++) {
      const data = []; for (let i = 0; i < 1000; i++, id++) data.push({ id, label: A[id % 5] + ' ' + N[id % 4] + ' ' + id });
      await (st.rows = data, xon.flush()); await (st.rows = [], xon.flush());
    }
    window.nextId = id;
    return document.querySelectorAll('#tbody tr').length;
  }, k);
  const start = await heap();
  eq(await cycles(100), 0); eq(await cycles(100), 0);
  const growth = await heap() - start;
  // the snapshot: nodes of the DOM that left the document but are still reachable from JavaScript
  const chunks = [], on = e => chunks.push(e.chunk);
  cdp.on('HeapProfiler.addHeapSnapshotChunk', on);
  await cdp.send('HeapProfiler.takeHeapSnapshot', { reportProgress: false });
  cdp.off('HeapProfiler.addHeapSnapshotChunk', on);
  // (Chrome marks each DOM node of the snapshot attached = 1 / detached = 2 in the field "detachedness")
  const snap = JSON.parse(chunks.join('')), F = snap.snapshot.meta.node_fields, f = F.length, d = F.indexOf('detachedness'), names = [];
  assert(d > -1, 'this Chrome writes no "detachedness" in a heap snapshot');
  let detached = 0; for (let i = 0; i < snap.nodes.length; i += f) if (snap.nodes[i + d] === 2 && names.push(snap.strings[snap.nodes[i + 1]].slice(0, 60))) detached++;
  if (detached) console.log('     detached: ' + names.slice(0, 5).join(' | '));
  const empty = await t.page('<p>empty</p>', { csp: INLINE }), ecdp = await empty.context().newCDPSession(empty);
  await ecdp.send('HeapProfiler.collectGarbage'); await ecdp.send('HeapProfiler.collectGarbage');
  console.log('     heap at start ' + start + ' B (a page with XON and no list: ' + (await ecdp.send('Runtime.getHeapUsage')).usedSize + ' B), detached DOM nodes after clear: ' + detached);
  check('memory200CyclesBytes', growth, 'bytes');
  eq(detached, 0, 'no detached DOM node is retained after the list was cleared');
});

test('BUDGET nothing runs while the page is idle: no timers, no pending work', async t => {
  const page = await t.page('<button data-on-click="hit">b</button><b data-text="s.n"></b><button data-toggle="p">t</button><p id="p" hidden>p</p>', { script: "xon.use(function hit() { }); xon.data('s', { n: 1 });" });
  await page.waitForTimeout(300);
  const r = await page.evaluate(() => ({ intervals: Object.keys(window.__timers.intervals).length, pending: xon.binder.pending() }));
  check('idleTimers', r.intervals, 'timers'); eq(r.pending, false);
});

test('RESUME a server note lists what to wire: nothing is searched for, the listed elements are wired, events still work on first use', async t => {
  let html = ''; for (let i = 0; i < 2000; i++) html += '<button class="x" data-on-click="hit">b</button>';
  const page = await t.page(html + '<b id="cart" data-text="s.n"></b><b id="unlisted" data-text="s.n"></b><div id="c" data-on-chosen="chosen"></div>' +
    '<script type="application/json" data-xon-resume>{"v":1,"wire":["#cart"],"events":["chosen"]}</script>', { script: "window.n = 0; xon.use(function hit() { window.n++; }, function chosen() { window.n += 10; }); xon.data('s', { n: 7 });" });
  await page.click('.x:last-of-type');
  await page.evaluate(() => document.getElementById('c').dispatchEvent(new CustomEvent('chosen', { bubbles: true })));
  eq(await page.evaluate(() => [xon.binder.resumed === true, document.getElementById('cart').textContent, document.getElementById('unlisted').textContent, window.n]), [B.BUILD === 'min' || true, '7', '', 11]);
});

test('BUDGET resume: a page with 10,000 bound elements and a server note does no wiring at start-up', async t => {
  let html = ''; for (let i = 0; i < 10000; i++) html += '<b class="v" data-text="s.n">1</b>';
  const page = await t.page(html + '<script type="application/json" data-xon-resume>{"v":1,"wire":[".v"],"data":{"s":{"n":1}}}</script>');
  await page.waitForTimeout(200);
  const r = await page.evaluate(() => ({ effects: xon.binder.stats.effects, resumed: xon.binder.resumed }));
  check('resumeStartupWork', r.effects, 'effects'); eq(r.resumed, true);
  await page.mouse.move(5, 5); await page.mouse.down(); await page.mouse.up();
  eq(await page.evaluate(() => xon.binder.stats.effects), 10000, 'the first interaction wires the listed elements');
});

B.start().then(() => run({ label: 'browser/budget (' + B.BUILD + ')', context: B.context, after: B.stop }));
