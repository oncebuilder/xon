#!/usr/bin/env node
// Writes the files for AI assistants from the docs and the vocabulary, so they never drift from them:
//
//   AGENTS.md        the hand-written rules and patterns stay; the sections between
//                    <!-- llms-build: NAME --> and <!-- /llms-build --> are written here
//                    (words, symbols, config, api) from docs/vocabulary/*.json
//   llms.txt         the llmstxt.org index: title, summary, one link per page of the docs
//   llms-full.txt    AGENTS.md, README.md and every docs/*.md, one after the other
//
//   node tools/llms-build.js               write the three files at the root of the repository
//   node tools/llms-build.js --out DIR     write them into DIR instead (build.sh --check compares them)
//   node tools/llms-build.js --check       exit 1 when a file is not what this script writes
//
// Pure node, no dependencies. The same docs give the same bytes.
'use strict';
const fs = require('fs');
const path = require('path');
const vocab = require('./vocab-build.js');

const ROOT = path.join(__dirname, '..');
const REPO = 'https://github.com/oncebuilder/xon';
const BLOB = REPO + '/blob/main/';
const RAW = 'https://raw.githubusercontent.com/oncebuilder/xon/main/';
const SITE = 'https://xonjs.com';
// the order an assistant should read the docs in; the other pages of docs/ follow by name
const FIRST = ['index', 'guide', 'site-in-ten-minutes', 'wireframes', 'words', 'symbols', 'security', 'errors', 'debugging', 'parts', 'components', 'ui'];
// a page whose first sentence does not say what it is about gets its line here
const SUMMARY = {
	'docs/index.md': 'the map of the documentation: what to read first, and the tools.',
	'docs/site-in-ten-minutes.md': 'build a whole site from plain layer files and one wireframes.json: every file typed out, no tool needed.',
	'docs/wireframes.md': 'reference of wireframes.json: every key, the three levels, what is public, the limits.',
	'docs/security.md': 'the security model in plain words, then the exact rules: what markup may call, when it may write, which answers are HTML, CSP and the Trusted Types policy.',
	'docs/resume.md': 'a server-rendered page is wired from a note the server writes (data-xon-resume) instead of a scan of the whole page.'
};

const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/\r\n/g, '\n');
// (a < is escaped: GitHub would read <dialog> in a table as a tag)
const cell = s => String(s == null ? '' : s).replace(/\|/g, '\\|').replace(/</g, '\\<').replace(/\s*\n\s*/g, ' ').trim();
const code = s => '`' + String(s).replace(/\\</g, '<').replace(/`/g, '\'') + '`';

function docFiles() {
	const all = fs.readdirSync(path.join(ROOT, 'docs')).filter(f => /\.md$/.test(f)).map(f => f.replace(/\.md$/, ''));
	const first = FIRST.filter(f => all.indexOf(f) > -1);
	return first.concat(all.filter(f => first.indexOf(f) < 0).sort()).map(f => 'docs/' + f + '.md');
}
/** title (first # line) and summary (first paragraph, first sentence) of a Markdown page */
function about(file) {
	const md = read(file), title = (/^# (.+)$/m.exec(md) || [0, path.basename(file, '.md')])[1].trim();
	const para = md.split('\n\n').map(p => p.trim()).find(p => p && !/^[#|<`>!\-*\d[]/.test(p)) || '';
	const sentence = (/^[\s\S]*?[.:](?=\s|$)/.exec(para.replace(/\s+/g, ' ')) || [para])[0].replace(/\*\*/g, '').replace(/:$/, '.');
	return { title, summary: SUMMARY[file] || sentence };
}

// ---- the generated sections of AGENTS.md
function sections(v) {
	const core = (v.attributes || []).filter(a => a.part === 'core');
	const byPart = {};
	(v.attributes || []).filter(a => a.part !== 'core').forEach(a => (byPart[a.part] = byPart[a.part] || []).push(a.name));
	const out = {};
	out.words = [
		'Plain words of the core (XON ' + v.version + ', from `docs/vocabulary/core.json`). Value shapes: an **id** is written without `#`; a **store path** is `name.value`; a **function** is only its name.',
		'',
		'| Word | Value | What it does | Symbol form |',
		'| --- | --- | --- | --- |'
	].concat(core.map(a => '| ' + code(a.name) + ' | ' + cell(a.value) + ' | ' + cell(a.does) + ' | ' + (a.symbol ? code(cell(a.symbol)) : '') + ' |'))
		.concat(['', 'Words of the parts (each part downloads by itself the first time a page uses one of its words; details in the page of the part):', ''])
		.concat(Object.keys(byPart).sort().map(p => '- **' + p + '**: ' + byPart[p].map(code).join(', '))).join('\n');
	out.symbols = [
		'Every symbol form of `data-xon` (from the vocabulary). Several tokens in one attribute are separated by spaces.',
		'',
		'| Form | What it does | Plain word | Example |',
		'| --- | --- | --- | --- |'
	].concat((v.symbols || []).map(s => '| ' + code(cell(s.form)) + ' | ' + cell(s.does) + ' | ' + (s.word ? code(cell(s.word)) : '') + ' | ' + (s.example ? code(cell(s.example)) : '') + ' |')).join('\n');
	out.config = [
		'Settings: `xon.config({ … })` in your script, or `window.xonConfig = { … }` before the xon script. A setting of the wrong type is reported (`XON224`) and ignored.',
		'',
		'| Setting | Type | What it does |',
		'| --- | --- | --- |'
	].concat((v.config || []).map(c => '| ' + code(c.name) + ' | ' + code(c.type) + ' | ' + cell(c.does) + (c.security ? ' ' + cell(c.security) : '') + ' |')).join('\n');
	out.api = [
		'The script API (from the vocabulary; types in `xon.d.ts`).',
		''
	].concat((v.api || []).map(a => '- ' + code(a.name + '(' + (a.args || '') + ')') + ' - ' + cell(a.does) + (a.part !== 'core' ? ' *(part ' + a.part + ')*' : ''))).join('\n');
	return out;
}

/** AGENTS.md with its generated sections written again (the rest is kept as it is) */
function agents(text, v) {
	const gen = sections(v), seen = {};
	const result = text.replace(/(<!-- llms-build: ([a-z]+) -->\n)[\s\S]*?(<!-- \/llms-build -->)/g, (m, open, name, close) => {
		if (!gen[name]) throw new Error('AGENTS.md: unknown generated section "' + name + '" (known: ' + Object.keys(gen).join(', ') + ')');
		seen[name] = 1;
		return open + gen[name] + '\n' + close;
	});
	const missing = Object.keys(gen).filter(n => !seen[n]);
	if (missing.length) throw new Error('AGENTS.md: the generated section(s) ' + missing.join(', ') + ' are missing - add <!-- llms-build: NAME --> … <!-- /llms-build -->');
	return result;
}

function llmsTxt(v, files) {
	const pages = files.map(f => ({ f, a: about(f) }));
	const line = p => '- [' + p.a.title + '](' + BLOB + p.f + '): ' + p.a.summary;
	const learn = pages.filter(p => /\/(index|guide|words|symbols|security|errors|debugging)\.md$/.test(p.f));
	const rest = pages.filter(p => learn.indexOf(p) < 0);
	return [
		'# XON',
		'',
		'> HTML that does things: plain-word data-* attributes on ordinary, valid HTML make a page react - lists from data, forms and pieces of pages from the server, menus, dialogs - with no build step and one script tag. Server-first and secure by default (markup calls only what the script offered with xon.use, writes need a real person\'s gesture and xon.http.allowWrites), runs under CSP script-src \'self\' and Trusted Types. Version ' + v.version + '.',
		'',
		'Write XON with the rules of AGENTS.md, then check it with `node tools/lint.js --json` (every finding has a fix). The vocabulary is machine-readable: dist/xon.vocabulary.json, and the JSON Schema dist/xon.schema.json.',
		'',
		'## For AI assistants',
		'',
		'- [AGENTS.md](' + BLOB + 'AGENTS.md): how to write XON correctly - rules, plain words and symbols, security, common mistakes, copy-ready patterns',
		'- [llms-full.txt](' + RAW + 'llms-full.txt): AGENTS.md, the README and every page of the docs in one file',
		'- [xon.vocabulary.json](' + RAW + 'dist/xon.vocabulary.json): every attribute, symbol, setting and API, machine-readable',
		'- [xon.schema.json](' + RAW + 'dist/xon.schema.json): JSON Schema of the attributes, symbols and settings',
		'',
		'## Docs',
		'',
		'- [README](' + BLOB + 'README.md): what XON is, installation, quick start',
		...learn.map(line),
		'',
		'## Parts and components',
		'',
		...rest.map(line),
		'',
		'## Optional',
		'',
		'- [Website](' + SITE + '): xonjs.com',
		'- [Changelog](' + BLOB + 'CHANGELOG.md): what changed in each version',
		'- [Type definitions](' + BLOB + 'xon.d.ts): the script API for TypeScript and editors',
		''
	].join('\n');
}

function llmsFull(agentsText, v, files) {
	const parts = [{ f: 'AGENTS.md', text: agentsText }, { f: 'README.md', text: read('README.md') }].concat(files.map(f => ({ f, text: read(f) })));
	return '# XON ' + v.version + ' - the full documentation in one file\n\n' +
		'Written by tools/llms-build.js from AGENTS.md, README.md and docs/*.md (' + parts.length + ' files). Source: ' + REPO + '\n\n' +
		parts.map(p => '================================================================================\nFILE: ' + p.f + '\n================================================================================\n\n' + p.text.replace(/\s+$/, '') + '\n').join('\n');
}

/** { 'AGENTS.md': text, 'llms.txt': text, 'llms-full.txt': text } */
function build() {
	const { vocabulary, problems } = vocab.build();
	if (problems.length) throw new Error('the vocabulary has problems - run node tools/vocab-build.js --check');
	const files = docFiles(), a = agents(read('AGENTS.md'), vocabulary);
	return { 'AGENTS.md': a, 'llms.txt': llmsTxt(vocabulary, files), 'llms-full.txt': llmsFull(a, vocabulary, files) };
}

function main(args) {
	let out;
	try { out = build(); } catch (e) { process.stderr.write('llms-build: ' + e.message + '\n'); return 1; }
	if (args.indexOf('--check') > -1) {
		const stale = Object.keys(out).filter(f => !fs.existsSync(path.join(ROOT, f)) || read(f) !== out[f]);
		if (stale.length) { process.stderr.write('llms-build: ' + stale.join(', ') + ' not up to date - run node tools/llms-build.js\n'); return 1; }
		process.stdout.write('llms-build: AGENTS.md, llms.txt, llms-full.txt are up to date\n');
		return 0;
	}
	const i = args.indexOf('--out'), dir = i > -1 ? args[i + 1] : ROOT;
	if (!dir) { process.stderr.write('llms-build: --out needs a folder\n'); return 2; }
	for (const f of Object.keys(out)) fs.writeFileSync(path.join(dir, f), out[f]);
	process.stdout.write('llms-build: wrote ' + Object.keys(out).map(f => f + ' (' + Buffer.byteLength(out[f]) + ' bytes)').join(', ') + '\n');
	return 0;
}

module.exports = { build, sections, agents, about, docFiles, main };
if (require.main === module) process.exitCode = main(process.argv.slice(2));
