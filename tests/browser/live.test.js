// The part "live" (parts/xon.live.js): data-live (Server-Sent Events), data-live-ws (WebSocket), xon.parts.live.connect
// and the cross-tab sync of xon.data(name, value, { sync: true }).
// The streams are real: the fixture server keeps the response open and the test writes events over time.
const crypto = require('crypto');
const { test, run, assert, eq } = require('../lib/harness');
const B = require('../lib/browser');

let seq = 0;
const unique = name => '/ev/' + name + (++seq);
const frame = (data, event, id) => (event ? 'event: ' + event + '\n' : '') + (id ? 'id: ' + id + '\n' : '') + String(data).split('\n').map(l => 'data: ' + l).join('\n') + '\n\n';
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function waitFor(fn, what, timeout) {
  const end = Date.now() + (timeout || 4000);
  while (!fn()) { if (Date.now() > end) throw new Error('timed out waiting for ' + what); await sleep(20); }
}
/** a Server-Sent Events endpoint the test writes to */
function sse(t, path, onOpen) {
  const clients = [];
  t.fragment(path, '', { stream: (req, res, url, hit) => {
    const c = { req, res, hit, url, at: Date.now(), closed: false, n: clients.length + 1 };
    clients.push(c);
    req.on('close', () => { c.closed = true; });
    if (onOpen && onOpen(c) === false) return;
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', 'access-control-allow-origin': '*' });
    res.write(': hello\n\n');
  } });
  const api = {
    clients,
    open: () => clients.filter(c => !c.closed),
    send(data, event, id) { api.open().forEach(c => c.res.write(frame(typeof data === 'string' ? data : JSON.stringify(data), event, id))); },
    ready: n => waitFor(() => api.open().length >= (n || 1), 'the page to open ' + path)
  };
  return api;
}
/** a WebSocket endpoint: the RFC 6455 handshake and unmasked text frames, nothing more */
function wsEndpoint(t, path) {
  const clients = [];
  t.fragment(path, '', { upgrade: (req, socket, head, hit) => {
    const accept = crypto.createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
    socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n');
    const c = { socket, hit, closed: false, opcodes: [], at: Date.now(),
      send(data) { const p = Buffer.from(typeof data === 'string' ? data : JSON.stringify(data)); socket.write(Buffer.concat([p.length < 126 ? Buffer.from([0x81, p.length]) : Buffer.from([0x81, 126, p.length >> 8, p.length & 255]), p])); },
      drop() { socket.destroy(); } };
    socket.on('data', d => c.opcodes.push(d[0] & 0x0f));
    socket.on('close', () => { c.closed = true; });
    socket.on('error', () => { c.closed = true; });
    clients.push(c);
  } });
  return { clients, open: () => clients.filter(c => !c.closed), ready: n => waitFor(() => clients.filter(c => !c.closed).length >= (n || 1), 'the page to open ' + path) };
}
const errors = page => page.evaluate(() => window.__errors.map(e => e.message));
const store = (page, name) => page.evaluate(n => { xon.flush(); return JSON.parse(JSON.stringify(xon.data(n))); }, name);
const state = (page, sel) => page.evaluate(s => document.querySelector(s).getAttribute('data-live-state'), sel);

test('LIVE data-live-into: set / merge / push / remove messages keep the named store (and what shows it) current', async t => {
  const path = unique('cart'), s = sse(t, path);
  const page = await t.page(`<div id="live" data-live="${path}" data-live-into="cart"></div><p id="count" data-text="cart.count"></p><p id="first" data-text="cart.items.0.name"></p>`, {
    script: `xon.data('cart', { count: 0, user: { name: 'Ada', role: 'guest' }, items: [{ id: 1, name: 'tea' }], flags: { a: 1, b: 2 } }); xon.data('todos', ['one']);`
  });
  await s.ready();
  await t.until(page, () => document.getElementById('live').getAttribute('data-live-state') === 'open');
  s.send({ set: { count: 3, 'user.name': 'Grace', 'deep.new.value': true, 'items.0.name': 'green tea' } });
  await t.until(page, () => xon.data('cart').count === 3);
  eq(await store(page, 'cart'), { count: 3, user: { name: 'Grace', role: 'guest' }, items: [{ id: 1, name: 'green tea' }], flags: { a: 1, b: 2 }, deep: { new: { value: true } } });
  eq(await page.evaluate(() => [count.textContent, first.textContent]), ['3', 'green tea'], 'the page follows the store');
  s.send({ merge: { user: { role: 'admin' }, flags: { c: 3 }, count: 4 } });
  await t.until(page, () => xon.data('cart').count === 4);
  eq((await store(page, 'cart')).user, { name: 'Grace', role: 'admin' }, 'merge keeps what it does not mention');
  eq((await store(page, 'cart')).flags, { a: 1, b: 2, c: 3 });
  s.send({ push: { items: { id: 2, name: 'milk' }, 'fresh.list': 'first' } });
  await t.until(page, () => xon.data('cart').items.length === 2);
  eq((await store(page, 'cart')).items, [{ id: 1, name: 'green tea' }, { id: 2, name: 'milk' }]);
  eq((await store(page, 'cart')).fresh, { list: ['first'] }, 'push makes the list when there is none');
  s.send({ push: { items: { id: 3, name: 'jam' } } }); s.send({ remove: { items: 0 } });
  await t.until(page, () => xon.data('cart').items.length === 2 && xon.data('cart').items[0].id === 2);
  s.send({ remove: { items: { id: 3 }, flags: 'a' } });
  await t.until(page, () => xon.data('cart').items.length === 1);
  const end = await store(page, 'cart');
  eq(end.items, [{ id: 2, name: 'milk' }], 'remove by position and by matching fields'); eq(end.flags, { b: 2, c: 3 }, 'remove a key of an object');
  // several operations in one message: set, merge, push, remove - in that order
  s.send({ remove: { items: 0 }, push: { items: { id: 9, name: 'nine' } }, set: { items: [] } });
  await t.until(page, () => xon.data('cart').items.length === 0);
  eq(await page.evaluate(() => [live.hasAttribute('aria-live'), live.hasAttribute('aria-busy'), live.textContent]), [false, false, ''], 'a store-only element is not a live region');
  eq(await errors(page), []);
  eq(s.clients.length, 1);
});

test('LIVE xon.parts.live.connect(url, { data, max, message, state }) is the script form; a list store takes push / remove with the path ""', async t => {
  const path = unique('api'), s = sse(t, path);
  const page = await t.page(`<p id="n" data-text="todos.length"></p>`, {
    script: `xon.data('todos', ['one']); window.seen = []; window.states = [];
      xon.part('live').then(function (live) { window.handle = live.connect('${path}', { data: 'todos', max: 3, message: function (m) { seen.push(Object.keys(m).join()); }, state: function (s) { states.push(s); } }); });`
  });
  await s.ready();
  await t.until(page, () => window.handle && window.handle.state === 'open');
  for (const item of ['two', 'three', 'four']) s.send({ push: { '': item } });
  await t.until(page, () => window.seen.length === 3);
  eq(await store(page, 'todos'), ['two', 'three', 'four'], 'max keeps the newest three');
  s.send({ remove: { '': 0 } });
  await t.until(page, () => xon.data('todos').length === 2);
  s.send({ merge: { x: 1 } });
  await t.until(page, () => window.__errors.length === 1);
  assert(/XON622/.test((await errors(page))[0]), 'merge into a list is refused: ' + (await errors(page))[0]);
  eq(await page.evaluate(() => [window.states.join(), window.handle.url.replace(location.origin, ''), xon.parts.live.state(window.handle.url)]), ['connecting,open', path, 'open']);
  await page.evaluate(() => window.handle.close());
  await waitFor(() => s.open().length === 0, 'the stream to close');
  eq(await page.evaluate(() => [window.handle.state, xon.parts.live.state(window.handle.url)]), ['closed', 'closed']);
});

test('LIVE event "fragment": HTML goes in sanitized - no <script>, no onclick, data-xon is bound and calls only offered functions', async t => {
  const path = unique('news'), s = sse(t, path);
  const page = await t.page(`<section id="news" data-live="${path}">loading</section>`, {
    script: `window.calls = []; window.evil = function () { window.pwned = 'evil'; }; xon.use(function hello(name) { calls.push(name); });
      document.addEventListener('xon:live', function (e) { (window.events = window.events || []).push(e.detail.state); });`,
    csp: "script-src 'self'; object-src 'none'; require-trusted-types-for 'script'; trusted-types xon"
  });
  eq(await page.evaluate(() => [news.getAttribute('aria-live')]), ['polite']);
  await s.ready();
  await t.until(page, () => news.getAttribute('data-live-state') === 'open');
  eq(await page.evaluate(() => news.hasAttribute('aria-busy')), false, 'aria-busy only while first connecting');
  s.send(`<script>window.pwned = 'script'</script><img src="/nope.png" onerror="window.pwned = 'onerror'"><b id="x" onclick="window.pwned = 'onclick'">hi</b>
<button id="ok" data-xon="@click$hello('ada')">ok</button><button id="bad" data-xon="@click$evil()">bad</button><a id="js" href="javascript:window.pwned='href'">link</a><p id="auto" data-xon="@load$hello('by itself')">auto</p>`, 'fragment');
  await page.waitForSelector('#ok');
  await page.click('#x'); await page.click('#ok'); await page.click('#bad'); await page.click('#js').catch(() => {});
  await sleep(150);
  const r = await page.evaluate(() => ({ pwned: window.pwned, calls: window.calls, script: !!news.querySelector('script'), onclick: x.hasAttribute('onclick'), onerror: news.querySelector('img') ? news.querySelector('img').hasAttribute('onerror') : false, text: news.textContent.indexOf('loading') }));
  eq(r, { calls: ['ada'], script: false, onclick: false, onerror: false, text: -1 });
  const errs = await errors(page);
  assert(errs.some(m => /evil/.test(m)), 'a function the page did not offer is refused and reported: ' + JSON.stringify(errs));
  const AUTO = B.codes('by itself');   // built files carry only the code, the source carries the text
  // S2-08: the @load token is taken out before binding (XON632) - it never even reaches the auto check
  assert(errs.some(m => /XON632/.test(m)) && !(await page.evaluate(() => document.getElementById('auto').hasAttribute('data-xon'))), 'a function in a fragment does not run by itself: ' + JSON.stringify(errs));
  // a message without the event name "fragment" is never HTML: it is data, and this element named no store
  s.send('<b id="plain">not a fragment</b>');
  s.send(`<i id="second">second</i>`, 'fragment');
  await page.waitForSelector('#second');
  eq(await page.evaluate(() => [!!document.getElementById('plain'), !!document.getElementById('ok'), news.textContent]), [false, false, 'second'], 'default swap: the content is replaced');
  assert((await errors(page)).some(m => /XON621/.test(m)), 'a message that is not JSON is reported');
  eq(await page.evaluate(() => window.events), ['connecting', 'open'], 'xon:live events tell the page the state');
});

test('LIVE data-live-swap append / prepend with data-live-max keep the newest N; an aria-live set by the author stays', async t => {
  const path = unique('feed'), s = sse(t, path);
  const page = await t.page(`<ul id="feedA" data-live="${path}" data-live-swap="append" data-live-max="3" aria-live="off"></ul><ol id="feedP" data-live="${path}" data-live-swap="prepend" data-live-max="2"></ol>`);
  await s.ready();
  for (let i = 1; i <= 5; i++) s.send(`<li>item ${i}</li>\n`, 'fragment', String(i));
  await t.until(page, () => /item 5/.test(feedA.textContent) && /item 5/.test(feedP.textContent));
  eq(await page.evaluate(() => [[...feedA.children].map(l => l.textContent).join(), [...feedP.children].map(l => l.textContent).join(), feedA.getAttribute('aria-live'), feedP.getAttribute('aria-live')]),
    ['item 3,item 4,item 5', 'item 5,item 4', 'off', 'polite']);
  eq(s.clients.length, 1, 'two elements, one address: one connection');
  eq(await errors(page), []);
});

test('LIVE data-live-swap="morph" hands the sanitized fragment to the part "morph"; the shipped morph part keeps the element and swaps the content', async t => {
  const path = unique('morph'), s = sse(t, path);
  const page = await t.page(`<div id="m" data-live="${path}" data-live-swap="morph"><b>old</b></div>`, {
    script: `xon.part('morph', function () { return { morph: function (el, fragment) { window.morphed = (window.morphed || 0) + 1; window.sawScript = !!fragment.querySelector('script'); el.textContent = ''; el.appendChild(fragment); } }; });`
  });
  await s.ready();
  await t.until(page, () => m.getAttribute('data-live-state') === 'open');
  await sleep(50);
  s.send('<script>window.pwned = 1</script><b id="new">new</b>', 'fragment');
  await page.waitForSelector('#new');
  eq(await page.evaluate(() => [window.morphed, window.sawScript, window.pwned]), [1, false, undefined]);
  // the real morph part (it ships with XON 2.0): loaded on use, the element stays, the content is swapped, nothing reported
  const path2 = unique('morph'), s2 = sse(t, path2);
  const page2 = await t.page(`<div id="m" data-live="${path2}" data-live-swap="morph"><b>old</b></div>`);
  await s2.ready();
  await t.until(page2, () => m.getAttribute('data-live-state') === 'open');
  await page2.evaluate(() => { window.keep = m; });
  s2.send('<script>window.pwned = 1</script><b id="new">new</b>', 'fragment');
  await page2.waitForSelector('#new');
  eq(await page2.evaluate(() => [m.textContent, window.keep === m, window.pwned, !!m.querySelector('script')]), ['new', true, undefined, false]);
  eq((await errors(page2)).filter(e => /XON607/.test(e)), [], 'no "morph part missing" report');
});

test('LIVE a path into a prototype is refused; a message can never choose another store', async t => {
  const path = unique('proto'), s = sse(t, path);
  const page = await t.page(`<div id="live" data-live="${path}" data-live-into="cart"></div>`, { script: `xon.data('cart', { count: 0, list: [1, 2] }); xon.data('other', { safe: true });` });
  await s.ready();
  await t.until(page, () => live.getAttribute('data-live-state') === 'open');
  s.send('{"set": {"__proto__.polluted": 1, "constructor.prototype.polluted": 2, "a.__proto__.polluted": 3, "list.length": 0, "list.9": "hole", "count": 1}}');
  s.send('{"merge": {"constructor": {"prototype": {"polluted": 4}}, "x": 1}}');
  s.send('{"merge": {"__proto__": {"polluted": 5}, "count": 2}}');
  s.send('{"set": {"good": {"deep": {"prototype": {"polluted": 6}}}}}');
  s.send('{"push": {"__proto__": 7, "constructor.prototype.items": 8}, "remove": {"count": "__proto__", "list": "constructor"}}');
  s.send('{"store": "other", "name": "other", "into": "other", "set": {"other.safe": false, "last": true}}');
  await t.until(page, () => xon.data('cart').last === true);
  const r = await page.evaluate(() => ({ polluted: ({}).polluted, array: [].polluted, items: ({}).items, fn: (function () { }).polluted, cart: JSON.parse(JSON.stringify(xon.data('cart'))), other: JSON.parse(JSON.stringify(xon.data('other'))), protoOk: Object.getPrototypeOf(xon.reactivity.toRaw(xon.data('cart'))) === Object.prototype }));
  eq([r.polluted, r.array, r.items, r.fn, r.protoOk], [undefined, undefined, undefined, undefined, true]);
  eq(r.other, { safe: true }, 'the other store is untouched');
  eq(r.cart, { count: 2, list: [1, 2], other: { safe: false }, last: true }, 'the safe entries of a message are applied, the rest is skipped ("other.safe" is a path INSIDE cart)');
  const errs = (await errors(page)).filter(m => /XON622/.test(m));
  assert(errs.length >= 3, 'refusals are reported: ' + JSON.stringify(await errors(page)));
  eq(await page.evaluate(() => window.__errors.filter(e => /XON622/.test(e.message)).every(e => e.phase === 'security')), true);
});

test('LIVE an address on another site is refused (markup and script); a site the page listed is allowed', async t => {
  const path = unique('cross'), s = sse(t, path);
  const before = t.hitsFor(new RegExp('^' + path)).length;
  const page = await t.page(`<div id="a" data-live="${t.other}${path}"></div><div id="b" data-live="//evil.example${path}"></div><div id="c" data-live="javascript:alert(1)"></div><div id="d" data-live="/ev/../secret"></div>
    <div id="e" data-live="wss://evil.example/socket" data-live-ws></div><div id="f" data-live=""></div><div id="g" data-live="${path}" data-live-into="no such store!"></div>`, {
    script: `xon.part('live').then(function (live) { window.refused = live.connect('${t.other}${path}', { data: 'x' }); window.ready = 1; });`
  });
  await t.until(page, () => window.ready === 1 && window.__errors.length >= 8);
  await sleep(150);
  eq(t.hitsFor(new RegExp('^' + path)).length, before, 'no request left the page');
  const r = await page.evaluate(() => ({ refused: window.refused, states: ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map(id => document.getElementById(id).getAttribute('data-live-state')).join(), phases: window.__errors.map(e => e.phase + ' ' + e.message.slice(0, 6)).sort().join('|') }));
  eq(r.refused, null); eq(r.states, 'closed,closed,closed,closed,closed,closed,closed');
  eq(r.phases, 'parse XON601|parse XON603|security XON602|security XON602|security XON602|security XON602|security XON602|security XON602');
  // listed by the page: allowed
  await page.evaluate(o => { xon.config({ allowOrigins: [o.other] }); xon.data('x', {}); window.h = xon.parts.live.connect(o.other + o.path, { data: 'x' }); }, { other: t.other, path });
  await s.ready();
  s.send({ set: { ok: 1 } });
  await t.until(page, () => xon.data('x').ok === 1);
  eq(s.clients[0].hit.headers.host, t.other.replace('http://', ''));
});

test('LIVE reconnect: the browser resumes with Last-Event-ID; after that the part retries with a growing wait and says "Reconnecting…"', async t => {
  const path = unique('retry');
  const s = sse(t, path, c => {
    if (c.n === 1) { c.res.writeHead(200, { 'content-type': 'text/event-stream' }); c.res.write('retry: 60\n\n' + frame('{"set":{"n":1}}', null, '7')); setTimeout(() => c.res.end(), 80); return false; }
    if (c.n < 5) { c.res.writeHead(503, { 'content-type': 'text/plain' }); c.res.end('down'); return false; }
  });
  const page = await t.page(`<div id="live" data-live="${path}" data-live-into="st" data-live-status="stat" data-live-reconnecting="Trying again"></div><p id="stat"></p>`, {
    script: `xon.data('st', { n: 0 }); window.texts = []; window.busy = [];
      new MutationObserver(function () { texts.push(document.getElementById('stat').textContent); }).observe(document.getElementById('stat'), { childList: true, characterData: true, subtree: true });
      xon.part('live').then(function (live) { live.options.backoff = 100; });`
  });
  await waitFor(() => s.clients.length >= 5, 'five attempts', 6000);
  await t.until(page, () => live.getAttribute('data-live-state') === 'open');
  s.send({ set: { n: 5 } }, null, '8');
  await t.until(page, () => xon.data('st').n === 5);
  const c = s.clients, gaps = [c[2].at - c[1].at, c[3].at - c[2].at, c[4].at - c[3].at];
  eq(c[0].hit.headers['last-event-id'], undefined);
  eq(c[1].hit.headers['last-event-id'], '7', 'the browser\'s own reconnect sends Last-Event-ID');
  eq([2, 3, 4].map(i => c[i].url.searchParams.get('last-event-id')), ['7', '7', '7'], 'the part\'s own reconnect sends it as ?last-event-id=');
  assert(gaps[0] >= 45 && gaps[0] < 400, 'first own wait 50-100 ms: ' + gaps.join());
  assert(gaps[1] >= 95 && gaps[1] < 600, 'second own wait 100-200 ms: ' + gaps.join());
  assert(gaps[2] >= 190 && gaps[2] < 1200, 'third own wait 200-400 ms: ' + gaps.join());
  const r = await page.evaluate(() => ({ texts: window.texts, role: stat.getAttribute('role'), now: stat.textContent, busy: live.hasAttribute('aria-busy') }));
  assert(r.texts.indexOf('Trying again') > -1, 'the status element said so: ' + JSON.stringify(r.texts));
  eq([r.role, r.now, r.busy], ['status', '', false]);
  assert((await errors(page)).some(m => /XON625/.test(m)), 'a stream that keeps failing is reported once');
  eq((await errors(page)).filter(m => /XON625/.test(m)).length, 1);
});

test('LIVE event "close" from the server stops the stream for good; unknown messages are reported once', async t => {
  const path = unique('close'), s = sse(t, path);
  const page = await t.page(`<div id="live" data-live="${path}" data-live-into="st" data-xon="@xon:live$note($event)"></div><div id="nostore" data-live="${path}x"></div>`, { script: `xon.data('st', {}); window.noted = []; xon.use(function note(e) { noted.push(e.detail.state); });` });
  const s2 = sse(t, path + 'x');
  await s.ready(); await s2.ready();
  s.send({ hello: 'world' }); s.send({ nothing: 1 }); s.send('[1,2]'); s.send('"text"');
  s2.send({ set: { a: 1 } }); s2.send({ set: { a: 2 } });
  s.send({ set: { done: 1 } });
  await t.until(page, () => xon.data('st').done === 1);
  s.send('bye', 'close');
  await t.until(page, () => live.getAttribute('data-live-state') === 'closed');
  await waitFor(() => s.open().length === 0, 'the page to close the stream');
  await sleep(300);
  eq(s.clients.length, 1, 'no reconnect after close');
  eq(await page.evaluate(() => window.noted), ['connecting', 'open', 'closed'], 'data-xon="@xon:live$fn($event)" follows the state');
  const errs = await errors(page);
  eq([errs.filter(m => /XON623/.test(m)).length, errs.filter(m => /XON621/.test(m)).length, errs.filter(m => /XON624/.test(m)).length], [1, 1, 1], JSON.stringify(errs));
});

test('LIVE one connection per address; it closes when the last element that uses it leaves the page', async t => {
  const path = unique('shared'), s = sse(t, path);
  const page = await t.page(`<div id="elA" data-live="${path}"></div><div id="elB" data-live="${path}"></div><div id="elC" data-live="${path}" data-live-into="st"></div><div id="twice" data-live="${path}"></div>`, { script: `xon.data('st', {});` });
  await s.ready();
  await t.until(page, () => ['elA', 'elB', 'elC'].every(id => document.getElementById(id).getAttribute('data-live-state') === 'open'));
  await page.evaluate(() => { xon.parts.live.bind(twice); xon.parts.live.bind(twice); });
  s.send('<i>x</i>', 'fragment'); s.send({ set: { v: 1 } });
  await t.until(page, () => xon.data('st').v === 1 && elA.textContent === 'x');
  eq(await page.evaluate(() => [elA.textContent, elB.textContent, elC.textContent, twice.textContent]), ['x', 'x', '', 'x'], 'bind is idempotent: one insert per element');
  eq(s.clients.length, 1);
  await page.evaluate(() => { elA.remove(); twice.remove(); });
  await sleep(200);
  eq(s.open().length, 1, 'still used by two elements');
  await page.evaluate(() => { xon.parts.live.close(elB); });
  await sleep(100);
  eq([s.open().length, await state(page, '#elB')], [1, 'closed']);
  await page.evaluate(() => { elC.remove(); });
  await waitFor(() => s.open().length === 0, 'the connection to close with its last element');
  await sleep(300);
  eq(s.clients.length, 1, 'and it is not opened again');
  // an element added later opens a new one
  await page.evaluate(p => { const d = document.createElement('div'); d.id = 'late'; d.setAttribute('data-live', p); document.body.appendChild(d); }, path);
  await waitFor(() => s.clients.length === 2, 'a new connection for a new element');
  s.send('<i>late</i>', 'fragment');
  await t.until(page, () => document.getElementById('late').textContent === 'late');
  eq(await page.evaluate(u => xon.parts.live.close(u), path), true, 'close(address) closes it for everybody');
  await waitFor(() => s.open().length === 0, 'close(address)');
});

test('LIVE a tab hidden for longer than options.pause closes its streams and reopens them when it is shown again', async t => {
  const path = unique('hidden'), s = sse(t, path);
  const page = await t.page(`<div id="live" data-live="${path}" data-live-into="st" data-live-status="stat"></div><p id="stat"></p>`, {
    script: `xon.data('st', {}); xon.part('live').then(function (live) { live.options.pause = 250; });
      window.hide = function (on) { Object.defineProperty(document, 'hidden', { value: on, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); };`
  });
  await s.ready();
  s.send({ set: { v: 1 } }, null, 'e1');
  await t.until(page, () => xon.data('st').v === 1);
  await page.evaluate(() => window.hide(true)); await sleep(80); await page.evaluate(() => window.hide(false));
  await sleep(350);
  eq([s.clients.length, s.open().length, await state(page, '#live')], [1, 1, 'open'], 'a short look away changes nothing');
  await page.evaluate(() => window.hide(true));
  await waitFor(() => s.open().length === 0, 'the hidden tab to close its stream');
  eq(await state(page, '#live'), 'closed');
  await sleep(200);
  eq(s.clients.length, 1, 'nothing is tried while hidden');
  await page.evaluate(() => window.hide(false));
  await waitFor(() => s.clients.length === 2, 'the stream to reopen');
  eq(s.clients[1].url.searchParams.get('last-event-id'), 'e1', 'it resumes after the last event it saw');
  s.send({ set: { v: 2 } });
  await t.until(page, () => xon.data('st').v === 2);
  eq([await state(page, '#live'), await page.evaluate(() => stat.textContent)], ['open', '']);
  eq(await errors(page), []);
});

test('LIVE data-live-ws: a WebSocket keeps a store and an element current, never sends, reconnects with ?last-event-id', async t => {
  const path = unique('ws'), w = wsEndpoint(t, path);
  const page = await t.page(`<div id="st" data-live="${path}" data-live-ws data-live-into="cart"></div><div id="feed" data-live="${path}" data-live-ws data-live-swap="append"></div>`, {
    script: `xon.data('cart', { count: 0 }); window.calls = []; xon.use(function hello() { calls.push(1); }); xon.part('live').then(function (live) { live.options.backoff = 80; });`
  });
  await w.ready();
  await t.until(page, () => feed.getAttribute('data-live-state') === 'open');
  eq(w.clients.length, 1, 'one socket for the two elements');
  const c = w.clients[0];
  c.send({ set: { count: 2 }, id: 41 });
  c.send({ fragment: '<script>window.pwned = 1</script><button id="go" data-xon="@click$hello()" onclick="window.pwned = 2">go</button>' });
  c.send({ push: { items: 'a' }, fragment: '<i id="two">two</i>', id: 'm42' });
  c.send({ set: { '__proto__.polluted': 1 } });
  c.send('x'.repeat(300) + ' is not JSON, and longer than one small frame');
  await page.waitForSelector('#two');
  await page.click('#go');
  eq(await store(page, 'cart'), { count: 2, items: ['a'] });
  eq(await page.evaluate(() => [window.pwned, window.calls.length, ({}).polluted, feed.children.length, go.hasAttribute('onclick'), st.textContent]), [undefined, 1, undefined, 2, false, '']);
  eq(c.opcodes.filter(o => o === 1 || o === 2), [], 'the page never sends a message on the socket');
  c.drop();
  await waitFor(() => w.clients.length >= 2, 'the part to reconnect the socket');
  eq(new URL(w.clients[1].hit.path, t.base).searchParams.get('last-event-id'), 'm42');
  await t.until(page, () => feed.getAttribute('data-live-state') === 'open');
  w.clients[1].send({ close: true });
  await t.until(page, () => feed.getAttribute('data-live-state') === 'closed');
  await sleep(300);
  eq(w.clients.length, 2, 'close: true stops it for good');
  const errs = await errors(page);
  assert(errs.some(m => /XON622/.test(m)) && errs.some(m => /XON621/.test(m)), JSON.stringify(errs));
});

test('LIVE data-live-ws="/socket" on its own works when the part is on the page; ws addresses of other sites are refused', async t => {
  const path = unique('ws'), w = wsEndpoint(t, path);
  const page = await t.page(`<div id="lone" data-live-ws="${path}" data-live-into="s"></div>`, { script: `xon.data('s', {}); xon.part('live').then(function (live) { window.bad = live.connect('ws://127.0.0.1:1/x', { ws: true }); window.bad2 = live.connect('ws://' + location.host + '/x'); });` });
  await w.ready();
  w.clients[0].send({ set: { v: 1 } });
  await t.until(page, () => xon.data('s').v === 1);
  eq(await page.evaluate(() => [window.bad, window.bad2, lone.getAttribute('data-live-state')]), [null, null, 'open'], 'another host is refused; a ws: address needs { ws: true }');
});

test('SYNC xon.data(name, value, { sync: true }) keeps two tabs in step, without echo; other stores stay private', async t => {
  const script = `xon.data('shared', { count: 0, items: ['a'], user: { name: 'Ada' } }, { sync: true }); xon.data('private', { count: 0 });
    window.msgs = []; window.spy = new BroadcastChannel('xon:shared'); spy.onmessage = function (e) { msgs.push(e.data); };`;
  const html = `<p id="count" data-text="shared.count"></p>`;
  const one = await t.page(html, { script }), two = await t.page(html, { script });
  await t.until(one, () => !!xon.parts.live); await t.until(two, () => !!xon.parts.live);
  await sleep(100);
  await one.evaluate(() => { xon.data('shared').count = 5; xon.data('shared').items.push('b'); xon.data('shared').user.name = 'Grace'; xon.data('private').count = 9; });
  await t.until(two, () => xon.data('shared').count === 5);
  eq(await store(two, 'shared'), { count: 5, items: ['a', 'b'], user: { name: 'Grace' } });
  eq(await two.evaluate(() => [count.textContent, xon.data('private').count]), ['5', 0]);
  await two.evaluate(() => { delete xon.data('shared').user; xon.data('shared').items.splice(0, 1); xon.data('shared').count++; });
  await t.until(one, () => xon.data('shared').count === 6);
  eq(await store(one, 'shared'), { count: 6, items: ['b'] });
  await sleep(150);
  const m1 = await one.evaluate(() => window.msgs.filter(m => /"store"/.test(m)).length), m2 = await two.evaluate(() => window.msgs.filter(m => /"store"/.test(m)).length);
  eq([m1, m2], [2, 2], 'two changes, two messages on the channel: nothing is echoed back');
  // a third tab opened later asks for the current state
  const three = await t.page(html, { script });
  await t.until(three, () => xon.data('shared').count === 6);
  eq(await store(three, 'shared'), { count: 6, items: ['b'] });
  // the objects of the store stay the same objects (bindings keep working): only values change
  eq(await one.evaluate(() => { const items = xon.data('shared').items; window.same = items; return true; }), true);
  await two.evaluate(() => { xon.data('shared').items.push('c'); });
  await t.until(one, () => xon.data('shared').items.length === 2);
  eq(await one.evaluate(() => window.same === xon.data('shared').items), true);
  eq(await errors(one), []); eq(await errors(two), []);
});

test('SYNC messages from another tab are data: strict JSON, no prototype keys, old counters lose, the higher counter wins', async t => {
  const script = `xon.data('s', { v: 0 }, { sync: true }); window.forge = new BroadcastChannel('xon:s');`;
  const one = await t.page(`<p data-text="s.v"></p>`, { script });
  await t.until(one, () => !!xon.parts.live); await sleep(50);
  const send = m => one.evaluate(m => window.forge.postMessage(m), m);
  await send('{"from":"zz","n":3,"store":{"v":3}}');
  await t.until(one, () => xon.data('s').v === 3);
  await send('{"from":"zz","n":2,"store":{"v":"old"}}');
  await send('{"from":"zz","n":9,"store":{"v":1,"constructor":{"prototype":{"polluted":1}}}}');
  await send('{"from":"zz","n":9,"store":{"w":{"prototype":{}}}}');
  await send('{"from":"zz","n":9,"store":[1,2]}');
  await send('{"from":"zz","n":"9","store":{"v":"string counter"}}');
  await send('not json'); await send({ from: 'zz', n: 99, store: { v: 'an object, not text' } });
  await send('{"from":"zz","n":4,"store":{"v":4}}');
  await t.until(one, () => xon.data('s').v === 4);
  eq(await one.evaluate(() => [({}).polluted, JSON.stringify(xon.data('s'))]), [undefined, '{"v":4}']);
  // a "__proto__" key is dropped by the strict parser: the rest is plain data
  await send('{"from":"zz","n":5,"store":{"__proto__":{"polluted":2},"v":"five"}}');
  await t.until(one, () => xon.data('s').v === 'five');
  eq(await one.evaluate(() => [({}).polluted, Object.getPrototypeOf(xon.reactivity.toRaw(xon.data('s'))) === Object.prototype]), [undefined, true]);
  assert((await errors(one)).some(m => /XON631/.test(m)), JSON.stringify(await errors(one)));
  // a local change now carries a higher counter than anything seen
  await one.evaluate(() => { window.out = []; window.forge.onmessage = function (e) { out.push(e.data); }; xon.data('s').v = 6; });
  await t.until(one, () => window.out.length === 1);
  eq(JSON.parse(await one.evaluate(() => window.out[0])).n, 6);
});

test('SYNC falls back to the storage event where there is no BroadcastChannel', async t => {
  const script = `window.BroadcastChannel = undefined; xon.data('fb', { v: 0, list: [] }, { sync: true });`;
  const one = await t.page(`<p id="v" data-text="fb.v"></p>`, { script }), two = await t.page(`<p id="v" data-text="fb.v"></p>`, { script });
  await t.until(one, () => !!xon.parts.live); await t.until(two, () => !!xon.parts.live); await sleep(100);
  await one.evaluate(() => { xon.data('fb').v = 1; xon.data('fb').list.push('x'); });
  await t.until(two, () => xon.data('fb').v === 1);
  eq(await store(two, 'fb'), { v: 1, list: ['x'] });
  await two.evaluate(() => { xon.data('fb').v = 2; });
  await t.until(one, () => xon.data('fb').v === 2);
  eq(await one.evaluate(() => [v.textContent, typeof localStorage.getItem('xon:sync:fb')]), ['2', 'string']);
  await one.evaluate(() => xon.parts.live.unsync('fb')); await two.evaluate(() => { xon.data('fb').v = 3; });
  await sleep(200);
  eq(await one.evaluate(() => xon.data('fb').v), 2, 'unsync stops it');
});

test('LIVE the part file is only requested by pages that use it', async t => {
  const count = () => t.hitsFor(/\/parts\/xon\.live\.js/).length;
  let before = count();
  const page = await t.page(`<p data-text="a.b"></p><button data-toggle="x">t</button><div id="x" hidden>x</div>`, { script: `xon.data('a', { b: 1 }, { save: 'local' });` });
  await sleep(300);
  eq([count() - before, await page.evaluate(() => !!xon.parts.live), await page.evaluate(() => Object.keys(window.__timers.intervals).length)], [0, false, 0]);
  before = count();
  const path = unique('lazy'); sse(t, path);
  const used = await t.page(`<div data-live="${path}"></div>`);
  await t.until(used, () => !!xon.parts.live);
  eq(count() - before, 1);
  eq(await used.evaluate(() => Object.keys(window.__timers.intervals).length), 0, 'no polling');
  before = count();
  const synced = await t.page(`<p></p>`, { script: `xon.data('z', {}, { sync: true });` });
  await t.until(synced, () => !!xon.parts.live);
  eq(count() - before, 1, '{ sync: true } loads it too');
});

test('LIVE "online": a stream that waits for its next attempt tries again at once when the network comes back', async t => {
  const path = unique('online');
  let up = false;
  const s = sse(t, path, c => { if (!up) { c.res.writeHead(503, { 'content-type': 'text/plain' }); c.res.end('down'); return false; } });
  const page = await t.page(`<div id="live" data-live="${path}" data-live-into="st"></div>`, {
    script: `xon.data('st', { n: 0 }); xon.part('live').then(function (live) { live.options.backoff = 20000; live.options.cap = 20000; });`
  });
  // the first attempt fails (HTTP 503): the part waits 10-20 s before the next one
  await waitFor(() => s.clients.length >= 1, 'the first attempt');
  await t.until(page, () => live.getAttribute('data-live-state') === 'connecting');
  await sleep(300);
  const before = s.clients.length;
  up = true;
  await page.context().setOffline(true);
  await page.context().setOffline(false); // the browser fires "offline", then "online"
  await s.ready();
  assert(s.clients.length === before + 1, 'one new attempt, right away: ' + before + ' -> ' + s.clients.length);
  await t.until(page, () => live.getAttribute('data-live-state') === 'open');
  s.send({ set: { n: 3 } });
  await t.until(page, () => xon.data('st').n === 3);
  // a stream that is open is left alone by "online"
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await sleep(150);
  eq(s.clients.length, before + 1, 'an open stream is not reopened');
});

test('LIVE an address that keeps failing: the wait grows even when it opens and drops at once, then the part gives up (XON627) and says so', async t => {
  const path = unique('dead');
  // opens, then drops after 20 ms: never "working" (options.stable)
  const s = sse(t, path, c => { c.res.writeHead(200, { 'content-type': 'text/event-stream' }); c.res.write('retry: 30\n\n'); setTimeout(() => c.res.end(), 20); return false; });
  const page = await t.page(`<div id="live" data-live="${path}" data-live-into="st" data-live-status="stat" data-live-stopped="No live news."></div><p id="stat"></p>`, {
    script: `xon.data('st', {}); window.states = []; xon.part('live').then(function (live) { live.options.backoff = 40; live.options.giveUp = 4; live.options.stable = 2000; });
      document.addEventListener('xon:live', function (e) { states.push(e.detail.state); });`
  });
  await t.until(page, () => !!window.__errors.find(e => /XON627/.test(e.message)), null, 8000);
  const n = s.clients.length;
  await sleep(500);
  eq(s.clients.length, n, 'no attempt after giving up');
  const at = s.clients.map(c => c.at), gaps = at.slice(1).map((x, i) => x - at[i]);
  assert(n >= 5 && n <= 9, 'a few attempts, then it stopped: ' + n);
  const last = gaps.slice(-3);
  assert(last[2] > last[0], 'the wait kept growing although every attempt opened: ' + gaps.join());
  eq(await page.evaluate(() => [live.getAttribute('data-live-state'), stat.textContent, stat.getAttribute('role'), xon.parts.live.state(live.getAttribute('data-live'))]), ['closed', 'No live news.', 'status', 'closed']);
  eq((await errors(page)).filter(m => /XON627/.test(m)).length, 1, 'said once');
  // reconnect() (and "online", and showing the tab) give it a fresh round
  eq(await page.evaluate(() => xon.parts.live.reconnect(live.getAttribute('data-live'))), true);
  await waitFor(() => s.clients.length > n, 'a fresh attempt');
  eq(await page.evaluate(() => xon.parts.live.reconnect('/ev/nothing-like-this')), false);
});

test('LIVE cookies to another site the page listed only with data-live-credentials / { credentials: true } (withCredentials)', async t => {
  const path = unique('cred');
  const seen = [];
  t.fragment(path, '', { stream: (req, res, url, hit) => {
    seen.push({ cookie: req.headers.cookie || '', q: url.search });
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', 'access-control-allow-origin': t.base, 'access-control-allow-credentials': 'true' });
    res.write(frame(JSON.stringify({ set: { ok: 1 } })));
  } });
  const page = await t.page('<p>cookies</p>', { script: `document.cookie = 'who=ada; path=/'; xon.config({ allowOrigins: ['${t.other}'] }); xon.data('a', {}); xon.data('b', {}); xon.data('c', {});` });
  await page.evaluate(o => xon.part('live').then(live => { window.plain = live.connect(o.other + o.path + '?plain', { data: 'a' }); window.cred = live.connect(o.other + o.path + '?cred', { data: 'b', credentials: true }); window.same = live.connect(o.path + '?same', { data: 'c', credentials: true }); }), { other: t.other, path });
  await t.until(page, () => xon.data('a').ok === 1 && xon.data('b').ok === 1 && xon.data('c').ok === 1);
  const by = q => seen.find(x => x.q === q).cookie;
  eq([by('?plain'), by('?cred'), by('?same')], ['', 'who=ada', 'who=ada'], 'another site gets the cookie only when asked; this site always does');
  // markup spelling
  await page.evaluate(o => { const d = document.createElement('div'); d.setAttribute('data-live', o.other + o.path + '?markup'); d.setAttribute('data-live-credentials', ''); d.setAttribute('data-live-into', 'a'); document.body.appendChild(d); }, { other: t.other, path });
  await waitFor(() => seen.some(x => x.q === '?markup'), 'the markup stream');
  eq(by('?markup'), 'who=ada');
  eq(t.pageErrors, []);
});

B.start().then(() => run({ label: 'browser/live (' + B.BUILD + ')', context: B.context, after: B.stop }));
