#!/usr/bin/env node
// Builds the one machine-readable vocabulary of XON from docs/vocabulary/*.json.
//
//   node tools/vocab-build.js                  print the merged vocabulary (JSON) on stdout
//   node tools/vocab-build.js out.json         write it to out.json
//   node tools/vocab-build.js --check          only check the files (exit 1 on a problem)
//   node tools/vocab-build.js --check --strict also exit 1 on a warning: an attribute without "does", or an
//                                              attribute filed under another part than the one it loads
//                                              (xon.triggers in xon.js)
//
// Every file in docs/vocabulary/ describes one part ("core", "live", "table" ...):
//   { "part": "live", "description": "...", "attributes": [ { "name": "data-live", ... } ],
//     "symbols": [ { "form": "@event", ... } ], "api": [ { "name": "xon.parts.live.connect", ... } ],
//     "events": [ { "name": "xon:live", ... } ], "config": [ { "name": "debug", "type": "boolean", ... } ], ... }
// The result (dist/xon.vocabulary.json) has every list merged, each entry tagged with its part:
//   { "name": "xon", "version": "2.0.0", "parts": { "core": { "description", "file" }, ... },
//     "attributes": [ { "part": "core", "name": "data-toggle", ... } ], "symbols": [...], "api": [...], ... }
// The build fails (exit 1, a plain-English message per problem) when a file is not valid JSON,
// does not follow the shape above, or names an attribute, symbol, API or event a second time.
// Pure node, no dependencies. The output is stable: the same files give the same bytes.
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DIR = path.join(ROOT, 'docs', 'vocabulary');
// list name -> the field that names an entry (and must be unique across all parts)
const KEYS = { attributes: 'name', symbols: 'form', api: 'name', events: 'name', elements: 'name', config: 'name' };
const STRINGS = ['does', 'value', 'kind', 'symbol', 'a11y', 'security', 'example', 'syntax', 'group', 'word', 'args', 'status', 'notes', 'needs', 'build', 'description', 'returns', 'type'];

/** problems of one vocabulary file: [] when it is fine */
function validate(data, file) {
	const out = [], where = file || 'vocabulary';
	if (!data || typeof data !== 'object' || Array.isArray(data)) return [where + ': the file must hold one JSON object, like { "part": "core", "attributes": [ ... ] }'];
	if (typeof data.part !== 'string' || !/^[a-z][a-z0-9-]*$/.test(data.part)) out.push(where + ': "part" must be the name of the part in lower case, like "part": "live"');
	else if (file && path.basename(file, '.json') !== data.part) out.push(where + ': "part" is "' + data.part + '" but the file is called ' + path.basename(file) + ' - name the file ' + data.part + '.json');
	if (data.description !== undefined && typeof data.description !== 'string') out.push(where + ': "description" must be text');
	let lists = 0;
	for (const list of Object.keys(data)) {
		if (list === 'part' || list === 'description') continue;
		const value = data[list];
		if (!Array.isArray(value)) { if (KEYS[list]) out.push(where + ': "' + list + '" must be a list [ ... ]'); continue; }
		lists++;
		const key = KEYS[list] || 'name';
		value.forEach((entry, i) => {
			const at = where + ' ' + list + '[' + i + ']';
			if (!entry || typeof entry !== 'object' || Array.isArray(entry)) { out.push(at + ': each entry must be an object { "' + key + '": ... }'); return; }
			const id = entry[key];
			if (typeof id !== 'string' || !id.trim()) { out.push(at + ': the entry has no "' + key + '" (the text that names it)'); return; }
			const label = at + ' (' + id + ')';
			for (const f of STRINGS) if (entry[f] !== undefined && entry[f] !== null && typeof entry[f] !== 'string') out.push(label + ': "' + f + '" must be text or null');
			if (entry.elements !== undefined && !(Array.isArray(entry.elements) && entry.elements.every(e => typeof e === 'string' && e))) out.push(label + ': "elements" must be a list of element names, like ["button", "a"] (or ["any"])');
			if (entry.best !== undefined && !(Array.isArray(entry.best) && entry.best.every(e => typeof e === 'string'))) out.push(label + ': "best" must be a list of element names');
			if (list === 'attributes') {
				if (!/^(data-[a-z0-9]+(?:-[a-z0-9]+)*(?:-<[a-z]+>)?|[a-z]+(?:-[a-z0-9]+)+)$/.test(id)) out.push(label + ': an attribute name must be data-<words> in lower case (data-on-<event> for a family)');
				if (typeof entry.does !== 'string' && typeof entry.value !== 'string') out.push(label + ': say what it does ("does") or what its value is ("value")');
			}
			if (list === 'symbols' && typeof entry.does !== 'string') out.push(label + ': a symbol needs "does" - one sentence on what it does');
			if (list === 'api' && !/^xon(\.|$)/.test(id)) out.push(label + ': an API name starts with xon, like xon.use');
			if (list === 'config' && (!/^[a-z][A-Za-z0-9]*$/.test(id) || !/^(boolean|string|number|object|function|string\[\])(\|(boolean|string|number|object|function|string\[\]))*$/.test(entry.type || ''))) out.push(label + ': a setting needs a name in camelCase and a "type", like "type": "string|string[]"');
		});
	}
	if (!lists) out.push(where + ': the file lists nothing - add "attributes", "symbols" or "api"');
	return out;
}

/** merge parsed files [{ file, data }] into one vocabulary: { vocabulary, problems } */
function merge(files, version) {
	const problems = [], seen = {}, result = { name: 'xon', version: version, description: 'Every attribute, symbol and API of XON ' + version + ', machine-readable: for editors, visual builders, linters and AI authoring. Built from docs/vocabulary/*.json by tools/vocab-build.js.', parts: {} };
	const order = files.slice().sort((a, b) => (a.data && a.data.part === 'core' ? -1 : 0) - (b.data && b.data.part === 'core' ? -1 : 0) || String(a.file).localeCompare(String(b.file)));
	const lists = {};
	for (const { file, data } of order) {
		const bad = validate(data, file);
		if (bad.length) { problems.push.apply(problems, bad); continue; }
		if (result.parts[data.part]) { problems.push(file + ': the part "' + data.part + '" is described twice'); continue; }
		const info = result.parts[data.part] = { file: 'docs/vocabulary/' + path.basename(file) };
		if (data.description) info.description = data.description;
		for (const list of Object.keys(data)) {
			if (list === 'part' || list === 'description') continue;
			if (!Array.isArray(data[list])) { info[list] = data[list]; continue; }
			const key = KEYS[list] || 'name';
			for (const entry of data[list]) {
				const id = list + ':' + entry[key];
				if (seen[id]) { problems.push(file + ': ' + list + ' "' + entry[key] + '" is already described in ' + seen[id] + ' - one name, one description (remove one of them)'); continue; }
				seen[id] = path.basename(file);
				(lists[list] = lists[list] || []).push(Object.assign({ part: data.part }, entry));
			}
		}
	}
	for (const list of Object.keys(lists).sort((a, b) => (KEYS[a] ? Object.keys(KEYS).indexOf(a) : 99) - (KEYS[b] ? Object.keys(KEYS).indexOf(b) : 99) || a.localeCompare(b))) result[list] = lists[list];
	return { vocabulary: result, problems };
}

/** read docs/vocabulary/*.json (or the given folder) and merge them */
function build(dir) {
	dir = dir || DIR;
	let version = '2.1.2';
	try { version = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version || version; } catch (e) { /* the version stays */ }
	const names = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => /\.json$/.test(f)).sort() : [];
	const files = [], problems = [];
	if (!names.length) problems.push(dir + ': no vocabulary files (*.json) found');
	for (const name of names) {
		const file = path.join(dir, name);
		try { files.push({ file: path.relative(ROOT, file) || name, data: JSON.parse(fs.readFileSync(file, 'utf8')) }); } catch (e) { problems.push(path.relative(ROOT, file) + ': not valid JSON - ' + e.message); }
	}
	const merged = merge(files, version);
	return { vocabulary: merged.vocabulary, problems: problems.concat(merged.problems) };
}

/** the trigger table of the core (attribute -> part it loads), read from xon.js */
function triggers() {
	try {
		const m = /var TRIGGERS = xon\.triggers = (\{[\s\S]*?\});/.exec(fs.readFileSync(path.join(ROOT, 'xon.js'), 'utf8'));
		return m ? Function('"use strict"; return (' + m[1] + ');')() : {};
	} catch (e) { return {}; }
}
/** completeness warnings of a merged vocabulary: [text] */
function warnings(vocabulary) {
	const out = [], loads = triggers();
	for (const a of vocabulary.attributes || []) {
		if (typeof a.does !== 'string' || !a.does.trim()) out.push(a.part + ': ' + a.name + ' has no "does" - one sentence on what it does');
		if (loads[a.name] && loads[a.name] !== a.part) out.push(a.part + ': ' + a.name + ' loads the part "' + loads[a.name] + '" (xon.triggers) - describe it in docs/vocabulary/' + loads[a.name] + '.json');
	}
	return out;
}

function main(args) {
	const check = args.indexOf('--check') > -1, strict = args.indexOf('--strict') > -1, out = args.filter(a => a !== '--check' && a !== '--strict')[0];
	const { vocabulary, problems } = build();
	if (check) {
		const warn = warnings(vocabulary);
		if (warn.length) process.stderr.write('vocab-build: ' + warn.length + ' warning' + (warn.length === 1 ? '' : 's') + (strict ? '' : ' (--strict makes them errors)') + ':\n' + warn.map(p => '  - ' + p).join('\n') + '\n');
		if (strict && warn.length && !problems.length) return 1;
	}
	if (problems.length) {
		process.stderr.write('vocab-build: ' + problems.length + ' problem' + (problems.length === 1 ? '' : 's') + ':\n' + problems.map(p => '  - ' + p).join('\n') + '\n');
		return 1;
	}
	const text = JSON.stringify(vocabulary, null, '\t') + '\n';
	if (check) { process.stdout.write('vocab-build: ' + Object.keys(vocabulary.parts).length + ' parts, ' + (vocabulary.attributes || []).length + ' attributes, ' + (vocabulary.symbols || []).length + ' symbols, ' + (vocabulary.api || []).length + ' API entries - all fine\n'); return 0; }
	if (out) fs.writeFileSync(out, text); else process.stdout.write(text);
	return 0;
}

module.exports = { validate, merge, build, main, warnings, triggers, KEYS };
if (require.main === module) process.exitCode = main(process.argv.slice(2));
