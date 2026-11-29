// React 18.3.1 (the last release with UMD files; React 19 ships no browser build that runs without a bundler).
// No JSX without a build step: React.createElement (react.dev "Add React to an existing project" without JSX).
// One root (ReactDOM.createRoot), useState, immutable updates, key={id}, onClick.
// Every state change is wrapped in ReactDOM.flushSync so React renders and commits before the call returns
// (otherwise React renders in a later scheduler task that the timer would miss). Many writes inside one
// flushSync are batched into one render, like the other libraries' schedulers.
// The page HTML holds only the empty root: React creates the elements (client rendering).
(function () {
  var e, set = {}, sync = function (fn) { ReactDOM.flushSync(fn); };
  var onHit = function () { hit(); };
  function Buttons(p) { var out = []; for (var i = 0; i < p.n; i++) out.push(e('button', { key: i, className: 'b', onClick: onHit }, 'b')); return out; }
  function Binds(p) { var st = React.useState(0); set.n = st[1]; var out = []; for (var i = 0; i < p.n; i++) out.push(e('span', { key: i, className: 't' }, st[0])); return out; }
  var Row;
  function RowView(p) {
    var r = p.r;
    return e('tr', { 'data-id': r.id }, e('td', { className: 'id' }, r.id), e('td', null, e('a', { className: 'lbl', onClick: onHit }, r.label)),
      e('td', null, e('input', { className: 'note' })), e('td', null, e('a', { className: 'rm', onClick: onHit }, 'x')));
  }
  function List() {
    var st = React.useState([]); set.rows = st[1];
    return e('table', null, e('tbody', { id: 'tbody' }, st[0].map(function (r) { return e(Row, { key: r.id, r: r }); })));
  }
  BENCH.define({
    id: 'react', label: 'React 18', scripts: ['/lib/react.production.min.js', '/lib/react-dom.production.min.js'],
    html: {
      eval: function () { return '<div id="root"></div>'; },
      startup: function () { return '<div id="root"></div>'; },
      bind: function () { return '<div id="root"></div>'; },
      list: function () { return '<div id="root"></div>'; }, mem: function () { return '<div id="root"></div>'; }
    },
    start: function (sc, P) {
      e = React.createElement; Row = React.memo(RowView);
      var root = ReactDOM.createRoot(document.getElementById('root'));
      var el = sc === 'startup' ? e(Buttons, { n: +P.n }) : sc === 'bind' ? e(Binds, { n: +P.n }) : sc === 'list' || sc === 'mem' ? e(List) : null;
      sync(function () { root.render(el); });
    },
    info: function () { return { version: React.version }; },
    bind: { run: function (W) { sync(function () { for (var i = 1; i <= W; i++) set.n(i); }); } },
    list: {
      set: function (d) { sync(function () { set.rows(d); }); },
      update: function () { sync(function () { set.rows(function (r) { r = r.slice(); for (var i = 0; i < r.length; i += 10) r[i] = { id: r[i].id, label: r[i].label + ' !!!' }; return r; }); }); },
      swap: function () { sync(function () { set.rows(function (r) { r = r.slice(); var a = r[1]; r[1] = r[998]; r[998] = a; return r; }); }); },
      remove: function (i) { sync(function () { set.rows(function (r) { r = r.slice(); r.splice(i, 1); return r; }); }); },
      append: function (d) { sync(function () { set.rows(function (r) { return r.concat(d); }); }); },
      clear: function () { sync(function () { set.rows([]); }); }
    }
  });
})();
