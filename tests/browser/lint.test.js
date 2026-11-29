// xon.validate() in a real page: the "lint" part is loaded only when it is asked for, it checks a markup
// string and a live element, and it agrees with the vocabulary (every example of docs/vocabulary/core.json
// is clean, and the symbol spelling of each plain word does the same thing in the running core).
const fs = require('fs');
const path = require('path');
const { test, run, assert, eq } = require('../lib/harness');
const B = require('../lib/browser');
const core = JSON.parse(fs.readFileSync(path.join(B.ROOT, 'docs', 'vocabulary', 'core.json'), 'utf8'));

test('LINT the part is downloaded only when xon.validate() is called', async t => {
  const page = await t.page('<button type="button" data-toggle="menu">Menu</button><nav id="menu" hidden>x</nav>');
  await page.waitForTimeout(100);
  eq(t.hitsFor(/^\/parts\/xon\.lint\.js/).length, 0, 'not loaded before');
  const found = await page.evaluate(() => xon.validate('<div data-toggle="menu">Menu</div><nav id="menu" hidden>x</nav>').then(list => list.map(f => [f.rule, f.level, f.where.line, !!f.fix])));
  eq(found, [['a11y/click-non-interactive', 'error', 1, true]]);
  eq(t.hitsFor(/^\/parts\/xon\.lint\.js/).length, 1, 'loaded once');
});

test('LINT xon.validate(markup) reports XON, HTML and accessibility problems in plain English', async t => {
  const page = await t.page('<p>page</p>');
  const found = await page.evaluate(() => xon.validate('<button data-toggel="m">x</button>\n<p id="a"></p><p id="a"></p>\n<img src="a.png">\n<button data-xon="@click$go(">Go</button>\n<dialog id="d"><p>x</p></dialog>')
    .then(list => list.map(f => f.rule + '@' + f.where.line)));
  for (const r of ['xon/unknown-word@1', 'html/duplicate-id@2', 'a11y/img-alt@3', 'xon/parse@4', 'a11y/dialog-name@5']) assert(found.indexOf(r) > -1, r + ' in ' + found.join(', '));
  eq(await page.evaluate(() => window.__errors.length), 0, 'checking markup is not a XON error');
});

test('LINT xon.validate(element) checks the live page and points at the element', async t => {
  const page = await t.page('<main id="app"><span id="bad" data-show="help">Help</span><p id="help" hidden>help</p><button type="button" id="good" data-toggle="help">Toggle</button></main>');
  const found = await page.evaluate(() => xon.validate(document.getElementById('app')).then(list => list.filter(f => f.level === 'error').map(f => [f.rule, f.where && f.where.id])));
  eq(found, [['a11y/click-non-interactive', 'bad']]);
});

test('LINT a markup string is never put into the page and nothing in it runs', async t => {
  const page = await t.page('<p>page</p>');
  await page.evaluate(() => xon.validate('<img src="x" onerror="window.ran = 1"><script>window.ran = 2</script>'));
  await page.waitForTimeout(100);
  eq(await page.evaluate(() => [window.ran === undefined, document.querySelectorAll('img').length]), [true, 0]);
  eq(t.hitsFor(/^\/x$/).length, 0, 'the image was not requested');
});

test('LINT every example of the core vocabulary is clean in the browser', async t => {
  const page = await t.page('<p>page</p>');
  const examples = core.attributes.filter(a => a.example).map(a => [a.name, a.example]);
  const bad = await page.evaluate(list => Promise.all(list.map(([name, ex]) => xon.part('lint').then(lint => lint.check(ex, { fragment: true })).then(r => r.filter(f => f.level === 'error').map(f => name + ': ' + f.message)))).then(x => [].concat.apply([], x)), examples);
  eq(bad, []);
});

test('LINT the plain words and the symbol spellings of core.json do the same thing in the running core', async t => {
  // the click words: the plain word and its "symbol" from the vocabulary, side by side
  const words = ['data-toggle', 'data-show', 'data-hide'].map(n => core.attributes.find(a => a.name === n));
  let html = '';
  words.forEach((w, i) => {
    const start = w.name === 'data-hide' ? '' : ' hidden';
    html += `<button type="button" id="w${i}" ${w.name}="pw${i}">w</button><p id="pw${i}"${start}>x</p>`;
    html += `<button type="button" id="s${i}" data-xon="${w.symbol.replace(/'[\w-]+'/, `'ps${i}'`)}">s</button><p id="ps${i}"${start}>x</p>`;
  });
  const page = await t.page(html);
  for (let i = 0; i < words.length; i++) { await page.click('#w' + i); await page.click('#s' + i); }
  const state = await page.evaluate(n => { const o = []; for (let i = 0; i < n; i++) o.push([document.getElementById('pw' + i).hidden, document.getElementById('ps' + i).hidden]); return o; }, words.length);
  eq(state, [[false, false], [false, false], [true, true]]);
  eq(await page.evaluate(() => window.__errors.length), 0);
});

test('LINT <!-- xon-lint-ignore --> skips the next element (all rules, or the rules it names), in a string and in the live page', async t => {
  const page = await t.page('<main id="app"><!-- xon-lint-ignore --><span id="skip" data-show="help">Help</span><!-- xon-lint-ignore html/duplicate-id --><span id="half" data-show="help">Half</span><span id="bad" data-show="help">Help</span><p id="help" hidden>help</p></main>');
  const live = await page.evaluate(() => xon.validate(document.getElementById('app')).then(list => list.filter(f => f.level === 'error').map(f => f.where && f.where.id)));
  eq(live, ['half', 'bad'], 'only the element after the plain comment is skipped; a comment naming another rule changes nothing');
  const text = await page.evaluate(() => xon.validate('<!-- xon-lint-ignore a11y -->\n<div><img src="a.png"></div>\n<img src="b.png">\n<!-- xon-lint-ignore xon/write-token -->\n<div data-xon="@load#post:/x~>#r">x</div><p id="r"></p>').then(list => list.map(f => f.rule + '@' + f.where.line)));
  eq(text, ['html/required-attribute@2', 'a11y/img-alt@3'], 'a group (a11y) covers what is inside the element and only that group; the write token is skipped by its rule');
  const option = await page.evaluate(() => xon.validate('<xon-combobox label="C"><option>Red</option></xon-combobox><xon-combobox label="D"><datalist><option>Red</option></datalist></xon-combobox>').then(list => list.filter(f => f.level === 'error').map(f => f.rule + '@' + f.where.column)));
  eq(option, ['html/parent@25'], 'a bare <option> inside a custom element is reported; inside a <datalist> it is valid');
});

B.start().then(() => run({ label: 'browser/lint (' + B.BUILD + ')', context: B.context, after: B.stop }));
