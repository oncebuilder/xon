// Part "morph": keyed DOM morphing - nodes that can stay stay (focus, typed text, scroll), keyed rows move.
const { test, run, assert, eq } = require('../lib/harness');
const B = require('../lib/browser');
const FRAG = { headers: { 'X-Xon-Fragment': '1' } };

test('MORPH xon.parts.morph.morph: keyed rows move instead of being rebuilt; focus and typed text survive; new nodes are bound', async t => {
  const page = await t.page(`<ul id="l"><li id="a">A <input id="ia"></li><li data-key="b">B</li><li>plain</li></ul><p id="n">0</p>`, { script: "xon.data('s', { n: 5 });" });
  await page.evaluate(() => xon.part('morph'));
  await page.fill('#ia', 'typed'); await page.focus('#ia');
  const r = await page.evaluate(() => {
    const a = document.getElementById('a'), b = document.querySelector('[data-key="b"]');
    const added = xon.parts.morph.morph(document.getElementById('l'), '<li data-key="b" class="moved">B2</li><li id="a">A <input id="ia" value="server"></li><li>plain 2</li><li class="new" data-text="s.n"></li><li><script>window.pwned=1</script>x</li>');
    xon.flush();
    const lis = [...document.getElementById('l').children];
    return { sameA: lis[1] === a, sameB: lis[0] === b, cls: b.className, text: b.textContent, typed: document.getElementById('ia').value, focus: document.activeElement.id,
      added: added.length, bound: lis[3].textContent, script: !!document.querySelector('#l script'), count: lis.length, plain: lis[2].textContent };
  });
  eq(r, { sameA: true, sameB: true, cls: 'moved', text: 'B2', typed: 'typed', focus: 'ia', added: 2, bound: '5', script: false, count: 5, plain: 'plain 2' });
  eq(await page.evaluate(() => window.pwned), undefined);
});

test('MORPH data-swap="morph" on a data-load element and |morph on a token: the refresh keeps the nodes; data-morph="keep" is left alone', async t => {
  let n = 0;
  t.fragment('/f/m-list', () => `<p id="x">v${++n}</p><input id="f"><div id="k" data-morph="keep">server ${n}</div>`, FRAG);
  const page = await t.page(`<div id="box" data-load="/f/m-list" data-swap="morph"></div><button id="go" data-xon="@click#get:/f/m-list~>#box|morph">again</button>`);
  await t.until(page, () => document.getElementById('x') && document.getElementById('x').textContent === 'v1');
  await page.evaluate(() => { window.keepP = document.getElementById('x'); document.getElementById('k').textContent = 'mine'; });
  await page.fill('#f', 'hello'); await page.focus('#f');
  await page.click('#go');
  await t.until(page, () => document.getElementById('x').textContent === 'v2');
  eq(await page.evaluate(() => [window.keepP === document.getElementById('x'), document.getElementById('f').value, document.getElementById('k').textContent]), [true, 'hello', 'mine']);
  eq(t.pageErrors, []);
});

B.start().then(() => run({ label: 'browser/morph (' + B.BUILD + ')', context: B.context, after: B.stop }));
