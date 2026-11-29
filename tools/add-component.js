#!/usr/bin/env node
// Installs a component into components/ and checks that its files are exactly the files they claim to be.
//
//   node tools/add-component.js path/to/user-card.html
//   node tools/add-component.js https://example.com/xon/components/user-card.html
//
//   --name NAME        the tag name, when the file name is not the tag (it must have a hyphen: user-card)
//   --sha256 HASH      the expected SHA-256 of the main file (64 hex, or sha256-<base64>); otherwise it
//                      comes from a manifest
//   --manifest FILE    a manifest ON THIS COMPUTER to check against (default: for a local file, manifest.json
//                      next to it; then DIR/manifest.json and the official components/manifest.json).
//                      A manifest is never downloaded: a manifest from the same server as the file proves
//                      nothing (whoever can change the file can change the manifest next to it).
//   --dir DIR          where to install (default: components/)
//   --save             add or update the entry in DIR/manifest.json after installing
//   --force            replace files of THIS component that are already there
//   --replace NAME     also allow replacing files that DIR/manifest.json records for the component NAME
//
// A manifest is JSON: { "components": [ entry, ... ] } (components/manifest.json), a list of entries, or
// { "<name>": entry }. An entry names the files of one component and their hashes:
//   { "name": "user-card", "version": "1.0.0", "file": "user-card.html", "script": "user-card.js",
//     "integrity": { "user-card.html": "sha256-<base64>", "user-card.js": "sha256-<base64>" }, "description": "..." }
// ("sha256": "<64 hex>" for the main file is understood too.) Only the component's OWN files are installed:
// <name>.html, <name>.js and <name>.css. An entry that names any other file is refused.
//
// The rules, so that a component cannot be swapped on the way:
//   - only https:// addresses (or files on this computer); http://, ftp:// and the rest are refused;
//   - downloaded files must match a SHA-256 from --sha256 or from a LOCAL manifest; without one nothing is
//     installed (a manifest on the same server is not asked: it would vouch for itself);
//   - local files are checked too when a manifest lists them; when none does, the tool says so and shows the hash;
//   - the name must have a hyphen (a custom element name), and nothing is written outside DIR;
//   - existing files are never replaced without --force, and files that DIR/manifest.json records for ANOTHER
//     component never without --replace <that name>; either all files are installed or none;
//   - DIR and the files in it must not be symbolic links; each file is written to a new private temporary
//     file in DIR (created exclusively, so a planted file or link is never followed) and then renamed.
// Exit code: 0 installed (or already the same), 1 refused, 2 the command was wrong.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..');
const NAME = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)+$/;
const FILE = /^[a-z0-9][a-z0-9.-]*\.(html|js|css)$/;
const MAX = 1024 * 1024;

const sha256 = buf => crypto.createHash('sha256').update(buf).digest('hex');
/** '64 hex' or 'sha256-<base64>' -> hex, or null */
function hexOf(hash) {
	hash = String(hash || '').trim();
	if (/^[a-f0-9]{64}$/i.test(hash)) return hash.toLowerCase();
	const sri = /^sha256-([A-Za-z0-9+/]{43}=)$/.exec(hash);
	return sri ? Buffer.from(sri[1], 'base64').toString('hex') : null;
}
const sri = hex => 'sha256-' + Buffer.from(hex, 'hex').toString('base64');

/** download an https address (redirects only to https, at most 1 MB) -> Promise<Buffer> */
function download(url, hops) {
	hops = hops || 0;
	return new Promise((resolve, reject) => {
		let u;
		try { u = new URL(url); } catch (e) { return reject(new Error(url + ' is not an address')); }
		if (u.protocol !== 'https:') return reject(new Error('only https:// addresses are allowed (got ' + u.protocol + '//)'));
		const req = require('https').get(u, { headers: { 'user-agent': 'xon-add-component', accept: 'text/html, text/plain, */*' }, timeout: 15000 }, res => {
			if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
				res.resume();
				if (hops >= 5) return reject(new Error('too many redirects'));
				return resolve(download(new URL(res.headers.location, u).href, hops + 1));
			}
			if (res.statusCode !== 200) { res.resume(); return reject(new Error('the server answered ' + res.statusCode)); }
			const chunks = []; let size = 0;
			res.on('data', c => { size += c.length; if (size > MAX) { req.destroy(); reject(new Error('the file is larger than 1 MB')); } else chunks.push(c); });
			res.on('end', () => resolve(Buffer.concat(chunks)));
			res.on('error', reject);
		});
		req.on('timeout', () => req.destroy(new Error('no answer within 15 seconds')));
		req.on('error', reject);
	});
}

/** the entries of a manifest, whatever its shape: [{ name, version, file, script, integrity | sha256, description }] */
function entries(manifest) {
	if (!manifest || typeof manifest !== 'object') return [];
	if (Array.isArray(manifest)) return manifest.filter(e => e && typeof e === 'object');
	if (Array.isArray(manifest.components)) return entries(manifest.components);
	return Object.keys(manifest).filter(k => manifest[k] && typeof manifest[k] === 'object' && !Array.isArray(manifest[k]) && (manifest[k].file || manifest[k].sha256 || manifest[k].integrity)).map(k => Object.assign({ name: k }, manifest[k]));
}
function findEntry(list, name) {
	// by name only: an entry of another name is another component, even when it names this file
	return list.find(e => e.name === name) || null;
}
/** the files a component may have: its own name with .html, .js or .css */
const own = (name, file) => file === name + '.html' || file === name + '.js' || file === name + '.css';
/** is p a symbolic link? (false when it does not exist) */
function isLink(p) { try { return fs.lstatSync(p).isSymbolicLink(); } catch (e) { return false; } }
/** the files of an entry with their expected hex hashes: [{ file, hex }] (hex null = the entry gives none) */
function entryFiles(entry, main) {
	// names are taken as written: "a/b.js" or "../x.js" is not shortened to a plain name, it is refused later
	const files = [entry.file ? String(entry.file) : main];
	if (entry.script && files.indexOf(String(entry.script)) < 0) files.push(String(entry.script));
	if (entry.style && files.indexOf(String(entry.style)) < 0) files.push(String(entry.style));
	const map = entry.integrity && typeof entry.integrity === 'object' ? entry.integrity : {};
	Object.keys(map).forEach(f => { if (files.indexOf(f) < 0) files.push(f); });
	return files.map((f, i) => ({ file: f, hex: hexOf(map[f]) || (i === 0 ? hexOf(typeof entry.integrity === 'string' ? entry.integrity : entry.sha256) : null) }));
}

/**
 * install({ source, name, sha256, manifest, dir, force, save, fetch }) -> Promise<{ ok, files, message, notes }>
 * fetch(url) -> Promise<Buffer> can be passed for tests; the default downloads with https only.
 */
async function install(o) {
	const fetch = o.fetch || download, dir = path.resolve(o.dir || path.join(ROOT, 'components')), notes = [];
	const refuse = message => ({ ok: false, message, notes });
	const source = String(o.source || '');
	if (!source) return refuse('name the component to install: a file, or an https:// address');
	const remote = /^[a-z][a-z0-9+.-]*:/i.test(source) && !/^[a-z]:[\\/]/i.test(source);
	if (remote && !/^https:\/\//i.test(source)) return refuse(source + ' is not an https:// address. Only https is allowed, so that nobody on the way can swap the file.');
	const base = remote ? decodeURIComponent(new URL(source).pathname.split('/').pop() || '') : path.basename(source);
	const ext = (/\.(html|js|css)$/.exec(base) || [null, 'html'])[1];
	const name = o.name || base.replace(/\.(html|js|css)$/, '');
	if (!NAME.test(name)) return refuse('"' + name + '" is not a component name. A component is a custom element, and its name needs a hyphen and lower-case letters, like user-card' + (o.name ? '' : ' (use --name user-card when the file is called differently)') + '.');
	const main = name + '.' + ext;
	const near = f => remote ? new URL(f, source).href : path.join(path.dirname(source), f);
	const read = async f => { const b = remote ? await fetch(f) : fs.readFileSync(f); return Buffer.isBuffer(b) ? b : Buffer.from(String(b)); };

	let given = null;
	if (o.sha256) { given = hexOf(o.sha256); if (!given) return refuse('--sha256 must be 64 hexadecimal characters, or sha256-<base64>'); }

	// the manifest that describes this component - always a file on this computer: --manifest, else (for a local
	// source) the one next to it, then the one in DIR, then the official components/manifest.json
	if (o.manifest && /^[a-z][a-z0-9+.-]*:/i.test(o.manifest) && !/^[a-z]:[\\/]/i.test(o.manifest))
		return refuse('--manifest must be a file on this computer, not ' + o.manifest + '. A manifest downloaded from a server proves nothing about the files of that server: get the manifest (or the SHA-256) from the author over a channel you trust.');
	const official = path.join(ROOT, 'components', 'manifest.json');
	const manifests = o.manifest ? [o.manifest] : (remote ? [] : [near('manifest.json')]).concat([path.join(dir, 'manifest.json'), official]).filter((m, i, l) => l.indexOf(m) === i);
	let entry = null, from = null;
	for (const m of manifests) {
		let data = null;
		try {
			if (o.manifest || fs.existsSync(m)) data = JSON.parse(fs.readFileSync(m, 'utf8'));
		} catch (e) { if (o.manifest) return refuse('the manifest ' + m + ' could not be read (' + (e.code || e.message) + ')'); notes.push('the manifest ' + m + ' could not be read (' + e.message + ')'); }
		const hit = data && findEntry(entries(data), name);
		if (hit) { entry = hit; from = m; break; }
	}

	// what to install: the files of the entry (each with its hash), or the one file
	let plan = entry ? entryFiles(entry, main) : [{ file: main, hex: null }];
	if (plan[0].file !== main) plan = [{ file: main, hex: plan[0].hex }].concat(plan.slice(1));
	for (const p of plan) {
		if (!FILE.test(p.file)) return refuse('the manifest names the file "' + p.file + '": a component file is a plain .html, .js or .css name');
		if (!own(name, p.file)) return refuse('the manifest ' + from + ' lists "' + p.file + '" for ' + name + ': a component installs only its own files (' + name + '.html, ' + name + '.js, ' + name + '.css). Nothing was installed.');
	}
	if (entry && plan.some(p => !p.hex)) return refuse('the manifest ' + from + ' lists ' + name + ' without a valid SHA-256 for ' + plan.filter(p => !p.hex).map(p => p.file).join(', '));
	if (given) {
		if (plan[0].hex && plan[0].hex !== given) return refuse('--sha256 and the manifest ' + from + ' disagree about ' + main + ': do not install it until you know which one is right');
		plan[0].hex = given;
	}

	// read everything first: all files are installed, or none
	const bodies = [];
	for (const p of plan) {
		const where = p.file === main ? source : near(p.file);
		let body;
		try { body = await read(where); } catch (e) { return refuse('cannot ' + (remote ? 'download ' : 'read ') + where + ': ' + (e.code || e.message) + '. Nothing was installed.'); }
		if (body.length > MAX) return refuse(where + ' is larger than 1 MB: that is not a component');
		if (body.indexOf(0) > -1) return refuse(where + ' is not a text file');
		const actual = sha256(body);
		if (p.hex && actual !== p.hex) return refuse(p.file + ' is not the file the manifest describes: its SHA-256 is ' + sri(actual) + ', but ' + (given && p === plan[0] ? '--sha256' : from) + ' says ' + sri(p.hex) + '. It may have been changed on the way or on the server. Nothing was installed.');
		p.by = p.hex ? (given && p === plan[0] ? '--sha256' : from) : null;
		if (!p.hex) {
			if (remote) return refuse('no manifest on this computer lists ' + name + ', so the download cannot be checked (a manifest on the same server is never asked: it would vouch for itself). Get the SHA-256 from the author and run again with --sha256 <hash>, or with --manifest <a local file>. (The file downloaded now has ' + actual + '.)');
			notes.push('no manifest lists ' + name + ': ' + p.file + ' was not checked against a hash. Its SHA-256 is ' + actual);
		}
		p.actual = actual;
		bodies.push(body);
	}
	// a local file of our own: its behaviour file comes along when the markup names it
	if (!entry && !remote && ext === 'html') {
		const js = name + '.js';
		if (new RegExp('<script[^>]+src=["\']?(?:\\./)?' + js.replace(/\./g, '\\.') + '["\'\\s>]').test(bodies[0].toString('utf8')) && fs.existsSync(near(js))) {
			const body = fs.readFileSync(near(js));
			plan.push({ file: js, hex: null, actual: sha256(body) }); bodies.push(body);
			notes.push(js + ' comes with it (named by ' + main + '); its SHA-256 is ' + sha256(body));
		}
	}

	// where the files go: DIR itself and every target must be a real folder / file, never a symbolic link
	if (isLink(dir)) return refuse(dir + ' is a symbolic link. Install into a real folder (a link could send the files anywhere). Nothing was installed.');
	if (fs.existsSync(dir) && !fs.statSync(dir).isDirectory()) return refuse(dir + ' is not a folder');
	for (const p of plan) {
		const t = path.join(dir, p.file);
		if (path.dirname(t) !== dir) return refuse(p.file + ' is not a plain file name');
		if (isLink(t)) return refuse(t + ' is a symbolic link. Remove it first: the installer never writes through a link. Nothing was installed.');
		if (fs.existsSync(t) && !fs.statSync(t).isFile()) return refuse(t + ' is not a file');
	}
	// files that DIR/manifest.json records for ANOTHER component are never replaced unless that component is named
	const replace = [].concat(o.replace || []);
	let installed = [];
	try { const m = path.join(dir, 'manifest.json'); if (fs.existsSync(m)) installed = entries(JSON.parse(fs.readFileSync(m, 'utf8'))); } catch (e) { installed = []; }
	for (const p of plan) for (const e of installed) {
		if (!e || e.name === name || typeof e.name !== 'string') continue;
		const theirs = [e.file, e.script, e.style].concat(e.integrity && typeof e.integrity === 'object' ? Object.keys(e.integrity) : []).map(String);
		if (theirs.indexOf(p.file) > -1 && replace.indexOf(e.name) < 0) return refuse(path.join(dir, p.file) + ' belongs to the component ' + e.name + ' (' + path.join(dir, 'manifest.json') + '). It is not replaced, not even with --force; run again with --replace ' + e.name + ' if you really mean it. Nothing was installed.');
	}
	const same = plan.map(p => { const t = path.join(dir, p.file); return fs.existsSync(t) ? sha256(fs.readFileSync(t)) === p.actual : null; });
	if (same.every(s => s === true)) return { ok: true, files: plan.map(p => path.join(dir, p.file)), message: name + ' is already installed and is the same', notes };
	const clash = plan.filter((p, i) => same[i] === false).map(p => path.join(dir, p.file));
	if (clash.length && !o.force) return refuse(clash.join(', ') + (clash.length > 1 ? ' already exist and are' : ' already exists and is') + ' different. Run again with --force to replace ' + (clash.length > 1 ? 'them' : 'it') + '.');
	fs.mkdirSync(dir, { recursive: true });
	if (isLink(dir)) return refuse(dir + ' is a symbolic link. Nothing was installed.');
	// a private folder inside DIR (same file system, so rename is atomic); each file is created exclusively (O_EXCL)
	const work = fs.mkdtempSync(path.join(dir, '.xon-add-'));
	try {
		const ready = plan.map((p, i) => {
			const tmp = path.join(work, p.file);
			const fd = fs.openSync(tmp, 'wx', 0o644);
			try { fs.writeSync(fd, bodies[i]); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
			return tmp;
		});
		plan.forEach((p, i) => {
			const target = path.join(dir, p.file);
			if (isLink(target)) throw new Error(target + ' became a symbolic link while installing');
			fs.renameSync(ready[i], target);
		});
	} catch (e) {
		return refuse('the files could not be written (' + (e.code || e.message) + ')');
	} finally {
		try { fs.rmSync(work, { recursive: true, force: true }); } catch (e) { /* left for the person to remove */ }
	}

	if (o.save) {
		const mf = path.join(dir, 'manifest.json');
		let data = { components: [] };
		try { if (fs.existsSync(mf)) data = JSON.parse(fs.readFileSync(mf, 'utf8')); } catch (e) { notes.push(mf + ' is not valid JSON, so it was not updated'); data = null; }
		if (data) {
			const integrity = {};
			plan.forEach(p => { integrity[p.file] = sri(p.actual); });
			const record = { name, version: entry && entry.version || o.version || '0.0.0', file: main };
			if (plan[1] && /\.js$/.test(plan[1].file)) record.script = plan[1].file;
			record.integrity = integrity;
			record.description = entry && entry.description || '';
			const list = Array.isArray(data) ? data : (Array.isArray(data.components) ? data.components : null);
			if (list) {
				const i = list.findIndex(e => e && e.name === name);
				if (i > -1) list[i] = Object.assign({}, list[i], record); else list.push(record);
			} else { delete record.name; data[name] = Object.assign({}, data[name] || {}, record); }
			fs.writeFileSync(mf, JSON.stringify(data, null, 2) + '\n');
			notes.push('recorded in ' + mf);
		}
	}
	return { ok: true, files: plan.map(p => path.join(dir, p.file)), message: 'installed ' + name + (entry && entry.version ? ' ' + entry.version : '') + ': ' + plan.map(p => p.file).join(', ') + ' -> ' + dir + (plan.every(p => p.hex) ? ' (SHA-256 checked against ' + plan.map(p => p.by).filter((b, i, l) => l.indexOf(b) === i).join(' and ') + ')' : ''), notes };
}

async function main(args, io) {
	io = io || { out: s => process.stdout.write(s), err: s => process.stderr.write(s) };
	const o = {};
	for (let i = 0; i < args.length; i++) {
		const a = args[i], value = () => { const v = args[++i]; if (v === undefined) throw new Error(a + ' needs a value'); return v; };
		try {
			if (a === '--force') o.force = true;
			else if (a === '--save') o.save = true;
			else if (a === '--name') o.name = value();
			else if (a === '--sha256') o.sha256 = value();
			else if (a === '--manifest') o.manifest = value();
			else if (a === '--dir') o.dir = value();
			else if (a === '--replace') o.replace = (o.replace || []).concat(value());
			else if (a === '--help' || a === '-h') { io.out('usage: node tools/add-component.js [--name NAME] [--sha256 HASH] [--manifest LOCAL-FILE] [--dir DIR] [--save] [--force] [--replace OTHER-NAME] <file or https:// address>\n'); return 0; }
			else if (a.charAt(0) === '-') { io.err('add-component: unknown option ' + a + ' (try --help)\n'); return 2; }
			else if (o.source) { io.err('add-component: install one component at a time\n'); return 2; }
			else o.source = a;
		} catch (e) { io.err('add-component: ' + e.message + '\n'); return 2; }
	}
	if (!o.source) { io.err('add-component: name the component to install, like: node tools/add-component.js user-card.html\n'); return 2; }
	const r = await install(o);
	for (const n of r.notes) io.err('add-component: note: ' + n + '\n');
	if (!r.ok) { io.err('add-component: refused: ' + r.message + '\n'); return 1; }
	io.out(r.message + '\n');
	return 0;
}

module.exports = { install, main, entries, sha256, hexOf, download };
if (require.main === module) main(process.argv.slice(2)).then(code => { process.exitCode = code; }, e => { process.stderr.write('add-component: ' + e.message + '\n'); process.exitCode = 1; });
