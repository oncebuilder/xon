#!/usr/bin/env node
// Builds docs/errors.md: every message number of XON with its sentence, read from the source.
//
//   node tools/errors-doc.js --write     write docs/errors.md
//   node tools/errors-doc.js --dry-run   print what would be written (nothing is written)
//   node tools/errors-doc.js --check     exit 1 when docs/errors.md is not what this script writes
//   node tools/errors-doc.js             print this help (nothing is written)
//
// Sources: fmt(<number>, '<sentence>') in xon.js AND in every parts/*.js that uses the core's formatter
// (the minified builds keep only the numbers), 'XON<number>: <sentence>' in parts/*.js and in the
// official components (components/*.js), and the check codes of parts/xon.lint.js.
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'docs', 'errors.md');

const KIND_OF = before => {
	const r = /report\('(\w+)'[^;]*$/.exec(before);
	if (r) return r[1];
	if (/debug\.warn\([^;]*$/.test(before)) return 'warning';
	if (/debug\.log\([^;]*$/.test(before)) return 'note';
	if (/ParseError\([^;]*$/.test(before)) return 'parse';
	if (/failed\([^;]*$/.test(before)) return 'request';
	return 'thrown';
};
const cell = s => s.replace(/\\'/g, '\'').replace(/\|/g, '\\|').replace(/\{(\d)\}/g, '‹$1›').replace(/\s+/g, ' ').trim();

/** the core table: [{ code, kind, texts }] sorted by code */
function coreCodes(src) {
	const map = new Map();
	src.replace(/\bfmt\((\d+), '((?:[^'\\]|\\.)*)'/g, (m, n, text, at) => {
		const line = src.lastIndexOf('\n', at), before = src.slice(Math.max(0, line - 200), at);
		const e = map.get(+n) || { code: +n, kinds: new Set(), texts: [] };
		e.kinds.add(KIND_OF(before));
		if (e.texts.indexOf(text) < 0) e.texts.push(text);
		map.set(+n, e);
		return m;
	});
	return [...map.values()].sort((a, b) => a.code - b.code);
}
/** read a message expression at src[i] (a quote): 'a' + x + 'b' -> 'a…b' (stops at , ) ; at depth 0) */
function messageAt(src, i) {
	let out = '', depth = 0, expr = false;
	while (i < src.length) {
		const ch = src[i];
		if ((ch === "'" || ch === '"') && depth === 0) {
			let j = i + 1, text = '';
			while (j < src.length && src[j] !== ch) { if (src[j] === '\\') { text += src[j + 1]; j += 2; } else text += src[j++]; }
			if (expr) { out += '…'; expr = false; }
			out += text; i = j + 1; continue;
		}
		if (depth === 0 && (ch === ',' || ch === ')' || ch === ';' || ch === '}')) break;
		if (ch === '(' || ch === '[' || ch === '{') depth++;
		else if (ch === ')' || ch === ']' || ch === '}') depth--;
		else if (ch === "'" || ch === '"') { const q = ch; i++; while (i < src.length && src[i] !== q) i += src[i] === '\\' ? 2 : 1; }
		else if (depth === 0 && ch === '+') { i++; continue; }
		else if (!/\s/.test(ch)) expr = true;
		i++;
	}
	if (expr) out += '…';
	return out.replace(/…+/g, '…').trim();
}
/** the numbers of a part: 'XON601: text', tell(x, 'XON722', 'text'), say('kind', 401, 'text') */
function partCodes(src) {
	const map = new Map();
	const add = (n, text) => {
		const e = map.get(+n) || { code: +n, texts: [] };
		text = text.replace(/^XON\d{3}:?\s*/, '').trim();
		if (text && e.texts.indexOf(text) < 0) e.texts.push(text);
		map.set(+n, e);
	};
	let m;
	const a = /(['"])XON(\d{3}):/g;
	while ((m = a.exec(src))) add(m[2], messageAt(src, m.index));
	const b = /(['"])XON(\d{3})\1\s*,\s*/g;
	while ((m = b.exec(src))) add(m[2], messageAt(src, m.index + m[0].length));
	const c = /\bsay\('\w+',\s*(\d{3}),\s*(?=['"])/g;
	while ((m = c.exec(src))) add(m[1], messageAt(src, m.index + m[0].length));
	return [...map.values()].filter(e => e.texts.length).sort((x, y) => x.code - y.code);
}

/** every code that appears anywhere in a file: fmt(n, ...) and 'XONnnn' literals */
function codesIn(src) {
	const out = new Set();
	src.replace(/\bfmt\((\d+),/g, (m, n) => { out.add(+n); return m; });
	src.replace(/(['"])XON(\d{3})\b/g, (m, q, n) => { out.add(+n); return m; });
	return out;
}
/** the files whose messages are listed: [{ file, label, src }] */
function sources() {
	const list = [];
	const dir = (folder, re) => fs.existsSync(path.join(ROOT, folder)) ? fs.readdirSync(path.join(ROOT, folder)).filter(f => re.test(f)).sort() : [];
	for (const f of dir('parts', /^xon\.[\w-]+\.js$/)) list.push({ file: 'parts/' + f, label: f.replace(/^xon\.|\.js$/g, ''), src: fs.readFileSync(path.join(ROOT, 'parts', f), 'utf8') });
	for (const f of dir('components', /^[a-z0-9-]+\.js$/)) list.push({ file: 'components/' + f, label: '<' + f.replace(/\.js$/, '') + '>', src: fs.readFileSync(path.join(ROOT, 'components', f), 'utf8'), component: true });
	return list;
}

function render() {
	const core = coreCodes(fs.readFileSync(path.join(ROOT, 'xon.js'), 'utf8'));
	const ranges = [];
	let md = '# Error messages\n\n' +
		'Every message of XON starts with a number, like `XON181`. This page lists them all: the core, every part and\n' +
		'the official components. It is written by `node tools/errors-doc.js --write` from the source, and the test\n' +
		'suite fails when a number is missing here.\n\n' +
		'## How to read a message\n\n' +
		'- The readable file `xon.js` (and the readable `parts/`) prints the number and the whole sentence: `XON181: unknown handler "greet" is not available to the page.`\n' +
		'- The small files `dist/xon.min.js` and `dist/parts/*.min.js` leave the sentences of the core formatter out to stay small. They print the number and the values only: `XON181: greet`.\n' +
		'  Find the number below and you have the sentence again. In the tables, ‹0›, ‹1› … are the places where those values go.\n' +
		'- Messages also reach your own function: `xon.onError(function (info) { … })`. See [debugging.md](debugging.md).\n\n' +
		'The kind says when it happened: **parse** (an attribute is not written correctly), **bind** (XON could not connect an element),\n' +
		'**run** (your function failed or does not exist), **request** (the server did not answer as expected), **security** (XON refused\n' +
		'something to keep the page safe), **warning** (shown in debug mode), **thrown** (a script call got wrong arguments; the error is thrown to your script).\n\n' +
		'## The core (xon.js)\n\n' +
		'| Code | Kind | Message |\n| --- | --- | --- |\n';
	for (const e of core) md += '| XON' + e.code + ' | ' + [...e.kinds].sort().join(', ') + ' | ' + e.texts.map(cell).join('<br>') + ' |\n';
	const all = sources();
	// parts that use the core's formatter: same number range as the core, the min build prints only the values
	const shared = all.filter(s => !s.component && /\bfmt\(\d+, '/.test(s.src));
	if (shared.length) {
		md += '\n## Parts that print like the core\n\nThese parts use the core\'s formatter: their numbers sit in the core\'s range, and the minified files print\nonly the number and the values (look the number up here).\n';
		for (const s of shared) {
			const list = coreCodes(s.src);
			md += '\n### ' + s.label + ' (' + s.file + ')\n\n| Code | Kind | Message |\n| --- | --- | --- |\n';
			for (const e of list) md += '| XON' + e.code + ' | ' + [...e.kinds].sort().join(', ') + ' | ' + e.texts.map(cell).join('<br>') + ' |\n';
		}
	}
	md += '\n## The parts\n\nEach of these optional parts has its own numbers and prints its whole sentence in every build. In the tables, … is a value that is filled in.\n';
	const own = (s) => {
		const list = partCodes(s.src).filter(e => !(new RegExp('\\bfmt\\(' + e.code + ',')).test(s.src));
		if (s.file === 'parts/xon.lint.js') {
			const codes = /var CODES = (\{[^}]*\})/.exec(s.src);
			if (codes) {
				const table = Function('"use strict"; return (' + codes[1] + ');')();
				Object.keys(table).forEach(rule => { if (!list.some(e => e.code === table[rule])) list.push({ code: table[rule], texts: ['a finding of the check xon/' + rule + ' (the sentence says what was found and how to fix it)'] }); });
				list.sort((a, b) => a.code - b.code);
			}
		}
		return list;
	};
	for (const s of all.filter(x => !x.component)) {
		const list = own(s);
		if (!list.length) continue;
		ranges.push(['the ' + s.label + ' part', list[0].code, list[list.length - 1].code]);
		md += '\n### ' + s.label + ' (' + s.file + ')\n\n| Code | Message |\n| --- | --- |\n';
		for (const e of list) md += '| XON' + e.code + ' | ' + e.texts.map(cell).join('<br>') + ' |\n';
	}
	const comps = all.filter(x => x.component).map(s => ({ s, list: own(s) })).filter(x => x.list.length);
	if (comps.length) {
		md += '\n## The official components (components/)\n\nThe accessible set of [ui.md](ui.md). Each prints its whole sentence.\n\n| Code | Component | Message |\n| --- | --- | --- |\n';
		const rows = [];
		for (const c of comps) for (const e of c.list) rows.push([e.code, c.s.label, e.texts]);
		rows.sort((a, b) => a[0] - b[0]);
		for (const r of rows) md += '| XON' + r[0] + ' | `' + r[1] + '` | ' + r[2].map(cell).join('<br>') + ' |\n';
		ranges.push(['the official components', rows[0][0], rows[rows.length - 1][0]]);
	}
	md += '\n## Ranges\n\n| Numbers | Where |\n| --- | --- |\n| ' + core[0].code + ' - ' + core[core.length - 1].code + ' | the core' + (shared.length ? ' (and the parts ' + shared.map(s => s.label).join(', ') + ')' : '') + ' |\n';
	for (const r of ranges.sort((a, b) => a[1] - b[1])) md += '| ' + r[1] + ' - ' + r[2] + ' | ' + r[0] + ' |\n';
	return md;
}

/** codes used in the source that docs/errors.md (the text given) does not list: [{ code, file }] */
function missing(text) {
	const out = [];
	const files = [{ file: 'xon.js', src: fs.readFileSync(path.join(ROOT, 'xon.js'), 'utf8') }].concat(sources());
	for (const f of files) for (const n of codesIn(f.src)) if (!new RegExp('\\| XON' + n + ' \\|').test(text)) out.push({ code: n, file: f.file });
	return out;
}

const USAGE = 'usage: node tools/errors-doc.js --write | --dry-run | --check\n' +
	'  --write     write docs/errors.md\n  --dry-run   print it (nothing is written)\n  --check     exit 1 when docs/errors.md is missing a code or is not what --write writes\n';

function main(args) {
	if (args.indexOf('--check') > -1) {
		const now = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
		const lost = missing(now);
		if (lost.length) process.stderr.write('errors-doc: docs/errors.md is missing ' + lost.map(l => 'XON' + l.code + ' (' + l.file + ')').join(', ') + '\n');
		if (now !== render()) { process.stderr.write('errors-doc: docs/errors.md is not up to date - run node tools/errors-doc.js --write\n'); return 1; }
		if (lost.length) return 1;
		process.stdout.write('errors-doc: docs/errors.md is up to date\n');
		return 0;
	}
	if (args.indexOf('--dry-run') > -1) { process.stdout.write(render()); return 0; }
	if (args.indexOf('--write') > -1) {
		const text = render(), lost = missing(text);
		fs.writeFileSync(OUT, text);
		process.stdout.write('errors-doc: wrote docs/errors.md\n');
		if (lost.length) { process.stderr.write('errors-doc: these codes could not be listed (no sentence found): ' + lost.map(l => 'XON' + l.code + ' (' + l.file + ')').join(', ') + '\n'); return 1; }
		return 0;
	}
	process.stdout.write(USAGE);
	return args.length ? 2 : 0;
}

module.exports = { render, coreCodes, partCodes, codesIn, missing, main };
if (require.main === module) process.exitCode = main(process.argv.slice(2));
