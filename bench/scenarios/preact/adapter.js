// Preact 11 without a build step: ES modules + htm tagged templates (preactjs.com/guide/v10/getting-started
// "No build tools route"), hooks (useState), immutable updates, key={id}, onClick. The app is in app.mjs.
// Preact renders state changes in a microtask; each call here waits for the commit (a layout effect in the
// component resolves it). The page HTML holds only the empty root: Preact creates the elements.
(function () {
  var api;
  BENCH.define({
    id: 'preact', label: 'Preact 11 + htm',
    importmap: { preact: '/lib/preact/preact.mjs', 'preact/hooks': '/lib/preact/hooks.mjs', htm: '/lib/preact/htm.mjs' },
    modules: ['/lib/preact/preact.mjs', '/lib/preact/hooks.mjs', '/lib/preact/htm.mjs', '/scenarios/preact/app.mjs'],
    app: '/scenarios/preact/app.mjs',
    html: {
      eval: function () { return '<div id="root"></div>'; },
      startup: function () { return '<div id="root"></div>'; },
      bind: function () { return '<div id="root"></div>'; },
      list: function () { return '<div id="root"></div>'; }, mem: function () { return '<div id="root"></div>'; }
    },
    before: function () { BENCH.fw = new Promise(function (r) { BENCH.fwReady = r; }); },
    start: function (sc, P) { return BENCH.fw.then(function (a) { api = a; return a.start(sc, P); }); },
    info: function () { return { version: '11.2.0' }; },
    bind: { run: function (W) { return api.bind(W); } },
    list: {
      set: function (d) { return api.rows(function () { return d; }); },
      update: function () { return api.rows(function (r) { r = r.slice(); for (var i = 0; i < r.length; i += 10) r[i] = { id: r[i].id, label: r[i].label + ' !!!' }; return r; }); },
      swap: function () { return api.rows(function (r) { r = r.slice(); var a = r[1]; r[1] = r[998]; r[998] = a; return r; }); },
      remove: function (i) { return api.rows(function (r) { r = r.slice(); r.splice(i, 1); return r; }); },
      append: function (d) { return api.rows(function (r) { return r.concat(d); }); },
      clear: function () { return api.rows(function () { return []; }); }
    }
  });
})();
