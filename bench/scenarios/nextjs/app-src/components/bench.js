'use client';
// Mirrors bench/scenarios/react/adapter.js: the same components, markup, data and operations.
// Every state change from the harness is wrapped in flushSync (as in the React adapter), so React renders
// and commits before the call returns. <Ready> is rendered LAST inside the same component, so its layout
// effect runs in the commit that hydrated (or created) everything above it: that is "hydrated / interactive".
import { useState, useLayoutEffect, memo } from 'react';
import { flushSync } from 'react-dom';
import * as React from 'react';

const sync = fn => flushSync(fn);
const onHit = () => { window.hit(); };
const set = {};
export function Ready({ api }) {
  useLayoutEffect(() => { if (window.__nxReady) window.__nxReady(Object.assign({ version: React.version }, api || {})); }, []);
  return null;
}
export function Buttons({ n }) {
  const out = [];
  for (let i = 0; i < n; i++) out.push(<button key={i} className="b" onClick={onHit}>b</button>);
  return <>{out}<Ready /></>;
}
export function Binds({ n }) {
  const [v, setV] = useState(0); set.n = setV;
  const out = [];
  for (let i = 0; i < n; i++) out.push(<span key={i} className="t">{v}</span>);
  return <>{out}<Ready api={{ bind: W => sync(() => { for (let i = 1; i <= W; i++) set.n(i); }) }} /></>;
}
const Row = memo(function RowView({ r }) {
  return (<tr data-id={r.id}><td className="id">{r.id}</td><td><a className="lbl" onClick={onHit}>{r.label}</a></td>
    <td><input className="note" /></td><td><a className="rm" onClick={onHit}>x</a></td></tr>);
});
export function List() {
  const [rows, setRows] = useState([]); set.rows = setRows;
  return (<><table><tbody id="tbody">{rows.map(r => <Row key={r.id} r={r} />)}</tbody></table>
    <Ready api={{ rows: fn => sync(() => { set.rows(fn); }) }} /></>);
}
// navigation fragment: a section with 20 buttons (the same fragment every library gets)
export function Fragment({ name }) {
  const out = [];
  for (let i = 0; i < 20; i++) out.push(<button key={i} className="b" onClick={onHit}>b</button>);
  return <section className="page" data-page={name}><h1>Page {name}</h1>{out}</section>;
}
