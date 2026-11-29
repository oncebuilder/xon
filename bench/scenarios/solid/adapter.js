// Solid 1.9 without a build step: ES modules + solid-js/html tagged templates (docs.solidjs.com "Quick start",
// "buildless" option; Solid 2.0 moved the tagged templates out of the solid-js package, so the v1-latest line is used),
// createSignal / createStore, <For>, onClick (delegated). Solid updates synchronously; many writes are grouped
// with batch() (the documented way), so each operation is one DOM update like the other libraries.
// The page HTML holds only the empty root: Solid creates the elements.
// Solid publishes these ES modules unminified (solid.js 54 KB, web.js 31 KB, html.js 22 KB): loaded as published.
(function () {
  var api;
  BENCH.define({
    id: 'solid', label: 'Solid 1.9 + solid-js/html',
    importmap: { 'solid-js': '/lib/solid/solid.js', 'solid-js/web': '/lib/solid/web.js', 'solid-js/html': '/lib/solid/html.js', 'solid-js/store': '/lib/solid/store.js' },
    modules: ['/lib/solid/solid.js', '/lib/solid/web.js', '/lib/solid/html.js', '/lib/solid/store.js', '/scenarios/solid/app.mjs'],
    app: '/scenarios/solid/app.mjs',
    html: {
      eval: function () { return '<div id="root"></div>'; },
      startup: function () { return '<div id="root"></div>'; },
      bind: function () { return '<div id="root"></div>'; },
      list: function () { return '<div id="root"></div>'; }, mem: function () { return '<div id="root"></div>'; }
    },
    before: function () { BENCH.fw = new Promise(function (r) { BENCH.fwReady = r; }); },
    start: function (sc, P) { return BENCH.fw.then(function (a) { api = a; return a.start(sc, P); }); },
    info: function () { return { version: '1.9.20' }; },
    bind: { run: function (W) { api.bind(W); } },
    list: {
      set: function (d) { api.set(d); }, update: function () { api.update(); }, swap: function () { api.swap(); },
      remove: function (i) { api.remove(i); }, append: function (d) { api.append(d); }, clear: function () { api.set([]); }
    }
  });
})();
