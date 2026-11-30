// Next.js 16 (App Router, React 19 bundled by Next), production `next build` with output: 'export' (static HTML +
// JS, default settings otherwise). Source: ./app-src (components/bench.js mirrors scenarios/react/adapter.js: the
// same components, markup, data and operations, as 'use client' components; every harness write is wrapped in
// flushSync as in the React adapter). Served from ./out by ./serve-next.js.
// Unlike the React adapter (client rendering into an empty root), the HTML of every page was rendered at build
// time and React HYDRATES it: "ready" = the commit that hydrated the page (a layout effect rendered last).
// Same app and pages as scenarios/nextjs; navigation uses /nx/navnp/* where both links have prefetch={false}.
(function () {
  var api, lib = 'nextjs-noprefetch';
  var empty = function () { return ''; };
  BENCH.define({
    id: lib, label: 'Next.js 16, prefetch={false}',
    // the pages come from the export (serve-next.js); these entries only tell the runner which scenarios exist
    html: { eval: empty, startup: empty, bind: empty, list: empty, mem: empty, nav: empty, warm: empty },
    before: function (sc, P) {
      if (P._sc) { P.sc = P._sc; P.lib = P._lib; }
      BENCH.nx = new Promise(function (r) { window.__nxReady = r; });
    },
    start: function () { return BENCH.nx.then(function (a) { api = a; }); },
    info: function () { return { version: window.next && window.next.version, react: api && api.version }; },
    bind: { run: function (W) { api.bind(W); } },
    list: {
      set: function (d) { api.rows(function () { return d; }); },
      update: function () { api.rows(function (r) { r = r.slice(); for (var i = 0; i < r.length; i += 10) r[i] = { id: r[i].id, label: r[i].label + ' !!!' }; return r; }); },
      swap: function () { api.rows(function (r) { r = r.slice(); var a = r[1]; r[1] = r[998]; r[998] = a; return r; }); },
      remove: function (i) { api.rows(function (r) { r = r.slice(); r.splice(i, 1); return r; }); },
      append: function (d) { api.rows(function (r) { return r.concat(d); }); },
      clear: function () { api.rows(function () { return []; }); }
    },
    nav: {}
  });
})();
