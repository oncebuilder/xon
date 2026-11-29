// Lit 3 without a build step: ES modules from the npm files with an import map (lit.dev/docs "Getting started",
// "Use bundles" / import maps), a LitElement <bench-app> with reactive properties, html`` templates,
// @click, the repeat() directive keyed by id, immutable updates. Shadow DOM (Lit's default): the harness
// queries inside the shadow root. Flush: await element.updateComplete.
// The page HTML holds the <bench-app> tag; Lit renders its content.
// Observed (Chrome 143, lit-html 3.3.3): clearing a repeat() list gets slower with every list the page has
// rendered before (~+130 ms per earlier 1,000-row list on this machine; all of it inside the browser's
// native Node.remove; a forced GC does not reset it). It reproduces with a bare lit-html render() + repeat()
// and no harness. Because of it the memory scenario runs 30 create+clear cycles for Lit instead of 200.
(function () {
  var el = function () { return document.querySelector('bench-app'); };
  var upd = function (fn) { var e = el(); e.rows = fn(e.rows); return e.updateComplete; };
  var TAG = function (mode) { return function (n) { return '<bench-app mode="' + mode + '" n="' + (n || 0) + '"></bench-app>'; }; };
  BENCH.define({
    id: 'lit', label: 'Lit 3',
    importmap: {
      lit: '/lib/lit/lit/index.js', 'lit/directives/repeat.js': '/lib/lit/lit/directives/repeat.js',
      '@lit/reactive-element': '/lib/lit/reactive-element/reactive-element.js', 'lit-html': '/lib/lit/lit-html/lit-html.js',
      'lit-element/lit-element.js': '/lib/lit/lit-element/lit-element.js', 'lit-html/is-server.js': '/lib/lit/lit-html/is-server.js',
      'lit-html/directives/repeat.js': '/lib/lit/lit-html/directives/repeat.js'
    },
    modules: ['/lib/lit/lit/index.js', '/lib/lit/lit/directives/repeat.js', '/lib/lit/reactive-element/reactive-element.js', '/lib/lit/reactive-element/css-tag.js',
      '/lib/lit/lit-html/lit-html.js', '/lib/lit/lit-element/lit-element.js', '/lib/lit/lit-html/is-server.js', '/lib/lit/lit-html/directives/repeat.js',
      '/lib/lit/lit-html/directive.js', '/lib/lit/lit-html/directive-helpers.js', '/scenarios/lit/app.mjs'],
    app: '/scenarios/lit/app.mjs',
    html: { eval: TAG('eval'), startup: TAG('startup'), bind: TAG('bind'), list: TAG('list'), mem: TAG('list') },
    memCycles: 30,
    root: function () { var e = el(); return e && (e.shadowRoot || e); },
    before: function () { BENCH.fw = new Promise(function (r) { BENCH.fwReady = r; }); },
    start: function () { return BENCH.fw.then(function () { return el().updateComplete; }); },
    info: function () { return { version: '3.3.3' }; },
    bind: { run: function (W) { var e = el(); for (var i = 1; i <= W; i++) e.v = i; return e.updateComplete; } },
    list: {
      set: function (d) { return upd(function () { return d; }); },
      update: function () { return upd(function (r) { r = r.slice(); for (var i = 0; i < r.length; i += 10) r[i] = { id: r[i].id, label: r[i].label + ' !!!' }; return r; }); },
      swap: function () { return upd(function (r) { r = r.slice(); var a = r[1]; r[1] = r[998]; r[998] = a; return r; }); },
      remove: function (i) { return upd(function (r) { r = r.slice(); r.splice(i, 1); return r; }); },
      append: function (d) { return upd(function (r) { return r.concat(d); }); },
      clear: function () { return upd(function () { return []; }); }
    }
  });
})();
