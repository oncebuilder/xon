// XON (previous internal build) - its documented idiom: symbol tokens in data-xon, xon.register(), xon.store().
// The file /lib/xon-prev.min.js (an older internal build) is NOT shipped with XON: bench/run.js skips this
// scenario unless you put that file at bench/lib/xon-prev.min.js yourself.
(function () {
  var s, st;
  var BTN = '<button class="b" data-xon="@click$hit($this)">b</button>';
  var LIST = function () {
    return '<table><tbody id="tbody" data-xon-key="id" data-xon=":each(bench.rows)"><tr data-id="{$id}"><td class="id">{$id}</td><td><a class="lbl" data-xon="@click$hit($this)">{$label}</a></td><td><input class="note"></td>' +
      '<td><a class="rm" data-xon="@click$hit($this)">x</a></td></tr></tbody></table>';
  };
  var NAV = function (n, P) {
    var dir = P.cache === '1' ? 'fragc' : 'frag';
    return '<nav data-xon-boost="#main"><a id="l1" href="/' + dir + '/xon-prev/p1">p1</a> <a id="l2" href="/' + dir + '/xon-prev/p2">p2</a></nav><main id="main"></main>';
  };
  BENCH.define({
    id: 'xon-prev', label: 'XON (previous internal build)', scripts: ['/lib/xon-prev.min.js'],
    html: {
      startup: function (n) { return BTN.repeat(n); },
      bind: function (k) { return '<span class="t" data-xon=":text(s.n)"></span>'.repeat(k); },
      list: LIST, mem: LIST,
      insert: function () { return '<div id="slot"></div>'; },
      nav: NAV, warm: NAV,
      fragment: function (name) { return '<section class="page" data-page="' + name + '"><h1>Page ' + name + '</h1>' + BTN.repeat(20) + '</section>'; }
    },
    start: function (sc) {
      xon.register('hit', hit);
      if (sc === 'bind') s = xon.store('s', { n: 0 });
      if (sc === 'list' || sc === 'mem') st = xon.store('bench', { rows: [] });
    },
    flush: function () { xon.flush(); },
    bind: { write: function (i) { s.n = i; } },
    list: {
      set: function (d) { st.rows = d; xon.flush(); },
      update: function () { var r = st.rows; for (var i = 0; i < r.length; i += 10) r[i].label += ' !!!'; xon.flush(); },
      swap: function () { var r = st.rows, a = r[1]; r[1] = r[998]; r[998] = a; xon.flush(); },
      remove: function (i) { st.rows.splice(i, 1); xon.flush(); },
      append: function (d) { st.rows.push.apply(st.rows, d); xon.flush(); },
      clear: function () { st.rows = []; xon.flush(); }
    },
    // content inserted by other code is bound by the library's observer; BENCH.task() lets it run
    insert: { markup: function (n) { return BTN.repeat(n); }, activate: async function () { await BENCH.micro(); xon.flush(); } },
    nav: {}
  });
})();
