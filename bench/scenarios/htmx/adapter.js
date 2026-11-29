// htmx - an interactive element is an element that asks the server: hx-get (htmx.org/docs "AJAX").
// "The handler ran" = htmx fired htmx:beforeRequest for the element (the request itself is cancelled there,
// so no network time is in the number). htmx has no client-side state: the bind scenario is n/a.
// List: HTML strings stand in for server answers and go through htmx.swap() (innerHTML / outerHTML /
// beforeend / delete) - the swap, settle and processing work htmx does for a server answer, without the network.
// Navigation: hx-boost="true" + hx-target (htmx.org/attributes/hx-boost). Inserted content: htmx.process().
(function () {
  var BTN = '<button class="b" hx-get="/hit" hx-swap="none">b</button>';
  var ROW = function (r) { return '<tr id="r' + r.id + '" data-id="' + r.id + '"><td class="id">' + r.id + '</td><td><a class="lbl" hx-get="/hit" hx-swap="none">' + r.label + '</a></td><td><input class="note"></td><td><a class="rm" hx-get="/hit" hx-swap="none">x</a></td></tr>'; };
  var rows = [], tbody;
  var sw = function (target, html, style) { htmx.swap(target, html, { swapStyle: style, swapDelay: 0, settleDelay: 0 }); };
  var NAV = function (n, P) {
    var dir = P.cache === '1' ? 'fragc' : 'frag', pre = P.preload === '1';
    return '<nav hx-boost="true" hx-target="#main"' + (pre ? ' hx-ext="preload"' : '') + '><a id="l1" href="/' + dir + '/htmx/p1"' + (pre ? ' preload="mouseover"' : '') + '>p1</a> <a id="l2" href="/' + dir + '/htmx/p2"' + (pre ? ' preload="mouseover"' : '') + '>p2</a></nav><main id="main"></main>';
  };
  BENCH.define({
    id: 'htmx', label: 'htmx',
    scripts: function (sc, P) { return P.preload === '1' ? ['/lib/htmx.min.js', '/lib/htmx-ext-preload.min.js'] : ['/lib/htmx.min.js']; },
    html: {
      startup: function (n) { return BTN.repeat(n); },
      list: function () { return '<table><tbody id="tbody"></tbody></table>'; },
      mem: function () { return '<table><tbody id="tbody"></tbody></table>'; },
      insert: function () { return '<div id="slot"></div>'; },
      nav: NAV, warm: NAV,
      fragment: function (name) { return '<section class="page" data-page="' + name + '"><h1>Page ' + name + '</h1>' + BTN.repeat(20) + '</section>'; }
    },
    before: function () {
      document.addEventListener('htmx:beforeRequest', function (e) { if (e.detail.pathInfo && e.detail.pathInfo.requestPath === '/hit') { hit(); e.preventDefault(); } });
    },
    start: function () { tbody = document.getElementById('tbody'); },
    info: function () { return { version: htmx.version }; },
    list: {
      set: function (d) { rows = d; sw(tbody, d.map(ROW).join(''), 'innerHTML'); },
      update: function () { for (var i = 0; i < rows.length; i += 10) { rows[i].label += ' !!!'; sw(document.getElementById('r' + rows[i].id), ROW(rows[i]), 'outerHTML'); } },
      // a server would answer with the two rows; each replaces its old row (outerHTML)
      swap: function () { var a = rows[1], b = rows[998]; rows[1] = b; rows[998] = a; var ea = document.getElementById('r' + a.id), eb = document.getElementById('r' + b.id); sw(ea, ROW(b).replace('id="r' + b.id + '"', 'id="tmp"'), 'outerHTML'); sw(eb, ROW(a), 'outerHTML'); document.getElementById('tmp').id = 'r' + b.id; },
      remove: function (i) { var r = rows.splice(i, 1)[0]; sw(document.getElementById('r' + r.id), '', 'delete'); },
      append: function (d) { rows = rows.concat(d); sw(tbody, d.map(ROW).join(''), 'beforeend'); },
      clear: function () { rows = []; sw(tbody, '', 'innerHTML'); }
    },
    insert: { markup: function (n) { return BTN.repeat(n); }, activate: function (slot) { htmx.process(slot); } },
    nav: {}
  });
})();
