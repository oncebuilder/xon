#!/usr/bin/env node
// Shipped bytes of the Next.js pages, from results/nextjs.json "download" / "downloadNav" (what the bench server
// really sent), plus gzip -9 / brotli -11 of the same files, plus the HTML documents themselves (the exported
// HTML carries the server-rendered markup AND the RSC payload as inline <script>s). Merges the entries
// "nextjs:list" and "nextjs:nav" into results/bytes.json (other entries untouched) and prints a summary.
//   node bench/scenarios/nextjs/bytes-next.js
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const ROOT = path.join(__dirname, '..', '..'), RES = path.join(ROOT, 'results'), OUT = path.join(__dirname, 'out');
const sz = buf => ({ bytes: buf.length, gzip9: zlib.gzipSync(buf, { level: 9 }).length, brotli11: zlib.brotliCompressSync(buf, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 } }).length });
const r = JSON.parse(fs.readFileSync(path.join(RES, 'nextjs.json'), 'utf8'));
const bytesFile = path.join(RES, 'bytes.json');
const all = JSON.parse(fs.readFileSync(bytesFile, 'utf8'));
const docs = { list: 'nx/list.html', nav: 'nx/nav.html', eval: 'nx/eval.html', 'startup-1000': 'nx/startup/1000.html', 'startup-10000': 'nx/startup/10000.html', 'nav p1 RSC payload': 'nx/nav/p1.txt' };
for (const [key, d] of [['list', r.download], ['nav', r.downloadNav]]) {
  if (!d) continue;
  const js = d.files.filter(x => /\.js$/.test(x.file));
  const other = d.files.filter(x => !/\.js$/.test(x.file));
  const files = js.map(x => Object.assign({ file: x.file, gzipSentByServer: x.gzip, readableBuildBytes: null }, sz(fs.readFileSync(path.join(ROOT, x.file)))));
  const sum = k => files.reduce((a, x) => a + x[k], 0);
  all['nextjs:' + key] = { lib: 'nextjs', page: key, requests: files.length, bytes: sum('bytes'), gzip9: sum('gzip9'), brotli11: sum('brotli11'), readableBuildBytes: null, files,
    otherRequests: other.map(x => Object.assign({ file: x.file }, sz(fs.readFileSync(path.join(ROOT, x.file))))) };
  console.log('nextjs ' + key.padEnd(5) + ' JS: ' + files.length + ' requests, ' + sum('bytes') + ' raw, ' + sum('gzip9') + ' gzip, ' + sum('brotli11') + ' brotli' + (other.length ? '; other: ' + other.map(x => x.file).join(', ') : ''));
}
const html = {};
for (const [k, f] of Object.entries(docs)) { const p = path.join(OUT, f); if (fs.existsSync(p)) { html[k] = Object.assign({ file: f }, sz(fs.readFileSync(p))); console.log('document ' + k.padEnd(20) + JSON.stringify(html[k])); } }
all['nextjs:documents'] = { lib: 'nextjs', page: 'documents', note: 'exported HTML documents (not JS): server-rendered markup + inline RSC payload', docs: html };
fs.writeFileSync(bytesFile, JSON.stringify(all, null, 1));
