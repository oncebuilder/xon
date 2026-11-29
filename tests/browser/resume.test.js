// Part "resume": the server recorded what needs wiring; start-up does no search at all.
const { test, run, assert, eq } = require('../lib/harness');
const B = require('../lib/browser');

test('RESUME nothing is wired before the first interaction; then the listed elements; events work on first use; data comes from the note', async t => {
  const page = await t.page(`<b id="cart" data-text="cart.count">2</b><b id="other" data-text="cart.count">2</b><button id="b" data-on-click="add">+</button>
    <script type="application/json" data-xon-resume>{"v":1,"wire":["#cart"],"data":{"cart":{"count":2}}}</script>`,
    { script: "xon.use(function add() { xon.data('cart').count++; });" });
  eq(await page.evaluate(() => [xon.binder.resumed, !!xon.parts.resume, xon.parts.resume.state.wired, xon.binder.stats.effects]), [true, true, false, 0]);
  await page.click('#b');
  await page.evaluate(() => xon.flush());
  eq(await page.evaluate(() => [xon.parts.resume.state.wired, cart.textContent, other.textContent]), [true, '3', '2']);
});

test('RESUME a malformed note is reported and the page is wired the usual way', async t => {
  const page = await t.page(`<b id="x" data-text="s.v"></b><script type="application/json" data-xon-resume>{"v":1, nope}</script>`, { script: "xon.data('s', { v: 'ok' });" });
  await t.until(page, () => document.getElementById('x').textContent === 'ok');
  assert((await page.evaluate(() => window.__errors.map(e => e.message))).some(m => /XON301/.test(m)));
});

B.start().then(() => run({ label: 'browser/resume (' + B.BUILD + ')', context: B.context, after: B.stop }));
