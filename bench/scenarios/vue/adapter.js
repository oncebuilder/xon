// Vue 3 without a build step: the global production build WITH the template compiler (vue.global.prod.js),
// an in-DOM template mounted with createApp({ setup }).mount('#root') (vuejs.org/guide/quick-start "Using Vue
// from CDN"), @click, {{ }}, v-for with :key, reactive() state. Flush: Vue.nextTick().
// Vue renders the template itself: the in-DOM markup is compiled, then replaced by Vue's own render.
(function () {
  var store;
  var BTN = '<button class="b" @click="hit">b</button>';
  var LIST = function () {
    return '<div id="root"><table><tbody id="tbody"><tr v-for="r in s.rows" :key="r.id" :data-id="r.id"><td class="id">{{ r.id }}</td><td><a class="lbl" @click="hit">{{ r.label }}</a></td><td><input class="note"></td>' +
      '<td><a class="rm" @click="hit">x</a></td></tr></tbody></table></div>';
  };
  var tick = function () { return Vue.nextTick(); };
  BENCH.define({
    id: 'vue', label: 'Vue 3', scripts: ['/lib/vue.global.prod.js'],
    html: {
      eval: function () { return '<div id="root"></div>'; },
      startup: function (n) { return '<div id="root">' + BTN.repeat(n) + '</div>'; },
      bind: function (k) { return '<div id="root">' + '<span class="t">{{ s.n }}</span>'.repeat(k) + '</div>'; },
      list: LIST, mem: LIST
    },
    start: function () {
      store = Vue.reactive({ n: 0, rows: [] });
      Vue.createApp({ setup: function () { return { s: store, hit: function () { hit(); } }; } }).mount('#root');
    },
    flush: tick,
    info: function () { return { version: Vue.version }; },
    bind: { write: function (i) { store.n = i; } },
    list: {
      set: function (d) { store.rows = d; return tick(); },
      update: function () { var r = store.rows; for (var i = 0; i < r.length; i += 10) r[i].label += ' !!!'; return tick(); },
      swap: function () { var r = store.rows, a = r[1]; r[1] = r[998]; r[998] = a; return tick(); },
      remove: function (i) { store.rows.splice(i, 1); return tick(); },
      append: function (d) { store.rows.push.apply(store.rows, d); return tick(); },
      clear: function () { store.rows = []; return tick(); }
    }
  });
})();
