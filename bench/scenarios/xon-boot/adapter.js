// XON 2.0 BOOT BUILD (dist/xon.boot.min.js; docs/parts.md "Boot build"): the same markup and calls as scenarios/xon.
// The boot file listens and queues; the engine (= the core) arrives as a part when the page is idle.
//   ready (t.startup)   the boot is running and the page's calls are queued - the engine is not there yet
//   engineWait          from "ready" until the engine ran and started (idle load; waited for BEFORE the first click,
//                       so t.firstClick is a click with the engine there); t.allWorkWithEngine = allWork + engineWait
// Every other scenario waits for the engine in settle(), outside the timed part (as the harness does for XON's
// deferred wiring).
// XON 2.0 - plain words (docs/words.md): data-on-click="hit" + xon.use(hit); data-text="s.n" + xon.data('s', {...});
// data-each="bench.rows" + data-each-key="id" with a row template in the element; data-instant / data-xon-boost
// navigation with marked fragments. xon.flush() forces pending work.
// The runner probes the build under test once and passes what it found: tpl=plain|dollar ({label} or {$label}),
// navattr=instant|boost.
(function () {
  var s, st, wait = 0;
  var v = function (P, name) { return P && P.tpl === 'dollar' ? '{$' + name + '}' : '{' + name + '}'; };
  var LIST = function (n, P) {
    return '<table><tbody id="tbody" data-each="bench.rows" data-each-key="id"><tr data-id="' + v(P, 'id') + '"><td class="id">' + v(P, 'id') + '</td><td><a class="lbl" data-on-click="hit">' + v(P, 'label') +
      '</a></td><td><input class="note"></td><td><a class="rm" data-on-click="hit">x</a></td></tr></tbody></table>';
  };
  var BTN = '<button class="b" data-on-click="hit">b</button>';
  var NAV = function (n, P) {
    var dir = P.cache === '1' ? 'fragc' : 'frag';
    var links = '<a id="l1" href="/' + dir + '/xon/p1">p1</a> <a id="l2" href="/' + dir + '/xon/p2">p2</a>';
    return (P.navattr === 'boost' ? '<nav data-xon-boost="#main">' : '<nav data-instant="main">') + links + '</nav><main id="main"></main>';
  };
  BENCH.define({
    id: 'xon-boot', label: 'XON boot (engine idle)', scripts: ['/xon/xon.boot.min.js'],
    html: {
      startup: function (n) { return BTN.repeat(n); },
      bind: function (k) { return '<span class="t" data-text="s.n"></span>'.repeat(k); },
      list: LIST, mem: LIST,
      insert: function () { return '<div id="slot"></div>'; },
      nav: NAV, warm: NAV,
      fragment: function (name) { return '<section class="page" data-page="' + name + '"><h1>Page ' + name + '</h1>' + BTN.repeat(20) + '</section>'; }
    },
    start: function (sc) {
      xon.use(hit);
      if (sc === 'bind') s = xon.data('s', { n: 0 });
      if (sc === 'list' || sc === 'mem') st = xon.data('bench', { rows: [] });
    },
    beforeClick: function () { var t0 = performance.now(); return xon.ready().then(function () { wait = performance.now() - t0; }); },
    times: function () { return { engineWait: wait }; },
    flush: function () { return xon.ready().then(function () { xon.flush(); }); },
    settle: function () { return xon.ready().then(function () { xon.flush(); }); },
    info: function () { return { version: xon.version }; },
    bind: { write: function (i) { s.n = i; } },
    list: {
      set: function (d) { st.rows = d; xon.flush(); },
      update: function () { var r = st.rows; for (var i = 0; i < r.length; i += 10) r[i].label += ' !!!'; xon.flush(); },
      swap: function () { var r = st.rows, a = r[1]; r[1] = r[998]; r[998] = a; xon.flush(); },
      remove: function (i) { st.rows.splice(i, 1); xon.flush(); },
      append: function (d) { st.rows.push.apply(st.rows, d); xon.flush(); },
      clear: function () { st.rows = []; xon.flush(); }
    },
    insert: { markup: function (n) { return BTN.repeat(n); }, activate: function () { xon.flush(); } },
    nav: {}
  });
})();
