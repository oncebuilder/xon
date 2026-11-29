// The "components" part: a component is a file with blanks. Every page runs under CSP script-src 'self'.
// Component files are fixtures registered per test (unique tag names: the fixture server is shared by the tests).
const { test, run, assert, eq } = require('../lib/harness');
const B = require('../lib/browser');
const HTML = { type: 'text/html' }, JS = { type: 'application/javascript' };

/** wait until every listed element is a wired component instance */
const ready = (t, page, selector) => t.until(page, sel => !!(window.xon.parts.components) && [...document.querySelectorAll(sel)].every(el => xon.parts.components.has(el)) && document.querySelectorAll(sel).length > 0, selector);
const errors = page => page.evaluate(() => window.__errors.map(e => e.message));
const code = (list, n) => list.filter(m => m.indexOf('XON' + n + ':') === 0);

test('COMPONENTS blanks: text, attribute, URL - always data, never markup; missing = empty; {$word}, {uid}, {{word}}', async t => {
  t.fragment('/components/blank-box.html', `<div class="box"><h3>{title}</h3><p class="price" title="{title}">{$price}</p>
    <a id="{uid}-l" href="{link}">go</a><a class="ok" href="{good}">ok</a><a class="mid" href="/p/{slug}">mid</a><img alt="{alt}" src="{pic}">
    <span class="none">[{nothing}]</span><span class="lit">{{title}}</span><span class="css" style="color: {tone}; width: {w}">c</span><em>{Title} and {title}</em></div>`, HTML);
  const page = await t.page(`<blank-box id="a" title='Sta<b>rter</b> "q" &amp; co' price="<img src=x onerror=window.pwn=1>" link="javascript:window.pwn=1" good="/plans?x=1&amp;y=2" slug="a b" alt='"><script>window.pwn=1</script>' pic="data:text/html,<script>window.pwn=1</script>" tone="red" w="expression(alert(1))"></blank-box>
    <blank-box id="b" title="Two" link="  JaVaScRiPt:window.pwn=1"></blank-box>`);
  await ready(t, page, 'blank-box');
  const s = await page.evaluate(() => { const a = document.getElementById('a'), q = s => a.querySelector(s); return {
    h3: q('h3').textContent, h3kids: q('h3').children.length, title: q('.price').getAttribute('title'), price: q('.price').textContent, priceKids: q('.price').children.length,
    href: q('a').getAttribute('href'), good: q('.ok').getAttribute('href'), mid: q('.mid').getAttribute('href'), alt: q('img').getAttribute('alt'), src: q('img').getAttribute('src'),
    none: q('.none').textContent, lit: q('.lit').textContent, css: q('.css').getAttribute('style'), em: q('em').textContent, scripts: a.querySelectorAll('script').length,
    id: q('a').id, idB: document.querySelector('#b a').id, hrefB: document.querySelector('#b a').getAttribute('href'), pwn: window.pwn || 0 }; });
  eq(s.h3, 'Sta<b>rter</b> "q" & co', 'markup in an attribute is shown as text');
  eq([s.h3kids, s.priceKids, s.scripts, s.pwn], [0, 0, 0, 0], 'no element was made out of a value');
  eq(s.title, 'Sta<b>rter</b> "q" & co'); eq(s.price, '<img src=x onerror=window.pwn=1>');
  eq(s.href, '#', 'a javascript: address is replaced'); eq(s.hrefB, '#', 'however it is spelled');
  eq(s.good, '/plans?x=1&y=2'); eq(s.mid, '/p/a b'); eq(s.alt, '"><script>window.pwn=1</script>'); eq(s.src, '#', 'data:text/html is not a picture');
  eq(s.none, '[]', 'a missing attribute is empty'); eq(s.lit, '{title}', '{{word}} is the text {word}');
  eq(s.css, 'color: red; width: ', 'a value that is not a plain CSS value is dropped'); eq(s.em, 'Sta<b>rter</b> "q" & co and Sta<b>rter</b> "q" & co', 'blank names ignore case, like attributes');
  assert(/^xc\d+-l$/.test(s.id) && /^xc\d+-l$/.test(s.idB) && s.id !== s.idB, '{uid} differs per instance: ' + s.id + ' ' + s.idB);
  eq(await errors(page), []);
});

test('COMPONENTS slots: default, named, the default content of the file; unslotted content is dropped', async t => {
  t.fragment('/components/slot-card.html', `<header><slot name="head"><b>No title</b></slot></header><main><slot>Nothing here.</slot></main><footer><slot name="foot"></slot></footer>`, HTML);
  const page = await t.page(`<slot-card id="a"><h2 slot="head">Title</h2>Body <i id="keep" data-on-click="pageClick">text</i><small slot="foot">F1</small><small slot="foot">F2</small><u slot="nowhere">lost</u></slot-card>
    <slot-card id="b">   </slot-card><p id="out"></p>`, { script: `xon.use(function pageClick() { document.getElementById('out').textContent += 'clicked'; });` });
  const before = await page.evaluateHandle(() => document.getElementById('keep'));
  await ready(t, page, 'slot-card');
  const s = await page.evaluate(() => { const g = id => document.getElementById(id); return { head: g('a').querySelector('header').innerHTML, main: g('a').querySelector('main').textContent.trim(), foot: g('a').querySelector('footer').textContent,
    slots: document.querySelectorAll('slot').length, lost: document.querySelectorAll('u').length, bHead: g('b').querySelector('header').textContent, bMain: g('b').querySelector('main').textContent }; });
  eq(s.head, '<h2 slot="head">Title</h2>'); eq(s.main, 'Body text'); eq(s.foot, 'F1F2'); eq([s.slots, s.lost], [0, 0]);
  eq([s.bHead, s.bMain], ['No title', 'Nothing here.'], 'the default written in the file');
  assert(await page.evaluate(el => el === document.getElementById('keep') && el.isConnected, before), 'slotted nodes are moved, not copied');
  await page.click('#keep');
  eq(await page.textContent('#out'), 'clicked', 'the content of the tag still belongs to the page');
  eq(await errors(page), []);
});

test('COMPONENTS style: scoped to the tag, added once; comma lists, @media, :host', async t => {
  t.fragment('/components/tint-box.html', `<p class="in">inside</p><style>
    /* a comment { } */
    .in, p > b { color: rgb(1, 2, 3) }
    :host { display: block } :host(.big) .in { font-size: 40px }
    @media (min-width: 1px) { .in { margin-left: 7px } }
    @keyframes spin { from { opacity: 0 } to { opacity: 1 } }
  </style>`, HTML);
  const page = await t.page(`<tint-box id="a"></tint-box><tint-box id="b" class="big"></tint-box><tint-box id="c"></tint-box><p class="in" id="out">outside</p>`);
  await ready(t, page, 'tint-box');
  const s = await page.evaluate(() => { const cs = (sel, p) => getComputedStyle(document.querySelector(sel))[p]; const st = document.querySelectorAll('style[data-xon-component="tint-box"]'); return {
    styles: st.length, inHead: st[0].parentNode === document.head, css: st[0].textContent, inside: cs('#a .in', 'color'), outside: cs('#out', 'color'), host: cs('#a', 'display'), big: cs('#b .in', 'fontSize'), small: cs('#a .in', 'fontSize'), media: cs('#a .in', 'marginLeft'), outMedia: cs('#out', 'marginLeft') }; });
  eq([s.styles, s.inHead], [1, true], 'one <style> for three instances');
  eq(s.inside, 'rgb(1, 2, 3)'); assert(s.outside !== 'rgb(1, 2, 3)', 'the rule does not leak out of the component');
  eq([s.host, s.big, s.media, s.outMedia], ['block', '40px', '7px', '0px']); assert(s.small !== '40px');
  assert(/tint-box \.in, tint-box p > b\{/.test(s.css) && /@media \(min-width: 1px\)\{tint-box \.in\{/.test(s.css) && /@keyframes spin\{/.test(s.css) && s.css.indexOf('comment') === -1, s.css);
  const unit = await page.evaluate(() => { const f = xon.parts.components.scopeCSS; return [f('a,b:is(.x, .y) > c{x:1}', 't-g'), f(':host{a:b}:host(.on[x="a,b"]) i{c:d}', 't-g'), f('@import url("x.css");.a{b:c}', 't-g'), f('.a::before{content:"}{"}.b{c:d}', 't-g'), f('@supports (display:grid){@media print{.a{b:c}}}', 't-g')]; });
  eq(unit, ['t-g a, t-g b:is(.x, .y) > c{x:1}', 't-g{a:b}t-g.on[x="a,b"] i{c:d}', 't-g .a{b:c}' /* S2-20: @import is dropped */, 't-g .a::before{content:"}{"}t-g .b{c:d}', '@supports (display:grid){@media print{t-g .a{b:c}}}']);
});

test('COMPONENTS loading: one request per tag for many instances; data-style-nonce reaches the <style>; pages without custom tags do not ask for the part', async t => {
  t.fragment('/components/many-one.html', `<b>{n}</b><style>b { color: red }</style>`, HTML);
  let tags = ''; for (let i = 0; i < 40; i++) tags += `<many-one n="${i}"></many-one>`;
  const page = await t.page(tags, { attrs: 'data-style-nonce="abc123"' });
  await ready(t, page, 'many-one');
  await page.evaluate(() => { const el = document.createElement('many-one'); el.setAttribute('n', 'late'); el.id = 'late'; document.body.appendChild(el); });
  await ready(t, page, '#late');
  eq(await page.evaluate(() => [...document.querySelectorAll('many-one b')].map(b => b.textContent).join(',')), [...Array(40).keys()].join(',') + ',late');
  eq(t.hitsFor(/^\/components\/many-one\.html/).length, 1, 'the file is asked for once');
  eq(await page.evaluate(() => document.querySelector('style[data-xon-component="many-one"]').nonce), 'abc123');
  const before = t.hitsFor(/\/parts\/xon\.components\.js/).length;
  const plain = await t.page(`<p data-text="user.name"></p><button data-on-click="hi">hi</button>`, { script: `xon.data('user', { name: 'Ada' }); xon.use(function hi() {});` });
  await plain.click('button'); await plain.waitForTimeout(150);
  eq(t.hitsFor(/\/parts\/xon\.components\.js/).length, before, 'no custom tag, no download');
  eq(await plain.evaluate(() => typeof xon.component), 'undefined');
});

test('COMPONENTS methods belong to their component: not reachable from the page, not from another component; page functions stay reachable', async t => {
  t.fragment('/components/lock-a.html', `<button class="own" data-on-click="toggle">a</button><button class="page" data-on-click="pageFn">p</button><button class="theirs" data-on-click="other">o</button><i data-text="n"></i><slot></slot><script src="lock-a.js"></script>`, HTML);
  t.fragment('/components/lock-a.js', `xon.component('lock-a', { data: function () { return { n: 0 }; }, toggle: function (event, el) { this.n++; window.seen = [event.type, el.className, this.el.id, typeof this.send, this.attr('id')]; }, ready: function () {}, write: function () { window.pwn = 1; } });`, JS);
  t.fragment('/components/lock-b.html', `<button class="other" data-on-click="other">b</button><button class="steal" data-on-click="toggle">s</button><b data-text="count"></b><script src="lock-b.js"></script>`, HTML);
  t.fragment('/components/lock-b.js', `xon.component('lock-b', { data: function () { return { count: 0 }; }, other: function () { this.count++; } });`, JS);
  const page = await t.page(`<lock-a id="a"><button id="slotted" data-on-click="toggle">slotted</button></lock-a><lock-b id="b"></lock-b>
    <button id="page" data-on-click="toggle">page</button><button id="life" data-on-click="ready">r</button><p id="out"></p>`, { script: `xon.use(function pageFn() { document.getElementById('out').textContent += 'P'; });` });
  await ready(t, page, 'lock-a,lock-b');
  await page.click('#a .own');
  eq(await page.evaluate(() => { xon.flush(); return [document.querySelector('#a i').textContent, window.seen]; }), ['1', ['click', 'own', 'a', 'function', 'a']]);
  await page.click('#a .page'); eq(await page.textContent('#out'), 'P', 'a name the component does not own is a page function');
  await page.click('#b .other'); eq(await page.evaluate(() => { xon.flush(); return document.querySelector('#b b').textContent; }), '1');
  let before = (await errors(page)).length;
  await page.click('#page'); await page.click('#slotted'); await page.click('#b .steal'); await page.click('#a .theirs'); await page.click('#life');
  const after = await errors(page);
  eq(await page.evaluate(() => { xon.flush(); return [document.querySelector('#a i').textContent, document.querySelector('#b b').textContent]; }), ['1', '1'], 'nothing was called');
  eq(after.length - before, 5, 'each of the five is reported as an unknown name: ' + after.slice(before).join(' | '));
  // knowing the private name is not enough either: the call must come from inside the instance
  const name = await page.evaluate(() => document.querySelector('#a .own').getAttribute('data-on-click'));
  assert(/^xc_[a-z0-9]+_\d+\.toggle$/.test(name), name);
  eq(await page.evaluate(() => [typeof window.toggle, typeof window[document.querySelector('#a .own').getAttribute('data-on-click').split('.')[0]], !!xon.registry.resolve('toggle'), !!xon.registry.resolve('lock-a.toggle')]), ['undefined', 'undefined', false, false], 'nothing global');
  await page.evaluate(n => { const b = document.createElement('button'); b.id = 'forged'; b.textContent = 'f'; b.setAttribute('data-on-click', n); document.body.appendChild(b); }, name);
  await page.click('#forged');
  eq(await page.evaluate(() => { xon.flush(); return document.querySelector('#a i').textContent; }), '1');
  assert(code(await errors(page), 413).length === 1, 'refused with XON413');
  assert((await errors(page)).some(m => /refused to register/.test(m) || /XON113/.test(m)), 'a method called "write" is refused by the registry');
  eq(await page.evaluate(() => window.pwn || 0), 0);
});

test('COMPONENTS this.send -> data-on-<event> on the tag; private state per instance; data-text / data-if / data-class-* / data-model / data-attr-* / data-each inside', async t => {
  t.fragment('/components/tick-box.html', `<button class="t" data-on-click="toggle" data-attr-aria-pressed="open">{label}</button><p class="more" data-if="open && !locked">more</p><i data-text="count"></i>
    <span data-class-on="open">s</span><input data-model="note"><em data-text="note"></em><b class="page" data-text="shop.name"></b><q data-if="count > 1 || note == 'x'">q</q>
    <ul data-each="items"><li><span>{name}</span> <button data-on-click="drop">x</button></li></ul><script src="tick-box.js"></script>`, HTML);
  t.fragment('/components/tick-box.js', `xon.component('tick-box', {
    data: function () { return { open: false, locked: false, count: 0, note: '', items: [{ name: 'one' }, { name: 'two' }] }; },
    toggle: function () { this.open = !this.open; this.count++; this.bump(); this.send('toggled', { open: this.open, label: this.attr('label') }); },
    bump: function () { window.bumps = (window.bumps || 0) + 1; },
    drop: function (event, el) { var li = el.closest('li'); this.items.splice([].indexOf.call(li.parentNode.children, li), 1); }
  });`, JS);
  const page = await t.page(`<tick-box id="a" label="A" data-on-toggled="heard"></tick-box><tick-box id="b" label="B"></tick-box><div id="wrap" data-on-toggled="heardUp"><tick-box id="c" label="C"></tick-box></div><p id="out"></p>`, {
    script: `xon.data('shop', { name: 'Shop' }); xon.use(function heard(e, el) { document.getElementById('out').textContent += el.id + ':' + JSON.stringify(e.detail) + ';'; }, function heardUp(e) { document.getElementById('out').textContent += 'up:' + e.target.id + ';'; });` });
  await ready(t, page, 'tick-box');
  const snap = id => page.evaluate(id => { xon.flush(); const h = document.getElementById(id), q = s => h.querySelector(s); return [q('.t').getAttribute('aria-pressed'), getComputedStyle(q('.more')).display !== 'none', q('i').textContent, q('span').className, q('em').textContent, q('.page').textContent, getComputedStyle(q('q')).display !== 'none', [...h.querySelectorAll('li span')].map(s => s.textContent).join()]; }, id);
  eq(await snap('a'), ['false', false, '0', '', '', 'Shop', false, 'one,two']);
  await page.click('#a .t');
  eq(await snap('a'), ['true', true, '1', 'on', '', 'Shop', false, 'one,two']);
  eq(await snap('b'), ['false', false, '0', '', '', 'Shop', false, 'one,two'], 'the other instance has its own state');
  eq(await page.textContent('#out'), 'a:{"open":true,"label":"A"};');
  await page.click('#c .t'); eq(await page.textContent('#out'), 'a:{"open":true,"label":"A"};up:c;', 'the event bubbles');
  await page.fill('#b input', 'x');
  eq((await snap('b')).slice(4, 7), ['x', 'Shop', true]); eq((await snap('a'))[4], '', 'data-model writes the instance, not a shared name');
  await page.click('#a li:first-child button');
  eq([(await snap('a'))[7], (await snap('b'))[7]], ['two', 'one,two'], 'a method called from a row of the component\'s own list');
  await page.evaluate(() => { xon.data('shop').name = 'New'; });
  eq((await snap('a'))[5], 'New', 'page data stays reachable from the file');
  eq(await page.evaluate(() => window.bumps), 2, 'this.<method>() calls a sibling method');
  eq(await errors(page), []);
});

test('COMPONENTS ready() after the instance is in the page, removed() when it leaves; names are unregistered', async t => {
  t.fragment('/components/life-box.html', `<button data-on-click="hit">{name}</button><script src="life-box.js"></script>`, HTML);
  t.fragment('/components/life-box.js', `window.log = []; xon.component('life-box', { data: function () { return { n: 0 }; },
    ready: function () { window.log.push('ready:' + this.attr('name') + ':' + this.el.isConnected + ':' + !!this.el.querySelector('button') + ':' + this.n); },
    removed: function () { window.log.push('removed:' + this.attr('name')); }, hit: function () { this.n++; window.log.push('hit:' + this.n); } });`, JS);
  const page = await t.page(`<life-box id="a" name="A"></life-box><div id="box"><life-box id="b" name="B"></life-box></div>`);
  await ready(t, page, 'life-box');
  eq(await page.evaluate(() => window.log.slice().sort()), ['ready:A:true:true:0', 'ready:B:true:true:0']);
  const name = await page.evaluate(() => document.querySelector('#b button').getAttribute('data-on-click'));
  await page.evaluate(() => { window.kept = document.getElementById('b'); document.getElementById('box').textContent = ''; });
  await t.until(page, () => window.log.indexOf('removed:B') > -1);
  eq(await page.evaluate(n => [!!xon.registry.resolve(n), xon.parts.components.has(window.kept), window.log.filter(l => /removed/.test(l)).length], name), [false, false, 1]);
  // put back by hand: xon.parts.components.bind(el) wires the kept content and state again
  await page.evaluate(() => { document.body.appendChild(window.kept); xon.parts.components.bind(window.kept); });
  await page.click('#b button');
  eq(await page.evaluate(() => window.log.slice(-2)), ['ready:B:true:true:0', 'hit:1']);
  eq(await errors(page), []);
});

test('COMPONENTS an attribute change re-fills the blanks in place: nodes and typed text stay; changed(name, value, old)', async t => {
  t.fragment('/components/fill-box.html', `<h3>{title}</h3><a href="{link}">{title} - {price}</a><input class="typed"><input class="v" value="{price}"><script src="fill-box.js"></script>`, HTML);
  t.fragment('/components/fill-box.js', `xon.component('fill-box', { changed: function (name, value, old) { (window.changes = window.changes || []).push([name, value, old]); } });`, JS);
  const page = await t.page(`<fill-box id="a" title="One" price="1" link="/one"></fill-box>`);
  await ready(t, page, 'fill-box');
  await page.fill('#a .typed', 'my text');
  await page.evaluate(() => { const a = document.getElementById('a'); window.nodes = [a.querySelector('h3'), a.querySelector('h3').firstChild, a.querySelector('a'), a.querySelector('.typed')]; a.setAttribute('title', 'T<i>wo'); a.setAttribute('price', '2'); a.setAttribute('link', 'javascript:window.pwn=1'); a.setAttribute('price', '3'); });
  await t.until(page, () => document.querySelector('#a h3').textContent !== 'One');
  eq(await page.evaluate(() => { const a = document.getElementById('a'); return [a.querySelector('h3').textContent, a.querySelector('a').textContent, a.querySelector('a').getAttribute('href'), a.querySelector('.typed').value, a.querySelector('.v').value,
    window.nodes[0] === a.querySelector('h3'), window.nodes[1] === a.querySelector('h3').firstChild, window.nodes[2] === a.querySelector('a'), window.nodes[3] === a.querySelector('.typed'), a.querySelectorAll('i').length]; }),
    ['T<i>wo', 'T<i>wo - 3', '#', 'my text', '3', true, true, true, true, 0]);
  eq(await page.evaluate(() => window.changes), [['title', 'T<i>wo', 'One'], ['price', '3', '1'], ['link', 'javascript:window.pwn=1', '/one']], 'once per attribute and turn');
  await page.evaluate(() => document.getElementById('a').removeAttribute('title'));
  await t.until(page, () => document.querySelector('#a h3').textContent === '');
  eq(await errors(page), []);
});

test('COMPONENTS a server-rendered instance (data-xon-rendered) is attached: same nodes, behaviour wired through data-c-*', async t => {
  t.fragment('/components/ssr-box.html', `<h3>{title}</h3><button class="t" data-on-click="toggle">t</button><p class="more" data-if="open">more</p><i data-text="count"></i><slot></slot><style>h3 { color: rgb(9, 9, 9) }</style><script src="ssr-box.js"></script>`, HTML);
  t.fragment('/components/ssr-box.js', `xon.component('ssr-box', { data: function () { return { open: false, count: 0 }; }, toggle: function () { this.open = !this.open; this.count++; this.send('toggled', this.count); }, ready: function () { window.readyFor = (window.readyFor || '') + this.el.id; } });`, JS);
  const page = await t.page(`<ssr-box id="a" title="ignored now" data-xon-rendered data-on-toggled="heard"><h3 id="h">Server title</h3><button class="t" data-c-on-click="toggle" data-c-attr-aria-expanded="open">t</button><p class="more" data-c-if="open" hidden>more</p><i data-c-text="count">0</i><b data-c-class-on="open" data-c-text="shop.name">Shop</b><span id="s" data-on-click="pageClick">slotted</span><u data-c-each="x">bad</u></ssr-box>
    <ssr-box id="b" title="Client"><span>given</span></ssr-box><p id="out"></p>`, {
    script: `xon.data('shop', { name: 'Shop' }); window.first = [document.getElementById('h'), document.getElementById('h').firstChild, document.querySelector('#a .t'), document.getElementById('s')];
      xon.use(function heard(e) { document.getElementById('out').textContent += 'heard' + e.detail; }, function pageClick() { document.getElementById('out').textContent += 'page'; });` });
  await ready(t, page, 'ssr-box');
  const snap = () => page.evaluate(() => { xon.flush(); const a = document.getElementById('a'); return [a.querySelector('h3').textContent, a.querySelectorAll('h3').length, window.first[0] === a.querySelector('h3'), window.first[1] === a.querySelector('h3').firstChild, window.first[2] === a.querySelector('.t'), window.first[3] === document.getElementById('s'),
    getComputedStyle(a.querySelector('.more')).display !== 'none' && !a.querySelector('.more').hidden, a.querySelector('i').textContent, a.querySelector('.t').getAttribute('aria-expanded'), a.querySelector('b').className, a.querySelector('b').textContent]; });
  eq(await snap(), ['Server title', 1, true, true, true, true, false, '0', 'false', '', 'Shop'], 'kept as the server wrote it');
  await page.click('#a .t');
  eq((await snap()).slice(6), [true, '1', 'true', 'on', 'Shop']);
  await page.click('#s');
  eq(await page.textContent('#out'), 'heard1page');
  eq(await page.evaluate(() => [document.querySelector('#b h3').textContent, getComputedStyle(document.querySelector('#a h3')).color, window.readyFor.split('').sort().join('')]), ['Client', 'rgb(9, 9, 9)', 'ab'], 'the same file renders the other instance; the style applies to both');
  const errs = await errors(page);
  eq(code(errs, 411).length, 1, 'an attribute the attach step does not know is named: ' + errs.join(' | ')); eq(errs.length, 1);
});

test('COMPONENTS only the components folder of this site is trusted: another site, a path that climbs, a redirect and a wrong type are refused', async t => {
  t.fragment('/components/far-box.html', `<b>from the other site</b>`, HTML);
  const other = await t.page(`<far-box id="a">own</far-box>`, { attrs: `data-components="${B.OTHER}/components/"` });
  await t.until(other, () => window.__errors.length > 0);
  eq(code(await errors(other), 401).length, 1); eq(await other.textContent('#a'), 'own', 'the tag keeps its content');
  eq(t.hitsFor(/far-box/).length, 0, 'nothing was requested');

  const climb = await t.page(`<far-box id="a">own</far-box>`, { attrs: `data-components="/components/../t/"` });
  await t.until(climb, () => window.__errors.length > 0);
  eq(code(await errors(climb), 401).length, 1); eq(t.hitsFor(/far-box/).length, 0);

  t.fragment('/components/hop-box.html', '', { status: 302, headers: { location: B.OTHER + '/components/far-box.html', 'access-control-allow-origin': '*' } });
  t.fragment('/components/json-box.html', `<b>{"not":"html"}</b>`, { type: 'application/json' });
  t.fragment('/elsewhere/set-box.html', `<b>moved folder</b>`, HTML);
  const page = await t.page(`<hop-box id="h">own</hop-box><json-box id="j">own</json-box><set-box id="s">own</set-box>`, { script: `xon.part('components').then(function (c) { c.base = '/elsewhere'; });`, attrs: 'data-components="/components/"' });
  await t.until(page, () => window.__errors.length >= 2 && !!document.querySelector('#s b'));
  const errs = await errors(page);
  assert(errs.length === 2 && errs.every(m => /^XON40[23]:/.test(m)), errs.join(' | '));
  eq(await page.evaluate(() => [document.getElementById('h').textContent, document.getElementById('j').textContent, document.getElementById('s').textContent]), ['own', 'own', 'moved folder'], 'xon.parts.components.base moves the folder');
});

test('COMPONENTS errors say what to type: missing file, script inside the file, foreign script, a component that uses itself, blanks in the wrong place, bad name', async t => {
  t.fragment('/components/in-line.html', `<b id="il">ok</b><script>window.pwn = 1;</script><script src="/t/evil.js"></script><script src="https://example.com/x.js"></script>`, HTML);
  t.fragment('/components/self-box.html', `<p>{n}</p><self-box n="again"></self-box>`, HTML);
  t.fragment('/components/ping-box.html', `<pong-box></pong-box>`, HTML);
  t.fragment('/components/pong-box.html', `<ping-box></ping-box>`, HTML);
  t.fragment('/components/bad-blank.html', `<button data-on-click="{action}" data-xon="@click\${fn}()" {flag}>b</button><a onclick="window.pwn=1" href="javascript:window.pwn=1">a</a><iframe srcdoc="<script>window.pwn=1</script>"></iframe>`, HTML);
  t.fragment('/components/no-js.html', `<b>still shown</b><script src="no-js.js"></script>`, HTML);
  t.fragment('/components/mute-js.html', `<b>still shown</b><script src="./mute-js.js"></script>`, HTML);
  t.fragment('/components/mute-js.js', `window.muteLoaded = 1;`, JS);
  const page = await t.page(`<no-file id="m">own content</no-file><no-file>second</no-file><in-line></in-line><self-box n="top"></self-box><ping-box></ping-box><bad-blank action="pwn" fn="pwn" flag="onclick"></bad-blank><no-js></no-js><mute-js></mute-js>`,
    { script: `xon.use(function pwn() { window.pwn = 1; }); xon.part('components').then(function () { xon.component('pricebox', {}); xon.component('ok-name', null); });` });
  await ready(t, page, 'in-line,self-box,bad-blank,no-js,mute-js');
  await t.until(page, () => window.__errors.filter(e => /^XON408/.test(e.message)).length >= 2, null, 8000);
  const errs = await errors(page);
  const one = (n, re) => { const hit = code(errs, n).filter(m => re.test(m)); assert(hit.length === 1, 'XON' + n + ' ' + re + ' x' + hit.length + ': ' + errs.join(' | ')); };
  one(402, /create \/components\/no-file\.html/); eq(t.hitsFor(/no-file\.html/).length, 1, 'asked once for two instances');
  one(405, /Move the code to \/components\/in-line\.js/); one(406, /\/t\/evil\.js/); one(406, /example\.com/);
  one(408, /<self-box> uses itself/); one(408, /nested more than/);
  one(409, /data-on-click/); one(409, /data-xon/); one(410, /\{flag\}/);
  one(407, /no-js\.js could not be loaded/); one(407, /mute-js\.js was loaded but/);
  one(400, /"pricebox"/); one(400, /needs an object/);
  await page.click('bad-blank button'); await page.click('bad-blank a');
  eq(await page.evaluate(() => [window.pwn || 0, window.muteLoaded, document.getElementById('m').textContent, document.getElementById('il').textContent, document.querySelector('self-box p').textContent, document.querySelectorAll('self-box self-box').length,
    document.querySelector('bad-blank a').hasAttribute('onclick'), document.querySelector('bad-blank a').hasAttribute('href'), document.querySelectorAll('bad-blank iframe[srcdoc]').length, document.querySelectorAll('no-js b, mute-js b').length]),
    [0, 1, 'own content', 'ok', 'top', 0, false, false, 0, 2]);
  eq(t.hitsFor(/evil\.js|example\.com/).length, 0);
});

test('COMPONENTS tags that arrive later become components: a server fragment, a data-each row, an element a script added (bind)', async t => {
  t.fragment('/components/late-box.html', `<b class="late">{name}</b>`, HTML);
  t.fragment('/f/late-frag', `<late-box id="f" name="from the server"></late-box>`, { headers: { 'X-Xon-Fragment': '1' } });
  const page = await t.page(`<div id="box" data-load="/f/late-frag"></div><ul data-each="people"><li><late-box name="{name}"></late-box></li></ul>`, { script: `xon.data('people', [{ name: 'Ada' }, { name: 'Bo' }]);` });
  await t.until(page, () => document.querySelectorAll('.late').length === 3, null, 6000);
  eq(await page.evaluate(() => [...document.querySelectorAll('.late')].map(b => b.textContent).sort().join()), 'Ada,Bo,from the server');
  await page.evaluate(() => { const el = document.createElement('late-box'); el.setAttribute('name', 'by hand'); document.body.appendChild(el); xon.parts.components.bind(el); });
  await t.until(page, () => document.querySelectorAll('.late').length === 4);
  eq(await errors(page), []);
});

test('COMPONENTS components inside components, and under Trusted Types', async t => {
  t.fragment('/components/out-box.html', `<section><h2>{title}</h2><in-box label="{title}!"><b data-text="n"></b><slot></slot></in-box><button class="o" data-on-click="up">up</button></section><script src="out-box.js"></script>`, HTML);
  t.fragment('/components/out-box.js', `xon.component('out-box', { data: function () { return { n: 1 }; }, up: function () { this.n++; } });`, JS);
  t.fragment('/components/in-box.html', `<div class="in"><em>{label}</em><slot></slot><button class="i" data-on-click="up">in</button><i data-text="n"></i></div><script src="in-box.js"></script>`, HTML);
  t.fragment('/components/in-box.js', `xon.component('in-box', { data: function () { return { n: 100 }; }, up: function () { this.n += 100; } });`, JS);
  const page = await t.page(`<out-box id="a" title="Hi"><span>given</span></out-box>`, { csp: "script-src 'self'; object-src 'none'; base-uri 'self'; require-trusted-types-for 'script'; trusted-types xon" });
  await ready(t, page, 'out-box,in-box');
  const snap = () => page.evaluate(() => { xon.flush(); const a = document.getElementById('a'); return [a.querySelector('h2').textContent, a.querySelector('em').textContent, a.querySelector('.in b').textContent, a.querySelector('.in span').textContent, a.querySelector('.in i').textContent]; });
  eq(await snap(), ['Hi', 'Hi!', '1', 'given', '100']);
  await page.click('#a .o'); eq((await snap()).slice(2), ['2', 'given', '100'], 'the outer method changed the outer state, shown inside the inner component');
  await page.click('#a .i'); eq((await snap()).slice(2), ['2', 'given', '200']);
  await page.evaluate(() => document.getElementById('a').setAttribute('title', 'Yo'));
  await t.until(page, () => document.querySelector('#a em').textContent === 'Yo!');
  eq(await errors(page), []); eq(t.pageErrors, []); eq(t.consoleErrors, []);
});

B.start().then(() => run({ label: 'browser/components (' + B.BUILD + ')', context: B.context, after: B.stop }));
