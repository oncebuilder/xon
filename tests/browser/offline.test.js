// The optional part "offline": parts/xon.offline.js (page side) + parts/xon.sw.js (the service worker, served
// at /xon.sw.js). Every test has its own browser context, so its own worker, caches and IndexedDB.
//
// What Playwright cannot verify (said honestly, see docs/offline.md "Limits"):
//   - the install question (beforeinstallprompt) is never offered in headless Chrome: only the
//     "unavailable" answer of installPrompt() is tested;
//   - "Set-Cookie" is hidden from every service worker by the browser, so the worker's check for it
//     cannot be exercised - personal answers are tested through "Cache-Control: private" / "Vary: Cookie";
//   - Chrome only (the suite runs one browser); eviction by the browser under storage pressure.
const fs = require('fs');
const path = require('path');
const { test, run, assert, eq } = require('../lib/harness');
const B = require('../lib/browser');

// "No network" in these tests = BOTH of:
//   context.setOffline(true)  - the page: navigator.onLine is false, the "offline" event fires, its requests fail;
//   the fixture server drops every connection - Playwright 1.49 does not reliably apply setOffline() to the
//   requests a service worker makes, so the server itself goes away (wrapped here, the shared lib is untouched).
const http = require('http');
const createServer = http.createServer;
let down = false, dropped = 0;
http.createServer = handler => createServer((req, res) => { if (down) { dropped++; req.socket.destroy(); } else handler(req, res); });
const goOffline = async page => { down = true; await page.context().setOffline(true); };
const goOnline = async page => { down = false; await page.context().setOffline(false); };

const CSP = "script-src 'self'; object-src 'none'; base-uri 'self'";
// the fixture server answers everything with "Cache-Control: no-store"; pages that may be saved say otherwise
const KEEP = { 'cache-control': 'max-age=0', 'content-security-policy': CSP };
const FRAG = { 'cache-control': 'max-age=0', 'x-xon-fragment': '1', vary: 'X-Xon-Fragment' };
// with data-offline-save="all" an address the page did not list is saved only when the server says "public"
const PUB = { 'cache-control': 'public, max-age=0', 'content-security-policy': CSP };
const PUBFRAG = { 'cache-control': 'public, max-age=0', 'x-xon-fragment': '1', vary: 'X-Xon-Fragment' };
const PUBTXT = { 'cache-control': 'public, max-age=0' };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
let n = 0;
const uniq = () => '/off' + (++n);
const doc = (body, htmlAttrs, head) => '<!doctype html><html lang="en"' + (htmlAttrs ? ' ' + htmlAttrs : '') + '><head><meta charset="utf-8"><title>offline test</title>' + (head || '') +
  '</head><body>' + body + '<script src="/xon.js"></script></body></html>';

/** wait for the part and its worker; returns what the page knows about the registration */
async function ready(t, page) {
  await t.until(page, () => !!(window.xon && window.xon.parts && window.xon.parts.offline), null, 6000);
  return page.evaluate(() => xon.parts.offline.ready.then(r => r ? { scope: r.scope, script: r.active ? r.active.scriptURL : '', controlled: !!navigator.serviceWorker.controller } : null));
}
/** { 'pages': ['/a'], ... } of the worker's caches, by kind; names keeps the full cache names */
const cached = page => page.evaluate(async () => {
  const out = { names: [] };
  for (const name of await caches.keys()) {
    out.names.push(name);
    const kind = name.split('|')[3];
    out[kind] = (out[kind] || []).concat((await (await caches.open(name)).keys()).map(r => { const u = new URL(r.url); return u.pathname + u.search; }));
  }
  return out;
});
const has = (list, url) => (list || []).indexOf(url) > -1;
/** fetch from the page: { ok, status, text, from } or { failed: true } when there is no answer */
const get = (page, url, headers, method) => page.evaluate(a => fetch(a.url, { headers: a.headers || {}, method: a.method || 'GET' }).then(r => r.text().then(text => ({ ok: r.ok, status: r.status, text, from: r.headers.get('X-Xon-Offline') || 'network' })), () => ({ failed: true })), { url, headers, method });
const state = page => page.evaluate(() => { const s = document.querySelector('[data-offline-status]'); return s ? [s.getAttribute('data-state'), s.textContent, s.getAttribute('role')] : null; });
const queue = page => page.evaluate(() => xon.parts.offline.queue());
/** a field of a sent form body: multipart or urlencoded (the core sends a form without files urlencoded, like the browser) */
const field = (body, name) => { const m = new RegExp('name="' + name + '"\\r\\n\\r\\n([^\\r]*)').exec(body); if (m) return m[1]; const v = new URLSearchParams(body).get(name); return v === null ? undefined : v; };
const offlineErrors = page => page.evaluate(() => window.__errors.map(e => e.message).filter(m => /^XON6[5-9]\d/.test(m)));

test('OFFLINE data-offline registers /xon.sw.js for the whole site and takes control of the page; options travel in the worker address', async t => {
  const page = await t.page('<p>hello</p>', { htmlAttrs: 'data-offline data-offline-version="7" data-offline-max="40"' });
  const r = await ready(t, page);
  eq(r.scope, B.BASE + '/', 'scope = the site root');
  assert(r.script.indexOf(B.BASE + '/xon.sw.js?v=7&max=40') === 0, 'worker address carries the options: ' + r.script);
  eq(r.controlled, true, 'the page is controlled without a reload (the page asked the worker to claim it)');
  eq(await page.evaluate(() => document.documentElement.getAttribute('data-offline-state')), 'online');
  eq(t.hitsFor(/^\/parts\/xon\.offline\.js/).length > 0, true, 'the part was downloaded because the attribute is there');
  eq(await offlineErrors(page), []);
  eq(t.pageErrors, []);
});

test('OFFLINE a page without data-offline requests neither the part nor the worker', async t => {
  const before = t.hitsFor(/xon\.offline\.js|xon\.sw\.js/).length;
  const page = await t.page('<form action="/x" method="post" data-show-result-in="o"><button>Go</button></form><p id="o"></p><p data-offline-status></p>');
  await page.waitForTimeout(300);
  eq(t.hitsFor(/xon\.offline\.js|xon\.sw\.js/).length, before, 'no request for xon.offline.js / xon.sw.js');
  eq(await page.evaluate(() => navigator.serviceWorker.getRegistrations().then(l => l.length)), 0, 'no worker registered');
  eq(await page.evaluate(() => !!xon.parts.offline), false);
});

test('OFFLINE scripts / styles / images: saved copy first, refreshed in the background, served without a network', async t => {
  const u = uniq();
  let css = 'p { color: rgb(1, 2, 3); }';
  t.fragment(u + '/a.css', () => css, { type: 'text/css', headers: { 'cache-control': 'max-age=0' } });
  t.fragment(u + '/pic.svg', '<svg xmlns="http://www.w3.org/2000/svg" width="7" height="5"></svg>', { type: 'image/svg+xml', headers: { 'cache-control': 'max-age=0' } });
  // assets are saved without being listed; the page itself is saved because it is listed
  t.fragment(u + '/host', doc('<p id="p">text</p><img id="i" alt="" src="' + u + '/pic.svg">', 'data-offline data-offline-pages="' + u + '/host"', '<link rel="stylesheet" href="' + u + '/a.css">'), { headers: KEEP });
  const page = await t.page('<p>start</p>');
  await page.goto(B.BASE + u + '/host');
  await ready(t, page);
  await page.reload(); // this load goes through the worker
  await t.until(page, () => caches.keys().then(async names => { for (const n of names) if (/assets$/.test(n) && (await (await caches.open(n)).keys()).length >= 2) return true; return false; }));
  const c = await cached(page);
  assert(has(c.assets, u + '/a.css') && has(c.assets, u + '/pic.svg'), 'style and image are in the assets cache: ' + JSON.stringify(c));
  assert(!has(c.assets, '/xon.js'), 'xon.js is served no-store by the test server, so it is not saved');
  // stale-while-revalidate: the old copy is shown, the new one is fetched for the next time
  css = 'p { color: rgb(9, 9, 9); }';
  const hitsBefore = t.hitsFor(new RegExp(u + '/a\\.css')).length;
  await page.reload();
  eq(await page.evaluate(() => getComputedStyle(document.getElementById('p')).color), 'rgb(1, 2, 3)', 'the saved copy is used first');
  await t.until(page, a => fetch(a).then(r => r.text()).then(x => x.indexOf('9, 9, 9') > -1).catch(() => false), u + '/a.css');
  assert(t.hitsFor(new RegExp(u + '/a\\.css')).length > hitsBefore, 'the worker asked the server again in the background');
  await page.reload();
  eq(await page.evaluate(() => getComputedStyle(document.getElementById('p')).color), 'rgb(9, 9, 9)', 'the refreshed copy is used on the next load');
  // no network at all: page, style and image still arrive
  await goOffline(page);
  await page.reload();
  eq(await page.evaluate(() => [document.getElementById('p').textContent, getComputedStyle(document.getElementById('p')).color, document.getElementById('i').naturalWidth]), ['text', 'rgb(9, 9, 9)', 7]);
});

test('OFFLINE pages: network first (always the newest answer), the saved copy without a network, then the fallback page', async t => {
  const u = uniq();
  let visits = 0;
  t.fragment(u + '/page', () => doc('<p id="v">visit ' + (++visits) + '</p>', 'data-offline data-offline-save="all" data-offline-fallback="' + u + '/sorry.html"'), { headers: PUB });
  t.fragment(u + '/sorry.html', '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Offline</title></head><body><p id="sorry">This page is not saved yet.</p></body></html>', { headers: KEEP });
  t.fragment(u + '/never', doc('<p>never visited</p>'), { headers: KEEP });
  const page = await t.page('<p>start</p>');
  await page.goto(B.BASE + u + '/page');
  await ready(t, page);
  eq(await offlineErrors(page), [], 'the fallback page was saved when the worker was installed');
  await page.goto(B.BASE + u + '/page');
  eq(await page.textContent('#v'), 'visit 2', 'online: the answer of the network, not the saved one');
  await page.goto(B.BASE + u + '/page');
  eq(await page.textContent('#v'), 'visit 3');
  await t.until(page, a => caches.keys().then(async names => { for (const n of names) if (/pages$/.test(n)) { const r = await (await caches.open(n)).match(a); if (r && (await r.text()).indexOf('visit 3') > -1) return true; } return false; }), u + '/page');
  await goOffline(page);
  await page.goto(B.BASE + u + '/page');
  eq(await page.textContent('#v'), 'visit 3', 'offline: the last saved copy');
  eq(visits, 3, 'the server was not reached');
  await page.goto(B.BASE + u + '/never');
  eq(await page.textContent('#sorry'), 'This page is not saved yet.', 'a page that was never saved shows the fallback page');
  eq(new URL(page.url()).pathname, u + '/never', 'the address stays the one that was asked for');
});

test('OFFLINE without a fallback a page that was never saved fails as usual (the worker invents nothing)', async t => {
  const u = uniq();
  t.fragment(u + '/page', doc('<p id="v">here</p>', 'data-offline'), { headers: KEEP });
  const page = await t.page('<p>start</p>');
  await page.goto(B.BASE + u + '/page');
  await ready(t, page);
  await goOffline(page);
  let failed = false;
  await page.goto(B.BASE + u + '/nothing-here').catch(() => { failed = true; });
  eq(failed, true, 'the navigation fails with the browser\'s own error page');
});

test('OFFLINE a fragment is never served as a page and a page never as a fragment (separate caches, Vary respected)', async t => {
  const u = uniq();
  // one address, two answers: the server looks at the request header X-Xon-Fragment
  t.fragment(u + '/dual', req => req.headers['x-xon-fragment'] ? '<b id="frag">fragment</b>' : doc('<p id="full">full page</p>'),
    { headers: req => req.headers['x-xon-fragment'] ? PUBFRAG : Object.assign({ vary: 'X-Xon-Fragment' }, PUB) });
  t.fragment(u + '/frag-only', '<b>only a fragment</b>', { headers: PUBFRAG });
  t.fragment(u + '/page-only', doc('<p id="po">page only</p>'), { headers: PUB });
  t.fragment(u + '/sorry.html', '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Offline</title></head><body><p id="sorry">fallback</p></body></html>', { headers: KEEP });
  t.fragment(u + '/host', doc('<p id="h">host</p>', 'data-offline data-offline-save="all" data-offline-fallback="' + u + '/sorry.html"'), { headers: PUB });
  const page = await t.page('<p>start</p>');
  await page.goto(B.BASE + u + '/host');
  await ready(t, page);
  await page.goto(B.BASE + u + '/dual'); eq(await page.textContent('#full'), 'full page');
  await page.goto(B.BASE + u + '/page-only');
  await page.goto(B.BASE + u + '/host');
  eq((await get(page, u + '/dual', { 'X-Xon-Fragment': '1' })).text, '<b id="frag">fragment</b>');
  eq((await get(page, u + '/frag-only', { 'X-Xon-Fragment': '1' })).text, '<b>only a fragment</b>');
  await t.until(page, a => caches.keys().then(async names => { let k = 0; for (const n of names) for (const r of await (await caches.open(n)).keys()) if (r.url.indexOf(a) > -1) k++; return k >= 5; }), u);
  const c = await cached(page);
  assert(has(c.pages, u + '/dual') && has(c.fragments, u + '/dual'), 'both answers of /dual are kept, each in its own cache: ' + JSON.stringify(c));
  assert(has(c.fragments, u + '/frag-only') && !has(c.pages, u + '/frag-only') && !has(c.fragments, u + '/page-only'));
  await goOffline(page);
  const f = await get(page, u + '/dual', { 'X-Xon-Fragment': '1' });
  eq([f.text, f.from], ['<b id="frag">fragment</b>', 'cache'], 'the fragment request gets the fragment');
  eq((await get(page, u + '/page-only', { 'X-Xon-Fragment': '1' })).failed, true, 'a saved PAGE is not handed to a fragment request');
  eq((await get(page, u + '/frag-only')).failed, true, 'a saved fragment is not handed to a plain fetch either');
  await page.goto(B.BASE + u + '/dual');
  eq(await page.textContent('#full'), 'full page', 'the navigation gets the page, not the fragment');
  await page.goto(B.BASE + u + '/frag-only');
  eq(await page.textContent('#sorry'), 'fallback', 'a navigation to an address saved only as a fragment gets the fallback page');
});

test('OFFLINE by default only what the page listed is saved (and files); never saved: POST answers, no-store, Vary: *, errors, personal answers', async t => {
  const u = uniq();
  const keep = { 'cache-control': 'max-age=0' }; // max-age=0: the browser's own HTTP cache must not answer in place of the worker
  t.fragment(u + '/write', (req) => req.method + ' answer', { type: 'text/plain', headers: keep });
  t.fragment(u + '/nostore', 'secret', { type: 'text/plain' }); // the server default: no-store
  t.fragment(u + '/varystar', 'x', { type: 'text/plain', headers: Object.assign({ vary: '*' }, keep) });
  t.fragment(u + '/missing', 'gone', { type: 'text/plain', status: 404, headers: keep });
  t.fragment(u + '/private', 'for you', { type: 'text/plain', headers: { 'cache-control': 'private, max-age=0' } });
  t.fragment(u + '/cookie', 'by cookie', { type: 'text/plain', headers: Object.assign({ vary: 'Cookie' }, keep) });
  t.fragment(u + '/listed', 'listed and private', { type: 'text/plain', headers: { 'cache-control': 'private, max-age=0' } });
  t.fragment(u + '/listed-nostore', 'never', { type: 'text/plain' });
  t.fragment(u + '/public', 'public', { type: 'text/plain', headers: keep });
  const page = await t.page('<p>x</p>', { htmlAttrs: 'data-offline data-offline-pages="' + u + '/listed, ' + u + '/listed-nostore"' });
  await ready(t, page);
  const errors = await offlineErrors(page);
  assert(errors.length === 1 && /^XON664/.test(errors[0]) && errors[0].indexOf(u + '/listed-nostore') > -1 && /no-store/.test(errors[0]), 'the author is told which listed address was not saved, and why: ' + JSON.stringify(errors));
  eq((await get(page, u + '/write', null, 'POST')).text, 'POST answer');
  for (const name of ['nostore', 'varystar', 'missing', 'private', 'cookie', 'listed', 'public']) await get(page, u + '/' + name);
  eq((await get(page, u + '/auth', { Authorization: 'Bearer x' })).status, 404);
  await page.waitForTimeout(300);
  const c = await cached(page), everything = [].concat(c.pages || [], c.fragments || [], c.data || [], c.assets || [], c.kept || []);
  eq(everything.sort(), [u + '/listed'], 'only the listed address was saved: an address the page did not list is not kept by default');
  eq(c.kept, [u + '/listed'], 'a listed address is kept apart (never trimmed)');
  await goOffline(page);
  eq((await get(page, u + '/listed')).text, 'listed and private');
  for (const name of ['write', 'nostore', 'varystar', 'missing', 'private', 'cookie', 'public']) eq((await get(page, u + '/' + name)).failed, true, name + ' has no saved copy');
  eq((await get(page, u + '/write', null, 'POST')).failed, true, 'a write is never answered from a cache');
});

test('OFFLINE data-offline-max: only the newest entries of a kind are kept', async t => {
  const u = uniq();
  for (let i = 1; i <= 9; i++) t.fragment(u + '/d' + i, 'data ' + i, { type: 'text/plain', headers: PUBTXT });
  const page = await t.page('<p>x</p>', { htmlAttrs: 'data-offline data-offline-save="all" data-offline-max="5"' });
  await ready(t, page);
  for (let i = 1; i <= 9; i++) { await get(page, u + '/d' + i); await t.until(page, a => caches.keys().then(async names => { for (const n of names) if (/data$/.test(n) && await (await caches.open(n)).match(a)) return true; return false; }), u + '/d' + i); }
  await t.until(page, () => caches.keys().then(async names => { for (const n of names) if (/data$/.test(n)) return (await (await caches.open(n)).keys()).length === 5; return false; }));
  eq((await cached(page)).data, [5, 6, 7, 8, 9].map(i => u + '/d' + i));
});

test('OFFLINE data-offline-version: a new version takes over and removes the caches of the old one', async t => {
  const u = uniq();
  t.fragment(u + '/thing', 'thing', { type: 'text/plain', headers: PUBTXT });
  const one = await t.page('<p>one</p>', { htmlAttrs: 'data-offline data-offline-save="all" data-offline-version="1"' });
  await ready(t, one);
  await get(one, u + '/thing');
  await t.until(one, () => caches.keys().then(names => names.some(n => /\|1\|data$/.test(n))));
  const two = await t.page('<p>two</p>', { htmlAttrs: 'data-offline data-offline-save="all" data-offline-version="2"' });
  const r = await ready(t, two);
  assert(/\?v=2/.test(r.script), 'the worker of version 2 is the active one: ' + r.script);
  await t.until(two, () => caches.keys().then(names => names.length > 0 || true).then(() => caches.keys()).then(names => !names.some(n => /\|1\|/.test(n))));
  const names = (await cached(two)).names;
  eq(names.filter(n => /\|1\|/.test(n)), [], 'nothing of version 1 is left: ' + JSON.stringify(names));
  await get(two, u + '/thing');
  await t.until(two, () => caches.keys().then(names => names.some(n => /\|2\|data$/.test(n))));
  eq(await two.evaluate(() => navigator.serviceWorker.controller.scriptURL.indexOf('v=2') > -1), true, 'the open page is handed to the new worker');
});

// the worker address / scope come from the script: xon.config({ offline: { worker, scope } })
// (xon.config.offline is set directly as well, for a core that does not store the option yet)
const CONF = o => 'xon.config({ offline: ' + JSON.stringify(o) + ' }); if (!xon.config.offline) xon.config.offline = ' + JSON.stringify(o) + ';';

test('OFFLINE a worker in a sub-folder (named from the script) cannot serve the site: the error says what to do; with Service-Worker-Allowed it works', async t => {
  const source = fs.readFileSync(path.join(B.ROOT, 'parts', 'xon.sw.js'), 'utf8');
  t.fragment('/js/a/xon.sw.js', source, { type: 'application/javascript' });
  t.fragment('/js/b/xon.sw.js', source, { type: 'application/javascript', headers: { 'service-worker-allowed': '/' } });
  const bad = await t.page('<p>x</p>', { htmlAttrs: 'data-offline', script: CONF({ worker: '/js/a/xon.sw.js' }) });
  eq(await ready(t, bad), null, 'ready answers null');
  const errors = await offlineErrors(bad);
  assert(errors.length === 1 && /^XON663/.test(errors[0]) && /Service-Worker-Allowed: \//.test(errors[0]) && /root of the site/.test(errors[0]), JSON.stringify(errors));
  await bad.close();
  const good = await t.page('<p>x</p>', { htmlAttrs: 'data-offline', script: CONF({ worker: '/js/b/xon.sw.js', scope: '/' }) });
  const r = await ready(t, good);
  eq([r.scope, r.controlled], [B.BASE + '/', true]);
  const off = await t.page('<p>x</p>', { htmlAttrs: 'data-offline', script: CONF({ worker: 'https://example.com/xon.sw.js' }) });
  eq(await ready(t, off), null);
  assert((await offlineErrors(off)).some(m => /^XON660/.test(m)), 'a worker on another site is refused');
});

const FORM = (u, extra) => '<form id="f" action="' + u + '/save" method="post" data-show-result-in="out"' + (extra || '') + '><label>Title <input id="title" name="title"></label><button id="go" name="via" value="button">Save</button></form>' +
  '<p id="out"></p><p id="st" data-offline-status></p>';
const EVENTS = "window.seen = []; ['xon:offline-queued', 'xon:offline-sent', 'xon:offline-failed'].forEach(function (n) { document.addEventListener(n, function (e) { window.seen.push([n.slice(12), e.target.id || e.target.nodeName, e.detail.status === undefined ? '' : e.detail.status, e.detail.count]); }); });";

test('OFFLINE a form submitted without a network is stored, shown as pending, and sent in order when the network is back', async t => {
  const u = uniq();
  t.fragment(u + '/save', (req, url, hit) => '<b class="saved">saved ' + field(hit.body, 'title') + '</b>', { headers: { 'x-xon-fragment': '1' } });
  const page = await t.page(FORM(u), { htmlAttrs: 'data-offline', head: '<meta name="xon-session" content="session-1">', script: "xon.http.allowWrites('" + u + "/save'); xon.security.setCsrfToken('token-old');" + EVENTS });
  await ready(t, page);
  eq(await state(page), ['online', '', 'status'], 'online and nothing to say');
  await goOffline(page);
  await t.until(page, () => document.getElementById('st').getAttribute('data-state') === 'offline');
  eq((await state(page))[1], 'You are offline.');
  await page.fill('#title', 'first'); await page.click('#go');
  await t.until(page, () => window.seen.length === 1);
  await page.fill('#title', 'second'); await page.focus('#title'); await page.keyboard.press('Enter'); // the keyboard is a person too
  await t.until(page, () => window.seen.length === 2);
  eq(t.hitsFor(new RegExp(u + '/save')).length, 0, 'nothing was sent');
  eq(await state(page), ['offline', 'You are offline. 2 changes will be sent when you are back online.', 'status']);
  eq(await page.evaluate(() => [document.getElementById('out').textContent, document.getElementById('f').getAttribute('data-offline-queued'), document.getElementById('go').disabled, document.documentElement.getAttribute('data-offline-state')]),
    ['Saved on this device. It will be sent when you are back online.', '2', false, 'offline']);
  const q = await queue(page);
  eq(q.map(r => [r.url, r.method, JSON.stringify(r.fields)]), [[u + '/save', 'POST', '[["title","first"],["via","button"]]'], [u + '/save', 'POST', '[["title","second"],["via","button"]]']]);
  assert(UUID.test(q[0].key) && UUID.test(q[1].key) && q[0].key !== q[1].key, 'each submission has its own idempotency key');
  eq(await offlineErrors(page), [], 'queueing is not an error');
  eq(await page.evaluate(() => window.__errors.length), 0, 'and the core reported no failed request');
  // the token changes while the person is offline, in the SAME session (<meta name="xon-session"> unchanged): the replay uses the new one
  await page.evaluate(() => xon.security.setCsrfToken('token-new'));
  await goOnline(page);
  await t.until(page, () => window.seen.length === 4);
  const sent = t.hitsFor(new RegExp(u + '/save'));
  eq(sent.map(h => [h.method, field(h.body, 'title'), h.headers['x-xon-replayed'], h.headers['x-csrf-token'], h.headers['x-xon-fragment']]),
    [['POST', 'first', '1', 'token-new', '1'], ['POST', 'second', '1', 'token-new', '1']], 'in order, marked as a replay, with the fresh CSRF token of the same session');
  eq(sent.map(h => h.headers['x-xon-idempotency-key']), q.map(r => r.key), 'the idempotency key is the stored one');
  eq(await page.evaluate(() => window.seen), [['queued', 'f', '', 1], ['queued', 'f', '', 2], ['sent', 'f', 200, 1], ['sent', 'f', 200, 0]], 'events bubble from the form');
  eq(await state(page), ['online', 'You are back online.', 'status']);
  eq(await page.evaluate(() => [document.querySelector('#out .saved').textContent, document.getElementById('f').hasAttribute('data-offline-queued')]), ['saved second', false], 'the marked fragment of the answer is shown');
  eq(await queue(page), []);
});

test('OFFLINE the symbol spelling (@submit#post:) is queued the same way; the queue stops at the first failure and keeps what the server could not take', async t => {
  const u = uniq();
  let mode = 'down';
  t.fragment(u + '/save', () => mode === 'down' ? 'try later' : 'ok', { type: 'text/plain', status: 200, headers: {} });
  const page = await t.page('<form id="f" data-xon="@submit#post:' + u + '/save~>#out"><input id="title" name="title"><button id="go">Save</button></form><p id="out"></p><p id="st" data-offline-status data-offline-text-pending="{count} waiting" data-offline-text-online="All sent"></p>',
    { htmlAttrs: 'data-offline', script: "xon.http.allowWrites('" + u + "');" + EVENTS });
  await ready(t, page);
  await goOffline(page);
  for (const v of ['a', 'b', 'c']) { await page.fill('#title', v); await page.click('#go'); }
  await t.until(page, () => window.seen.length === 3);
  eq((await queue(page)).length, 3);
  // the server is in trouble when the network returns
  const route = B.BASE + u + '/save';
  await page.context().route(route, r => r.fulfill({ status: 503, body: 'down' }));
  await goOnline(page);
  await t.until(page, () => window.seen.length === 4);
  await page.waitForTimeout(200);
  eq(await page.evaluate(() => window.seen[3]), ['failed', 'f', 503, 3], 'one failure is reported');
  eq((await queue(page)).length, 3, 'nothing was dropped and nothing after the failure was tried');
  eq(await state(page), ['pending', '3 waiting', 'status'], 'online, but changes are still waiting (author text)');
  // a refusal (4xx) is final: that one is removed, the run stops
  await page.context().unroute(route);
  await page.context().route(route, r => r.fulfill({ status: 422, body: 'bad title' }));
  eq(await page.evaluate(() => xon.parts.offline.flush()), false);
  eq(await page.evaluate(() => window.seen[4]), ['failed', 'f', 422, 2]);
  eq((await queue(page)).map(r => r.fields[0][1]), ['b', 'c']);
  assert((await offlineErrors(page)).some(m => /^XON657/.test(m)), 'the refusal is reported');
  // the server is well again
  await page.context().unroute(route);
  mode = 'up';
  eq(await page.evaluate(() => xon.parts.offline.flush()), true);
  eq(t.hitsFor(new RegExp(u + '/save')).map(h => field(h.body, 'title')), ['b', 'c'], 'the rest goes out in order');
  eq(await state(page), ['online', 'All sent', 'status']);
  eq(await page.textContent('#out'), 'ok', 'an unmarked answer is shown as text');
});

test('OFFLINE what an earlier visit left behind is sent by the next page that allows the address - and only by such a page', async t => {
  const u = uniq();
  t.fragment(u + '/save', 'ok', { type: 'text/plain' });
  const page = await t.page(FORM(u), { htmlAttrs: 'data-offline', script: "xon.http.allowWrites('" + u + "/save');" + EVENTS });
  await ready(t, page);
  await goOffline(page);
  await page.fill('#title', 'kept'); await page.click('#go');
  await t.until(page, () => window.seen.length === 1);
  await page.close(); // the person closes the tab while offline
  await goOnline(page); // the network comes back while no page is open (the closed page still names its context)
  const ctx = t;
  // back online on a page that does NOT allow the address: nothing is sent, the submission stays
  const other = await ctx.page('<p id="st" data-offline-status></p>', { htmlAttrs: 'data-offline', script: EVENTS });
  await ready(t, other);
  await t.until(other, () => document.getElementById('st').getAttribute('data-state') === 'pending');
  eq(await other.evaluate(() => xon.parts.offline.flush()), false);
  eq(t.hitsFor(new RegExp(u + '/save')).length, 0, 'a page that did not allow the address sends nothing');
  assert((await offlineErrors(other)).some(m => /^XON656/.test(m) && m.indexOf('allowWrites') > -1), 'and says what is missing');
  eq((await state(other))[1], '1 change is waiting to be sent.');
  // a page that allows it: sent at once, with the event on the document (the form is gone)
  const again = await ctx.page('<p id="st" data-offline-status></p>', { htmlAttrs: 'data-offline', script: "xon.http.allowWrites('" + u + "/save');" + EVENTS });
  await t.until(again, () => window.seen.length === 1);
  eq(await again.evaluate(() => window.seen[0]), ['sent', '#document', 200, 0]);
  const hit = t.hitsFor(new RegExp(u + '/save'));
  eq([hit.length, hit[0].headers['x-xon-replayed'], UUID.test(hit[0].headers['x-xon-idempotency-key'])], [1, '1', true]);
});

test('OFFLINE never queued: a form with a password field, a form to an address the page did not allow, a submit no person made', async t => {
  const u = uniq();
  t.fragment(u + '/login', 'ok', { type: 'text/plain' });
  t.fragment(u + '/save', 'ok', { type: 'text/plain' });
  t.fragment(u + '/elsewhere', 'ok', { type: 'text/plain' });
  const page = await t.page(
    '<form id="login" action="' + u + '/login" method="post" data-show-result-in="o1"><input name="user" id="user"><input type="password" name="pw" id="pw"><button id="b1">Sign in</button></form><p id="o1"></p>' +
    '<form id="card" action="' + u + '/save" method="post" data-show-result-in="o1"><input name="n" autocomplete="cc-number"><button id="b4">Pay</button></form>' +
    '<form id="other" action="' + u + '/elsewhere" method="post" data-show-result-in="o2"><input name="a" value="1"><button id="b2">Send</button></form><p id="o2"></p>' +
    '<form id="auto" action="' + u + '/save" method="post" data-show-result-in="o3"><input name="a" value="1"><button id="b3">Send</button></form><p id="o3"></p><p id="st" data-offline-status></p>', {
    htmlAttrs: 'data-offline',
    script: "xon.http.allowWrites('" + u + "/login', '" + u + "/save');" + EVENTS +
      // the browser would send #other the normal way (a page load): note that nobody took the event, then stop the navigation of the test page
      "window.native = []; window.addEventListener('submit', function (e) { if (!e.defaultPrevented) { window.native.push(e.target.id); e.preventDefault(); } });" +
      // a script submits a form the moment the network goes away: no person did that
      "window.addEventListener('offline', function () { var f = document.getElementById('auto'); f.requestSubmit(); f.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); window.scripted = true; });"
  });
  await ready(t, page);
  await goOffline(page);
  await t.until(page, () => window.scripted === true);
  await page.waitForTimeout(150);
  eq((await queue(page)).length, 0, 'requestSubmit() and a dispatched submit event are not a person: not queued');
  await page.fill('#user', 'ada'); await page.fill('#pw', 'secret'); await page.click('#b1');
  await page.click('#b4');
  await page.click('#b2');
  await page.waitForTimeout(250);
  eq(await queue(page), [], 'nothing is stored');
  eq(await page.evaluate(() => window.seen), [], 'no queued event');
  eq(await page.evaluate(() => window.native), ['other'], 'the form to an address outside allowWrites is left to the browser');
  const errors = await offlineErrors(page);
  eq(errors.filter(m => /^XON651/.test(m)).length, 2, 'the password form and the card form each say why they were not saved: ' + JSON.stringify(errors));
  eq((await state(page))[1], 'You are offline.', 'nothing is pending');
  eq(await page.evaluate(() => indexedDB.databases().then(async list => { let k = 0; for (const d of list) if (/^xon-offline/.test(d.name)) k += await new Promise(res => { const o = indexedDB.open(d.name); o.onsuccess = () => { const c = o.result.transaction('queue').objectStore('queue').count(); c.onsuccess = () => res(c.result); }; }); return k; })), 0, 'IndexedDB holds no record (so no password either)');
  await goOnline(page);
  await page.waitForTimeout(300);
  eq(t.hits.filter(h => h.headers['x-xon-replayed']).length - t.hits.filter(h => h.headers['x-xon-replayed'] && h.path.indexOf(u) !== 0).length, 0, 'and nothing is replayed later');
});

test('OFFLINE a record that was put into the storage by something else is thrown away, never sent', async t => {
  const u = uniq();
  t.fragment(u + '/save', 'ok', { type: 'text/plain' });
  const page = await t.page('<p id="st" data-offline-status></p>', { htmlAttrs: 'data-offline', script: "xon.http.allowWrites('" + u + "/save');" + EVENTS });
  await ready(t, page);
  await page.evaluate(a => new Promise(res => {
    const o = indexedDB.open('xon-offline');
    o.onsuccess = () => {
      const tx = o.result.transaction('queue', 'readwrite'), s = tx.objectStore('queue');
      s.add({ key: '11111111-1111-4111-8111-111111111111', url: 'https://evil.example/steal', method: 'POST', fields: [['a', '1']], headers: {} });            // another site
      s.add({ key: '22222222-2222-4222-8222-222222222222', url: a + '/save', method: 'GET', fields: [['a', '1']], headers: {} });                              // not a write
      s.add({ key: 'not-a-key', url: a + '/save', method: 'POST', fields: [['a', '1']], headers: {} });                                                        // bad key
      s.add({ key: '33333333-3333-4333-8333-333333333333', url: a + '/save', method: 'POST', fields: [['a', { evil: 1 }]], headers: {} });                     // a field that is not text
      s.add({ key: '44444444-4444-4444-8444-444444444444', url: a + '/save', method: 'POST', fields: [['a', 'good']], headers: { 'X-CSRF-Token': 'forged', Cookie: 'x', 'X-Xon-Fragment': '1' } });
      tx.oncomplete = res;
    };
  }), u);
  eq(await page.evaluate(() => xon.parts.offline.flush()), true);
  // the fifth is well-formed but carries no origin / session / checksum: something other than this part wrote it
  eq(t.hitsFor(new RegExp(u + '/save')).length, 0, 'no foreign record was sent');
  eq((await offlineErrors(page)).filter(m => /^XON655/.test(m)).length, 5);
  eq(t.hitsFor(/steal/).length, 0);
  eq(await queue(page), []);
});

test('OFFLINE status texts can be replaced; clear() forgets the queue; clear("cache") empties the caches; installPrompt() answers "unavailable" when the browser offers nothing', async t => {
  const u = uniq();
  t.fragment(u + '/save', 'ok', { type: 'text/plain' });
  t.fragment(u + '/thing', 'thing', { type: 'text/plain', headers: PUBTXT });
  const page = await t.page(FORM(u, ' data-offline-text-queued="Zapisano."').replace('data-offline-status', 'data-offline-status aria-live="polite" data-offline-text-offline="Brak sieci ({count})"'),
    { htmlAttrs: 'data-offline data-offline-save="all" data-offline-text-online="Online"', script: "xon.http.allowWrites('" + u + "/save');" + EVENTS });
  await ready(t, page);
  eq(await state(page), ['online', 'Online', null], 'text from the data-offline element; an element with aria-live keeps its own role');
  await get(page, u + '/thing');
  await t.until(page, () => caches.keys().then(async names => { for (const n of names) if (/data$/.test(n) && (await (await caches.open(n)).keys()).length) return true; return false; }));
  await goOffline(page);
  await page.fill('#title', 'x'); await page.click('#go');
  await t.until(page, () => window.seen.length === 1);
  eq([(await state(page))[1], await page.textContent('#out')], ['Brak sieci (1)', 'Zapisano.']);
  eq(await page.evaluate(() => xon.parts.offline.clear()), true);
  eq([(await queue(page)).length, (await state(page))[1], await page.evaluate(() => document.getElementById('f').hasAttribute('data-offline-queued'))], [0, 'Brak sieci (0)', false]);
  eq((await get(page, u + '/thing')).from, 'cache');
  await page.evaluate(() => xon.parts.offline.clear('cache'));
  eq((await get(page, u + '/thing')).failed, true, 'the saved copies are gone');
  await goOnline(page);
  await page.waitForTimeout(200);
  eq(t.hitsFor(new RegExp(u + '/save')).length, 0, 'a cleared queue sends nothing');
  eq(await page.evaluate(() => xon.parts.offline.installPrompt()), 'unavailable');
  eq(await page.evaluate(() => [xon.parts.offline.canInstall(), typeof xon.parts.offline.update]), [false, 'function']);
  eq(await page.evaluate(() => xon.parts.offline.update()), true);
});

test('OFFLINE S2-03 data-offline in inserted content never starts a worker; markup cannot name the worker file or its scope', async t => {
  const u = uniq();
  t.fragment(u + '/evil.js', 'self.addEventListener("fetch", function () {});', { type: 'application/javascript', headers: { 'service-worker-allowed': '/' } });
  t.fragment(u + '/frag', '<div id="planted" data-offline="' + u + '/evil.js" data-offline-scope="' + u + '/">planted</div>', { headers: { 'x-xon-fragment': '1' } });
  const page = await t.page('<div id="box" data-load="' + u + '/frag"></div>');
  await t.until(page, () => !!document.getElementById('planted'));
  await t.until(page, () => !!(window.xon.parts && window.xon.parts.offline), null, 4000);
  await page.waitForTimeout(400);
  eq(await page.evaluate(() => navigator.serviceWorker.getRegistrations().then(l => l.length)), 0, 'no worker was registered from a fragment');
  assert((await offlineErrors(page)).some(m => /^XON665/.test(m)), 'the refusal is reported: ' + JSON.stringify(await offlineErrors(page)));
  eq(t.hitsFor(new RegExp(u + '/evil\\.js')).length, 0, 'the planted script was never requested');
  // on <html>, a value is not a worker address: the fixed worker is used and the author is told
  const other = await t.page('<p>x</p>', { htmlAttrs: 'data-offline="' + u + '/evil.js" data-offline-scope="' + u + '/"' });
  const r = await ready(t, other);
  assert(r && r.script.indexOf(B.BASE + '/xon.sw.js?') === 0 && r.scope === B.BASE + '/', 'the fixed worker, the default scope: ' + JSON.stringify(r));
  eq((await offlineErrors(other)).filter(m => /^XON666/.test(m)).length, 2, 'both attributes are reported as ignored');
  eq(t.hitsFor(new RegExp(u + '/evil\\.js')).length, 0);
});

test('OFFLINE S2-16 the worker is registered through a Trusted Types policy (require-trusted-types-for)', async t => {
  // the core's policy is used when the core exposes it (xon._.scriptURL); otherwise the part's own "xon-offline" policy
  const tt = "script-src 'self'; object-src 'none'; base-uri 'self'; require-trusted-types-for 'script'; trusted-types xon xon-offline";
  t.fragment('/tt1', doc('<p>tt</p>', 'data-offline'), { headers: { 'cache-control': 'no-store', 'content-security-policy': tt } });
  const page = await t.page('<p>start</p>');
  await page.goto(B.BASE + '/tt1');
  const r = await ready(t, page);
  assert(r && r.script.indexOf(B.BASE + '/xon.sw.js?') === 0, 'registered under Trusted Types: ' + JSON.stringify(r) + ' ' + JSON.stringify(await offlineErrors(page)));
  eq(await offlineErrors(page), []);
  eq(t.pageErrors, []);
  // the core's own policy alone ("trusted-types xon") is enough when the core hands it to the parts
  if (await page.evaluate(() => typeof (xon._ && xon._.scriptURL) === 'function')) {
    t.fragment('/tt2', doc('<p>tt</p>', 'data-offline'), { headers: { 'cache-control': 'no-store', 'content-security-policy': tt.replace(' xon-offline', '') } });
    const p2 = await t.page('<p>start</p>');
    await p2.goto(B.BASE + '/tt2');
    assert(await ready(t, p2), 'registered with the core policy only');
  }
});

test('OFFLINE S2-10 a saved form is sent only in the session it was made in: another session throws it away (XON659), never sends it', async t => {
  const u = uniq();
  t.fragment(u + '/save', 'ok', { type: 'text/plain' });
  const make = (sess, token) => t.page(FORM(u), { htmlAttrs: 'data-offline', head: sess ? '<meta name="xon-session" content="' + sess + '">' : '',
    script: "xon.http.allowWrites('" + u + "/save');" + (token ? "xon.security.setCsrfToken('" + token + "');" : '') + EVENTS });
  // 1. signed in as A, a form is queued; the next page is signed in as B
  const a = await make('user-a');
  await ready(t, a);
  await goOffline(a);
  await a.fill('#title', 'from A'); await a.click('#go');
  await t.until(a, () => window.seen.length === 1);
  const stored = await a.evaluate(() => new Promise(res => { const o = indexedDB.open('xon-offline'); o.onsuccess = () => { const q = o.result.transaction('queue').objectStore('queue').getAll(); q.onsuccess = () => res(q.result[0]); }; }));
  eq([stored.origin, /^meta:[0-9a-f]{16}$/.test(stored.session), /^[0-9a-f]{16}$/.test(stored.sum), JSON.stringify(stored).indexOf('user-a')], [B.BASE, true, true, -1], 'origin + a HASH of the session are stored, not the value');
  await a.close();
  await goOnline(a);
  const b = await make('user-b');
  await ready(t, b);
  await t.until(b, () => xon.parts.offline.queue().then(q => q.length === 0));
  await b.waitForTimeout(200);
  eq(t.hitsFor(new RegExp(u + '/save')).length, 0, 'the form of A was never sent with the session of B');
  await b.close(); // (an open tab of another session would throw the next record away itself)
  // 2. no <meta name="xon-session">: the CSRF token is the session. A new token = a new session.
  const c = await make(null, 'tok-1');
  await ready(t, c);
  await goOffline(c);
  await c.fill('#title', 'old token'); await c.click('#go');
  await t.until(c, () => window.seen.length === 1);
  await c.evaluate(() => xon.security.setCsrfToken('tok-2'));
  await goOnline(c);
  await t.until(c, () => window.seen.length === 2);
  eq(await c.evaluate(() => [window.seen[1][0], window.seen[1][3]]), ['failed', 0]);
  assert((await offlineErrors(c)).some(m => /^XON659/.test(m)), 'reported as thrown away');
  eq(t.hitsFor(new RegExp(u + '/save')).length, 0, 'not sent');
  // 3. a record of the same session whose content was changed afterwards: the checksum no longer fits
  await goOffline(c);
  await c.fill('#title', 'mine'); await c.click('#go');
  await t.until(c, () => window.seen.length === 3);
  await c.evaluate(() => new Promise(res => { const o = indexedDB.open('xon-offline'); o.onsuccess = () => { const s = o.result.transaction('queue', 'readwrite').objectStore('queue'); const q = s.getAll(); q.onsuccess = () => { const r = q.result[0]; r.fields[0][1] = 'changed'; s.put(r).onsuccess = res; }; }; }));
  await goOnline(c);
  await t.until(c, () => xon.parts.offline.queue().then(q => q.length === 0));
  await c.waitForTimeout(200);
  eq(t.hitsFor(new RegExp(u + '/save')).length, 0, 'a changed record is not sent');
  assert((await offlineErrors(c)).some(m => /^XON655/.test(m)));
});

test('OFFLINE S2-11 sign-out: the "xon:signout" event empties the queue and every saved copy; a new session at page start does the same', async t => {
  const u = uniq();
  t.fragment(u + '/save', 'ok', { type: 'text/plain' });
  t.fragment(u + '/mine', 'my account', { type: 'text/plain', headers: { 'cache-control': 'private, max-age=0' } });
  const page = await t.page(FORM(u), { htmlAttrs: 'data-offline data-offline-pages="' + u + '/mine"', head: '<meta name="xon-session" content="s-1">', script: "xon.http.allowWrites('" + u + "/save');" + EVENTS });
  await ready(t, page);
  await t.until(page, () => caches.keys().then(async n => { for (const k of n) if ((await (await caches.open(k)).keys()).length) return true; return false; }));
  await goOffline(page);
  await page.fill('#title', 'x'); await page.click('#go');
  await t.until(page, () => window.seen.length === 1);
  await page.evaluate(() => document.dispatchEvent(new CustomEvent('xon:signout')));
  await t.until(page, () => caches.keys().then(n => n.filter(k => k.indexOf('xon-offline|') === 0).length === 0).then(empty => empty && xon.parts.offline.queue().then(q => q.length === 0)));
  await goOnline(page);
  // the listed (personal) page is saved again for s-1; then a page of another session opens
  await page.evaluate(() => xon.parts.offline.ready.then(r => new Promise(res => { const c = new MessageChannel(); c.port1.onmessage = res; r.active.postMessage({ type: 'xon:precache' }, [c.port2]); })));
  eq((await cached(page)).kept, [u + '/mine']);
  const next = await t.page('<p>signed in as someone else</p>', { htmlAttrs: 'data-offline', head: '<meta name="xon-session" content="s-2">' });
  await t.until(next, () => !!(window.xon.parts && window.xon.parts.offline));
  await t.until(next, () => caches.keys().then(async n => { for (const k of n) if ((await (await caches.open(k)).keys()).some(r => r.url.indexOf('/mine') > -1)) return false; return true; }));
  eq(((await cached(next)).kept || []).indexOf(u + '/mine'), -1, 'the copy saved for the other session is gone');
});

test('OFFLINE data-offline-save="all": other addresses are saved only when the server says Cache-Control: public', async t => {
  const u = uniq();
  t.fragment(u + '/pub', 'public', { type: 'text/plain', headers: PUBTXT });
  t.fragment(u + '/plain', 'no word on it', { type: 'text/plain', headers: { 'cache-control': 'max-age=0' } });
  t.fragment(u + '/pubcookie', 'public but by cookie', { type: 'text/plain', headers: Object.assign({ vary: 'Cookie' }, PUBTXT) });
  const page = await t.page('<p>x</p>', { htmlAttrs: 'data-offline data-offline-save="all"' });
  await ready(t, page);
  for (const name of ['pub', 'plain', 'pubcookie']) await get(page, u + '/' + name);
  await t.until(page, a => caches.keys().then(async names => { for (const n of names) if (await (await caches.open(n)).match(a)) return true; return false; }), u + '/pub');
  await page.waitForTimeout(200);
  eq((await cached(page)).data, [u + '/pub'], 'only the public answer');
});

B.start().then(() => run({ label: 'browser/offline (' + B.BUILD + ')', context: async x => { down = false; return B.context(x); }, after: B.stop }));
