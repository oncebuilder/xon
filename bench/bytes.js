#!/usr/bin/env node
// Shipped bytes: what each library's list page (and, for XON / htmx, the navigation page) downloaded,
// from results/<lib>.json "download" (recorded by run.js from what the server really sent), plus
// gzip -9 and brotli -11 of the same files, plus the size of the readable (unminified) build where the
// package ships one next to the minified file.
//   node bench/bytes.js [--pkgs <folder with the extracted npm tarballs, x/<name>-<version>/package/...>] [--xondir <XON folder>]
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const PKGS = arg('pkgs');
const ROOT = __dirname, XON = arg('xondir') ? path.resolve(arg('xondir')) : path.join(ROOT, '..');   // --xondir: a snapshot of the XON folder (xon.js, dist/, parts/)
const RES = path.join(ROOT, 'results');
// readable build that corresponds to a loaded file (only where the package ships both)
const READABLE = {
  'xon/xon.min.js': path.join(XON, 'xon.js'),
  'xon/parts/xon.router.min.js': path.join(XON, 'parts', 'xon.router.js'),
  'lib/alpine.min.js': PKGS && path.join(PKGS, 'alpinejs-3.17.5/package/dist/cdn.js'),
  'lib/htmx.min.js': PKGS && path.join(PKGS, 'htmx.org-2.0.11/package/dist/htmx.js'),
  'lib/vue.global.prod.js': PKGS && path.join(PKGS, 'vue-3.5.46/package/dist/vue.global.js'),
  'lib/react.production.min.js': null, 'lib/react-dom.production.min.js': null
};
const local = f => f.startsWith('xon/') ? path.join(XON, 'dist', f.slice(4)) : path.join(ROOT, f);
const out = {};
for (const f of fs.readdirSync(RES).filter(f => /\.json$/.test(f) && !/^(env|bytes)\.json$/.test(f))) {
  const r = JSON.parse(fs.readFileSync(path.join(RES, f), 'utf8'));
  for (const [key, d] of [['list', r.download], ['nav', r.downloadNav]]) {
    if (!d) continue;
    const files = d.files.map(x => {
      const buf = fs.readFileSync(local(x.file));
      const rd = READABLE[x.file];
      return { file: x.file, bytes: buf.length, gzip9: zlib.gzipSync(buf, { level: 9 }).length, brotli11: zlib.brotliCompressSync(buf, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 } }).length, gzipSentByServer: x.gzip, readableBuildBytes: rd && fs.existsSync(rd) ? fs.statSync(rd).size : null };
    });
    const sum = k => files.reduce((a, x) => a + (x[k] || 0), 0);
    out[r.lib + ':' + key] = { lib: r.lib, page: key, requests: files.length, bytes: sum('bytes'), gzip9: sum('gzip9'), brotli11: sum('brotli11'), readableBuildBytes: files.every(x => x.readableBuildBytes) ? sum('readableBuildBytes') : null, files };
  }
}
fs.writeFileSync(path.join(RES, 'bytes.json'), JSON.stringify(out, null, 1));
for (const v of Object.values(out)) console.log(v.lib.padEnd(11), v.page.padEnd(5), String(v.bytes).padStart(8), String(v.gzip9).padStart(7), String(v.brotli11).padStart(7), v.readableBuildBytes || '-');
