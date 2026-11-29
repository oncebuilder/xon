// The optional part "optimistic": data-optimistic (a waiting row from a <template>) and data-optimistic-class
// (a button that flips at once). Update first, roll back when the server refuses - and only for a request
// a person made (a script's requestSubmit() / click() is not a gesture), to an address the page allowed.
const { test, run, assert, eq } = require('../lib/harness');
const B = require('../lib/browser');

const FRAG = { 'x-xon-fragment': '1', vary: 'X-Xon-Fragment' };
const partHits = t => t.hitsFor(/^\/parts\/xon\.optimistic\.js/).length;
const ready = t => async page => t.until(page, () => !!(window.xon.parts && window.xon.parts.optimistic));
let n = 0;
const uniq = () => '/opt' + (++n);
const FORM = (u, extra) => '<template id="row"><li class="todo">{$title}</li></template>' +
  '<form id="f" action="' + u + '/todos" method="post" data-show-result-in="list" data-optimistic="row" ' + (extra || '') + '>' +
  '<label for="title">Title</label><input id="title" name="title"><button id="go">Add</button></form><ul id="list"></ul>';
const allow = u => "xon.http.allowWrites('" + u + "/todos');";
const rows = page => page.evaluate(() => [...document.querySelectorAll('#list > *')].map(li => [li.textContent, li.hasAttribute('data-pending'), li.getAttribute('aria-busy'), li.getAttribute('role')]));

test('OPTIMISTIC the part is downloaded only by a page that uses data-optimistic', async t => {
  const before = partHits(t);
  const plain = await t.page('<form action="/x" method="post" data-show-result-in="o"><button>Go</button></form><p id="o"></p>');
  await plain.waitForTimeout(150);
  eq(partHits(t), before, 'no request without the attribute');
  const u = uniq();
  const page = await t.page(FORM(u), { script: allow(u) });
  await ready(t)(page);
  eq(partHits(t), before + 1);
  eq(await page.evaluate(() => xon.parts.optimistic.pending()), 0);
});

test('OPTIMISTIC a person\'s submit shows the waiting row at once (as text, data-pending, aria-busy); the answer replaces it', async t => {
  const u = uniq(), posted = [];
  t.fragment(u + '/todos', (req, url, hit) => { posted.push(hit); return '<li class="todo" id="saved">saved</li>'; }, { delay: 400, headers: FRAG });
  const page = await t.page(FORM(u), { script: allow(u) });
  await ready(t)(page);
  await page.fill('#title', '<img src=x onerror="window.__pwned=1">milk');
  await page.click('#go');
  const r = await t.until(page, () => document.querySelector('#list [data-pending]') && [document.querySelector('#list [data-pending]').textContent, document.querySelector('#list [data-pending]').getAttribute('aria-busy'), document.getElementById('title').value, xon.parts.optimistic.pending()]);
  eq(r, ['<img src=x onerror="window.__pwned=1">milk', 'true', '', 1], 'the row is there before the answer, what was typed is text, the form is emptied');
  eq(await page.evaluate(() => [!!document.querySelector('#list img'), window.__pwned]), [false, undefined], 'nothing typed becomes markup');
  await t.until(page, () => !!document.getElementById('saved'));
  assert(posted.length === 1 && /milk/.test(posted[0].body), 'what was typed was sent (the form is emptied only after the body was taken): ' + (posted[0] && posted[0].body));
  eq(await rows(page), [['saved', false, null, null]], 'the answer of the server is what stays; the waiting row is gone');
  eq(await page.evaluate(() => xon.parts.optimistic.pending()), 0);
});

test('OPTIMISTIC a refusal rolls back: the row goes, the fields come back, role="alert" says so (own words with data-optimistic-error)', async t => {
  const u = uniq();
  t.fragment(u + '/todos', 'no', { status: 500, delay: 200, type: 'text/plain' });
  const page = await t.page(FORM(u, 'data-optimistic-error="Not saved - try again."'), { script: allow(u) });
  await ready(t)(page);
  await page.fill('#title', 'bread');
  await page.click('#go');
  await t.until(page, () => !!document.querySelector('#list [data-pending]'));
  eq(await page.inputValue('#title'), '');
  await t.until(page, () => !!document.querySelector('[data-optimistic-failed]'));
  eq(await rows(page), [['Not saved - try again.', false, null, 'alert']], 'only the message is in the list (an <li>, so the list stays valid)');
  eq(await page.inputValue('#title'), 'bread', 'what the person typed is back');
  eq(await page.evaluate(() => xon.parts.optimistic.pending()), 0);
  // the next try clears the old message
  t.fragment(u + '/todos', '<li id="ok">bread</li>', { headers: FRAG, delay: 100 });
  await page.click('#go');
  await t.until(page, () => !!document.getElementById('ok'));
  eq(await page.evaluate(() => document.querySelectorAll('[data-optimistic-failed]').length), 0, 'the old alert is removed');
});

test('OPTIMISTIC data-optimistic-class: the button flips (class + aria-pressed) at once and flips back on refusal', async t => {
  const u = uniq();
  let status = 200;
  t.fragment(u + '/todos', () => 'ok', { headers: FRAG, delay: 250 });
  // the button sits in a form with data-optimistic (that attribute loads the part)
  const page = await t.page('<form action="' + u + '/todos" method="post" data-show-result-in="o" data-optimistic><button id="like" data-optimistic-class="liked" aria-pressed="false">Like</button></form><p id="o"></p>', { script: allow(u) });
  await ready(t)(page);
  await page.click('#like');
  eq(await page.evaluate(() => [like.classList.contains('liked'), like.getAttribute('aria-pressed')]), [true, 'true'], 'flipped before the answer');
  await t.until(page, () => o.textContent === 'ok');
  eq(await page.evaluate(() => [like.classList.contains('liked'), like.getAttribute('aria-pressed')]), [true, 'true'], 'kept when the server agrees');
  t.fragment(u + '/todos', 'no', { status: 403, delay: 150, type: 'text/plain' });
  await page.click('#like');
  eq(await page.evaluate(() => like.classList.contains('liked')), false, 'flipped off at once');
  await t.until(page, () => !!document.querySelector('[data-optimistic-failed]'));
  eq(await page.evaluate(() => [like.classList.contains('liked'), like.getAttribute('aria-pressed')]), [true, 'true'], 'back to what it was');
  assert(status === 200);
});

test('OPTIMISTIC only for a person\'s own gesture to an allowed address: a script submit and a refused address change nothing', async t => {
  const u = uniq();
  t.fragment(u + '/todos', '<li>x</li>', { headers: FRAG, delay: 200 });
  // the page's own script submits, with no person acting. page.evaluate() counts as a gesture for Chrome's
  // transient user activation (about 5 s), so the test keeps its hands off the page until the script has run.
  const page = await t.page(FORM(u), { script: allow(u) + "setTimeout(function () { window.wasActive = navigator.userActivation.isActive; document.getElementById('title').value = 'scripted'; document.getElementById('f').requestSubmit(); window.scripted = true; }, 5600);" });
  await page.waitForTimeout(6000);
  await t.until(page, () => window.scripted === true);
  eq(await page.evaluate(() => [window.wasActive, !!xon.parts.optimistic]), [false, true], 'the script ran with no person acting, the part was there');
  eq(await page.evaluate(() => [document.querySelectorAll('#list [data-pending]').length, xon.parts.optimistic.pending(), document.getElementById('title').value]), [0, 0, 'scripted'], 'no waiting row for a submit no person made');
  // an address the page did not allow: the core refuses it, the part shows nothing waiting
  const v = uniq();
  t.fragment(v + '/todos', '<li>x</li>', { headers: FRAG });
  const other = await t.page(FORM(v));
  await ready(t)(other);
  await other.fill('#title', 'nowhere');
  await other.click('#go').catch(() => {});
  await other.waitForTimeout(250);
  const left = await other.evaluate(() => document.querySelector('#list') ? [document.querySelectorAll('#list [data-pending]').length, xon.parts.optimistic.pending()] : 'reloaded').catch(() => 'reloaded');
  assert(left === 'reloaded' || (left[0] === 0 && left[1] === 0), 'nothing waits for an answer that never comes: ' + JSON.stringify(left));
});

test('OPTIMISTIC a missing template is explained (XON741) and the request is sent as usual', async t => {
  const u = uniq();
  t.fragment(u + '/todos', '<li id="ok">done</li>', { headers: FRAG });
  const page = await t.page(FORM(u).replace('data-optimistic="row"', 'data-optimistic="nope"'), { script: allow(u) });
  await ready(t)(page);
  await page.fill('#title', 'a');
  await page.click('#go');
  await t.until(page, () => !!document.getElementById('ok'));
  assert(await page.evaluate(() => window.__errors.some(e => /XON741/.test(e.message))), 'XON741 reported');
});

B.start().then(() => run({ label: 'browser/optimistic (' + B.BUILD + ')', context: B.context, after: B.stop }));
