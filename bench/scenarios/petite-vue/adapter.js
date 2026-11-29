// petite-vue - v-scope root + createApp(store).mount() (github.com/vuejs/petite-vue README: "Root Scope",
// "Global State Management" with reactive()), @click, {{ }}, v-for with :key. Flush: nextTick().
// Content inserted later is not seen by an existing app: the documented way is to mount it (createApp().mount(el)).
(function () {
  var store;
  var BTN = '<button class="b" @click="hit">b</button>';
  var LIST = function () {
    return '<table id="root" v-scope><tbody id="tbody"><tr v-for="r in rows" :key="r.id" :data-id="r.id"><td class="id">{{ r.id }}</td><td><a class="lbl" @click="hit">{{ r.label }}</a></td><td><input class="note"></td>' +
      '<td><a class="rm" @click="hit">x</a></td></tr></tbody></table>';
  };
  BENCH.define({
    id: 'petite-vue', label: 'petite-vue', scripts: ['/lib/petite-vue.iife.js'],
    html: {
      eval: function () { return '<div id="root" v-scope></div>'; },
      startup: function (n) { return '<div id="root" v-scope>' + BTN.repeat(n) + '</div>'; },
      bind: function (k) { return '<div id="root" v-scope>' + '<span class="t">{{ n }}</span>'.repeat(k) + '</div>'; },
      list: LIST, mem: LIST,
      insert: function () { return '<div id="root" v-scope></div><div id="slot"></div>'; }
    },
    start: function () {
      store = PetiteVue.reactive({ n: 0, rows: [], hit: function () { hit(); } });
      PetiteVue.createApp(store).mount('#root');
    },
    flush: function () { return PetiteVue.nextTick(); },
    bind: { write: function (i) { store.n = i; } },
    list: {
      set: function (d) { store.rows = d; return PetiteVue.nextTick(); },
      update: function () { var r = store.rows; for (var i = 0; i < r.length; i += 10) r[i].label += ' !!!'; return PetiteVue.nextTick(); },
      swap: function () { var r = store.rows, a = r[1]; r[1] = r[998]; r[998] = a; return PetiteVue.nextTick(); },
      remove: function (i) { store.rows.splice(i, 1); return PetiteVue.nextTick(); },
      append: function (d) { store.rows.push.apply(store.rows, d); return PetiteVue.nextTick(); },
      clear: function () { store.rows = []; return PetiteVue.nextTick(); }
    },
    insert: { markup: function (n) { return BTN.repeat(n); }, activate: function (slot) { PetiteVue.createApp(store).mount(slot); return PetiteVue.nextTick(); } }
  });
})();
