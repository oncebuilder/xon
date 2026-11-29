// PROGRESSIVE ENHANCEMENT: with JavaScript switched off the page still works the plain HTML way -
// links open pages, forms post, content the server rendered is readable, nothing is hidden for good
// that the author did not hide.
const { test, run, assert, eq } = require('../lib/harness');
const B = require('../lib/browser');

test('NO JS a data-load-into / data-instant link is a real link: it opens the page', async t => {
  t.fragment('/pricing', '<!doctype html><html lang="en"><head><title>Pricing</title></head><body><main id="main"><h1 id="h">Pricing</h1></main></body></html>');
  const page = await t.noscript('<nav data-instant="main"><a id="a" href="/pricing" data-load-into="main">Pricing</a></nav><main id="main"><h1>Home</h1></main>');
  await Promise.all([page.waitForURL('**/pricing'), page.click('#a')]);
  eq(await page.textContent('#h'), 'Pricing');
});

test('NO JS a form with data-show-result-in posts the normal way to its action', async t => {
  t.fragment('/contact', (req, url, hit) => '<!doctype html><html lang="en"><head><title>Thanks</title></head><body><p id="ok">' + req.method + ' ' + (/email=([^&]*)/.exec(hit.body) || [])[1] + '</p></body></html>');
  const page = await t.noscript('<form action="/contact" method="post" data-show-result-in="reply"><label>Email <input name="email" type="email" required></label><button id="send">Send</button></form><p id="reply" role="status"></p>');
  await page.fill('[name=email]', 'a@b.io');
  await Promise.all([page.waitForURL('**/contact'), page.click('#send')]);
  eq(await page.textContent('#ok'), 'POST a%40b.io');
});

test('NO JS server-rendered content stays readable: bound text, lists, details, a data-if without hidden', async t => {
  const page = await t.noscript('<p>Hello <span id="n" data-text="user.name">Ada</span></p><ul id="l" data-each="todos"><li>{$title}</li></ul><p id="i" data-if="cart.count > 0">You have items</p>' +
    '<details id="d"><summary>More</summary><p>details work natively</p></details><div data-tabs><button data-tab="one">One</button><button data-tab="two">Two</button><section id="one">first panel</section><section id="two">second panel</section></div>');
  eq(await page.evaluate ? await page.textContent('#n') : '', 'Ada');
  eq(await page.isVisible('#i'), true); eq(await page.isVisible('#one'), true); eq(await page.isVisible('#two'), true, 'panels the author did not hide stay readable');
  await page.click('#d summary'); eq(await page.getAttribute('#d', 'open'), '');
});

B.start().then(() => run({ label: 'browser/noscript (' + B.BUILD + ')', context: B.context, after: B.stop }));
