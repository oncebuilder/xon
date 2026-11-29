import { h, render } from 'preact';
import { useState, useLayoutEffect } from 'preact/hooks';
import htm from 'htm';
const html = htm.bind(h);
const set = {};
let done = null;
const committed = () => new Promise(r => { done = r; });
const Committed = () => { useLayoutEffect(() => { if (done) { const d = done; done = null; d(); } }); return null; };
const onHit = () => hit();
function Buttons({ n }) { const out = []; for (let i = 0; i < n; i++) out.push(html`<button key=${i} class="b" onClick=${onHit}>b</button>`); return out; }
function Binds({ n }) { const [v, setV] = useState(0); set.n = setV; const out = []; for (let i = 0; i < n; i++) out.push(html`<span key=${i} class="t">${v}</span>`); return html`${out}<${Committed} />`; }
function Row({ r }) {
  return html`<tr data-id=${r.id}><td class="id">${r.id}</td><td><a class="lbl" onClick=${onHit}>${r.label}</a></td><td><input class="note" /></td><td><a class="rm" onClick=${onHit}>x</a></td></tr>`;
}
function List() {
  const [rows, setRows] = useState([]); set.rows = setRows;
  return html`<table><tbody id="tbody">${rows.map(r => html`<${Row} key=${r.id} r=${r} />`)}</tbody></table><${Committed} />`;
}
BENCH.fwReady({
  start(sc, P) {
    const root = document.getElementById('root');
    if (sc === 'startup') render(html`<${Buttons} n=${+P.n} />`, root);
    else if (sc === 'bind') render(html`<${Binds} n=${+P.n} />`, root);
    else if (sc === 'list' || sc === 'mem') render(html`<${List} />`, root);
  },
  bind(W) { const p = committed(); for (let i = 1; i <= W; i++) set.n(i); return p; },
  rows(fn) { const p = committed(); set.rows(fn); return p; }
});
