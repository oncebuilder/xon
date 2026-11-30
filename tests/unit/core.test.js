// Path safety, registry, reactivity and template compiler (node, no DOM).
const { test, run, assert, eq } = require('../lib/harness');
const xon = require(process.env.XON_SRC || '../../xon.js');
const U = xon.utils, R = xon.reactivity, REG = xon.registry, T = xon.template, S = xon.security;
const errors = [];
xon.onError(e => errors.push(e));
const silent = fn => { const c = console.error; console.error = () => {}; try { return fn(); } finally { console.error = c; } };

// ---- paths (SEC-02) -----------------------------------------------------------
test('SEC-02 utils.get / set refuse __proto__, constructor and prototype segments', () => {
  const o = { a: { b: 1 } };
  eq(U.get(o, 'a.b'), 1);
  eq(U.get(o, '__proto__'), undefined);
  eq(U.get(o, 'a.constructor'), undefined);
  eq(U.get(o, 'a.constructor.prototype'), undefined);
  eq(U.set(o, '__proto__.polluted', 'yes'), false);
  eq(U.set(o, 'a.constructor.prototype.polluted', 'yes'), false);
  eq(U.set(o, 'a..b', 1), false);
  eq(({}).polluted, undefined);
  eq(U.set(o, 'x.y.z', 5), true); eq(o.x.y.z, 5);
  if (xon.getNestedProperty) eq(xon.getNestedProperty(o, 'a.__proto__'), null);
});
test('SEC-02 security.parseJSON drops __proto__ keys', () => {
  const v = S.parseJSON('{"a": 1, "__proto__": {"polluted": true}, "b": {"__proto__": {"x": 1}}}');
  eq(Object.keys(v), ['a', 'b']); eq(Object.keys(v.b), []); eq(({}).polluted, undefined);
});

// ---- registry (SEC-01 / SEC-11 / COR-16) ---------------------------------------
test('SEC-01 nothing resolves until the application registers it', () => {
  globalThis.someGlobalFn = function () { return 'reached'; };
  eq(REG.resolve('someGlobalFn'), null);
  eq(REG.resolve('eval'), null); eq(REG.resolve('setTimeout'), null); eq(REG.resolve('Function'), null);
  eq(REG.resolve('console.log'), null);
  if (U.functionExists) eq(U.functionExists('someGlobalFn'), false); // full build (the dashboard layer's utils)
  if (U.exec) eq(silent(() => U.exec('someGlobalFn', globalThis, 1)), false); // full build
});
test('COR-16 a registered handler resolves; dangerous functions cannot be registered', () => {
  assert(REG.register('app.sayHello', function (m) { return 'hi ' + m; }));
  eq(REG.resolve('app.sayHello').fn('x'), 'hi x');
  eq(silent(() => REG.register('run', eval)), false);
  eq(silent(() => REG.register('later', setTimeout)), false);
  eq(silent(() => REG.register('eval', function () { })), false);
  eq(REG.resolve('run'), null);
});
test('SEC-01 an allowed namespace is walked by OWN properties only', () => {
  function Base() { } Base.prototype.inherited = function () { return 'proto'; };
  const ns = new Base(); ns.own = function () { return 'own'; }; ns.deep = { fn: function () { return 'deep'; } }; ns.ev = eval; ns.timer = setTimeout;
  REG.allow('shop', ns);
  eq(REG.resolve('shop.own').fn(), 'own');
  eq(REG.resolve('shop.deep.fn').fn(), 'deep');
  eq(REG.resolve('shop.deep.fn').owner, ns.deep);
  eq(REG.resolve('shop.inherited'), null);          // prototype method: not reachable
  eq(REG.resolve('shop.constructor'), null);
  eq(REG.resolve('shop.__proto__.inherited'), null);
  eq(REG.resolve('shop.deep.constructor.constructor'), null);
  eq(REG.resolve('shop.toString'), null);
  eq(REG.resolve('shop.ev'), null);                 // eval by identity, wherever it is stored
  eq(REG.resolve('shop.timer'), null);
  eq(REG.resolve('shop'), null);                    // the namespace itself is not a function
  eq(REG.resolve('shopx.own'), null);
  REG.disallow('shop'); eq(REG.resolve('shop.own'), null);
});
test('allow() without an object resolves from own properties of the global object, lazily', () => {
  REG.allow('laterNs');
  eq(REG.resolve('laterNs.go'), null);
  globalThis.laterNs = { go: function () { return 1; } };
  eq(REG.resolve('laterNs.go').fn(), 1);
  REG.allow('SingleFn'); globalThis.SingleFn = function () { return 2; };
  eq(REG.resolve('SingleFn').fn(), 2);
});

// ---- reactivity (COR-04, 05, 06, 17) --------------------------------------------
test('COR-05 deep proxies with stable identity; user data is not marked', () => {
  const raw = { user: { name: 'a', tags: ['x'] }, list: [{ id: 1 }] };
  const s = xon.store('ident', raw);
  assert(s.user === s.user, 'nested proxy identity is stable');
  assert(s.list[0] === s.list[0]);
  for (let i = 0; i < 3; i++) s.user.name; // repeated access keeps it reactive
  eq(JSON.stringify(raw), '{"user":{"name":"a","tags":["x"]},"list":[{"id":1}]}');
  eq(Object.keys(raw.user), ['name', 'tags']);
  assert(!('__isReactive' in raw) && !('__path' in raw.user), 'no marker keys');
  assert(R.isReactive(s) && R.isReactive(s.user) && !R.isReactive(raw));
  assert(R.toRaw(s) === raw && R.toRaw(s.user) === raw.user);
  assert(xon.store('ident') === s, 'store(name) returns the store');
  assert(typeof globalThis.ident === 'undefined', 'stores are not put on the global object (SEC-11)');
});
test('COR-17 effects: per-key tracking, re-collected deps, microtask batch, flush, stop', async () => {
  const s = xon.store('fx', { a: 1, b: 2, on: true, n: { x: 1 } });
  let runs = 0, seen;
  const e = R.effect(() => { runs++; seen = s.on ? s.a : s.b; });
  eq([runs, seen], [1, 1]);
  s.b = 20; xon.flush(); eq(runs, 1, 'b is not a dependency while on is true');
  s.a = 2; s.a = 3; s.a = 4; eq(runs, 1, 'writes are batched');
  await Promise.resolve(); await Promise.resolve();
  eq([runs, seen], [2, 4], 'one run in a microtask');
  s.on = false; xon.flush(); eq([runs, seen], [3, 20]);
  s.a = 99; xon.flush(); eq(runs, 3, 'a is no longer a dependency');
  s.n.x = 5; xon.flush(); eq(runs, 3);
  e.stop(); s.b = 1; xon.flush(); eq(runs, 3, 'stopped');
});
test('COR-17 batch() flushes when it returns; a throwing effect is reported and does not break tracking', () => {
  const s = xon.store('fx2', { a: 1 });
  let runs = 0;
  R.effect(() => { runs++; s.a; });
  R.batch(() => { s.a = 2; s.a = 3; }); eq(runs, 2);
  const before = errors.length;
  silent(() => { R.effect(() => { if (s.a > 5) throw new Error('boom'); }); s.a = 9; xon.flush(); });
  assert(errors.length > before, 'the error went through xon.onError');
  silent(() => { s.a = 10; xon.flush(); }); eq(runs, 4, 'the other effect still runs');
});
test('COR-05 arrays, added keys and deletion are tracked', () => {
  const s = xon.store('arr', { items: [1, 2], map: {} });
  let len, keys, sum;
  R.effect(() => { len = s.items.length; sum = s.items.reduce((a, b) => a + b, 0); });
  R.effect(() => { keys = Object.keys(s.map).join(','); });
  s.items.push(3); xon.flush(); eq([len, sum], [3, 6]);
  s.items.splice(0, 1); xon.flush(); eq([len, sum], [2, 5]);
  s.items[0] = 10; xon.flush(); eq(sum, 13);
  s.map.a = 1; xon.flush(); eq(keys, 'a');
  delete s.map.a; xon.flush(); eq(keys, '');
  s.items = [7]; xon.flush(); eq([len, sum], [1, 7]);
});
test('COR-04 computed: dependency tracking, invalidation, laziness, chains', () => {
  const s = xon.store('cmp', { price: 100, qty: 2, rate: 0.1 });
  let calls = 0;
  const subtotal = R.computed(() => { calls++; return s.price * s.qty; });
  const total = R.computed('cmp.total', () => subtotal.value * (1 + s.rate));
  eq(Math.round(total.value), 220); total.value; subtotal.value; eq(calls, 1, 'cached');
  s.price = 150;                                   // a write after a read must not throw (COR-04)
  eq(subtotal.value, 300); eq(Math.round(total.value), 330); eq(calls, 2);
  let seen; R.effect(() => { seen = Math.round(total.value); });
  s.qty = 1; xon.flush(); eq(seen, 165);
  assert(R.getComputed('cmp.total') === total);
});
test('[full] createStateWithComputed: computed properties on a store', () => {
  const s = R.createStateWithComputed('cartc', { items: [{ price: 5 }, { price: 7 }], taxRate: 0.5 }, {
    itemCount() { return this.items.length; }, subtotal() { return this.items.reduce((a, i) => a + i.price, 0); }, total() { return this.subtotal * (1 + this.taxRate); }
  });
  eq([s.itemCount, s.subtotal, s.total], [2, 12, 18]);
  s.items.push({ price: 8 }); eq([s.itemCount, s.total], [3, 30]);
});
test('watch(path | getter) calls back with new and old value', () => {
  const s = xon.store('w', { user: { name: 'a' } });
  const log = [];
  const w = R.watch('w.user.name', (v, old) => log.push(old + '>' + v));
  R.watch(() => s.user.name.length, v => log.push('len' + v), { immediate: true });
  s.user.name = 'bob'; xon.flush();
  eq(log, ['len1', 'a>bob', 'len3']);
  w.stop(); s.user.name = 'cat'; xon.flush(); eq(log.length, 3, 'first watcher stopped; the second saw no change (same length)');
});
test('reactivity.read / write address a store by path and refuse unsafe paths', () => {
  xon.store('rw', { a: { b: 1 } });
  eq(R.read('rw.a.b'), 1); eq(R.write('rw.a.b', 2), true); eq(R.read('rw.a.b'), 2);
  eq(R.write('nostore.x', 1), false); eq(R.write('rw.__proto__.x', 1), false); eq(({}).x, undefined);
  eq(silent(() => xon.store('__proto__', {})), undefined);
  eq(silent(() => xon.store('bad name', {})), undefined);
});
test('[full] memo caches by key for a ttl', () => {
  let n = 0; const f = () => ++n;
  eq([R.memo(['k', 1], f), R.memo(['k', 1], f), R.memo(['k', 2], f)], [1, 1, 2]);
  R.clearCache(['k', 1]); eq(R.memo(['k', 1], f), 3);
});

// ---- template compiler (COR-21, SEC-06) -------------------------------------------
test('COR-21 interpolation is a single pass: no cross-field substitution, $ patterns are literal', () => {
  eq(T.interpolate('<b>{$a}</b><i>{$b}</i>', { a: '{$b}', b: "$& $' $1 $$" }, ['a', 'b'], { decode: false }), "<b>{$b}</b><i>$&amp; $&#39; $1 $$</i>");
});
test('text and attribute values are escaped for their context (attribute breakout stays inert)', () => {
  const out = T.interpolate('<input value="{$v}"><p>{$v}</p>', { v: '1" autofocus onfocus="alert(1)' }, ['v'], { decode: false });
  eq(out, '<input value="1&quot; autofocus onfocus=&quot;alert(1)"><p>1&quot; autofocus onfocus=&quot;alert(1)</p>');
  eq(T.interpolate('<p>{$v}</p>', { v: '<img src=x onerror=alert(1)>' }, ['v'], { decode: false }), '<p>&lt;img src=x onerror=alert(1)&gt;</p>');
});
test('SEC-06 URL attributes: javascript: / data: / vbscript: become "#", allowed schemes pass', () => {
  const tpl = '<a href="{$u}">x</a>';
  const f = u => T.interpolate(tpl, { u }, ['u'], { decode: false });
  eq(f('javascript:alert(1)'), '<a href="#">x</a>');
  eq(f(' JaVa\tScRiPt:alert(1)'), '<a href="#">x</a>');
  eq(f('data:text/html,<script>1</script>'), '<a href="#">x</a>');
  eq(f('vbscript:x'), '<a href="#">x</a>');
  eq(f('https://example.com/a?b=1&c=2'), '<a href="https://example.com/a?b=1&amp;c=2">x</a>');
  eq(f('/local/path'), '<a href="/local/path">x</a>'); eq(f('mailto:a@b.c'), '<a href="mailto:a@b.c">x</a>'); eq(f('tel:+123'), '<a href="tel:+123">x</a>');
  eq(T.interpolate('<form action="{$u}"><button formaction="{$u}">', { u: 'javascript:1' }, ['u'], { decode: false }), '<form action="#"><button formaction="#">');
  eq(T.interpolate('<img src="{$u}">', { u: 'data:image/png;base64,AAAA' }, ['u'], { decode: false }), '<img src="data:image/png;base64,AAAA">');
  eq(T.interpolate('<a href="{$u}">', { u: 'data:image/png;base64,AAAA' }, ['u'], { decode: false }), '<a href="#">');
  eq(T.interpolate('<a href="/user/{$u}">', { u: 'javascript:1' }, ['u'], { decode: false }), '<a href="/user/javascript:1">', 'not at the start of the URL: just escaped');
});
test('SEC-06 CSS and script contexts only take values that cannot change the context', () => {
  silent(() => {
    eq(T.interpolate('<i style="--c:{$c}">', { c: '#ff0000' }, ['c'], { decode: false }), '<i style="--c:#ff0000">');
    eq(T.interpolate('<i style="width:{$c}">', { c: 'calc(100% - 10px)' }, ['c'], { decode: false }), '<i style="width:calc(100% - 10px)">');
    eq(T.interpolate('<i style="color:{$c}">', { c: 'red;background:url(//evil/x)' }, ['c'], { decode: false }), '<i style="color:">');
    eq(T.interpolate('<i style="color:{$c}">', { c: 'expression(alert(1))' }, ['c'], { decode: false }), '<i style="color:">');
    eq(T.interpolate('<style>a{color:{$c}}</style>', { c: '}body{display:none' }, ['c'], { decode: false }), '<style>a{color:}</style>');
    eq(T.interpolate('<b onclick="go({$id})">', { id: '42' }, ['id'], { decode: false }), '<b onclick="go(42)">');
    eq(T.interpolate('<b onclick="go(\'{$id}\')">', { id: "');alert(1);('" }, ['id'], { decode: false }), '<b onclick="go(\'\')">');
    eq(T.interpolate('<script>var x = {$v};</script>', { v: 'alert(1)' }, ['v'], { decode: false }), '<script>var x = ;</script>');
  });
});
test('unquoted tag context only takes plain attributes', () => {
  silent(() => {
    eq(T.interpolate('<input {$a}>', { a: 'checked' }, ['a'], { decode: false }), '<input checked>');
    eq(T.interpolate('<input {$a}>', { a: 'onfocus=alert(1) autofocus' }, ['a'], { decode: false }), '<input >');
  });
});
test('COR-21 nested paths, {$index} and missing values in the generic (key-less) compiler', () => {
  const c = T.compile('<li data-i="{$index}">{$user.name} / {$user.address.city} / {$missing} / {$user.__proto__}</li>', null);
  eq(T.fill(c, { user: { name: 'Ann', address: { city: 'Oslo' } } }, { decode: false, index: 3 }), '<li data-i="3">Ann / Oslo /  / </li>', 'a prototype path reads as empty');
  eq(c.slots.map(s => s.key), ['index', 'user.name', 'user.address.city', 'missing', 'user.__proto__']);
});
test('security helpers: esc, URL allowlist, CSS values', () => {
  eq(S.esc('<a href="x">\'`&'), '&lt;a href=&quot;x&quot;&gt;&#39;&#96;&amp;');
  eq([S.isAllowedURL('javascript:x'), S.isAllowedURL('JAVASCRIPT:x'), S.isAllowedURL('java\nscript:x'), S.isAllowedURL('x/y:z'), S.isAllowedURL('https://a'), S.isAllowedURL('//a/b'), S.isAllowedURL('?a=b:c')], [false, false, false, true, true, true, true]);
  eq([S.isSafeCSSValue('12px'), S.isSafeCSSValue('rgb(1, 2, 3)'), S.isSafeCSSValue('url(x)'), S.isSafeCSSValue('a;b'), S.isSafeCSSValue('a:b')], [true, true, false, false, false]);
});
test('S-V3-01 registry: allow with only / except, deny(), and the hard name deny inside any namespace', () => {
  const ns = { actions: { save() { return 's'; }, loadScript() { return 'x'; } }, loadScript() { return 'x'; }, submitForm() { }, commandURL() { }, util: { requireStyle() { }, ok() { return 'ok'; } }, hidden() { return 'h'; } };
  REG.allow('dash', ns, { only: ['actions.*', 'util.*', 'loadScript'] });
  eq(REG.resolve('dash.actions.save').fn(), 's'); eq(REG.resolve('dash.util.ok').fn(), 'ok');
  eq([REG.resolve('dash.hidden'), REG.resolve('dash.loadScript'), REG.resolve('dash.actions.loadScript'), REG.resolve('dash.util.requireStyle'), REG.resolve('dash.submitForm'), REG.resolve('dash.commandURL')], [null, null, null, null, null, null]);
  REG.allow('dash2', ns, { except: ['hidden', 'util.*'] });
  eq([!!REG.resolve('dash2.actions.save'), REG.resolve('dash2.hidden'), REG.resolve('dash2.util.ok'), REG.resolve('dash2.loadScript')], [true, null, null, null]);
  const f = function () { return 1; }; REG.allow('dash3', { f: f, g: function () { return 2; } }); REG.deny(f);
  eq([REG.resolve('dash3.f'), REG.resolve('dash3.g').fn()], [null, 2]);
  eq(silent(() => REG.register('later2', f)), false, 'a denied function cannot be registered either');
  globalThis.optNs = { a: { go() { return 'go'; } }, b() { } }; REG.allow('optNs', { only: ['a.*'] });
  eq([REG.resolve('optNs.a.go').fn(), REG.resolve('optNs.b')], ['go', null], 'allow(ns, options) without an object');
});
test('S-V3-06 isAllowedURL decodes character references and refuses backslashes', () => {
  eq([S.isAllowedURL('jav&#x09;ascript:alert(1)'), S.isAllowedURL('&#106;avascript:x'), S.isAllowedURL('javascript&colon;x'), S.isAllowedURL('\\\\evil.com/x'), S.isAllowedURL('/a\\b'), S.isAllowedURL('/ok?a=1&amp;b=2'), S.isAllowedURL('https://x.y/?q=&lt;')], [false, false, false, false, false, true, true]);
});
test('C-V3-09 a write to a key read by 1,000 effects is not quadratic (100,000 writes)', () => {
  const s = xon.store('perf', { n: 0 }); let runs = 0;
  for (let i = 0; i < 1000; i++) R.effect(() => { runs++; return s.n; });
  const t0 = Date.now();
  for (let i = 0; i < 100000; i++) s.n = i + 1;
  const writes = Date.now() - t0; xon.flush();
  assert(writes < 1500, '100,000 writes took ' + writes + ' ms'); eq(runs, 2000, 'each effect ran once more');
});
test('C-V3-01 a store lookup is tracked: an effect made before the store exists runs when it is created or replaced', () => {
  let seen = 'none';
  R.effect(() => { const st = xon.store('lateStore'); seen = st ? st.v : 'none'; });
  xon.store('lateStore', { v: 1 }); xon.flush(); eq(seen, 1);
  xon.store('lateStore', { v: 2 }); xon.flush(); eq(seen, 2);
  let total = 'none'; R.effect(() => { total = R.read('lateStore.total'); });
  R.computed('lateStore.total', () => xon.store('lateStore').v * 10); xon.flush(); eq(total, 20);
});
run({ label: 'unit/core' });
