import { createSignal, batch } from 'solid-js';
import { render, For } from 'solid-js/web';
import { createStore } from 'solid-js/store';
import html from 'solid-js/html';
const onHit = () => hit();
let setN, state, setState;
BENCH.fwReady({
  start(sc, P) {
    const root = document.getElementById('root'), n = +P.n;
    if (sc === 'startup') {
      const ids = Array.from({ length: n }, (_, i) => i);
      render(() => html`<${For} each=${ids}>${() => html`<button class="b" onClick=${onHit}>b</button>`}<//>`, root);
    } else if (sc === 'bind') {
      const [v, s] = createSignal(0); setN = s;
      const ids = Array.from({ length: n }, (_, i) => i);
      render(() => html`<${For} each=${ids}>${() => html`<span class="t">${v}</span>`}<//>`, root);
    } else if (sc === 'list' || sc === 'mem') {
      [state, setState] = createStore({ rows: [] });
      render(() => html`<table><tbody id="tbody"><${For} each=${() => state.rows}>${r => html`<tr data-id=${r.id}><td class="id">${r.id}</td><td><a class="lbl" onClick=${onHit}>${() => r.label}</a></td><td><input class="note" /></td><td><a class="rm" onClick=${onHit}>x</a></td></tr>`}<//></tbody></table>`, root);
    }
  },
  bind(W) { batch(() => { for (let i = 1; i <= W; i++) setN(i); }); },
  set(d) { setState('rows', d); },
  update() { batch(() => { for (let i = 0; i < state.rows.length; i += 10) setState('rows', i, 'label', l => l + ' !!!'); }); },
  swap() { setState('rows', r => { r = r.slice(); const a = r[1]; r[1] = r[998]; r[998] = a; return r; }); },
  remove(i) { setState('rows', r => { r = r.slice(); r.splice(i, 1); return r; }); },
  append(d) { setState('rows', r => r.concat(d)); }
});
