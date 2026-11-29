// Alpine.js - x-data component registered with Alpine.data() in alpine:init, @click, x-text,
// <template x-for="r in rows" :key="r.id"> (alpinejs.dev: Start Here, x-for "Keys", Alpine.data).
// Flush: Alpine.nextTick(). Content inserted later inside an x-data root is picked up by Alpine's
// own MutationObserver.
(function () {
  var BTN = '<button class="b" @click="hit()">b</button>';
  var LIST = function () {
    return '<table x-data="bench"><tbody id="tbody"><template x-for="r in rows" :key="r.id"><tr :data-id="r.id"><td class="id" x-text="r.id"></td><td><a class="lbl" @click="hit()" x-text="r.label"></a></td>' +
      '<td><input class="note"></td><td><a class="rm" @click="hit()">x</a></td></tr></template></tbody></table>';
  };
  var S = function () { return BENCH.alp; };
  BENCH.define({
    id: 'alpine', label: 'Alpine.js', scripts: ['/lib/alpine.min.js'],
    html: {
      eval: function () { return '<div x-data="bench"></div>'; },
      startup: function (n) { return '<div x-data="bench">' + BTN.repeat(n) + '</div>'; },
      bind: function (k) { return '<div x-data="bench">' + '<span class="t" x-text="n"></span>'.repeat(k) + '</div>'; },
      list: LIST, mem: LIST,
      insert: function () { return '<div x-data="bench"><div id="slot"></div></div>'; }
    },
    before: function () {
      document.addEventListener('alpine:init', function () {
        Alpine.data('bench', function () { return { n: 0, rows: [], init: function () { BENCH.alp = this; }, hit: function () { hit(); } }; });
      });
    },
    flush: function () { return Alpine.nextTick(); },
    info: function () { return { version: Alpine.version }; },
    bind: { write: function (i) { S().n = i; } },
    list: {
      set: function (d) { S().rows = d; return Alpine.nextTick(); },
      update: function () { var r = S().rows; for (var i = 0; i < r.length; i += 10) r[i].label += ' !!!'; return Alpine.nextTick(); },
      swap: function () { var r = S().rows, a = r[1]; r[1] = r[998]; r[998] = a; return Alpine.nextTick(); },
      remove: function (i) { S().rows.splice(i, 1); return Alpine.nextTick(); },
      append: function (d) { S().rows.push.apply(S().rows, d); return Alpine.nextTick(); },
      clear: function () { S().rows = []; return Alpine.nextTick(); }
    },
    insert: { markup: function (n) { return BTN.repeat(n); }, activate: async function () { await BENCH.micro(); await BENCH.micro(); await Alpine.nextTick(); } }
  });
})();
