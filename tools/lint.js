#!/usr/bin/env node
// Checks HTML for XON mistakes, HTML mistakes and accessibility problems, and says how to fix each one.
//
//   node tools/lint.js page.html components/*.html      check files
//   node tools/lint.js docs/guide.md                    check the ```html examples of a Markdown file
//   node tools/lint.js -   (or --stdin)                 check what comes in on stdin
//
// A counter-example (markup that shows a mistake or a refusal on purpose) is skipped:
//   in Markdown, a fence  ```html xon-bad   (or ```html xon-lint-ignore)
//   in markup, a comment  <!-- xon-lint-ignore -->  or  <!-- xon-lint-ignore html/parent xon/write-token -->
//   right before the element (it and what is inside it are not checked for those rules)
//
//   --errors      show only errors (no warnings)
//   --json        print the findings as JSON, for editors, CI and AI assistants (AGENTS.md "Check what you wrote"):
//                   [{ "file", "line", "col", "code", "severity", "message", "fix": { "description", "replacement"? }, "rule" }]
//                 code: the XON number ("XON855") of a XON rule, else the rule name ("a11y/img-alt"); severity: "error" |
//                 "warning"; fix.replacement (when the fix is one exact text): what replaces the attribute (or the
//                 attribute name) at line:col
//   --stdin       read the markup from stdin (same as the file name -); --name NAME names it in the findings
//   --fragment    treat every file as a piece of a page (no "page has no <h1>" checks)
//   --vocabulary FILE   the vocabulary to check data-* words against
//                 (default: docs/vocabulary/*.json, or dist/xon.vocabulary.json)
//
// Exit code: 0 = no errors (warnings are fine), 1 = at least one error, 2 = the command was wrong (unknown option,
// no file named, a file that can not be read).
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

/** the exact text a fix asks for, when it names one: "did you mean data-on-click?", 'write data-on-click="save"' */
function replacementOf(fix) {
	const m = /^did you mean ([^\s?]+)\?/.exec(fix) || /^(?:write|use) ([a-z][\w:-]*="[^"]*")(?:[ ,.;)]|$)/.exec(fix);
	return m ? m[1] : undefined;
}
/** one finding in the machine-readable shape of --json */
function toJSON(f) {
	const fix = { description: f.fix }, replacement = replacementOf(f.fix || '');
	if (replacement !== undefined) fix.replacement = replacement;
	const out = { file: f.file, line: f.line, col: f.column, code: f.code || f.rule, severity: f.level, message: f.message, fix, rule: f.rule };
	if (f.example) out.example = f.example;
	return out;
}

function format(f) {
	return f.file + ':' + f.line + ':' + f.column + '  ' + f.level + '  ' + f.message + (f.code ? ' (' + f.code + ')' : '') + '\n' +
		'    fix: ' + f.fix + '\n' + '    rule: ' + f.rule + (f.example ? ', example "' + f.example + '"' : '');
}

function main(args, io) {
	io = io || { out: s => process.stdout.write(s), err: s => process.stderr.write(s), stdin: () => fs.readFileSync(0, 'utf8') };
	const files = [], options = {};
	let json = false, errorsOnly = false, vocabFile = null, stdinName = null;
	for (let i = 0; i < args.length; i++) {
		const a = args[i];
		if (a === '--json') json = true;
		else if (a === '--errors') errorsOnly = true;
		else if (a === '--fragment') options.fragment = true;
		else if (a === '--stdin') files.push('-');
		else if (a === '--name') { stdinName = args[++i]; if (!stdinName) { io.err('lint: --name needs a name, like --name page.html\n'); return 2; } }
		else if (a === '--vocabulary') { vocabFile = args[++i]; if (!vocabFile) { io.err('lint: --vocabulary needs a file\n'); return 2; } }
		else if (a === '--help' || a === '-h') { io.out('usage: node tools/lint.js [--errors] [--json] [--fragment] [--vocabulary FILE] file.html … (or --stdin [--name page.html])\n'); return 0; }
		else if (a.charAt(0) === '-' && a !== '-') { io.err('lint: unknown option ' + a + ' (try --help)\n'); return 2; }
		else files.push(a);
	}
	if (!files.length) { io.err('lint: name the files to check, like: node tools/lint.js index.html\n'); return 2; }
	try { options.vocabulary = loadVocabulary(vocabFile); } catch (e) { io.err('lint: the vocabulary ' + vocabFile + ' cannot be read: ' + e.message + '\n'); return 2; }
	let all = [], missing = 0;
	for (const file of files) {
		let text;
		try { text = file === '-' ? io.stdin() : fs.readFileSync(file, 'utf8'); } catch (e) { io.err('lint: cannot read ' + file + ' (' + (e.code || e.message) + ')\n'); missing++; continue; }
		// (stdin named page.md is read as Markdown: its ```html examples are checked)
		const name = file === '-' ? (stdinName || '(stdin)') : file;
		all = all.concat(lintText(name, text, options));
	}
	if (errorsOnly) all = all.filter(f => f.level === 'error');
	const errors = all.filter(f => f.level === 'error').length, warnings = all.length - errors;
	if (json) io.out(JSON.stringify(all.map(toJSON), null, 2) + '\n');
	else {
		if (all.length) io.out(all.map(format).join('\n\n') + '\n\n');
		io.out((errors || warnings ? errors + ' error' + (errors === 1 ? '' : 's') + ', ' + warnings + ' warning' + (warnings === 1 ? '' : 's') : 'no problems found') + ' in ' + (files.length - missing) + ' file' + (files.length - missing === 1 ? '' : 's') + '\n');
	}
	return missing ? 2 : (errors ? 1 : 0);
}

module.exports = { lintText, pieces, main, loadVocabulary, toJSON, replacementOf };
if (require.main === module) process.exitCode = main(process.argv.slice(2));
