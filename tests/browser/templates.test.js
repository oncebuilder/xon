// Templates (% forms, keyed lists, classic & forms), the sanitizer, Trusted Types and the compat block.
const { test, run, assert, eq } = require('../lib/harness');
const B = require('../lib/browser');
const fs = require('fs');

test('COR-13 %name: data from a JSON <script> island and from a <template id> island; re-render never reuses the output', async t => {
  const page = await t.page(`
    <script type="application/json" id="users">{"items": [{"name": "Ann", "email": "ann@x.io"}, {"name": "Bob", "email": "bob@x.io"}]}</script>
    <template id="people">{"items": [{"name": "Cy", "email": "cy@x.io"}]}</template>
    <ul id="a" data-xon="%users"><li class="u">{$name} &lt;{$email}&gt; #{$index}</li></ul>
    <ul id="b" data-xon="%people"><li class="u">{$name}</li></ul>
    <template id="rowTpl"><li class="r">{$name}!</li></template>
    <ul id="c" data-xon="%rowTpl(users)"></ul><ul id="d"></ul><div data-xon="%rowTpl(people)~>#d"></div>
    <button id="again" data-xon="@click%users~>#a">again</button>`);
  const read = () => page.evaluate(() => ['a', 'b', 'c', 'd'].map(id => [...document.getElementById(id).children].map(li => li.textContent)));
  eq(await read(), [['Ann <ann@x.io> #0', 'Bob <bob@x.io> #1'], ['Cy'], ['Ann!', 'Bob!'], ['Cy!']]);
  await page.evaluate(() => { xon.render(); xon.render('#a'); });
  await page.click('#again').catch(() => {});
  eq((await read())[0], ['Ann <ann@x.io> #0', 'Bob <bob@x.io> #1'], 'same rows after rendering again');
});

test('template output is context-aware: attribute breakout stays inert, $ patterns literal, javascript: href neutralized (SEC-06)', async t => {
  const page = await t.page(`
    <script type="application/json" id="evil">{"items": [{"v": "1\\" autofocus onfocus=\\"window.__pwned_attr=1", "d": "$' and $& and $1", "u": "javascript:window.__pwned_href=1", "h": "<img src=x onerror=window.__pwned_text=1>", "c": "red;background:url(javascript:1)"}]}</script>
    <div id="out" data-xon="%evil"><input id="inp" value="{$v}"><p id="p">{$d}</p><a id="lnk" href="{$u}">go</a><span id="s">{$h}</span><i id="i" style="color:{$c}">c</i></div>`);
  await page.click('#lnk'); await page.waitForTimeout(100);
  const r = await page.evaluate(() => ({ value: inp.value, autofocus: inp.hasAttribute('autofocus'), onfocus: inp.hasAttribute('onfocus'), p: p.textContent, href: lnk.getAttribute('href'), s: s.textContent, sEls: s.children.length, style: i.getAttribute('style'),
    pwned: [window.__pwned_attr, window.__pwned_href, window.__pwned_text] }));
  eq(r.value, '1" autofocus onfocus="window.__pwned_attr=1'); eq([r.autofocus, r.onfocus], [false, false]);
  eq(r.p, "$' and $& and $1"); eq(r.href, '#'); eq([r.s, r.sEls], ['<img src=x onerror=window.__pwned_text=1>', 0]); eq(r.style, 'color:');
  eq(r.pwned, [null, null, null].map(() => undefined).map(v => v === undefined ? null : v));
});

test('keyed list: an update keeps untouched rows (focus and typed text survive); rows are added, removed and reordered', async t => {
  const page = await t.page(`<ul id="list" data-xon-key="id" data-xon=":each(todo.items)"><li data-id="{$id}"><input class="note" placeholder="note for {$text}"> <span class="tx">{$text}</span> <button data-xon="@click$todo.items.splice({$index}, 1)">x</button></li></ul>
    <ol id="byTpl" data-xon-key="id" data-xon="%rowT($todo.items)"></ol><template id="rowT"><li>{$index}:{$text}</li></template>`, {
    script: `xon.store('todo', { items: [{ id: 1, text: 'one' }, { id: 2, text: 'two' }, { id: 3, text: 'three' }] });`
  });
  await page.fill('li[data-id="2"] .note', 'typed text'); await page.focus('li[data-id="2"] .note');
  await page.evaluate(() => { window.row2 = document.querySelector('li[data-id="2"]'); const s = xon.store('todo'); s.items[0].text = 'ONE'; s.items.push({ id: 4, text: 'four' }); xon.flush(); });
  let r = await page.evaluate(() => ({ texts: [...document.querySelectorAll('#list .tx')].map(e => e.textContent), same: document.querySelector('li[data-id="2"]') === window.row2, value: document.querySelector('li[data-id="2"] .note').value, focused: document.activeElement === document.querySelector('li[data-id="2"] .note'), tpl: [...byTpl.children].map(e => e.textContent) }));
  eq(r, { texts: ['ONE', 'two', 'three', 'four'], same: true, value: 'typed text', focused: true, tpl: ['0:ONE', '1:two', '2:three', '3:four'] });
  await page.evaluate(() => { const s = xon.store('todo'); s.items.reverse(); xon.flush(); });
  r = await page.evaluate(() => ({ texts: [...document.querySelectorAll('#list .tx')].map(e => e.textContent), same: document.querySelector('li[data-id="2"]') === window.row2, value: document.querySelector('li[data-id="2"] .note').value }));
  eq(r, { texts: ['four', 'three', 'two', 'ONE'], same: true, value: 'typed text' }, 'C-V3-04: a moved row whose {$index} changed is patched in place - same node, typed text kept');
  await page.click('li[data-id="3"] button'); await page.evaluate(() => xon.flush());
  eq(await page.evaluate(() => [...document.querySelectorAll('#list .tx')].map(e => e.textContent)), ['four', 'two', 'ONE'], 'rows carry working data-xon');
});

test('[full] classic &pretemplate / &template: nested expansion, where / equal, show / info, form selectors, raw keys sanitized, markup in an island', async t => {
  const page = await t.page(`
    <template id="catsTPL">{"template": ["category"], "items": [{"category": "A"}, {"category": "B & C"}]}</template>
    <template id="menuTPL">{"template": ["category", "name", "href", "ico"], "items": [{"category": "A", "name": "One", "href": "index.php?route=one&v=1", "ico": "fa-a"}, {"category": "B & C", "name": "<b>Two</b>", "href": "javascript:alert(1)", "ico": "x\\" onclick=\\"window.__pwned_cls=1"}]}</template>
    <ul id="nav" class="d-none"><li data-xon="&pretemplate" data-source="catsTPL" class="cat"><span class="h">{$category}</span>
      <ul><li data-xon="&template" data-source="menuTPL" data-where="category" data-equal="{$category}" data-show="#nav" class="item"><a href="{$href}"><i class="ico {$ico}"></i> <span>{$name}</span></a></li></ul></li></ul>
    <template id="formTPL">{"template": ["id"], "selectors": ["title", "code"], "rawSelectors": ["code"], "items": [{"id": 5, "title": "R&amp;D &gt; 5", "code": "a &lt; b"}]}</template>
    <form data-xon="&template" data-source="formTPL" id="frm"><input name="title"><input name="code"><b class="id">{$id}</b></form>
    <template id="rawTPL">{"template": ["html", "plain"], "raw": ["html"], "items": [{"html": "\\u003Cspan class=\\u0022tag\\u0022 style=\\u0022--c:#fff\\u0022 data-tag=\\u0022x\\u0022\\u003Echip\\u003C/span\\u003E\\u003Cimg src=x onerror=\\u0022window.__pwned_raw=1\\u0022\\u003E\\u003Cscript\\u003Ewindow.__pwned_raw=2\\u003C/script\\u003E", "plain": "\\u003Ci\\u003Etext\\u003C/i\\u003E"}]}</template>
    <div data-xon="&template" data-source="rawTPL" class="rawrow"><div class="r">{$html}</div><div class="p">{$plain}</div></div>
    <template id="emptyTPL">{"template": ["a"], "items": []}</template>
    <p id="none" class="d-none">nothing here</p><div data-xon="&template" data-source="emptyTPL" data-info="#none" class="e">{$a}</div>
    <template id="markupTPL">{"template": ["t"], "items": [{"t": "a <a href='x'>link</a> b"}]}</template>
    <div data-xon="&template" data-source="markupTPL" class="m">{$t}</div>`);
  await page.waitForTimeout(100);
  const r = await page.evaluate(() => ({
    cats: [...document.querySelectorAll('.cat > .h')].map(e => e.textContent), items: [...document.querySelectorAll('.cat')].map(c => [...c.querySelectorAll('.item span')].map(s => s.textContent)),
    hrefs: [...document.querySelectorAll('.item a')].map(a => a.getAttribute('href')), icoOnclick: [...document.querySelectorAll('.item i')].some(i => i.hasAttribute('onclick')), navShown: !nav.classList.contains('d-none'),
    title: frm.querySelector('[name=title]').value, code: frm.querySelector('[name=code]').value, id: frm.querySelector('.id').textContent,
    raw: document.querySelector('.rawrow .r').innerHTML, plain: document.querySelector('.rawrow .p').textContent, none: !none.classList.contains('d-none'), m: document.querySelector('.m').textContent,
    left: document.querySelectorAll('[data-xon="&template"],[data-xon="&pretemplate"]').length, pwned: [window.__pwned_cls, window.__pwned_raw] }));
  eq(r.cats, ['A', 'B & C']); eq(r.items, [['One'], ['<b>Two</b>']]); eq(r.hrefs, ['index.php?route=one&v=1', '#']); eq([r.icoOnclick, r.navShown], [false, true]);
  eq([r.title, r.code, r.id], ['R&D > 5', 'a &lt; b', '5']);
  assert(/<span class="tag" style="--c:#fff" data-tag="x">chip<\/span>/.test(r.raw) && !/onerror|<script/i.test(r.raw), 'raw value keeps its markup but is sanitized: ' + r.raw);
  eq([r.plain, r.none, r.left], ['<i>text</i>', true, 0], 'every template was processed (an empty one loses its marker too)');
  assert(/a <a href=.?x.?>link<\/a> b/.test(r.m), 'a value with markup is shown as text: ' + r.m);
  eq(r.pwned, [null, null]);
});

test('SEC-12 / SEC-02 JSON islands are strict: no "repair" by regex, __proto__ keys dropped', async t => {
  const page = await t.page(`
    <script type="application/json" id="loose">{items: [{name: 'x',}],}</script>
    <script type="application/json" id="trail">{"items": [1, 2,]}</script>
    <script type="application/json" id="proto">{"items": [{"name": "ok", "__proto__": {"polluted": "yes"}}], "__proto__": {"polluted2": "yes"}}</script>
    <script type="application/json" id="keylike">{"items": [{"note": "a, b: c", "n": 1}]}</script>`);
  const r = await page.evaluate(() => ({ loose: xon.template.readJSON('loose'), trail: xon.template.readJSON('trail'), missing: xon.template.readJSON('nope'), proto: JSON.stringify(xon.template.readJSON('proto')), polluted: [({}).polluted, ({}).polluted2], keylike: xon.template.readJSON('keylike').items[0].note }));
  eq([r.loose, r.trail, r.missing], [false, false, false]); eq(r.proto, '{"items":[{"name":"ok"}]}'); eq(r.polluted, [null, null]); eq(r.keylike, 'a, b: c');
});

test('SEC-02 prototype pollution through data-xon is impossible', async t => {
  const page = await t.page(`<button id="pp" data-xon="@click$state.__proto__.polluted('yes')">pp</button><button id="pc" data-xon="@click$state.constructor.prototype.polluted2('yes')">pc</button>
    <button id="pa" data-xon="@click$take({__proto__: {polluted3: 1}})">pa</button><button id="pw" data-xon="@click$state.a='b'">ok</button>`, { script: `xon.data('state', xon.security.parseJSON('{"a": 1, "__proto__": {"polluted": "yes"}}')); xon.register('take', function (o) { window.took = o; });` });
  for (const id of ['pp', 'pc', 'pa', 'pw']) await page.click('#' + id);
  const r = await page.evaluate(() => ({ p: [({}).polluted, ({}).polluted2, ({}).polluted3], a: xon.store('state').a, w: xon.reactivity.write('state.__proto__.x', 1), u: xon.utils.set({}, 'constructor.prototype.y', 1), xy: [({}).x, ({}).y], parse: window.__errors.filter(e => e.phase === 'parse').length }));
  eq(r.p, [null, null, null]); eq([r.a, r.w, r.u], ['b', false, false]); eq(r.xy, [null, null]); eq(r.parse, 3);
});

test('SEC-08 the sanitizer: strict allowlist for unknown markup, template profile for author markup, parsed inertly', async t => {
  const page = await t.page(`<div id="box"></div>`);
  const dirty = `<p class="k" id="i" style="color:red" data-xon="@click$x()" onclick="window.__p=1">text <b>bold</b> <unknown>kept text</unknown></p><script>window.__p=2</script><img src="x" onerror="window.__p=3"><img src="/ok.png" alt="a">
    <a href="javascript:window.__p=4" target="_blank">j</a><a href="https://example.com" target="_blank">ok</a><iframe srcdoc="<script>parent.__p=5</script>"></iframe><form action="/x"><input name="q"><button>go</button></form>
    <svg><a xlink:href="javascript:window.__p=6"><text>s</text></a><script>window.__p=7</script></svg><math><mtext></mtext></math><style>*{display:none}</style><object data="x"></object><base href="//evil/">`;
  const r = await page.evaluate((html) => {
    const strict = xon.security.sanitizeHTML(html), tpl = xon.security.sanitizeHTML(html, 'template');
    xon.dom.setHTML('#box', html);
    return { strict, tpl, box: document.getElementById('box').innerHTML, p: window.__p };
  }, dirty);
  await page.waitForTimeout(150);
  for (const bad of [/<script/i, /onerror/i, /onclick/i, /javascript:/i, /<iframe/i, /<form/i, /<input/i, /<button/i, /<svg/i, /<style/i, /<object/i, /<base/i, /data-xon/i, /style=/i, /<unknown/i]) assert(!bad.test(r.strict), 'strict must not contain ' + bad + ': ' + r.strict);
  assert(/<p class="k" id="i">text <b>bold<\/b> kept text<\/p>/.test(r.strict) && /<img src="\/ok.png" alt="a">/.test(r.strict) && /href="https:\/\/example.com" target="_blank" rel="noopener noreferrer"/.test(r.strict), 'strict keeps safe content: ' + r.strict);
  for (const bad of [/<script/i, /onerror/i, /onclick/i, /javascript:/i, /srcdoc/i, /<object/i, /<base/i]) assert(!bad.test(r.tpl), 'template must not contain ' + bad + ': ' + r.tpl);
  assert(/data-xon="@click\$x\(\)"/.test(r.tpl) && /style="color:red"/.test(r.tpl) && /<form action="\/x">/.test(r.tpl) && /<svg>/.test(r.tpl), 'template profile keeps author markup: ' + r.tpl);
  eq(r.box, r.strict, 'setHTML default level = strict');
  eq(await page.evaluate(() => window.__p), undefined, 'nothing ran while sanitizing or inserting');
});

test('SEC-09 works with Trusted Types enforced: includes, templates, bindings and setHTML go through the "xon" policy', async t => {
  t.fragment('/layers/_tt.html', `<p id="tt">from include</p><button id="ttb" data-xon="@click$hi()">b</button>`, { headers: { 'X-Xon-Fragment': '1' } });
  const page = await t.page(`
    <script type="application/json" id="rows">{"items": [{"n": "r1"}, {"n": "r2"}]}</script>
    <div id="inc" data-xon="#layers/_tt"></div><ul id="tpl" data-xon="%rows"><li>{$n}</li></ul><div id="h" data-xon=":html(tt.body)"></div><div id="set"></div>
    <template id="cl">{"template": ["a"], "items": [{"a": "x &amp; y"}]}</template><p class="cl" data-xon=":text(tt.amp)"></p>`, {
    csp: "script-src 'self'; object-src 'none'; require-trusted-types-for 'script'; trusted-types xon",
    script: `xon.store('tt', { body: '<b>bold</b>', amp: 'x & y' }); xon.register('hi', function () { window.hi = 1; }); window.addEventListener('load', function () { xon.dom.setHTML('#set', '<i>set</i>'); });`
  });
  await page.waitForSelector('#tt'); await page.click('#ttb');
  const r = await page.evaluate(() => ({ tt: xon.security.trustedTypes, inc: document.getElementById('tt').textContent, tpl: [...tpl.children].map(l => l.textContent), h: h.innerHTML, set: set.innerHTML, cl: document.querySelector('.cl').textContent, hi: window.hi }));
  eq(r, { tt: true, inc: 'from include', tpl: ['r1', 'r2'], h: '<b>bold</b>', set: '<i>set</i>', cl: 'x & y', hi: 1 });
  eq(t.pageErrors, []); eq(t.consoleErrors.filter(e => /TrustedHTML|Trusted Type/i.test(e)), [], 'no sink of the core was blocked');
  // the policy is really enforced on this page: a plain string assignment is refused
  eq(await page.evaluate(() => { try { document.getElementById('set').innerHTML = '<b>x</b>'; return 'allowed'; } catch (e) { return 'blocked'; } }), 'blocked');
});

test('CSP script-src \'self\': the core never needs eval or inline script (and the page blocks them)', async t => {
  const page = await t.page(`<button id="b" data-xon="@click$hello()">b</button><div id="x" onclick="window.__inline=1">inline</div>`, { script: `xon.register('hello', function () { window.hello = 1; }); try { (0, eval)('1'); window.evalState = 'allowed'; } catch (e) { window.evalState = 'blocked'; }` });
  await page.click('#b'); await page.click('#x');
  const r = await page.evaluate(() => ({ hello: window.hello, inline: window.__inline, ev: window.evalState }));
  eq(r, { hello: 1, ev: 'blocked' });
  const src = fs.readFileSync(B.CORE, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');
  assert(!/\beval\s*\(|new\s+Function\s*\(|setTimeout\s*\(\s*['"]|document\.write\s*\(/.test(src), 'the source contains no eval / new Function / string timer / document.write call');
  assert(!/console\.(log|warn|error|info|debug)\s*\(/.test(src), 'no direct console.* call: logging goes through the one logger');
});

test('[full] classic & directives: registered commands only, one-time binding, data-onclick forms, &trigger, components', async t => {
  t.fragment('/js/xon.counter.js', `window.componentLoads = (window.componentLoads || 0) + 1; xon.counter = { init: function (el) { el.setAttribute('data-inits', (+el.getAttribute('data-inits') || 0) + 1); } };`, { type: 'application/javascript' });
  const page = await t.page(`
    <button id="c1" data-xon="&onclick" data-command="app.actions.go">go</button>
    <ul id="c2" data-xon="&onclick" data-query="li" data-command="app.actions.pick"><li id="l1">1</li><li id="l2">2</li></ul>
    <div id="c3" data-xon="&onclick" data-queries=".a .b" data-commands="app.actions.a app.actions.b"><i class="a" id="ia">a</i><i class="b" id="ib">b</i></div>
    <button id="c4" data-xon="&onclick" data-command="globalNotRegistered">no</button>
    <button id="c5" data-onclick="&command" data-command="app.actions.go">d1</button>
    <form id="f1"><input name="x"><button type="submit" id="sub">s</button></form><button id="c6" data-onclick="&trigger" data-trigger-submit="f1">trigger</button>
    <i id="c7" data-xon="&onload" data-command="app.actions.load"></i>
    <div id="k1" data-component="counter"></div><div id="k2" data-component="counter"></div><div id="k3" data-component="reactivity"></div><div id="k4" data-component="../evil"></div>
    <a id="c8" href="#moved" data-xon="&onclick" data-command="app.actions.go">link</a>`, {
    attrs: 'data-autoinit="false"',
    script: `xon.allow('app', { only: ['*'], auto: ['actions.load'] }); window.log = []; window.app = { actions: { go: function (el) { window.log.push('go:' + el.id + ':' + (this === xon)); }, pick: function (el) { window.log.push('pick:' + el.id); }, a: function (el) { window.log.push('a'); }, b: function () { window.log.push('b'); }, load: function (el) { window.log.push('load'); } } };
      window.globalNotRegistered = function () { window.__pwned_classic = 1; };
      document.getElementById('f1').onsubmit = function (e) { e.preventDefault(); window.log.push('submit'); };
      xon.init(); xon.render(); xon.render(); xon.render('#c2');`
  });
  await t.until(page, () => document.getElementById('k2').getAttribute('data-inits') === '1');
  for (const id of ['c1', 'l2', 'ia', 'ib', 'c4', 'c5', 'c6', 'c8']) await page.click('#' + id);
  const r = await page.evaluate(() => ({ log: window.log, pwned: window.__pwned_classic, hash: location.hash, loads: window.componentLoads, inits: [k1.getAttribute('data-inits'), k2.getAttribute('data-inits')], reserved: typeof xon.reactivity.store, k3: k3.getAttribute('data-binded'), k4: k4.getAttribute('data-binded') }));
  eq(r.log, ['load', 'load', 'load', 'go:c1:true', 'pick:l2', 'a', 'b', 'go:c5:true', 'submit', 'go:c8:true'], '&onload runs per covering render; every other binding is single');
  eq([r.pwned, r.hash, r.loads, r.inits, r.reserved, r.k3, r.k4], [null, '', 1, ['1', '1'], 'function', null, null]);
  assert(t.hitsFor(/evil|xon\.reactivity\.js/).length === 0, 'reserved / invalid component names load nothing');
});

test('[full] compat block: old flat helpers still work, count their use, warn once in debug mode - and can be cut out cleanly', async t => {
  const page = await t.page(`<div id="el" class="a"></div><div id="tgt"></div><template id="isl">{"items": [{"a": 1}]}</template>`, { attrs: 'data-path="/app"', head: '<meta name="x">' });
  const r = await page.evaluate(() => {
    const el = document.getElementById('el');
    xon.addClass(el, 'b'); xon.addClass(el, 'c'); xon.removeClass(el, 'a');
    const out = { cls: el.className, has: xon.hasClass(el, 'b'), url: xon.commandURL('ajax', 'pages', 'list'), json: xon.readJSON('isl').items[0].a, esc: xon.esc('<'), dec: xon.decodeEntities('&lt;'), num: xon.isNumeric('5'), obj: xon.isObject({}), render: typeof xon.render('tgt'), inArray: [1, 2].inArray(2) };
    xon.show(el); out.shown = el.style.display; xon.hide(el); out.hidden = el.style.display;
    out.hits = Object.assign({}, xon.compat.hits); out.map = xon.compat.map['xon.addClass'];
    return out;
  });
  eq([r.cls, r.has, r.url, r.json, r.esc, r.dec, r.num, r.obj, r.shown, r.hidden, r.inArray], ['b c', true, '/app/ajax.php?c=pages&o=list&csrf_token=', 1, '&lt;', '<', true, true, 'block', 'none', true]);
  eq([r.hits['xon.addClass'], r.hits['xon.removeClass'], r.hits['xon.render(id)'], r.hits['Array.prototype.inArray']], [2, 1, 1, 1]);
  eq(r.map, 'xon.dom.addClass(className, el)');
  eq(t.consoleLines, 0, 'no output while debug is off');
  await page.evaluate(() => { xon.debug.toggle(true); const el = document.getElementById('el'); xon.addClass(el, 'x'); xon.addClass(el, 'y'); xon.hasClass(el, 'x'); a('via a()'); });
  await page.waitForTimeout(50);
  eq(t.consoleLines, 4, 'one deprecation warning per name (addClass, hasClass, a) + the a() line itself');
  // the machine-readable map (js/compat-map.json) lists exactly the aliases the block defines
  const DASH = require('path').join(__dirname, '..', '..', 'docs') + '/';
  const json = JSON.parse(fs.readFileSync(DASH + 'compat-map.json', 'utf8')).map;
  const inCode = Object.keys(await page.evaluate(() => xon.compat.map)).sort();
  eq(Object.keys(json).filter(k => json[k].status === 'alias').sort(), inCode, 'compat-map.json aliases == xon.compat.map');
  assert(Object.keys(json).every(k => 'new' in json[k] && 'args' in json[k] && 'status' in json[k]));
  // the block is delimited and nothing outside it refers to it
  const src = fs.readFileSync(B.SRC, 'utf8');
  const start = src.indexOf('>>> XON-COMPAT-START'), end = src.indexOf('<<< XON-COMPAT-END');
  assert(start > 0 && end > start, 'markers present');
  const blockStart = src.lastIndexOf('/*', start), blockEnd = src.indexOf('*/', end) + 2;
  const rest = (src.slice(0, blockStart) + src.slice(blockEnd)).replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');
  assert(!/xon\.(deprecated|compat)\b|\bxon\.(addClass|removeClass|hasClass|commandURL|submitForm|readJSON|requireStyle|isFunctionExist|executeFunctionByName|csrf_token)\b/.test(rest), 'the core does not use the compat aliases');
  require('vm').runInNewContext(src.slice(0, blockStart) + src.slice(blockEnd), { module: { exports: {} }, globalThis: {}, console });
});

B.start().then(() => run({ label: 'browser/templates+security (' + (process.env.XON_BUILD || 'source') + ')', context: B.context, after: B.stop }));
