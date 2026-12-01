// Events, handlers, arguments, modifiers, stores and bindings - in Chrome, under CSP script-src 'self'.
const { test, run, assert, eq } = require('../lib/harness');
const B = require('../lib/browser');
const flush = page => page.evaluate(() => { xon.flush(); });

test('COR-08 / COR-16 a registered handler gets real arguments (strings with commas, literals, $this, $event, $data, store values)', async t => {
  const page = await t.page(`<button id="b" data-id="7" data-xon="@click$app.take('a, b', 'c)d', 12, true, null, {id: 3, tags: ['x', 'y']}, $this, $el, $event.type, $data.id, cart.count, word)">go</button>`, {
    script: `xon.store('cart', { count: 5 }); xon.register('app.take', function () { window.got = Array.prototype.slice.call(arguments); });`
  });
  await page.click('#b');
  const got = await page.evaluate(() => window.got.map(a => (a && a.nodeType) ? 'EL#' + a.id : a));
  eq(got, ['a, b', 'c)d', 12, true, null, { id: 3, tags: ['x', 'y'] }, 'EL#b', 'EL#b', 'click', '7', 5, 'word']);
});

test('SEC-01 a function on window is NOT callable from data-xon; eval / setTimeout / Function are inert', async t => {
  const page = await t.page(`
    <button id="e1" data-xon="@click$eval('window.__pwned_eval=1')">eval</button>
    <button id="e2" data-xon="@click$setTimeout('window.__pwned_to=1',0)">timeout</button>
    <button id="e3" data-xon="@click$Function('window.__pwned_fn=1')">Function</button>
    <button id="e4" data-xon="@click$globalFn('x')">global</button>
    <button id="e5" data-xon="@click$window.globalFn('x')">window path</button>
    <button id="e6" data-xon="@click$document.write('pwned')">write</button>
    <button id="e7" data-xon="@click$xon.loadScript('/t/evil.js')">core loader</button>
    <div id="e8" data-xon="$globalFn('immediate')"></div>`, {
    script: `window.globalFn = function (x) { window.__pwned_global = x; };`
  });
  for (const id of ['e1', 'e2', 'e3', 'e4', 'e5', 'e6', 'e7']) await page.click('#' + id);
  await page.waitForTimeout(150);
  const probe = await page.evaluate(() => ({ ev: window.__pwned_eval, to: window.__pwned_to, fn: window.__pwned_fn, g: window.__pwned_global, body: document.body.innerText.includes('pwned'), errors: window.__errors.filter(e => e.phase === 'run').length }));
  eq([probe.ev, probe.to, probe.fn, probe.g, probe.body], [undefined, undefined, undefined, undefined, false]);
  assert(probe.errors >= 7, 'every refused call is reported (got ' + probe.errors + ')');
  eq(t.hitsFor(/evil\.js/).length, 0, 'no script was loaded');
});

test('SEC-01 an allowed namespace works - own functions only, never prototypes or constructor', async t => {
  const page = await t.page(`
    <button id="ok" data-xon="@click$shop.cart.add('pen')">ok</button>
    <button id="p1" data-xon="@click$shop.inherited()">proto</button>
    <button id="p2" data-xon="@click$shop.cart.toString()">toString</button>
    <button id="p3" data-xon="@click$shop.leak('window.__pwned=1')">stored eval</button>`, {
    attrs: 'data-allow="shop"',
    script: `function Shop() { this.cart = { add: function (x) { window.added = x; } }; this.leak = window.eval; } Shop.prototype.inherited = function () { window.__proto_called = 1; }; window.shop = new Shop();`
  });
  for (const id of ['ok', 'p1', 'p2', 'p3']) await page.click('#' + id);
  eq(await page.evaluate(() => [window.added, window.__proto_called, window.__pwned]), ['pen', null, null].map(v => v === null ? undefined : v).map(v => v === undefined ? null : v));
});

test('COR-07 handlers do not preventDefault or stopPropagation by themselves; parent handlers still run', async t => {
  const page = await t.page(`
    <div id="parent" data-xon="@click$count('parent')">
      <a id="link" href="#hash-target" data-xon="@click$count('link')">link</a>
      <label><input id="box" type="checkbox" data-xon="@click$count('box')"> box</label>
    </div>`, { script: `window.log = []; xon.register('count', function (w) { window.log.push(w); });` });
  await page.click('#link');
  await page.click('#box');
  eq(await page.evaluate(() => ({ log: window.log, hash: location.hash, checked: document.getElementById('box').checked })),
    { log: ['link', 'parent', 'box', 'parent'], hash: '#hash-target', checked: true });
});

test('modifiers: .prevent .stop .once .self', async t => {
  const page = await t.page(`
    <div id="parent" data-xon="@click$count('parent')">
      <a id="p" href="#moved" data-xon="@click.prevent$count('prevent')">prevent</a>
      <button id="s" data-xon="@click.stop$count('stop')">stop</button>
      <button id="o" data-xon="@click.once$count('once')">once</button>
      <div id="self" data-xon="@click.self$count('self')"><span id="inner">inner</span></div>
    </div>`, { script: `window.log = []; xon.register('count', function (w) { window.log.push(w); });` });
  await page.click('#p'); await page.click('#s'); await page.click('#o'); await page.click('#o'); await page.click('#inner'); await page.dispatchEvent('#self', 'click');
  const r = await page.evaluate(() => ({ log: window.log, hash: location.hash }));
  eq(r.hash, '');
  eq(r.log, ['prevent', 'parent', 'stop', 'once', 'parent', 'parent', 'parent', 'self', 'parent']);
});

test('key filters, .debounce(ms), .throttle(ms)', async t => {
  const page = await t.page(`
    <input id="k" data-xon="@keydown.enter$count('enter') @keydown.ctrl.s.prevent$count('save') @keydown.esc$count('esc')">
    <input id="d" data-xon="@input.debounce(120)$count($value)">
    <button id="th" data-xon="@click.throttle(400)$count('t')">t</button>`, { script: `window.log = []; xon.register('count', function (w) { window.log.push(w); });` });
  await page.focus('#k');
  await page.keyboard.press('a'); await page.keyboard.press('Enter'); await page.keyboard.press('Escape'); await page.keyboard.press('Control+s');
  eq(await page.evaluate(() => window.log), ['enter', 'esc', 'save']);
  await page.evaluate(() => { window.log = []; });
  await page.type('#d', 'abc', { delay: 10 });
  eq(await page.evaluate(() => window.log), [], 'nothing before the pause');
  await page.waitForTimeout(250);
  eq(await page.evaluate(() => window.log), ['abc']);
  await page.evaluate(() => { window.log = []; });
  await page.click('#th'); await page.click('#th'); await page.click('#th');
  eq(await page.evaluate(() => window.log), ['t']);
});

test('COR-14 delegation: bare selector, selector with spaces in parentheses, bounded to the element; tokens split on any whitespace', async t => {
  const page = await t.page(`
    <div class="outside item" id="out">outside</div>
    <div id="list" data-xon="@click~>.item$pick($this.id)
        @click~>(ul li.deep)$pick($data.n)">
      <div class="item" id="i1">one</div><div class="item" id="i2"><b id="bold">two</b></div>
      <ul><li class="deep" data-n="9">deep</li></ul>
    </div>`, { script: `window.log = []; xon.register('pick', function (w) { window.log.push(w); });` });
  await page.click('#i1'); await page.click('#bold'); await page.click('li.deep'); await page.click('#out');
  eq(await page.evaluate(() => window.log), ['i1', 'i2', '9']);
});

test('COR-02 / COR-15 store writes from events: ++ -- = += on any store, nested paths; the DOM follows', async t => {
  const page = await t.page(`
    <span id="n" data-xon=":text(counter.count)"></span><span id="u" data-xon=":text(counter.user.name)"></span>
    <button id="inc" data-xon="@click$counter.count++">+</button><button id="dec" data-xon="@click$counter.count--">-</button>
    <button id="set" data-xon="@click$counter.count(5)">5</button><button id="add" data-xon="@click$counter.count+=10">+10</button>
    <button id="name" data-xon="@click$counter.user.name='Jane Doe'">name</button>
    <button id="push" data-xon="@click$counter.items.push({id: 3, name: 'Item, 3'})">push</button>
    <button id="splice" data-xon="@click$counter.items.splice(0, 1)">splice</button>`, {
    script: `xon.store('counter', { count: 0, user: { name: 'John' }, items: [{ id: 1 }, { id: 2 }] });`
  });
  eq(await page.textContent('#n'), '0', 'not incremented while binding (COR-02)');
  await page.click('#inc'); await page.click('#inc'); await page.click('#dec'); await flush(page);
  eq(await page.textContent('#n'), '1');
  await page.click('#set'); await page.click('#add'); await page.click('#name'); await page.click('#push'); await page.click('#splice'); await flush(page);
  eq(await page.evaluate(() => [document.getElementById('n').textContent, document.getElementById('u').textContent, JSON.stringify(xon.reactivity.toRaw(xon.store('counter')).items)]),
    ['15', 'Jane Doe', '[{"id":2},{"id":3,"name":"Item, 3"}]']);
});

test('COR-06 programmatic writes update the bindings; :text :html :attr :class :show', async t => {
  const page = await t.page(`
    <p id="t" data-xon=":text(ui.title)"></p><div id="h" data-xon=":html(ui.body)"></div>
    <a id="a" data-xon=":attr(href, ui.link) :class(active, ui.on) :attr(title, ui.title)">a</a>
    <div id="s" data-xon=":show(ui.on)">shown</div><div id="ns" data-xon=":show(!ui.on)">hidden</div>`, {
    script: `xon.store('ui', { title: 'One <b>', body: '<b>bold</b><img src=x onerror="window.__pwned=1"><script>window.__pwned=2<\\/script>', link: 'javascript:alert(1)', on: false });`
  });
  let r = await page.evaluate(() => ({ t: document.getElementById('t').innerHTML, h: document.getElementById('h').innerHTML, href: document.getElementById('a').getAttribute('href'), cls: document.getElementById('a').className, s: document.getElementById('s').style.display, ns: document.getElementById('ns').style.display, pwned: window.__pwned }));
  eq(r.t, 'One &lt;b&gt;'); eq(r.href, '#', 'script URL neutralized'); eq([r.cls, r.s, r.ns], ['', 'none', '']);
  assert(/<b>bold<\/b>/.test(r.h) && !/onerror|script/i.test(r.h), ':html is sanitized: ' + r.h);
  eq(r.pwned, undefined);
  await page.evaluate(() => { const ui = xon.store('ui'); ui.title = 'Two'; ui.link = '/next'; ui.on = true; });
  await flush(page);
  r = await page.evaluate(() => ({ t: document.getElementById('t').textContent, href: document.getElementById('a').getAttribute('href'), title: document.getElementById('a').title, cls: document.getElementById('a').className, s: document.getElementById('s').style.display, ns: document.getElementById('ns').style.display }));
  eq(r, { t: 'Two', href: '/next', title: 'Two', cls: 'active', s: '', ns: 'none' });
});

test(':model is two-way for text, checkbox, radio, select and number', async t => {
  const page = await t.page(`
    <input id="txt" data-xon=":model(f.name)"><input id="chk" type="checkbox" data-xon=":model(f.ok)">
    <input id="r1" type="radio" name="r" value="a" data-xon=":model(f.pick)"><input id="r2" type="radio" name="r" value="b" data-xon=":model(f.pick)">
    <select id="sel" data-xon=":model(f.color)"><option>red</option><option>blue</option></select><input id="num" type="number" data-xon=":model(f.n)">
    <span id="echo" data-xon=":text(f.name)"></span>`, { script: `xon.store('f', { name: 'ann', ok: true, pick: 'b', color: 'blue', n: 4 });` });
  eq(await page.evaluate(() => [txt.value, chk.checked, r1.checked, r2.checked, sel.value, num.value].map(String)), ['ann', 'true', 'false', 'true', 'blue', '4']);
  await page.fill('#txt', 'bob'); await page.uncheck('#chk'); await page.check('#r1'); await page.selectOption('#sel', 'red'); await page.fill('#num', '9');
  await flush(page);
  eq(await page.evaluate(() => JSON.stringify(xon.reactivity.toRaw(xon.store('f')))), '{"name":"bob","ok":false,"pick":"a","color":"red","n":9}');
  eq(await page.textContent('#echo'), 'bob');
  await page.evaluate(() => { xon.store('f').name = 'cy'; xon.flush(); });
  eq(await page.inputValue('#txt'), 'cy');
});

test('[full] JSON container: $state + $bind + $computed + "<key>-display" convention; no global state object (SEC-11)', async t => {
  const page = await t.page(`
    <div id="c" data-xon='{"$state": {"count": 1, "user": {"email": "a@b.c"}, "score": 7, "items": [{"price": 2}, {"price": 3}]},
        "$bind": {"count": ".count", "user.email": ".email"}, "$computed": {"total": ".total", "double": ".double"}}'>
      <b class="count"></b><i class="email"></i><u class="score-display"></u><s class="total"></s><em class="double"></em>
      <button id="inc" data-xon="@click$state.count++">+</button>
    </div>`, {
    script: `xon.reactivity.computed('total', function () { return xon.store('state').items.reduce(function (a, i) { return a + i.price; }, 0); });
             xon.register('double', function (s) { return s.count * 2; }, { auto: true }); /* $computed runs by itself: auto (S2-13) */`
  });
  const read = () => page.evaluate(() => ['.count', '.email', '.score-display', '.total', '.double'].map(s => document.querySelector(s).textContent));
  eq(await read(), ['1', 'a@b.c', '7', '5', '2']);
  await page.click('#inc');
  await page.evaluate(() => { const s = xon.store('state'); s.user.email = 'x@y.z'; s.score = 8; s.items.push({ price: 10 }); xon.flush(); });
  eq(await read(), ['2', 'x@y.z', '8', '15', '4']);
  eq(await page.evaluate(() => [typeof window.state, typeof window.$state, typeof window.bind, typeof window._xonBindings]), ['undefined', 'undefined', 'undefined', 'undefined']);
});

test('[full] computed binding: no timer at all, updates through the Proxy, released when its element leaves the page', async t => {
  const page = await t.page(`<div id="host"><span class="sum"></span></div><span class="loose"></span>`, {
    script: `var s = xon.store('calc', { a: 1, b: 2 });
      window.c = xon.reactivity.computed(function () { window.calls = (window.calls || 0) + 1; return s.a + s.b; });
      window.b1 = xon.binder.setupComputedDOMBinding(window.c, '.sum', 'sum', document.getElementById('host'));
      window.b2 = xon.binder.setupComputedDOMBinding(function () { return s.a * 10; }, '.loose', 'loose');`
  });
  eq(await page.evaluate(() => [document.querySelector('.sum').textContent, document.querySelector('.loose').textContent]), ['3', '10']);
  eq(await page.evaluate(() => ({ alive: Object.keys(window.__timers.intervals).length, made: window.__timers.made })), { alive: 0, made: 0 }, 'no setInterval was ever created');
  await page.evaluate(() => { xon.store('calc').a = 5; xon.flush(); });
  eq(await page.evaluate(() => [document.querySelector('.sum').textContent, document.querySelector('.loose').textContent]), ['7', '50']);
  // remove the elements: both bindings must be torn down and stop recomputing
  await page.evaluate(() => { document.getElementById('host').remove(); document.querySelector('.loose').remove(); });
  await page.waitForTimeout(50);
  const calls = await page.evaluate(() => window.calls);
  await page.evaluate(() => { xon.store('calc').a = 6; xon.store('calc').b = 9; xon.flush(); });
  await page.waitForTimeout(50);
  eq(await page.evaluate(() => ({ b1: window.b1.disposed, b2: window.b2.disposed, calls: window.calls, timers: window.__timers.made })), { b1: true, b2: true, calls: calls, timers: 0 });
});

test('SEC-05 / COR-22 results go to ~> targets as TEXT; xon.html() is the sanitized opt-in; null leaves the target; promises are awaited', async t => {
  const page = await t.page(`
    <div id="o1">old</div><div id="o2">old</div><div id="o3">keep</div><div id="o4"></div><div id="o5"></div><ul id="o6"><li>first</li></ul>
    <button id="b1" data-xon="@click$makeEvil()~>#o1">1</button><button id="b2" data-xon="@click$makeHtml()~>#o2">2</button>
    <button id="b3" data-xon="@click$makeNull()~>#o3">3</button><button id="b4" data-xon="@click$makeObject()~>#o4">4</button>
    <button id="b5" data-xon="@click$later()~>#o5">5</button><button id="b6" data-xon="@click$item()~>#o6|append">6</button>`, {
    script: `xon.register('makeEvil', function () { return '<img src=x onerror="window.__pwned_sink=1"> & <b>x</b>'; });
      xon.register('makeHtml', function () { return xon.html('<b id="bold">bold</b><img src=x onerror="window.__pwned_sink=2"><script>window.__pwned_sink=3<\\/script>'); });
      xon.register('makeNull', function () { return null; });
      xon.register('makeObject', function () { return { a: 1 }; });
      xon.register('later', function () { return new Promise(function (r) { setTimeout(function () { r('done later'); }, 60); }); });
      xon.register('item', function () { return 'second'; });`
  });
  for (const id of ['b1', 'b2', 'b3', 'b4', 'b5', 'b6']) await page.click('#' + id);
  await page.waitForTimeout(200);
  const r = await page.evaluate(() => ({ o1: o1.textContent, o1els: o1.children.length, o2: o2.innerHTML, o3: o3.textContent, o4: o4.textContent.replace(/\s+/g, ''), o5: o5.textContent, o6: o6.textContent, pwned: window.__pwned_sink }));
  eq(r.o1, '<img src=x onerror="window.__pwned_sink=1"> & <b>x</b>'); eq(r.o1els, 0);
  assert(/<b id="bold">bold<\/b>/.test(r.o2) && !/onerror|<script/i.test(r.o2), 'sanitized html: ' + r.o2);
  eq([r.o3, r.o4, r.o5, r.o6, r.pwned], ['keep', '{"a":1}', 'done later', 'firstsecond', undefined]);
});

test('COR-20 / COR-03 a malformed token gives ONE error and never stops the other elements; unknown handlers and thrown errors are reported', async t => {
  const page = await t.page(`
    <button id="bad1" data-xon="@click$broken(">bad</button><button id="bad2" data-xon="???">bad</button>
    <button id="mix" data-xon="@click$nope( @click$hello('mixed')">mix</button>
    <button id="good" data-xon="@click$hello('good')">good</button>
    <button id="unknown" data-xon="@click$missing.handler()">unknown</button>
    <button id="throws" data-xon="@click$boom()">throws</button>
    <button id="async" data-xon="@click$boomLater()">async</button>`, {
    script: `window.log = []; window.seen = []; xon.onError(function (e) { window.seen.push(e.phase + ':' + e.message); });
      xon.register('hello', function (w) { window.log.push(w); });
      xon.register('boom', function () { throw new Error('kaboom'); });
      xon.register('boomLater', function () { return Promise.reject(new Error('later kaboom')); });`
  });
  // an element that only waits for a click is parsed at its first click - or by an explicit render (debug mode checks all at once)
  const parseErrors = await page.evaluate(() => { xon.render(); return window.__errors.filter(e => e.phase === 'parse').length; });
  eq(parseErrors, 3, 'one error per malformed token');
  await page.click('#good'); await page.click('#mix'); await page.click('#unknown'); await page.click('#throws'); await page.click('#async');
  await page.waitForTimeout(50);
  const r = await page.evaluate(() => ({ log: window.log, seen: window.seen }));
  eq(r.log, ['good', 'mixed']);
  assert(r.seen.some(s => B.codes('unknown handler').test(s) && s.indexOf('missing.handler') > -1), 'unknown handler reported: ' + r.seen.join(' | '));
  assert(r.seen.some(s => /run:kaboom/.test(s)) && r.seen.some(s => /run:later kaboom/.test(s)), 'sync and async errors reported: ' + r.seen.join(' | '));
  eq(t.pageErrors, [], 'nothing was thrown out of the framework');
});

test('@init and @destroy hooks; relative targets (closest / find / next / this)', async t => {
  const page = await t.page(`
    <div id="w" class="card"><span class="label">old</span>
      <button id="b" data-xon="@click$say('c')~>(closest .card) ">x</button></div>
    <div id="x"><button id="b2" data-xon="@click$say('n')~>(next)">y</button><i id="nx">old</i></div>
    <div id="life" data-xon="@init$mark('init') @destroy$mark('destroy')"></div>`, {
    script: `window.log = []; xon.register('mark', function (w) { window.log.push(w); }, { auto: true }); xon.register('say', function (w) { return w; });`
  });
  eq(await page.evaluate(() => window.log), ['init']);
  await page.click('#b2'); eq(await page.textContent('#nx'), 'n');
  await page.click('#b'); eq(await page.textContent('#w'), 'c');
  await page.evaluate(() => document.getElementById('life').remove());
  await page.waitForTimeout(50);
  eq(await page.evaluate(() => window.log), ['init', 'destroy']);
});

test('COR-12 every documented token has a handler: event trigger (&), form fill (%%), template on event, immediate call with target', async t => {
  const page = await t.page(`
    <script type="application/json" id="userData">{"items": [{"name": "Ann", "email": "ann@x.io", "news": true, "plan": "pro"}]}</script>
    <form id="userForm"><input name="name"><input name="email"><input type="checkbox" name="news"><input type="radio" name="plan" value="free"><input type="radio" name="plan" value="pro"><button id="submitBtn" type="submit">save</button></form>
    <button id="fill" data-xon="@click%%userData~>#userForm">fill</button>
    <button id="trg" data-xon="@click&submit~>#userForm">submit it</button><button id="trg2" data-xon="@click&click~>#clickme">click it</button><button id="clickme" data-xon="@click$note('clicked')">me</button>
    <button id="cust" data-xon="@click&my:event~>#app">custom</button><div id="app" data-xon="@my:event$heard('custom')"></div>
    <div id="now" data-xon="$greet('World')~>#greeting"></div><p id="greeting"></p>
    <script type="application/json" id="rows">{"items": [{"n": "a"}, {"n": "b"}]}</script><div id="tplOut"></div>
    <button id="tplBtn" data-xon="@click%rows~>#tplOut"><span class="template-content" hidden><i>{$n}</i></span>render</button>`, {
    script: `window.log = []; xon.register('note', function (w) { window.log.push(w); }); xon.register('heard', function (w) { window.log.push(w); }, { auto: true }); /* a custom event is not a person's action: auto (S2-09) */ xon.register('greet', function (w) { return 'Hello ' + w; }, { auto: true });
      document.getElementById('userForm').addEventListener('submit', function (e) { e.preventDefault(); window.log.push('submitted'); });`
  });
  eq(await page.textContent('#greeting'), 'Hello World');
  await page.click('#fill');
  // the % forms are the part "templates": the first use loads it (one request), later ones are immediate
  await t.until(page, () => document.getElementById('userForm').name.value === 'Ann');
  eq(await page.evaluate(() => { const f = document.getElementById('userForm'); return [f.name.value, f.email.value, f.news.checked, f.plan.value]; }), ['Ann', 'ann@x.io', true, 'pro']);
  await page.click('#trg'); await page.click('#trg2'); await page.click('#cust'); await page.click('#tplBtn');
  eq(await page.evaluate(() => window.log), ['submitted', 'clicked', 'custom']);
  eq(await page.evaluate(() => document.getElementById('tplOut').innerHTML), '<i>a</i><i>b</i>');
  eq(t.pageErrors, []);
});

test('SEC-15 no demo helpers, no global keydown handler, no clearConsole; SEC-11 nothing but xon* on window', async t => {
  const page = await t.page(`<p>plain</p>`);
  const r = await page.evaluate(() => ({ demo: [typeof xon.demoComputedProperties, typeof xon.testMemoization, typeof xon.debugComputedProperties, typeof window.clearConsole, typeof xon.reactivity.demo],
    version: xon.version, globals: Object.keys(window).filter(k => /^_?xon|^state$|^bind$|^\$state$|^debug$/i.test(k)).sort() }));
  eq(r.demo, ['undefined', 'undefined', 'undefined', 'undefined', 'undefined']);
  eq(r.version, '2.1.1');
  eq(r.globals.filter(k => !/^(xon|xonRegister|xonRegisterVar|xonRegisterClass|xonAllowNamespace|xonRegisterNamespace)$/.test(k)), []);
  await page.keyboard.press('F1');
  eq(t.consoleLines, 0, 'a page without XON markup logs nothing');
});

B.start().then(() => run({ label: 'browser/events (' + (process.env.XON_BUILD || 'source') + ')', context: B.context, after: B.stop }));
