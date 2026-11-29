#!/usr/bin/env node
// Checks HTML for XON mistakes, HTML mistakes and accessibility problems, and says how to fix each one.
//
//   node tools/lint.js page.html components/*.html      check files
//   node tools/lint.js docs/guide.md                    check the ```html examples of a Markdown file
//   node tools/lint.js -                                check what comes in on stdin
//
// A counter-example (markup that shows a mistake or a refusal on purpose) is skipped:
//   in Markdown, a fence  ```html xon-bad   (or ```html xon-lint-ignore)
//   in markup, a comment  <!-- xon-lint-ignore -->  or  <!-- xon-lint-ignore html/parent xon/write-token -->
//   right before the element (it and what is inside it are not checked for those rules)
//
//   --errors      show only errors (no warnings)
//   --json        print the findings as JSON (one list, each with file, line, column)
//   --fragment    treat every file as a piece of a page (no "page has no <h1>" checks)
//   --vocabulary FILE   the vocabulary to check data-* words against
//                 (default: docs/vocabulary/*.json, or dist/xon.vocabulary.json)
//
// Exit code: 0 = no errors (warnings are fine), 1 = at least one error, 2 = the command was wrong.
// Pure node, no dependencies: the checks are the same code the browser runs for xon.validate()
// (parts/xon.lint.js), and data-xon values are read by the real XON parser (xon.js).
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const lint = require(path.join(ROOT, 'parts', 'xon.lint.js'));

function loadVocabulary(file) {
	if (file) return JSON.parse(fs.readFileSync(file, 'utf8'));
	try {
		const built = require('./vocab-build.js').build();
		if (!built.problems.length) return built.vocabulary;
	} catch (e) { /* fall back to the built file */ }
	const dist = path.join(ROOT, 'dist', 'xon.vocabulary.json');
	return fs.existsSync(dist) ? JSON.parse(fs.readFileSync(dist, 'utf8')) : null;
}

/** the pieces of markup in one file: [{ text, line }] - line = the file line of the first text line */
function pieces(name, text) {
	text = text.replace(/\r\n/g, '\n');
	if (!/\.(md|markdown)$/i.test(name)) return [{ text, line: 1, fragment: null }];
	const out = [], re = /^```html(?:[ \t]+([^\n]*))?\n([\s\S]*?)^```/gm;
	let m;
	while ((m = re.exec(text))) {
		if (/xon-server=/.test(m[1] || '')) continue; // what a server answers: checked as part of its example
		if (/(^|\s)xon-(bad|lint-ignore)(\s|$)/.test(m[1] || '')) continue; // a counter-example, shown on purpose
		out.push({ text: m[2], line: text.slice(0, m.index).split('\n').length + 1, fragment: true, label: (/xon-example=([\w-]+)/.exec(m[1] || '') || [])[1] || null });
	}
	return out;
}

/** check one file's text: findings with file / line / column */
function lintText(name, text, options) {
	options = options || {};
	const found = [];
	for (const p of pieces(name, text)) {
		const fragment = options.fragment || p.fragment ? true : undefined;
		for (const f of lint.check(p.text, { vocabulary: options.vocabulary, fragment })) {
			const w = f.where && typeof f.where.line === 'number' ? f.where : { line: 1, column: 1 };
			found.push({ file: name, line: w.line + p.line - 1, column: w.column, level: f.level, rule: f.rule, code: f.code || null, message: f.message, fix: f.fix, example: p.label || null });
		}
	}
	return found;
}

function format(f) {
	return f.file + ':' + f.line + ':' + f.column + '  ' + f.level + '  ' + f.message + (f.code ? ' (' + f.code + ')' : '') + '\n' +
		'    fix: ' + f.fix + '\n' + '    rule: ' + f.rule + (f.example ? ', example "' + f.example + '"' : '');
}

function main(args, io) {
	io = io || { out: s => process.stdout.write(s), err: s => process.stderr.write(s), stdin: () => fs.readFileSync(0, 'utf8') };
	const files = [], options = {};
	let json = false, errorsOnly = false, vocabFile = null;
	for (let i = 0; i < args.length; i++) {
		const a = args[i];
		if (a === '--json') json = true;
		else if (a === '--errors') errorsOnly = true;
		else if (a === '--fragment') options.fragment = true;
		else if (a === '--vocabulary') vocabFile = args[++i];
		else if (a === '--help' || a === '-h') { io.out('usage: node tools/lint.js [--errors] [--json] [--fragment] [--vocabulary FILE] file.html … (or - for stdin)\n'); return 0; }
		else if (a.charAt(0) === '-' && a !== '-') { io.err('lint: unknown option ' + a + ' (try --help)\n'); return 2; }
		else files.push(a);
	}
	if (!files.length) { io.err('lint: name the files to check, like: node tools/lint.js index.html\n'); return 2; }
	try { options.vocabulary = loadVocabulary(vocabFile); } catch (e) { io.err('lint: the vocabulary ' + vocabFile + ' cannot be read: ' + e.message + '\n'); return 2; }
	let all = [], missing = 0;
	for (const file of files) {
		let text;
		try { text = file === '-' ? io.stdin() : fs.readFileSync(file, 'utf8'); } catch (e) { io.err('lint: cannot read ' + file + ' (' + (e.code || e.message) + ')\n'); missing++; continue; }
		all = all.concat(lintText(file === '-' ? '(stdin)' : file, text, options));
	}
	if (errorsOnly) all = all.filter(f => f.level === 'error');
	const errors = all.filter(f => f.level === 'error').length, warnings = all.length - errors;
	if (json) io.out(JSON.stringify(all, null, 2) + '\n');
	else {
		if (all.length) io.out(all.map(format).join('\n\n') + '\n\n');
		io.out((errors || warnings ? errors + ' error' + (errors === 1 ? '' : 's') + ', ' + warnings + ' warning' + (warnings === 1 ? '' : 's') : 'no problems found') + ' in ' + (files.length - missing) + ' file' + (files.length - missing === 1 ? '' : 's') + '\n');
	}
	return missing ? 2 : (errors ? 1 : 0);
}

module.exports = { lintText, pieces, main, loadVocabulary };
if (require.main === module) process.exitCode = main(process.argv.slice(2));
