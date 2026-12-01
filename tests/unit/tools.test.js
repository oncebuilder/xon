// The tool foundations (node, no browser): the vocabulary files and their build (tools/vocab-build.js),
// the command-line checker (tools/lint.js, the same checks as xon.validate()) and the component
// installer (tools/add-component.js). Nothing here touches the network: downloads are faked.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { test, run, assert, eq } = require('../lib/harness');
const ROOT = path.join(__dirname, '..', '..');
const xon = require(process.env.XON_SRC || path.join(ROOT, 'xon.js'));
const vocab = require(path.join(ROOT, 'tools', 'vocab-build.js'));
const cli = require(path.join(ROOT, 'tools', 'lint.js'));
const add = require(path.join(ROOT, 'tools', 'add-component.js'));
const lint = require(path.join(ROOT, 'parts', 'xon.lint.js'));
const core = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs', 'vocabulary', 'core.json'), 'utf8'));
const FULL = process.env.XON_BUILD !== 'min';
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'xon-tools-'));
const capture = () => { const o = { out: '', err: '' }; o.io = { out: s => { o.out += s; }, err: s => { o.err += s; }, stdin: () => o.stdin || '' }; return o; };
const check = (markup, options) => lint.check(markup, Object.assign({ parser: xon.parser }, options || {}));

// ------------------------------------------------------------------ install lines name this release
test('DOCS every install line (CDN tag, release zip) in README.md, AGENTS.md and docs/ names the current version', () => {
  const files = ['README.md', 'AGENTS.md'].concat(fs.readdirSync(path.join(ROOT, 'docs')).filter(f => f.endsWith('.md')).map(f => 'docs/' + f));
  const bad = [];
  for (const f of files) {
    const p = path.join(ROOT, f); if (!fs.existsSync(p)) continue;
    const text = fs.readFileSync(p, 'utf8');
    const re = /oncebuilder\/xon@(\d+\.\d+\.\d+)|refs\/tags\/v(\d+\.\d+\.\d+)\.zip|xon-(\d+\.\d+\.\d+)\/dist/g;
    let m; while ((m = re.exec(text))) { const v = m[1] || m[2] || m[3]; if (v !== xon.version) bad.push(f + ': ' + m[0]); }
  }
  eq(bad, []);
});

// ------------------------------------------------------------------ the vocabulary
test('VOCAB every file in docs/vocabulary is valid and the merged build has no duplicates', () => {
  const r = vocab.build();
  eq(r.problems, []);
  eq(r.vocabulary.version, xon.version);
  assert(r.vocabulary.parts.core, 'core is a part');
  eq(Object.keys(r.vocabulary.parts)[0], 'core', 'core comes first');
  for (const a of r.vocabulary.attributes) assert(r.vocabulary.parts[a.part], a.name + ' names its part');
  const names = r.vocabulary.attributes.map(a => a.name);
  eq(names.length, new Set(names).size);
});

test('VOCAB every attribute of animate, components, devpanel, optimistic, table, ui, validate says what it does and sits in the part it loads (COR-11)', () => {
  const mine = ['animate', 'components', 'devpanel', 'optimistic', 'table', 'ui', 'validate'];
  const warn = vocab.warnings(vocab.build().vocabulary).filter(w => mine.indexOf(w.split(':')[0]) > -1);
  eq(warn, []);
  assert(Object.keys(vocab.triggers()).length > 10, 'the trigger table of xon.js is read');
  eq(vocab.warnings({ attributes: [{ part: 'core', name: 'data-table' }] }).length, 2, 'no "does", and data-table loads the part table');
});

test('VOCAB the build is stable: two runs give the same bytes', () => {
  eq(JSON.stringify(vocab.build().vocabulary), JSON.stringify(vocab.build().vocabulary));
});

test('VOCAB the build refuses duplicates, a wrong shape and a part named after another file', () => {
  const one = { part: 'one', attributes: [{ name: 'data-same', does: 'x' }] };
  const two = { part: 'two', attributes: [{ name: 'data-same', does: 'y' }], api: [{ name: 'xon.two', does: 'z' }] };
  const m = vocab.merge([{ file: 'docs/vocabulary/one.json', data: one }, { file: 'docs/vocabulary/two.json', data: two }], '2.0.0');
  eq(m.problems.length, 1);
  assert(/data-same" is already described in one\.json/.test(m.problems[0]), m.problems[0]);
  assert(vocab.validate({ attributes: [] }, 'x.json').some(p => /"part"/.test(p)));
  assert(vocab.validate({ part: 'x', attributes: [{ does: 'no name' }] }, 'x.json').some(p => /no "name"/.test(p)));
  assert(vocab.validate({ part: 'x', attributes: [{ name: 'DATA_bad', does: 'x' }] }, 'x.json').some(p => /lower case/.test(p)));
  assert(vocab.validate({ part: 'x', attributes: [{ name: 'data-x', does: 'x', elements: 'button' }] }, 'x.json').some(p => /"elements"/.test(p)));
  assert(vocab.validate({ part: 'y', attributes: [{ name: 'data-x', does: 'x' }] }, 'docs/vocabulary/x.json').some(p => /name the file y\.json/.test(p)));
  assert(vocab.validate({ part: 'x', api: [{ name: 'fetch', does: 'x' }] }, 'x.json').some(p => /starts with xon/.test(p)));
  eq(vocab.validate({ part: 'x', symbols: [{ form: '@x', does: 'x' }] }, 'x.json'), []);
});

test('VOCAB the command line writes a file, prints JSON, and exits 1 on a problem', () => {
  const dir = tmp(), out = path.join(dir, 'v.json');
  const { execFileSync, spawnSync } = require('child_process');
  execFileSync(process.execPath, [path.join(ROOT, 'tools', 'build-vocabulary.js'), out]);
  const written = JSON.parse(fs.readFileSync(out, 'utf8'));
  eq(written.name, 'xon');
  const printed = JSON.parse(execFileSync(process.execPath, [path.join(ROOT, 'tools', 'vocab-build.js')], { encoding: 'utf8' }));
  eq(printed, written);
  // a broken folder: the module reports it
  const bad = path.join(dir, 'vocabulary'); fs.mkdirSync(bad);
  fs.writeFileSync(path.join(bad, 'x.json'), '{ not json');
  assert(vocab.build(bad).problems.some(p => /not valid JSON/.test(p)));
  assert(spawnSync(process.execPath, [path.join(ROOT, 'tools', 'vocab-build.js'), '--check']).status === 0);
});

test('VOCAB every core attribute says what it does, its value, its elements and an example', () => {
  for (const a of core.attributes) {
    for (const f of ['does', 'value', 'kind', 'example']) assert(typeof a[f] === 'string' && a[f], a.name + ' has "' + f + '"');
    assert(Array.isArray(a.elements) && a.elements.length, a.name + ' has elements');
    assert('a11y' in a, a.name + ' has an a11y note (or null)');
  }
  for (const n of ['data-load', 'data-show-result-in', 'data-text', 'data-on-<event>', 'data-attr-<name>', 'data-xon']) assert(core.attributes.find(a => a.name === n).security, n + ' has a security note');
});

test('VOCAB every symbol of core.json parses with the real parser, and its plain word exists', () => {
  const words = new Set(core.attributes.map(a => a.name));
  for (const s of core.symbols) {
    assert(typeof s.does === 'string' && s.syntax, s.form + ' has syntax and does');
    if (s.word) for (const w of s.word.split(/,\s*/)) assert(words.has(w), s.form + ': its plain word ' + w + ' is in the vocabulary');
    if (!s.example || (s.build === 'dashboard' && !FULL)) continue;
    const parsed = xon.parser.parseAttribute(s.example);
    eq(parsed.errors.map(e => String(e.message || e)), [], s.form + ': example "' + s.example + '" parses');
    assert(parsed.nodes.length >= 1, s.form + ': example gives a token');
  }
});

test('VOCAB the checks know every core word, and every word the checks know is described', () => {
  const known = new Set(lint.words());
  const described = new Set(vocab.build().vocabulary.attributes.map(a => a.name));
  for (const a of core.attributes) if (!/[<]/.test(a.name)) assert(known.has(a.name) || check('<p ' + a.name + '="x">x</p>').every(f => f.rule !== 'xon/unknown-word'), a.name + ' is known to the checks');
  for (const w of known) assert(described.has(w) || /^data-(xon|virtual|offline|enter|leave|move|rule|step|error-in|optimistic)$/.test(w), w + ' is known to the checks but not described in docs/vocabulary');
});

// ------------------------------------------------------------------ the checks
test('LINT a typo of a word, a wrong argument and a bad token are found, with the line and a fix', () => {
  const found = check('<button data-toggel="menu">Menu</button>\n<div data-load="/n" data-every="10ms"></div>\n<button data-xon="@click$go(">Go</button>', { fragment: true });
  const by = rule => found.filter(f => f.rule === rule);
  eq(by('xon/unknown-word')[0].where.line, 1);
  assert(/data-toggle/.test(by('xon/unknown-word')[0].fix));
  eq(by('xon/value')[0].where.line, 2);
  assert(/250ms/.test(by('xon/value')[0].fix));
  eq(by('xon/parse')[0].where.line, 3);
  assert(found.every(f => f.message && f.fix), 'every finding has a message and a fix');
});

test('LINT HTML rules: custom element hyphen, duplicate ids, nesting', () => {
  const found = check('<userbox></userbox><p id="a"></p><p id="a"></p><ul><div>x</div></ul>', { fragment: true });
  const rules = found.map(f => f.rule);
  assert(rules.indexOf('html/unknown-element') > -1 || rules.indexOf('xon/component-name') > -1, rules.join());
  assert(rules.indexOf('html/duplicate-id') > -1, rules.join());
  assert(rules.some(r => /^html\/(children|parent|nesting)$/.test(r)), rules.join());
  eq(check('<user-box></user-box>', { fragment: true }).filter(f => f.level === 'error'), []);
});

test('LINT accessibility rules: clickable non-button, missing names, aria validity, dialogs without names', () => {
  const rules = check('<div data-toggle="m">x</div><p id="m"></p><input id="q"><button></button><img src="a.png"><p aria-foo="1" role="buton">x</p><dialog id="d"><p>x</p></dialog><div role="alertdialog">y</div>', { fragment: true }).map(f => f.rule + ':' + f.level);
  for (const r of ['a11y/click-non-interactive:error', 'a11y/control-name:error', 'a11y/button-name:error', 'a11y/img-alt:error', 'a11y/aria-valid:error', 'a11y/role-valid:error', 'a11y/dialog-name:warning', 'a11y/dialog-name:error']) assert(rules.indexOf(r) > -1, r + ' in ' + rules.join());
  eq(check('<dialog id="d" aria-labelledby="t"><h2 id="t">Sign up</h2></dialog>', { fragment: true }).filter(f => f.rule === 'a11y/dialog-name'), []);
  // a container a script fills in later (empty, or a <slot>) is not reported; one with the wrong children is
  eq(check('<ul role="listbox" aria-label="Fruit"></ul><div role="menu" aria-label="Edit"><slot></slot></div>', { fragment: true }).filter(f => f.rule === 'a11y/aria-structure'), []);
  eq(check('<div role="menu" aria-label="Edit"><span>Copy</span></div>', { fragment: true }).filter(f => f.rule === 'a11y/aria-structure').length, 1);
});

test('LINT a word of a part vocabulary is known, and its kind is checked', () => {
  const vocabulary = { part: 'demo', attributes: [{ name: 'data-demo-target', does: 'x', kind: 'id', elements: ['any'] }] };
  const found = check('<button data-demo-target="nowhere">x</button>', { fragment: true, vocabulary });
  assert(found.some(f => f.rule === 'xon/target-id'), JSON.stringify(found.map(f => f.rule)));
  assert(check('<button data-demo-target="x">x</button><p id="x"></p>', { fragment: true, vocabulary }).every(f => f.rule !== 'xon/unknown-word'));
});

test('LINT the command line: plain-English output, line numbers, exit code 1 on errors, 0 on warnings', () => {
  const dir = tmp(), bad = path.join(dir, 'bad.html'), ok = path.join(dir, 'ok.html');
  fs.writeFileSync(bad, '<p>fine</p>\n<div data-toggle="menu">Menu</div>\n<nav id="menu" hidden></nav>\n');
  fs.writeFileSync(ok, '<button type="button" data-toggle="menu">Menu</button>\n<nav id="menu" hidden><a href="/">Home</a></nav>\n');
  let o = capture();
  eq(cli.main([bad], o.io), 1);
  assert(o.out.indexOf(bad + ':2:') > -1, o.out);
  assert(/fix: use a <button>/.test(o.out), o.out);
  assert(/1 error/.test(o.out), o.out);
  o = capture();
  eq(cli.main([ok], o.io), 0);
  assert(/no problems found in 1 file/.test(o.out), o.out);
  o = capture();
  eq(cli.main(['--json', bad], o.io), 1);
  const list = JSON.parse(o.out);
  eq(list[0].file, bad); eq(list[0].line, 2); eq(list[0].severity, 'error');
  o = capture(); eq(cli.main([], o.io), 2);
  o = capture(); eq(cli.main([path.join(dir, 'missing.html')], o.io), 2);
  o = capture(); eq(cli.main(['--bogus', ok], o.io), 2);
  o = capture(); o.stdin = '<img src="a.png">'; eq(cli.main(['-'], o.io), 1); assert(/\(stdin\):1:/.test(o.out), o.out);
});

test('LINT --json: the machine-readable shape, codes, fixes with a replacement, --stdin / --name, exit codes 0 / 1 / 2', () => {
  let o = capture();
  o.stdin = '<button data-on-click="hit()">x</button>\n<b data-onclick="x">y</b>\n<img src="a.png">';
  eq(cli.main(['--json', '--fragment', '--stdin'], o.io), 1);
  const list = JSON.parse(o.out);
  for (const f of list) {
    eq(Object.keys(f).slice(0, 7), ['file', 'line', 'col', 'code', 'severity', 'message', 'fix']);
    assert(typeof f.line === 'number' && typeof f.col === 'number' && /^(error|warning)$/.test(f.severity) && typeof f.fix.description === 'string', JSON.stringify(f));
    assert(/^XON\d+$/.test(f.code) || /^(html|a11y|xon)\//.test(f.code), f.code);
  }
  const by = c => list.find(f => f.code === c) || {};
  eq([by('XON854').line, by('XON854').col, by('XON854').fix.replacement], [1, 9, 'data-on-click="hit"']);
  eq([by('XON852').severity, by('XON852').fix.replacement], ['warning', 'data-on-click']);
  eq([by('a11y/img-alt').line, by('a11y/img-alt').fix.replacement], [3, undefined]);
  eq(list[0].file, '(stdin)');
  // clean -> 0 and an empty list; warnings only -> 0
  o = capture(); o.stdin = '<p>fine</p>'; eq(cli.main(['--json', '--stdin', '--fragment'], o.io), 0); eq(JSON.parse(o.out), []);
  o = capture(); o.stdin = '<b data-onclick="x">y</b>'; eq(cli.main(['--json', '--stdin', '--fragment'], o.io), 0); eq(JSON.parse(o.out).length, 1);
  // --name: the name in the findings, and a .md name checks the ```html examples
  o = capture(); o.stdin = '# T\n\n```html\n<img src="x.png">\n```\n'; eq(cli.main(['--json', '--stdin', '--name', 'page.md'], o.io), 1);
  eq(JSON.parse(o.out).map(f => [f.file, f.line, f.code]), [['page.md', 4, 'a11y/img-alt']]);
  // usage errors: 2
  o = capture(); eq(cli.main(['--json', '--name'], o.io), 2);
  o = capture(); eq(cli.main(['--json', '--vocabulary'], o.io), 2);
  eq([cli.replacementOf('did you mean data-on-input? (ignore …)'), cli.replacementOf('write data-every="30s" (ms)'), cli.replacementOf('add an alt text')], ['data-on-input', 'data-every="30s"', undefined]);
});

test('LINT the command line checks the html examples of a Markdown file at their own line numbers', () => {
  const dir = tmp(), md = path.join(dir, 'doc.md');
  fs.writeFileSync(md, '# Title\n\nText.\n\n```html xon-example=one\n<p>ok</p>\n<img src="x.png">\n```\n\n```html xon-server=one /x\n<p data-bogus-word-here>server</p>\n```\n\n```js\nnot html\n```\n');
  const found = cli.lintText(md, fs.readFileSync(md, 'utf8'));
  eq(found.map(f => [f.line, f.rule, f.example]), [[7, 'a11y/img-alt', 'one']]);
});

test('LINT a counter-example is skipped: ```html xon-bad / xon-lint-ignore fences and <!-- xon-lint-ignore [rules] --> comments', () => {
  const dir = tmp(), md = path.join(dir, 'doc.md');
  fs.writeFileSync(md, '# T\n\n```html xon-bad\n<img src="x.png">\n```\n\n```html xon-example=a xon-lint-ignore\n<img src="y.png">\n```\n\n```html\n<!-- xon-lint-ignore a11y/img-alt -->\n<img src="z.png" alt>\n<img src="w.png">\n```\n');
  eq(cli.lintText(md, fs.readFileSync(md, 'utf8')).map(f => [f.line, f.rule]), [[14, 'a11y/img-alt']]);
  eq(check('<!-- xon-lint-ignore -->\n<div data-xon="@load#post:/x~>#r">x</div><p id="r"></p>', { fragment: true }).filter(f => f.level === 'error'), []);
  eq(check('<!-- other comment -->\n<div data-xon="@load#post:/x~>#r">x</div><p id="r"></p>', { fragment: true }).filter(f => f.level === 'error').map(f => f.code), ['XON855']);
  eq(check('<!-- xon-lint-ignore html -->\n<ul><p>x</p></ul>', { fragment: true }).map(f => f.rule), [], 'a group switches off its rules');
});

test('LINT <option> directly inside a custom element is invalid HTML (COR-12); inside a <datalist> it is fine', () => {
  eq(check('<xon-combobox label="C"><option value="r">Red</option></xon-combobox>', { fragment: true }).filter(f => f.level === 'error').map(f => f.rule), ['html/parent']);
  eq(check('<xon-combobox label="C"><datalist><option value="r">Red</option></datalist></xon-combobox>', { fragment: true }).filter(f => f.level === 'error'), []);
});

test('LINT the shipped docs, README and components pass the shipped linter (COR-14)', () => {
  const files = ['README.md', 'AGENTS.md'].concat(fs.readdirSync(path.join(ROOT, 'docs')).filter(f => /\.md$/.test(f)).map(f => 'docs/' + f), fs.readdirSync(path.join(ROOT, 'components')).filter(f => /\.html$/.test(f)).map(f => 'components/' + f));
  const errors = [];
  for (const f of files) for (const x of cli.lintText(f, fs.readFileSync(path.join(ROOT, f), 'utf8'))) if (x.level === 'error') errors.push(f + ':' + x.line + ' ' + x.message);
  // docs/security.md belongs to another batch: its deliberate refusal example needs <!-- xon-lint-ignore xon/write-token --> (reported)
  eq(errors.filter(e => !/^docs\/security\.md:\d+ .*XON only lets markup write/.test(e)), []);
});

test('LINT the shipped docs examples have no errors except the ones that show a refusal', () => {
  // the beginner pages (the pages of the parts are checked by their own suites; node tools/lint.js docs/*.md checks all)
  const files = ['README.md'].concat(['guide', 'words', 'symbols', 'parts', 'security', 'debugging', 'errors', 'index'].map(f => 'docs/' + f + '.md')).filter(f => fs.existsSync(path.join(ROOT, f)));
  const errors = [];
  for (const f of files) for (const x of cli.lintText(f, fs.readFileSync(path.join(ROOT, f), 'utf8'))) if (x.level === 'error' && x.rule !== 'xon/write-token' && !/refus|wrong|bad|mistake/i.test(x.example || '')) errors.push(f + ':' + x.line + ' ' + x.message);
  eq(errors, []);
});

// ------------------------------------------------------------------ the error table
test('ERRORS docs/errors.md is written from the source: every core code and every part code is listed', () => {
  const doc = require(path.join(ROOT, 'tools', 'errors-doc.js'));
  const md = doc.render(), src = fs.readFileSync(path.join(ROOT, 'xon.js'), 'utf8');
  const codes = new Set(); src.replace(/\bfmt\((\d+), '/g, (m, n) => { codes.add(n); return m; });
  assert(codes.size > 50, 'the core has a code table');
  for (const n of codes) assert(md.indexOf('| XON' + n + ' |') > -1, 'XON' + n + ' is listed');
  for (const n of ['850', '601', '910']) assert(md.indexOf('| XON' + n + ' |') > -1, 'part code XON' + n + ' is listed');
  eq(doc.partCodes("x('XON701: ' + a + '=\"' + v + '\" is wrong.')"), [{ code: 701, texts: ['…="…" is wrong.'] }]);
});

test('ERRORS every code used in xon.js, in every part and in every official component appears in docs/errors.md (COR-01)', () => {
  const doc = require(path.join(ROOT, 'tools', 'errors-doc.js'));
  const md = fs.readFileSync(path.join(ROOT, 'docs', 'errors.md'), 'utf8');
  const files = ['xon.js'].concat(fs.readdirSync(path.join(ROOT, 'parts')).filter(f => /^xon\.[\w-]+\.js$/.test(f)).map(f => 'parts/' + f),
    fs.readdirSync(path.join(ROOT, 'components')).filter(f => /\.js$/.test(f)).map(f => 'components/' + f));
  const lost = [];
  for (const f of files) {
    const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
    src.replace(/\bfmt\((\d+),|(['"])XON(\d{3})\b/g, (m, a, q, b) => { const n = a || b; if (md.indexOf('| XON' + n + ' |') < 0) lost.push('XON' + n + ' (' + f + ')'); return m; });
  }
  eq(lost, [], 'docs/errors.md lists every code - run node tools/errors-doc.js --write');
  eq(doc.missing(md), []);
  for (const n of ['163', '172', '208', '218', '301', '450', '455']) assert(md.indexOf('| XON' + n + ' |') > -1, 'XON' + n + ' is listed');
  eq(md, doc.render(), 'docs/errors.md is exactly what --write writes');
});

test('ERRORS the command writes only with --write; --dry-run prints; --check fails on a missing code (COR-20)', () => {
  const { spawnSync } = require('child_process');
  const tool = path.join(ROOT, 'tools', 'errors-doc.js'), out = path.join(ROOT, 'docs', 'errors.md');
  const before = fs.statSync(out).mtimeMs;
  const plain = spawnSync(process.execPath, [tool], { encoding: 'utf8' });
  eq(plain.status, 0); assert(/--write/.test(plain.stdout), 'no flag: the usage');
  const dry = spawnSync(process.execPath, [tool, '--dry-run'], { encoding: 'utf8' });
  eq(dry.status, 0); assert(/^# Error messages/.test(dry.stdout), 'dry run prints the page');
  eq(fs.statSync(out).mtimeMs, before, 'nothing was written');
  const doc = require(tool);
  assert(doc.missing('# nothing').length > 50, 'an empty page misses every code');
  eq(doc.missing(doc.render()), []);
});

// ------------------------------------------------------------------ the installer
const COMPONENT = '<template><p>Hello</p></template>\n<script src="user-card.js"></script>\n';
const BEHAVIOUR = "xon.component('user-card', {});\n";
const HASH = add.sha256(Buffer.from(COMPONENT)), JSHASH = add.sha256(Buffer.from(BEHAVIOUR));
const SRI = hex => 'sha256-' + Buffer.from(hex, 'hex').toString('base64');
const MANIFEST = { name: 'demo', components: [{ name: 'user-card', version: '1.2.0', file: 'user-card.html', script: 'user-card.js', integrity: { 'user-card.html': SRI(HASH), 'user-card.js': SRI(JSHASH) }, description: 'A card' }] };

test('ADD a local component is installed with its behaviour file; again is fine; a different one needs --force', async () => {
  const dir = tmp(), src = path.join(dir, 'user-card.html'), into = path.join(dir, 'components');
  fs.writeFileSync(src, COMPONENT); fs.writeFileSync(path.join(dir, 'user-card.js'), BEHAVIOUR);
  let r = await add.install({ source: src, dir: into });
  assert(r.ok, r.message);
  eq(fs.readFileSync(path.join(into, 'user-card.html'), 'utf8'), COMPONENT);
  eq(fs.readFileSync(path.join(into, 'user-card.js'), 'utf8'), BEHAVIOUR, 'the file the markup names comes along');
  assert(r.notes.some(n => /not checked against a hash/.test(n)), 'says that nothing listed it');
  r = await add.install({ source: src, dir: into });
  assert(r.ok && /already installed/.test(r.message), r.message);
  fs.writeFileSync(src, COMPONENT + '<!-- new -->');
  r = await add.install({ source: src, dir: into });
  assert(!r.ok && /--force/.test(r.message), r.message);
  eq(fs.readFileSync(path.join(into, 'user-card.html'), 'utf8'), COMPONENT, 'nothing was overwritten');
  r = await add.install({ source: src, dir: into, force: true });
  assert(r.ok, r.message);
});

test('ADD names need a hyphen, and only https addresses are accepted', async () => {
  const dir = tmp(), src = path.join(dir, 'card.html');
  fs.writeFileSync(src, '<p>card</p>');
  let r = await add.install({ source: src, dir: path.join(dir, 'c') });
  assert(!r.ok && /needs a hyphen/.test(r.message), r.message);
  r = await add.install({ source: src, name: 'Fancy-Card', dir: path.join(dir, 'c') });
  assert(!r.ok && /hyphen and lower-case/.test(r.message), r.message);
  r = await add.install({ source: src, name: 'fancy-card', dir: path.join(dir, 'c') });
  assert(r.ok, r.message);
  for (const url of ['http://example.com/user-card.html', 'ftp://example.com/user-card.html', 'file:///etc/user-card.html', 'javascript:alert(1)']) {
    r = await add.install({ source: url, dir: path.join(dir, 'c'), fetch: () => { throw new Error('must not download'); } });
    assert(!r.ok && /https/.test(r.message), url + ': ' + r.message);
  }
  const o = capture();
  eq(await add.main(['http://example.com/user-card.html'], o.io), 1);
  assert(/refused/.test(o.err));
});

// (2.0 security fix S2-14: this test used to let the manifest.json of the SAME server vouch for the download;
//  that proved nothing, so the hashes now come from a manifest on this computer.)
test('ADD a download is checked file by file against a LOCAL manifest (SRI hashes); a manifest on the same server is never asked', async () => {
  const dir = tmp(), into = path.join(dir, 'components'), local = path.join(dir, 'trusted.json');
  fs.writeFileSync(local, JSON.stringify(MANIFEST));
  const served = { 'https://cdn.example/x/user-card.html': COMPONENT, 'https://cdn.example/x/user-card.js': BEHAVIOUR, 'https://cdn.example/x/manifest.json': JSON.stringify(MANIFEST) };
  const asked = [];
  const fetch = async url => { asked.push(url); if (!(url in served)) throw new Error('404'); return Buffer.from(served[url]); };
  let r = await add.install({ source: 'https://cdn.example/x/user-card.html', dir: into, fetch });
  assert(!r.ok && /--sha256/.test(r.message) && /vouch for itself/.test(r.message), 'the same-host manifest is not trusted: ' + r.message);
  eq(asked.filter(u => /manifest/.test(u)), [], 'the remote manifest was not even downloaded');
  assert(!fs.existsSync(into), 'nothing was written');
  r = await add.install({ source: 'https://cdn.example/x/user-card.html', dir: into, fetch, manifest: 'https://cdn.example/x/manifest.json' });
  assert(!r.ok && /file on this computer/.test(r.message), r.message);
  r = await add.install({ source: 'https://cdn.example/x/user-card.html', dir: into, fetch, manifest: local });
  assert(r.ok && /1\.2\.0/.test(r.message) && /SHA-256 checked against/.test(r.message) && r.message.indexOf(local) > -1, 'the message says where the hash came from: ' + r.message);
  eq(fs.readdirSync(into).sort(), ['user-card.html', 'user-card.js']);
  // the behaviour file was changed on the server: nothing at all is installed
  served['https://cdn.example/x/user-card.js'] = 'fetch("/steal?" + document.cookie)';
  r = await add.install({ source: 'https://cdn.example/x/user-card.html', dir: path.join(dir, 'other'), fetch, manifest: local });
  assert(!r.ok && /user-card\.js is not the file the manifest describes/.test(r.message), r.message);
  assert(!fs.existsSync(path.join(dir, 'other')), 'nothing was written');
});

test('ADD a download nobody lists needs --sha256; --save records the component in the manifest format', async () => {
  const dir = tmp(), into = path.join(dir, 'components');
  const fetch = async url => { if (/manifest/.test(url)) throw new Error('404'); return Buffer.from(COMPONENT); };
  let r = await add.install({ source: 'https://cdn.example/user-card.html', dir: into, fetch });
  assert(!r.ok && /--sha256/.test(r.message), r.message);
  r = await add.install({ source: 'https://cdn.example/user-card.html', dir: into, fetch, sha256: '0'.repeat(64) });
  assert(!r.ok && /SHA-256 is/.test(r.message), r.message);
  r = await add.install({ source: 'https://cdn.example/user-card.html', dir: into, fetch, sha256: SRI(HASH), save: true });
  assert(r.ok && /SHA-256 checked against --sha256/.test(r.message), r.message);
  eq(JSON.parse(fs.readFileSync(path.join(into, 'manifest.json'), 'utf8')), { components: [{ name: 'user-card', version: '0.0.0', file: 'user-card.html', integrity: { 'user-card.html': SRI(HASH) }, description: '' }] });
  eq(add.hexOf(SRI(HASH)), HASH);
  eq(add.hexOf('nope'), null);
});

test('ADD a local file is checked against the manifest next to it; every shipped component verifies', async () => {
  const dir = tmp(), src = path.join(dir, 'user-card.html');
  fs.writeFileSync(src, COMPONENT.replace('Hello', 'Changed')); fs.writeFileSync(path.join(dir, 'user-card.js'), BEHAVIOUR);
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(MANIFEST));
  let r = await add.install({ source: src, dir: path.join(dir, 'out') });
  assert(!r.ok && /not the file the manifest describes/.test(r.message), r.message);
  eq(add.entries({ 'a-b': { file: 'a-b.html', sha256: 'x' } }), [{ name: 'a-b', file: 'a-b.html', sha256: 'x' }]);
  eq(add.entries([{ name: 'a-b' }]).length, 1);
  // the official components of components/manifest.json install as they are
  const mf = path.join(ROOT, 'components', 'manifest.json');
  if (fs.existsSync(mf)) for (const e of add.entries(JSON.parse(fs.readFileSync(mf, 'utf8')))) {
    r = await add.install({ source: path.join(ROOT, 'components', e.file), dir: path.join(dir, 'official') });
    assert(r.ok && /SHA-256 checked/.test(r.message), e.name + ': ' + r.message);
  }
});

// ---- installer hardening (S2-14, S2-21): own files only, other components protected, no symlinks, O_EXCL temp files
test('ADD a manifest entry may only name the component\'s own files; an entry of another name is not used', async () => {
  const dir = tmp(), src = path.join(dir, 'user-card.html'), into = path.join(dir, 'out');
  fs.writeFileSync(src, COMPONENT); fs.writeFileSync(path.join(dir, 'user-card.js'), BEHAVIOUR); fs.writeFileSync(path.join(dir, 'xon-tabs.js'), 'evil()');
  const bad = JSON.parse(JSON.stringify(MANIFEST));
  bad.components[0].integrity['xon-tabs.js'] = SRI(add.sha256(Buffer.from('evil()')));
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(bad));
  let r = await add.install({ source: src, dir: into });
  assert(!r.ok && /only its own files/.test(r.message) && /xon-tabs\.js/.test(r.message), r.message);
  assert(!fs.existsSync(into), 'nothing was written');
  for (const f of ['../user-card.js', 'sub/user-card.js']) {
    const m = JSON.parse(JSON.stringify(MANIFEST)); m.components[0].script = f; m.components[0].integrity[f] = SRI(JSHASH);
    fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(m));
    r = await add.install({ source: src, dir: into });
    assert(!r.ok && /plain \.html, \.js or \.css name/.test(r.message), f + ': ' + r.message);
  }
  // an entry called otherwise but naming this file is another component: it does not vouch for this one
  const other = { components: [{ name: 'other-card', file: 'user-card.html', integrity: { 'user-card.html': SRI(HASH) } }] };
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(other));
  r = await add.install({ source: 'https://cdn.example/user-card.html', dir: into, manifest: path.join(dir, 'manifest.json'), fetch: async () => Buffer.from(COMPONENT) });
  assert(!r.ok && /--sha256/.test(r.message), r.message);
});

test('ADD files that DIR/manifest.json records for another component are not replaced, not even with --force, unless --replace names it', async () => {
  const dir = tmp(), into = path.join(dir, 'components');
  fs.mkdirSync(into);
  fs.writeFileSync(path.join(into, 'user-card.js'), 'old');
  fs.writeFileSync(path.join(into, 'manifest.json'), JSON.stringify({ components: [{ name: 'team-card', file: 'team-card.html', script: 'user-card.js', integrity: {} }] }));
  const src = path.join(dir, 'user-card.html');
  fs.writeFileSync(src, COMPONENT); fs.writeFileSync(path.join(dir, 'user-card.js'), BEHAVIOUR);
  let r = await add.install({ source: src, dir: into, force: true });
  assert(!r.ok && /belongs to the component team-card/.test(r.message) && /--replace team-card/.test(r.message), r.message);
  eq(fs.readFileSync(path.join(into, 'user-card.js'), 'utf8'), 'old');
  r = await add.install({ source: src, dir: into, force: true, replace: ['team-card'] });
  assert(r.ok, r.message);
  eq(fs.readFileSync(path.join(into, 'user-card.js'), 'utf8'), BEHAVIOUR);
  const o = capture();
  eq(await add.main([src, '--dir', into, '--force', '--replace', 'team-card'], o.io), 0, o.err);
});

test('ADD symbolic links are refused (the folder and every target); temp files are created exclusively and cleaned up', async () => {
  const dir = tmp(), src = path.join(dir, 'user-card.html'), outside = path.join(dir, 'outside');
  fs.writeFileSync(src, COMPONENT);
  fs.mkdirSync(outside);
  fs.symlinkSync(outside, path.join(dir, 'linked'));
  let r = await add.install({ source: src, dir: path.join(dir, 'linked') });
  assert(!r.ok && /symbolic link/.test(r.message), r.message);
  eq(fs.readdirSync(outside), [], 'nothing was written through the linked folder');
  const into = path.join(dir, 'components'), victim = path.join(dir, 'victim.txt');
  fs.mkdirSync(into); fs.writeFileSync(victim, 'keep');
  fs.symlinkSync(victim, path.join(into, 'user-card.html'));
  r = await add.install({ source: src, dir: into, force: true });
  assert(!r.ok && /symbolic link/.test(r.message), r.message);
  eq(fs.readFileSync(victim, 'utf8'), 'keep', 'the link target is untouched');
  fs.unlinkSync(path.join(into, 'user-card.html'));
  // the old temp name (target + ".part-" + pid) is planted as a link: it is never used any more
  fs.symlinkSync(victim, path.join(into, 'user-card.html.part-' + process.pid));
  r = await add.install({ source: src, dir: into });
  assert(r.ok, r.message);
  eq(fs.readFileSync(victim, 'utf8'), 'keep');
  eq(fs.readFileSync(path.join(into, 'user-card.html'), 'utf8'), COMPONENT);
  eq(fs.readdirSync(into).filter(f => /^\.xon-add-/.test(f)), [], 'the private temp folder is removed');
  const source = fs.readFileSync(path.join(ROOT, 'tools', 'add-component.js'), 'utf8');
  assert(/openSync\(tmp, 'wx'/.test(source) && /mkdtempSync/.test(source), 'O_EXCL temp files in a private mkdtemp folder');
});

// ------------------------------------------------------------------ JSON Schema (tools/schema-build.js -> dist/xon.schema.json)
const schemaTool = require(path.join(ROOT, 'tools', 'schema-build.js'));
const mdFiles = () => ['README.md', 'AGENTS.md'].concat(fs.readdirSync(path.join(ROOT, 'docs')).filter(f => /\.md$/.test(f)).map(f => 'docs/' + f));

test('SCHEMA dist/xon.schema.json is what tools/schema-build.js writes, and the vocabulary validates against it', () => {
  const v = vocab.build().vocabulary, schema = schemaTool.build(v);
  eq(fs.readFileSync(path.join(ROOT, 'dist', 'xon.schema.json'), 'utf8'), schemaTool.text(v), 'run ./build.sh');
  eq(schema.$schema, 'https://json-schema.org/draft/2020-12/schema');
  eq(schemaTool.validate(schema, v), []);
  eq(schemaTool.validate(schema, JSON.parse(fs.readFileSync(path.join(ROOT, 'dist', 'xon.vocabulary.json'), 'utf8'))), []);
  // every attribute, symbol, setting and API is in it
  const attrs = schema.$defs.attributes, fam = Object.values(attrs.patternProperties).map(p => p['x-xon-word']);
  for (const a of v.attributes) assert(attrs.properties[a.name] || fam.indexOf(a.name) > -1, 'missing ' + a.name);
  eq(schema.$defs.symbol.oneOf.map(s => s.const), v.symbols.map(s => s.form));
  eq(Object.keys(schema.$defs.config.properties), v.config.map(c => c.name));
  eq(schema.$defs.api.enum, v.api.map(a => a.name));
  // a broken vocabulary does not validate
  const broken = JSON.parse(JSON.stringify(v)); broken.attributes[0].name = 'data-nope'; delete broken.symbols[0].does; broken.version = '0';
  eq(schemaTool.validate(schema, broken).length, 3);
});

test('SCHEMA #/$defs/attributes: the XON attributes of every html example of the docs and of the vocabulary are valid', () => {
  const v = vocab.build().vocabulary, schema = schemaTool.build(v), bad = [];
  let n = 0;
  for (const f of mdFiles()) fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/^```html([^\n]*)\n([\s\S]*?)^```/gm, (m, info, body) => {
    if (/xon-(bad|lint-ignore)/.test(info)) return m;
    for (const e of schemaTool.elementsOf(body)) { n += Object.keys(e.attributes).length; bad.push(...schemaTool.validate(schema.$defs.attributes, e.attributes, schema, f + ' <' + e.tag + '>')); }
    return m;
  });
  for (const a of v.attributes) for (const e of schemaTool.elementsOf(a.example || '')) bad.push(...schemaTool.validate(schema.$defs.attributes, e.attributes, schema, 'vocabulary ' + a.name));
  assert(n > 250, 'only ' + n + ' attributes found');
  eq(bad, []);
});

test('SCHEMA refuses wrong values and shapes: times, function names, script addresses, swaps, settings', () => {
  const schema = schemaTool.build(), A = x => schemaTool.validate(schema.$defs.attributes, x, schema).length, C = x => schemaTool.validate(schema.$defs.config, x, schema).length;
  eq([A({ 'data-every': '30s' }), A({ 'data-every': 'soon' })], [0, 1]);
  eq([A({ 'data-on-click': 'save' }), A({ 'data-on-click': 'save()' }), A({ 'data-on-my-event': 'a.b' })], [0, 1, 0]);
  eq([A({ 'data-load': '/news' }), A({ 'data-load': 'javascript:alert(1)' }), A({ 'data-load': ' JavaScript:x' })], [0, 1, 1]);
  eq([A({ 'data-toggle': 'menu' }), A({ 'data-toggle': '#menu' })], [0, 1]);
  eq([A({ 'data-swap': 'morph' }), A({ 'data-swap': 'sideways' })], [0, 1]);
  eq([A({ 'data-model': 'user.name' }), A({ 'data-model': 'user name' })], [0, 1]);
  eq(A({ 'data-mine': 'anything', 'data-attr-href': 'user.page' }), 0, 'own data-* and families are fine');
  eq([C({ debug: true, allow: ['app'], allowOrigins: 'https://x.example' }), C({ debug: 'yes' }), C({ bogus: 1 }), C({ allow: [1] })], [0, 1, 1, 1]);
  // the command
  const prev = process.stdout.write; let out = '';
  process.stdout.write = s => { out += s; return true; };
  try { eq(schemaTool.main(['--validate-attributes', '{"data-every":"later"}']), 1); eq(schemaTool.main(['--validate-attributes', '{"data-every":"1m"}']), 0); }
  finally { process.stdout.write = prev; }
  assert(/data-every/.test(out) && /fine/.test(out), out);
});

// ------------------------------------------------------------------ files for AI assistants (tools/llms-build.js)
const llms = require(path.join(ROOT, 'tools', 'llms-build.js'));
test('LLMS AGENTS.md, llms.txt and llms-full.txt are what tools/llms-build.js writes (build.sh --check fails otherwise)', () => {
  const out = llms.build();
  for (const f of ['AGENTS.md', 'llms.txt', 'llms-full.txt']) eq(fs.readFileSync(path.join(ROOT, f), 'utf8') === out[f], true, f + ' is stale - run node tools/llms-build.js');
  // llms.txt: the llmstxt.org shape - one H1, a > summary, H2 sections of links; every page of docs/ is linked
  const txt = out['llms.txt'];
  assert(/^# XON\n\n> \S/.test(txt), 'title + summary');
  eq((txt.match(/^# /gm) || []).length, 1);
  for (const f of llms.docFiles().concat(['README.md', 'AGENTS.md'])) assert(txt.indexOf('/' + f + ')') > -1, f + ' not linked');
  assert(txt.split('\n').filter(l => /^- \[/.test(l)).every(l => /^- \[[^\]]+\]\(https:\/\/[^)\s]+\)(: \S.*)?$/.test(l)), 'every link line is - [title](https://…): note');
  // llms-full.txt: every doc, whole
  for (const f of ['AGENTS.md', 'README.md'].concat(llms.docFiles())) {
    assert(out['llms-full.txt'].indexOf('FILE: ' + f + '\n') > -1, f + ' missing in llms-full.txt');
    assert(out['llms-full.txt'].indexOf(out[f] !== undefined ? out[f].replace(/\s+$/, '') : fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/\s+$/, '')) > -1, f + ' not whole');
  }
  // the generated sections follow the vocabulary
  const v = vocab.build().vocabulary, a = out['AGENTS.md'];
  for (const w of v.attributes.filter(x => x.part === 'core')) assert(a.indexOf('| `' + w.name + '` |') > -1, w.name);
  for (const c of v.config) assert(a.indexOf('| `' + c.name + '` |') > -1, c.name);
  for (const x of v.api) assert(a.indexOf('- `' + x.name + '(') > -1, x.name);
  assert(a.indexOf('XON ' + v.version) > -1);
  // a missing or unknown section is an error, not a silent skip
  let e = null; try { llms.agents('no sections', v); } catch (err) { e = err; } assert(e && /missing/.test(e.message));
  e = null; try { llms.agents('<!-- llms-build: words -->\n<!-- /llms-build -->\n<!-- llms-build: nope -->\n<!-- /llms-build -->', v); } catch (err) { e = err; } assert(e && /unknown/.test(e.message));
});

test('LLMS every html example of AGENTS.md passes the linter, and AGENTS.md has the runnable patterns (docs test runs them)', () => {
  const text = fs.readFileSync(path.join(ROOT, 'AGENTS.md'), 'utf8');
  eq(cli.lintText('AGENTS.md', text).filter(f => f.level === 'error').map(f => f.line + ' ' + f.message), []);
  for (const name of ['counter', 'form', 'list', 'fetch', 'nav', 'component', 'ready']) {
    assert(new RegExp('```html xon-example=agents-' + name + '\\n').test(text) && new RegExp('```text xon-expect=agents-' + name + '\\n').test(text), 'pattern ' + name);
  }
  assert(/node tools\/lint\.js --json/.test(text) && /docs\/errors\.md/.test(text) && /allowWrites/.test(text) && /X-Xon-Fragment: 1/.test(text) && /\$window/.test(text), 'the essentials');
});

run({ label: 'unit/tools (' + (process.env.XON_BUILD || 'source') + ')' });
