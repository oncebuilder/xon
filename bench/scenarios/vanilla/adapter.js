// Floor: no library, plain DOM code (one delegated click listener, textContent, innerHTML).
// It shows what the browser itself costs in each scenario - it is not a competitor.
(function () {
  var ROW = function (r) { return '<tr data-id="' + r.id + '"><td class="id">' + r.id + '</td><td><a class="lbl">' + r.label + '</a></td><td><input class="note"></td><td><a class="rm">x</a></td></tr>'; };
  var rows = [], tbody;
  BENCH.define({
    id: 'vanilla', label: 'no library (plain DOM)', scripts: ['/client/noop.js'],
    html: {
      startup: function (n) { return '<button class="b">b</button>'.repeat(n); },
      bind: function (k) { return '<span class="t">0</span>'.repeat(k); },
      list: function () { return '<table><tbody id="tbody"></tbody></table>'; },
      mem: function () { return '<table><tbody id="tbody"></tbody></table>'; },
      insert: function () { return '<div id="slot"></div>'; }
    },
    start: function () {
      document.getElementById('app').addEventListener('click', function (e) { if (e.target.closest('button.b, a.lbl, a.rm')) hit(); });
      tbody = document.getElementById('tbody');
    },
    // the coalesced floor: 10,000 assignments, then one write per binding
    bind: { run: function (W) { var v = 0; for (var i = 1; i <= W; i++) v = i; var els = document.querySelectorAll('.t'); for (var k = 0; k < els.length; k++) els[k].textContent = v; } },
    list: {
      set: function (d) { rows = d; tbody.innerHTML = d.map(ROW).join(''); },
      update: function () { for (var i = 0; i < rows.length; i += 10) { rows[i].label += ' !!!'; tbody.children[i].querySelector('a.lbl').firstChild.data = rows[i].label; } },
      swap: function () { var a = rows[1]; rows[1] = rows[998]; rows[998] = a; var ea = tbody.children[1], eb = tbody.children[998], an = ea.nextSibling; tbody.insertBefore(ea, eb); tbody.insertBefore(eb, an); },
      remove: function (i) { rows.splice(i, 1); tbody.children[i].remove(); },
      append: function (d) { rows = rows.concat(d); tbody.insertAdjacentHTML('beforeend', d.map(ROW).join('')); },
      clear: function () { rows = []; tbody.textContent = ''; }
    },
    insert: { markup: function (n) { return '<button class="b">b</button>'.repeat(n); }, activate: function () { } }
  });
})();
