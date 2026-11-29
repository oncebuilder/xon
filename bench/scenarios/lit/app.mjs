import { LitElement, html } from 'lit';
import { repeat } from 'lit/directives/repeat.js';
const onHit = () => hit();
class BenchApp extends LitElement {
  static properties = { mode: {}, n: { type: Number }, v: { type: Number }, rows: { attribute: false } };
  constructor() { super(); this.v = 0; this.rows = []; this.n = 0; this.mode = ''; }
  render() {
    if (this.mode === 'startup') { const out = []; for (let i = 0; i < this.n; i++) out.push(html`<button class="b" @click=${onHit}>b</button>`); return out; }
    if (this.mode === 'bind') { const out = []; for (let i = 0; i < this.n; i++) out.push(html`<span class="t">${this.v}</span>`); return out; }
    if (this.mode === 'list') return html`<table><tbody id="tbody">${repeat(this.rows, r => r.id, r => html`<tr data-id=${r.id}><td class="id">${r.id}</td><td><a class="lbl" @click=${onHit}>${r.label}</a></td><td><input class="note"></td><td><a class="rm" @click=${onHit}>x</a></td></tr>`)}</tbody></table>`;
    return html``;
  }
}
customElements.define('bench-app', BenchApp);
BENCH.fwReady();
