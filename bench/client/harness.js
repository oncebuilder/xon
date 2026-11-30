/* Benchmark harness - the part that runs in the page. Loaded in <head>, before the library under test.
 * Each library has ONE adapter file (scenarios/<lib>.js) that calls BENCH.define({...}) with that
 * library's own markup and calls. Everything measured here is the same code for every library.
 *
 * Marks (performance.now(), ms):
 *   s0  just before the library's <script> tags (all of them are already downloaded: see serve.js)
 *   s1  just after them
 *   s2  the library says it is ready (adapter.start() finished, DOMContentLoaded listeners of the
 *       library have run, the library's own scheduler was flushed)
 *   s3  s2 + one forced layout read (document.body.offsetHeight)
 */
(function () {
  'use strict';
  var q = new URLSearchParams(location.search), P = {};
  q.forEach(function (v, k) { P[k] = v; });
  var seg = location.pathname.split('/');
  P.lib = seg[2]; P.sc = seg[3];
  var now = function () { return performance.now(); };
  var T = {};
  var layout = function () { return document.body.offsetHeight; };
  var micro = function () { return Promise.resolve(); };
  var task = function () { return new Promise(function (r) { var c = new MessageChannel(); c.port1.onmessage = function () { c.port1.close(); r(); }; c.port2.postMessage(0); }); };
  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var r3 = function (x) { return Math.round(x * 1000) / 1000; };

  // DOMContentLoaded: this capture listener on window runs before every listener of the library
  window.addEventListener('DOMContentLoaded', function () { T.dcl0 = now(); }, true);

  window.hits = 0;
  // THE handler every library calls from its own idiom. A named function, so xon.use(hit) can read the name.
  window.hit = function hit() { window.hits++; };

  var B = window.BENCH = { P: P, T: T, lib: null, now: now, layout: layout, micro: micro, task: task, sleep: sleep };
  B.define = function (def) { B.lib = def; };
  B.mark = function (name) { T[name] = now(); };
  B.before = function () { if (B.lib && B.lib.before) B.lib.before(P.sc, P); };
  /** The root DOM queries go through (a shadow root for Lit). */
  B.root = function () { return (B.lib.root && B.lib.root()) || document; };
  B.q = function (sel) { return B.root().querySelector(sel); };
  B.qa = function (sel) { return Array.prototype.slice.call(B.root().querySelectorAll(sel)); };

  // ---- optional counters (only with ?count=1: the wrappers cost time, so timed runs do not have them)
  var counters = B.counters = { on: P.count === '1', listeners: { element: 0, document: 0, window: 0, other: 0, removed: 0, byType: {} }, timers: { intervalsActive: 0, intervalsCreated: 0, intervalTicks: 0, timeoutsCreated: 0, timeoutsFired: 0, rafFired: 0 } };
  if (counters.on) {
    var L = counters.listeners, add = EventTarget.prototype.addEventListener, rem = EventTarget.prototype.removeEventListener;
    var kind = function (t) { return t instanceof Element ? 'element' : t === document ? 'document' : t === window ? 'window' : 'other'; };
    EventTarget.prototype.addEventListener = function (type) {
      var k = kind(this); L[k]++; L.byType[k + ':' + type] = (L.byType[k + ':' + type] || 0) + 1;
      return add.apply(this, arguments);
    };
    EventTarget.prototype.removeEventListener = function () { L.removed++; return rem.apply(this, arguments); };
    B.listen = function (t, type, fn, o) { return add.call(t, type, fn, o); };
    var TM = counters.timers, si = window.setInterval, ci = window.clearInterval, st = window.setTimeout, raf = window.requestAnimationFrame, live = new Set();
    window.setInterval = function (fn, ms) {
      TM.intervalsCreated++;
      var id = si.call(window, function () { TM.intervalTicks++; if (typeof fn === 'function') fn.apply(this, arguments); }, ms);
      live.add(id); TM.intervalsActive = live.size; return id;
    };
    window.clearInterval = function (id) { live.delete(id); TM.intervalsActive = live.size; return ci.call(window, id); };
    window.setTimeout = function (fn, ms) {
      TM.timeoutsCreated++; var rest = Array.prototype.slice.call(arguments, 2);
      return st.call(window, function () { TM.timeoutsFired++; if (typeof fn === 'function') fn.apply(this, rest); }, ms);
    };
    window.requestAnimationFrame = function (fn) { return raf.call(window, function (t) { TM.rafFired++; fn(t); }); };
    B.rawTimeout = function (fn, ms) { return st.call(window, fn, ms); };
    sleep = B.sleep = function (ms) { return new Promise(function (r) { st.call(window, r, ms); }); };
  } else {
    B.listen = function (t, type, fn, o) { return t.addEventListener(type, fn, o); };
  }
  var snapCounters = function () { return JSON.parse(JSON.stringify({ listeners: counters.listeners, timers: counters.timers })); };

  // ---- same data for every library (seeded, js-framework-benchmark style labels)
  var ADJ = ['pretty', 'large', 'big', 'small', 'tall', 'short', 'long', 'handsome', 'plain', 'quaint', 'clean', 'elegant', 'easy', 'angry', 'crazy', 'helpful', 'mushy', 'odd', 'unsightly', 'adorable', 'important', 'inexpensive', 'cheap', 'expensive', 'fancy'];
  var COL = ['red', 'yellow', 'blue', 'green', 'pink', 'brown', 'purple', 'brown', 'white', 'black', 'orange'];
  var NOUN = ['table', 'chair', 'house', 'bbq', 'desk', 'car', 'pony', 'cookie', 'sandwich', 'burger', 'pizza', 'mouse', 'keyboard'];
  var seed = 42, nextId = 1;
  var rnd = function (m) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % m; };
  B.build = function (count) {
    var d = [];
    for (var i = 0; i < count; i++) d.push({ id: nextId++, label: ADJ[rnd(ADJ.length)] + ' ' + COL[rnd(COL.length)] + ' ' + NOUN[rnd(NOUN.length)] });
    return d;
  };
  var copy = function (d) { return d.map(function (r) { return { id: r.id, label: r.label }; }); };

  function fail(R, why) { R.ok = false; R.fail = R.fail ? R.fail + '; ' + why : why; }

  // ---- scenarios ------------------------------------------------------------------------------
  var S = {};

  S.eval = async function (R) { /* everything is in the marks */ };

  // n interactive elements are in the server HTML. Does a click on the LAST one work, and what did it cost?
  S.startup = async function (R, A) {
    var n = +P.n, btns = B.qa('button.b');
    if (btns.length !== n) return fail(R, 'DOM check: expected ' + n + ' buttons, found ' + btns.length);
    var last = btns[n - 1];
    if (A.beforeClick) await A.beforeClick(last);
    var t0 = now(); last.click(); if (A.afterClick) await A.afterClick(); var t1 = now();
    if (window.hits !== 1) { await task(); await task(); if (window.hits === 1) R.notes.push('first click was handled asynchronously'); }
    if (window.hits !== 1) return fail(R, 'first click on the last element did not call the handler (hits=' + window.hits + ')');
    R.t.firstClick = t1 - t0;
    t0 = now(); last.click(); if (A.afterClick) await A.afterClick(); t1 = now();
    R.t.secondClick = t1 - t0;
    if (window.hits !== 2) fail(R, 'second click: hits=' + window.hits);
    R.t.readyPlusFirstClick = R.t.startup + R.t.firstClick;
    // no task has run since "ready" (only microtasks), so work the library scheduled for later is still waiting
    var d0 = now(); if (A.settle) await A.settle(); R.t.deferred = now() - d0;
    R.t.allWork = R.t.startup + R.t.firstClick + R.t.deferred;
    // an adapter may report times of its own (the XON boot build: how long the engine took to arrive after "ready")
    if (A.times) { var own = A.times(); for (var k in own) R.t[k] = own[k]; }
    if (B.qa('button.b').length !== n) fail(R, 'DOM check after click: button count changed');
    if (counters.on) {
      R.c.afterClick = snapCounters();
      // idle: nothing is happening on the page for one second - does the library keep timers running?
      var a = snapCounters().timers; await sleep(1000); var b = snapCounters().timers;
      R.c.idle = { ms: 1000, intervalsActive: b.intervalsActive, intervalTicks: b.intervalTicks - a.intervalTicks, timeoutsFired: b.timeoutsFired - a.timeoutsFired, rafFired: b.rafFired - a.rafFired };
    }
  };

  // W writes to one piece of state that k bindings show.
  S.bind = async function (R, A) {
    var k = +P.n, W = +(P.writes || 10000);
    if (!A.bind) { R.na = 'no client-side state in this library'; return; }
    var els = B.qa('.t');
    if (els.length !== k) return fail(R, 'DOM check: expected ' + k + ' bindings, found ' + els.length);
    var t0 = now();
    if (A.bind.run) await A.bind.run(W);
    else { for (var i = 1; i <= W; i++) A.bind.write(i); if (A.flush) await A.flush(); }
    var t1 = now(); layout(); var t2 = now();
    R.t.writes = t1 - t0; R.t.writesLayout = t2 - t0; R.writes = W;
    els = B.qa('.t');
    var bad = els.filter(function (e) { return e.textContent.trim() !== String(W); }).length;
    if (els.length !== k || bad) fail(R, 'DOM check: ' + bad + ' of ' + els.length + ' bindings do not show ' + W);
  };

  // keyed list of rows: <tr data-id><td class="id">id</td><td><a class="lbl">label</a></td><td><input class="note"></td><td><a class="rm">x</a></td></tr>
  S.list = async function (R, A) {
    var tbody = B.q('#tbody'), exp = [];
    if (!tbody) return fail(R, 'no #tbody');
    var rowsOf = function () { return Array.prototype.filter.call(tbody.children, function (e) { return e.nodeName === 'TR'; }); };
    var check = function (name) {
      var rows = rowsOf();
      if (rows.length !== exp.length) return fail(R, name + ': expected ' + exp.length + ' rows, found ' + rows.length);
      for (var i = 0; i < rows.length; i++) {
        var tr = rows[i], e = exp[i], id = tr.querySelector('td.id'), lbl = tr.querySelector('a.lbl');
        if (tr.getAttribute('data-id') !== String(e.id) || !id || id.textContent.trim() !== String(e.id) || !lbl || lbl.textContent.trim() !== e.label || !tr.querySelector('input.note') || !tr.querySelector('a.rm'))
          return fail(R, name + ': row ' + i + ' is not {' + e.id + ', "' + e.label + '"}: ' + tr.outerHTML.slice(0, 160));
      }
    };
    R.ops = {};
    var measure = async function (name, fn, focusIndex) {
      var rows = rowsOf(), input = null, focusId = null;
      for (var i = 0; i < rows.length; i++) rows[i].__old = true;
      if (focusIndex !== undefined && rows[focusIndex]) { focusId = rows[focusIndex].getAttribute('data-id'); input = rows[focusIndex].querySelector('input.note'); input.focus(); input.value = 'typed'; }
      var c = { rowsCreated: 0, rowsMoved: 0, rowsRemoved: 0, textWrites: 0, attrWrites: 0, otherNodeOps: 0, records: 0 };
      var eat = function (recs) {
        for (var r = 0; r < recs.length; r++) {
          var rec = recs[r]; c.records++;
          if (rec.type === 'characterData') c.textWrites++;
          else if (rec.type === 'attributes') c.attrWrites++;
          else if (rec.target === tbody) {
            for (var a = 0; a < rec.addedNodes.length; a++) { var x = rec.addedNodes[a]; if (x.nodeName === 'TR') { if (x.__old) c.rowsMoved++; else c.rowsCreated++; } }
            for (var d = 0; d < rec.removedNodes.length; d++) if (rec.removedNodes[d].nodeName === 'TR') c.rowsRemoved++;
          } else {
            var text = true;
            for (var a2 = 0; a2 < rec.addedNodes.length; a2++) if (rec.addedNodes[a2].nodeType !== 3) text = false;
            for (var d2 = 0; d2 < rec.removedNodes.length; d2++) if (rec.removedNodes[d2].nodeType !== 3) text = false;
            if (text) c.textWrites++; else c.otherNodeOps++;
          }
        }
      };
      var mo = new MutationObserver(eat);
      mo.observe(tbody, { childList: true, subtree: true, characterData: true, attributes: true });
      var t0 = now(); await fn(); var t1 = now(); layout(); var t2 = now();
      eat(mo.takeRecords()); mo.disconnect();
      c.rowsRemoved -= c.rowsMoved; // a moved row is reported as removed + added
      var o = { ms: r3(t1 - t0), msLayout: r3(t2 - t0), m: c };
      if (input) {
        var trNow = rowsOf().filter(function (tr) { return tr.getAttribute('data-id') === focusId; })[0];
        o.focusKept = input.isConnected && input.matches(':focus');
        o.valueKept = !!trNow && trNow.querySelector('input.note').value === 'typed';
        o.rowNodeKept = !!trNow && trNow.__old === true;
      }
      R.ops[name] = o;
      check(name);
      await task();
    };
    var d;
    d = B.build(1000); exp = copy(d);
    await measure('create', function () { return A.list.set(d); });
    if (!R.ok) return;
    // the row handlers really work (delegated or per row - the library's choice)
    var h0 = window.hits, a = rowsOf()[2].querySelector('a.lbl');
    a.click(); if (A.afterClick) await A.afterClick(); await micro();
    R.rowClickWorks = window.hits === h0 + 1;
    if (!R.rowClickWorks) fail(R, 'a click on a row link did not call the handler');
    d = B.build(1000); exp = copy(d);
    await measure('replace', function () { return A.list.set(d); });
    for (var i = 0; i < exp.length; i += 10) exp[i].label += ' !!!';
    await measure('update10th', function () { return A.list.update(); }, 10);
    var x = exp[1]; exp[1] = exp[998]; exp[998] = x;
    await measure('swap', function () { return A.list.swap(); }, 1);
    exp.splice(500, 1);
    await measure('remove', function () { return A.list.remove(500); }, 4);
    d = B.build(1000); exp = exp.concat(copy(d));
    await measure('append', function () { return A.list.append(d); }, 4);
    exp = [];
    await measure('clear', function () { return A.list.clear(); });
  };

  // 1,000 interactive elements are inserted by plain DOM code after the library started.
  S.insert = async function (R, A) {
    var n = +P.n || 1000, slot = B.q('#slot');
    if (!slot) return fail(R, 'no #slot');
    var markup = A.insert.markup(n);
    var t0 = now(); slot.innerHTML = markup; var t1 = now();
    await A.insert.activate(slot, n);
    var t2 = now(); layout(); var t3 = now();
    var btns = Array.prototype.slice.call((A.insert.root ? A.insert.root(slot) : slot).querySelectorAll('button.b'));
    if (btns.length !== n) return fail(R, 'DOM check: expected ' + n + ' inserted buttons, found ' + btns.length);
    var c0 = now(); btns[n - 1].click(); if (A.afterClick) await A.afterClick(); var c1 = now();
    if (window.hits !== 1) { await task(); await task(); }
    if (window.hits !== 1) return fail(R, 'click on the last inserted element did not call the handler (hits=' + window.hits + ')');
    R.t.domInsert = t1 - t0; R.t.activate = t2 - t1; R.t.insertTotal = t2 - t0; R.t.insertTotalLayout = t3 - t0; R.t.firstClick = c1 - c0;
    R.t.insertPlusFirstClick = (t2 - t0) + (c1 - c0);
  };

  // navigation: driven from the runner (it needs the garbage collector between samples)
  S.nav = async function (R, A) {
    if (!A.nav) { R.na = 'no navigation feature'; return; }
    var main = B.q('#main'), n = 0, times = [];
    var waitSwap = function (want) {
      return new Promise(function (res, rej) {
        var ok = function () { var s = main.querySelector('section.page'); return s && s.getAttribute('data-page') === want; };
        if (ok()) return res();
        var mo = new MutationObserver(function () { if (ok()) { mo.disconnect(); clearTimeout(to); res(); } });
        mo.observe(main, { childList: true, subtree: true });
        var to = setTimeout(function () { mo.disconnect(); rej(new Error('no new content after 4 s (wanted ' + want + ')')); }, 4000);
      });
    };
    B.navOne = async function () {
      n++; var want = n % 2 ? 'p1' : 'p2';
      var t0 = now(); B.q(n % 2 ? '#l1' : '#l2').click(); await waitSwap(want); var t1 = now();
      times.push(t1 - t0); return t1 - t0;
    };
    B.navBatch = async function (k) { for (var i = 0; i < k; i++) await B.navOne(); return n; };
    B.navTimes = function () { return times; };
    B.navCheck = async function () {
      // content of a navigation is interactive (the fragment carries 20 buttons in the library's idiom)
      // untimed correctness check: give the library time to finish settling the last swap first (htmx settles later)
      await sleep(300);
      var btns = main.querySelectorAll('button.b'), h = window.hits;
      if (btns.length !== 20) return 'expected 20 buttons in the fragment, found ' + btns.length;
      btns[19].click(); if (A.afterClick) await A.afterClick(); await task();
      return window.hits === h + 1 ? '' : 'a button inside the navigated content did not call the handler';
    };
    B.warmClick = async function (id, want) { var t0 = now(); B.q(id).click(); await waitSwap(want); return now() - t0; };
    B.nodeCount = function () { return document.getElementsByTagName('*').length; };
  };
  S.warm = S.nav;

  // memory: the runner drives cycles and reads the heap through CDP
  S.mem = async function (R, A) {
    B.cycle = async function (k) {
      for (var i = 0; i < k; i++) { await A.list.set(B.build(1000)); await A.list.clear(); }
      return B.q('#tbody').querySelectorAll('tr').length;
    };
  };

  B.main = async function () {
    var A = B.lib, sc = P.sc;
    var R = B.R = { lib: P.lib, sc: sc, n: +P.n || 0, ok: true, t: {}, c: {}, notes: [] };
    try {
      // a bubble listener on window, added after the library's scripts ran: it runs after every
      // DOMContentLoaded listener of the library (document first, then window, in the order they were added)
      var pending = document.readyState === 'loading';
      var dcl = pending ? new Promise(function (r) { B.listen(window, 'DOMContentLoaded', r, { once: true }); }) : null;
      var started = A.start ? A.start(sc, P) : null;
      var sync = !(started && typeof started.then === 'function');
      T.syncEnd = now();
      await dcl; await started;
      if (A.ready) await A.ready(sc, P);
      T.s2 = now(); layout(); T.s3 = now();
      // The browser needs a moment to learn that the document has ended (the end of the HTTP answer) before
      // it fires DOMContentLoaded. That wait is not work of the library: it is taken out when the library's
      // start code is synchronous (for libraries that start asynchronously it cannot be told apart).
      var gap = pending && sync && T.dcl0 > T.syncEnd ? T.dcl0 - T.syncEnd : 0;
      R.t.scriptTag = (T.evalEnd || T.s1) - (T.evalStart || T.s0);   // compile + run of the library file(s)
      R.t.startup = T.s2 - T.s0 - gap;                                // ... + start + first pass over the page
      R.t.startupLayout = T.s3 - T.s0 - gap;
      R.t.waitExcluded = gap;
      R.isolated = !!window.crossOriginIsolated;
      if (counters.on) R.c.afterStart = snapCounters();
      if (A.info) R.info = A.info();
      // Work the library put off at start (a library that binds lazily or in time slices): every scenario
      // except start-up forces it now, outside the timed part, so that it measures the steady state.
      // The start-up scenario forces it AFTER the clicks and reports it as its own number (t.deferred).
      if (sc !== 'startup') { if (A.settle) await A.settle(); if (A.flush) await A.flush(); }
      var name = { startup: 'startup', eval: 'eval', bind: 'bind', list: 'list', insert: 'insert', nav: 'nav', warm: 'warm', mem: 'mem' }[sc];
      if (!name) fail(R, 'unknown scenario ' + sc); else await S[name](R, A);
    } catch (e) { fail(R, String(e && e.stack || e).slice(0, 600)); }
    for (var k in R.t) R.t[k] = r3(R.t[k]);
    window.__result = R;
  };
  window.addEventListener('error', function (e) { (B.errors = B.errors || []).push(String(e.message)); });
})();
