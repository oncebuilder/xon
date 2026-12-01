#!/usr/bin/env node
// Builds dist/xon.schema.json - a JSON Schema (draft 2020-12) of XON - from the vocabulary (docs/vocabulary/*.json,
// the same source as dist/xon.vocabulary.json), so the two never drift. build.sh calls it; ./build.sh --check fails
// when dist/xon.schema.json is not what this script writes.
//
//   node tools/schema-build.js                 print the schema
//   node tools/schema-build.js out.json        write it to out.json
//   node tools/schema-build.js --validate-attributes '{"data-every":"30s"}'
//                                              check the data-* attributes of one element (exit 1 on a problem)
//
// What the schema describes (docs/index.md "Machine-readable files"):
//   the root               the file dist/xon.vocabulary.json itself (point an editor at it)
//   #/$defs/attributes     the XON attributes of ONE element, as an object { "data-every": "30s", ... }: every plain
//                          word with the shape of its value (an id, a time, a store path, a function name ...);
//                          families (data-on-<event>, data-attr-<name> ...) as patternProperties. Your own data-*
//                          attributes are allowed (XON ignores them).
//   #/$defs/word           the name of a plain word (data-toggle, data-on-<event> ...)
//   #/$defs/symbol         a symbol form of data-xon (@event, $function(args), ~>selector ...)
//   #/$defs/config         the settings of xon.config({ ... }) / window.xonConfig
//   #/$defs/api            the name of a function of the script API (xon.use, xon.data ...)
//   #/$defs/element        a tag XON gives meaning to (the official components, file components)
// Every entry carries its description and "x-xon-*" notes (part, elements, the symbol form, a11y, security).
//
// validate(schema, value) is a small JSON Schema checker (the keywords this schema uses), for the tests and tools.
// Pure node, no dependencies. The output is stable: the same vocabulary gives the same bytes.
'use strict';
const fs = require('fs');
const path = require('path');
const vocab = require('./vocab-build.js');

const ID = 'https://xonjs.com/schema/xon.schema.json';
// the shape of a value, by the "kind" of a plain word
const KIND = {
	id: { pattern: '^[^\\s#]*$', note: 'the id of an element, without # (an empty value only where the word allows it)' },
	time: { pattern: '^\\d+(\\.\\d+)?\\s*(ms|s|m)$', note: 'a time: 500ms, 30s, 2m (at least 250ms)' },
	number: { pattern: '^\\d+$', note: 'a whole number' },
	url: { pattern: '^(?![\\s\\u0000-\\u001f]*(?:javascript|vbscript|data|blob|file)\\s*:)\\S*$', note: 'an address on this site: /path (no script address)' },
	'store-path': { pattern: '^[A-Za-z_$][\\w$]*(?:\\.[A-Za-z_$][\\w$]*|\\[\\d+\\])*$', note: 'named data and its path: user.name' },
	name: { pattern: '^[\\w$.-]+(?:[\\s,]+[\\w$.-]+)*$', note: 'a name (or names separated by spaces or commas)' },
	function: { pattern: '^[A-Za-z_$][\\w$]*(?:\\.[A-Za-z_$][\\w$]*)*$', note: 'only the name of your function (offered with xon.use), no ( )' }
};
// a family name -> the pattern of the names it stands for: data-on-<event> -> ^data-on-[a-z][\w:.-]*$
const familyPattern = name => '^' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\<[a-z]+\\>|<[a-z]+>/g, '[a-z][a-z0-9:._-]*') + '$';
const clean = o => { for (const k of Object.keys(o)) if (o[k] === undefined || o[k] === null || o[k] === '') delete o[k]; return o; };
const notes = e => ({ 'x-xon-part': e.part, 'x-xon-a11y': e.a11y || undefined, 'x-xon-security': e.security || undefined, 'x-xon-build': e.build || undefined });

function attributeSchema(a) {
	const kind = KIND[a.kind];
	const desc = a.does + (a.value ? ' Value: ' + a.value + '.' : '');
	const s = clean(Object.assign({ type: 'string', description: desc }, kind ? { pattern: kind.pattern } : {}, {
		'x-xon-kind': a.kind || undefined, 'x-xon-elements': a.elements, 'x-xon-best': a.best, 'x-xon-symbol': a.symbol || undefined,
		'x-xon-needs': a.needs || undefined, examples: a.example ? [a.example] : undefined
	}, notes(a)));
	// a value that is one of a few words: data-swap="morph | inner | ..."
	if (a.kind === 'text' && /^[a-z]+( \| [a-z]+)+$/.test(a.value || '')) { s.enum = a.value.split(' | '); delete s.pattern; }
	return s;
}

function configSchema(c) {
	const one = t => t === 'string[]' ? { type: 'array', items: { type: 'string' } } : (t === 'function' ? { 'x-xon-type': 'function' } : { type: t });
	const types = c.type.split('|').map(one);
	const s = types.length === 1 ? types[0] : { anyOf: types };
	return clean(Object.assign(s, { description: c.does, examples: c.example ? [c.example] : undefined }, notes(c)));
}

/** the schema of a vocabulary: an object (stable key order) */
function build(v) {
	v = v || vocab.build().vocabulary;
	const props = {}, families = {}, words = [];
	for (const a of v.attributes || []) {
		words.push(a.name);
		if (/[<]/.test(a.name)) families[familyPattern(a.name)] = Object.assign({ 'x-xon-word': a.name }, attributeSchema(a));
		else props[a.name] = attributeSchema(a);
	}
	const config = {};
	for (const c of v.config || []) config[c.name] = configSchema(c);
	const entry = (key, more) => ({ type: 'object', required: ['part', key], properties: Object.assign({ part: { type: 'string', enum: Object.keys(v.parts || {}) }, [key]: { type: 'string', minLength: 1 } }, more || {}) });
	const text = { type: ['string', 'null'] }, list = { type: 'array', items: { type: 'string' } };
	return {
		$schema: 'https://json-schema.org/draft/2020-12/schema',
		$id: ID,
		title: 'XON ' + v.version,
		description: 'XON ' + v.version + ', machine-readable: every attribute (plain word), symbol, setting and API name, built from docs/vocabulary/*.json by tools/schema-build.js. The root describes dist/xon.vocabulary.json; #/$defs/attributes checks the XON attributes of one element, #/$defs/config the settings of xon.config.',
		type: 'object',
		required: ['name', 'version', 'parts', 'attributes', 'symbols', 'api'],
		properties: {
			name: { const: 'xon' },
			version: { const: v.version },
			description: { type: 'string' },
			parts: { type: 'object', additionalProperties: { type: 'object', required: ['file'], properties: { file: { type: 'string', pattern: '^docs/vocabulary/[a-z0-9-]+\\.json$' }, description: { type: 'string' } } } },
			attributes: { type: 'array', items: Object.assign(entry('name', { name: { $ref: '#/$defs/word' }, does: { type: 'string' }, value: text, kind: { type: 'string', enum: Object.keys(KIND).concat(['none', 'condition', 'text', 'selector', 'other']) }, elements: list, best: list, symbol: text, a11y: text, security: text, example: text }), { required: ['part', 'name', 'does'] }) },
			symbols: { type: 'array', items: Object.assign(entry('form', { form: { $ref: '#/$defs/symbol' }, does: { type: 'string' }, word: text, example: text, syntax: text, group: text }), { required: ['part', 'form', 'does'] }) },
			api: { type: 'array', items: Object.assign(entry('name', { name: { $ref: '#/$defs/api' }, does: { type: 'string' }, args: text }), { required: ['part', 'name', 'does'] }) },
			events: { type: 'array', items: entry('name', { name: { type: 'string' } }) },
			elements: { type: 'array', items: entry('name', { name: { $ref: '#/$defs/element' } }) },
			config: { type: 'array', items: Object.assign(entry('name', { name: { enum: Object.keys(config) }, type: { type: 'string' }, does: { type: 'string' } }), { required: ['part', 'name', 'type', 'does'] }) }
		},
		$defs: {
			attributes: {
				description: 'The XON attributes of one element: { "data-every": "30s", "data-load": "/news" }. Attributes that are not XON\'s (class, id, your own data-*) are allowed.',
				type: 'object',
				properties: props,
				patternProperties: families,
				additionalProperties: { type: 'string' }
			},
			word: { description: 'A plain word: the name of a XON attribute (a family is written with <...>: data-on-<event>).', enum: words },
			symbol: { description: 'A symbol form of data-xon (level 3).', oneOf: (v.symbols || []).map(s => clean(Object.assign({ const: s.form, description: s.does, 'x-xon-word': s.word || undefined, examples: s.example ? [s.example] : undefined }, notes(s)))) },
			config: { description: 'The settings of xon.config({ ... }) and window.xonConfig (a wrong type is reported and ignored: XON224).', type: 'object', properties: config, additionalProperties: false },
			api: { description: 'A function or value of the script API.', enum: (v.api || []).map(a => a.name) },
			element: { description: 'A tag XON gives meaning to.', enum: (v.elements || []).map(e => e.name) }
		}
	};
}

/** a small JSON Schema checker: the keywords this schema uses ($ref (local), type, const, enum, pattern, minLength,
 *  properties, patternProperties, additionalProperties, required, items, anyOf, oneOf). [] = valid, else problems */
function validate(schema, value, root, at) {
	root = root || schema; at = at || '';
	const out = [], typeOf = x => x === null ? 'null' : Array.isArray(x) ? 'array' : (typeof x === 'number' && Number.isInteger(x) ? 'integer' : typeof x);
	if (schema === true || schema === undefined) return out;
	if (schema === false) return [at + ': not allowed'];
	if (schema.$ref) {
		const target = schema.$ref.replace(/^#\//, '').split('/').reduce((o, k) => o && o[k], root);
		if (!target) return [at + ': unknown $ref ' + schema.$ref];
		out.push(...validate(target, value, root, at));
	}
	if (schema.type) {
		const want = [].concat(schema.type), got = typeOf(value);
		if (!want.some(t => t === got || (t === 'number' && got === 'integer'))) return out.concat(at + ': should be ' + want.join(' or ') + ', is ' + got);
	}
	if ('const' in schema && JSON.stringify(schema.const) !== JSON.stringify(value)) out.push(at + ': should be ' + JSON.stringify(schema.const));
	if (schema.enum && !schema.enum.some(e => JSON.stringify(e) === JSON.stringify(value))) out.push(at + ': ' + JSON.stringify(value) + ' is not one of the known values');
	if (typeof value === 'string') {
		if (schema.pattern && !new RegExp(schema.pattern, 'u').test(value)) out.push(at + ': "' + value + '" does not match ' + schema.pattern);
		if (schema.minLength && value.length < schema.minLength) out.push(at + ': too short');
	}
	if (schema.anyOf && !schema.anyOf.some(s => !validate(s, value, root, at).length)) out.push(at + ': matches none of the allowed forms');
	if (schema.oneOf && schema.oneOf.filter(s => !validate(s, value, root, at).length).length !== 1) out.push(at + ': should match exactly one form');
	if (Array.isArray(value) && schema.items) value.forEach((x, i) => out.push(...validate(schema.items, x, root, at + '[' + i + ']')));
	if (value && typeof value === 'object' && !Array.isArray(value)) {
		for (const r of schema.required || []) if (!(r in value)) out.push(at + ': "' + r + '" is missing');
		for (const k of Object.keys(value)) {
			const where = at + '/' + k;
			let matched = false;
			if (schema.properties && Object.prototype.hasOwnProperty.call(schema.properties, k)) { matched = true; out.push(...validate(schema.properties[k], value[k], root, where)); }
			for (const p of Object.keys(schema.patternProperties || {})) if (new RegExp(p, 'u').test(k)) { matched = true; out.push(...validate(schema.patternProperties[p], value[k], root, where)); }
			if (!matched && schema.additionalProperties !== undefined) out.push(...validate(schema.additionalProperties, value[k], root, where).map(x => schema.additionalProperties === false ? where + ': not a known name' : x));
		}
	}
	return out;
}

/** the XON attributes of each element of a piece of HTML: [{ tag, attributes: { name: value } }] (a plain reader) */
function elementsOf(html) {
	const out = [], tagRe = /<([a-zA-Z][\w-]*)((?:\s+[^\s"'>\/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*\/?>/g;
	let m;
	html = html.replace(/<!--[\s\S]*?-->/g, '');
	while ((m = tagRe.exec(html))) {
		const attrs = {}, attrRe = /([^\s"'>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
		let a;
		while ((a = attrRe.exec(m[2]))) if (/^data-/i.test(a[1])) attrs[a[1].toLowerCase()] = (a[2] !== undefined ? a[2] : a[3] !== undefined ? a[3] : a[4] !== undefined ? a[4] : '').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
		out.push({ tag: m[1].toLowerCase(), attributes: attrs });
	}
	return out;
}

function text(v) { return JSON.stringify(build(v), null, '\t') + '\n'; }

function main(args) {
	const i = args.indexOf('--validate-attributes');
	if (i > -1) {
		let value;
		try { value = JSON.parse(args[i + 1]); } catch (e) { process.stderr.write('schema-build: --validate-attributes takes a JSON object, like \'{"data-every":"30s"}\'\n'); return 2; }
		const schema = build(), problems = validate(schema.$defs.attributes, value, schema, 'attributes');
		process.stdout.write(problems.length ? problems.join('\n') + '\n' : 'fine\n');
		return problems.length ? 1 : 0;
	}
	const { vocabulary, problems } = vocab.build();
	if (problems.length) { process.stderr.write('schema-build: the vocabulary has problems - run node tools/vocab-build.js --check\n'); return 1; }
	if (args[0]) fs.writeFileSync(args[0], text(vocabulary)); else process.stdout.write(text(vocabulary));
	return 0;
}

module.exports = { build, validate, elementsOf, text, KIND, familyPattern, main };
if (require.main === module) process.exitCode = main(process.argv.slice(2));
