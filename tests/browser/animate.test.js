// The optional part "animate": data-enter / data-leave / data-move, played with the Web Animations API.
// Animations are queryable (el.getAnimations()), reduced motion is emulated, final states are checked
// after interruptions.
const { test, run, assert, eq } = require('../lib/harness');
const B = require('../lib/browser');

const partHits = t => t.hitsFor(/^\/parts\/xon\.animate\.js/).length;
// the part is there and the page has settled: from now on, what appears "enters"
const settled = async (t, page) => { await t.until(page, () => !!(window.xon.parts && window.xon.parts.animate)); await page.waitForTimeout(140); };
const idle = (t, page) => t.until(page, () => document.getAnimations().length === 0 && !document.querySelector('[data-xon-leaving]'));
const LIST = `<ul id="l" data-each="rows" data-each-key="id" KEEP><li id="r{$id}" EXTRA>{$title}</li></ul>`;
const ROWS = `xon.data('rows', [{ id: 1, title: 'one' }, { id: 2, title: 'two' }, { id: 3, title: 'three' }]);`;

test('ANIMATE the part is downloaded only by a page that uses one of its attributes', async t => {
  const before = partHits(t);
  const plain = await t.page(`<button id="b" data-toggle="m">Menu</button><nav id="m" hidden>menu</nav>`);
  await plain.click('#b');
  await plain.waitForTimeout(100);
  eq(partHits(t), before, 'a page without data-enter / data-leave / data-move never asks for the part');
  eq(await plain.evaluate(() => !!(xon.parts && xon.parts.animate)), false);
  const page = await t.page(`<p id="p" data-enter="fade">hello</p>`);
  await settled(t, page);
  eq(partHits(t), before + 1, 'one request, on first use');
  eq(await page.evaluate(() => document.getAnimations().length), 0, 'what is in the page from the start does not animate');
  eq(await page.evaluate(() => document.querySelectorAll('style').length), 0, 'no stylesheet is injected');
});

test('ANIMATE data-enter plays when the element is shown (data-toggle, data-if, hidden removed) and ends in the natural state', async t => {
  const page = await t.page(`<button id="b" data-toggle="m">Menu</button><nav id="m" hidden data-enter="slide" data-duration="300">menu</nav>
    <p id="i" data-if="ui.open" data-enter="scale">details</p><p id="h" hidden data-enter>plain</p>`, { script: `xon.data('ui', { open: false });` });
  await settled(t, page);
  await page.click('#b');
  const a = await t.until(page, () => { const l = m.getAnimations(); return l.length === 1 && { hidden: m.hidden, duration: l[0].effect.getTiming().duration, props: Object.keys(l[0].effect.getKeyframes()[0]).filter(k => k === 'opacity' || k === 'transform').sort().join(), expanded: b.getAttribute('aria-expanded') }; });
  eq(a, { hidden: false, duration: 300, props: 'opacity,transform', expanded: 'true' }, 'shown at once, only opacity + transform move');
  await page.evaluate(() => { xon.data('ui').open = true; xon.flush(); h.hidden = false; });
  await t.until(page, () => i.getAnimations().length === 1 && h.getAnimations().length === 1);
  eq(await page.evaluate(() => h.getAnimations()[0].effect.getTiming().duration), 200, 'the default is 200 ms; an empty data-enter is a fade');
  await idle(t, page);
  eq(await page.evaluate(() => [m, i, h].map(e => getComputedStyle(e).opacity + '/' + getComputedStyle(e).transform + '/' + (e.getAttribute('style') || '')).join(' ')), '1/none/ 1/none/ 1/none/', 'nothing is left behind');
});

test('ANIMATE data-leave: the element is hidden at once, an inert copy fades in its place; showing it again mid-way never leaves it invisible', async t => {
  const page = await t.page(`<button id="b" data-toggle="m">Menu</button><nav id="m" data-enter="fade" data-leave="fade" data-duration="400"><a href="/x" id="lnk">x</a><input name="q" value="1"></nav><p id="after">after</p>`);
  await settled(t, page);
  await page.click('#b');
  const s = await t.until(page, () => { const m = document.getElementById('m'), g = document.querySelector('[data-xon-leaving]'); return g && g.getAnimations().length === 1 && { hidden: m.hidden, expanded: b.getAttribute('aria-expanded'), inert: g.inert, aria: g.getAttribute('aria-hidden'), place: m.nextElementSibling === g, names: g.querySelectorAll('[name]').length, bound: g.hasAttribute('data-leave') || g.hasAttribute('data-enter'), text: g.textContent }; });
  eq(s, { hidden: true, expanded: 'false', inert: true, aria: 'true', place: true, names: 0, bound: false, text: 'x' }, 'state first, motion on a copy');
  // interrupted: shown again while the copy is still fading
  await page.click('#b');
  eq(await page.evaluate(() => [document.getElementById('m').hidden, !!document.querySelector('[data-xon-leaving]'), b.getAttribute('aria-expanded')]), [false, false, 'true'], 'the copy is gone the moment the element is back');
  await idle(t, page);
  eq(await page.evaluate(() => [document.getElementById('m').hidden, getComputedStyle(document.getElementById('m')).opacity, getComputedStyle(document.getElementById('m')).display !== 'none']), [false, '1', true]);
  // and a full leave ends with nothing but the hidden element
  await page.click('#b');
  await t.until(page, () => !!document.querySelector('[data-xon-leaving]'));
  await idle(t, page);
  eq(await page.evaluate(() => [m.hidden, document.querySelectorAll('nav').length, after.previousElementSibling === m, document.querySelectorAll('#m').length]), [true, 1, true, 1]);
  // data-if hides with display:none - the same
  const page2 = await t.page(`<p id="i" data-if="ui.open" data-leave="scale">details</p>`, { script: `xon.data('ui', { open: true });` });
  await settled(t, page2);
  await page2.evaluate(() => { xon.data('ui').open = false; xon.flush(); });
  await t.until(page2, () => { const g = document.querySelector('[data-xon-leaving]'); const i = document.getElementById('i'); return !!g && getComputedStyle(i).display === 'none' && getComputedStyle(g).display !== 'none' && g.getAnimations().length === 1; });
  await page2.evaluate(() => { xon.data('ui').open = true; xon.flush(); });
  await t.until(page2, () => !document.querySelector('[data-xon-leaving]') && getComputedStyle(i).display !== 'none');
});

test('ANIMATE rows of a list: a new row enters, a removed row leaves as a copy in its place, the first rows do not animate', async t => {
  const page = await t.page(LIST.replace('KEEP', '').replace('EXTRA', 'data-enter="fade" data-leave="fade" data-duration="300"'), { script: ROWS });
  await settled(t, page);
  eq(await page.evaluate(() => [l.children.length, document.getAnimations().length]), [3, 0]);
  await page.evaluate(() => { xon.data('rows').push({ id: 4, title: 'four' }); xon.flush(); });
  await t.until(page, () => !!window.r4 && r4.getAnimations().length === 1 && r1.getAnimations().length === 0);
  await idle(t, page);
  await page.evaluate(() => { xon.data('rows').splice(1, 1); xon.flush(); });
  const s = await t.until(page, () => { const g = l.querySelector('[data-xon-leaving]'); return g && g.getAnimations().length === 1 && { text: g.textContent, at: [...l.children].indexOf(g), real: l.querySelectorAll('li:not([data-xon-leaving])').length, aria: g.getAttribute('aria-hidden') }; });
  eq(s, { text: 'two', at: 1, real: 3, aria: 'true' }, 'the copy stands where the row was');
  await idle(t, page);
  eq(await page.evaluate(() => [...l.children].map(c => c.textContent).join()), 'one,three,four');
  // a row that only moved is not a row that left
  await page.evaluate(() => { xon.data('rows').reverse(); xon.flush(); });
  await page.waitForTimeout(60);
  eq(await page.evaluate(() => [document.querySelectorAll('[data-xon-leaving]').length, [...l.children].map(c => c.textContent).join()]), [0, 'four,three,one']);
  eq(await page.evaluate(() => window.__errors.length), 0);
});

test('ANIMATE data-move: reordered rows glide (FLIP, transform only) and end exactly in place; a removed row leaves as a fixed copy', async t => {
  const page = await t.page(LIST.replace('KEEP', 'data-move data-duration="400"').replace('EXTRA', 'data-leave="fade"'), { script: ROWS });
  await settled(t, page);
  await page.waitForTimeout(60); // the first measurement happens in an animation frame
  const top = () => page.evaluate(() => [...l.children].filter(c => !c.hasAttribute('data-xon-leaving')).map(c => c.textContent + ':' + Math.round(c.getBoundingClientRect().top)));
  const before = await top();
  await page.evaluate(() => { xon.data('rows').reverse(); xon.flush(); });
  const s = await t.until(page, () => { const a = r1.getAnimations(), c = r3.getAnimations(); return a.length === 1 && c.length === 1 && { mid: r2.getAnimations().length, keys: Object.keys(a[0].effect.getKeyframes()[0]).filter(k => !/^(offset|easing|composite|computedOffset)$/.test(k)).join(), from: a[0].effect.getKeyframes()[0].transform, d: a[0].effect.getTiming().duration }; });
  eq(s.mid, 0, 'the row that did not move is not animated');
  eq(s.keys, 'transform'); eq(s.d, 400);
  assert(/^translate\(0px, ?-\d+px\)$/.test(s.from), 'row one starts where it was (above): ' + s.from);
  // interrupted by another change: still ends in place
  await page.evaluate(() => { xon.data('rows').reverse(); xon.flush(); });
  await idle(t, page);
  eq(await top(), before, 'after two reversals every row is exactly where it started');
  eq(await page.evaluate(() => [...l.children].map(c => c.getAttribute('style') || '').join('')), '', 'no style is left on the rows');
  // remove the first row: the others close the gap while a fixed copy fades where it was
  await page.evaluate(() => { xon.data('rows').shift(); xon.flush(); });
  const g = await t.until(page, () => { const c = l.querySelector('[data-xon-leaving]'); return c && c.getAnimations().length === 1 && { pos: getComputedStyle(c).position, text: c.textContent, top: Math.round(c.getBoundingClientRect().top), moved: r2.getAnimations().length + r3.getAnimations().length }; });
  eq([g.pos, g.text, g.moved], ['fixed', 'one', 2]);
  eq('one:' + g.top, before[0], 'the copy is where the row was');
  await idle(t, page);
  eq(await page.evaluate(() => [...l.children].map(c => c.textContent).join()), 'two,three');
});

test('ANIMATE prefers-reduced-motion: no animation at all - states still change at once', async t => {
  const page = await t.page(`<button id="b" data-toggle="m">Menu</button><nav id="m" hidden data-enter="slide" data-leave="slide">menu</nav><p id="x" data-leave="fade">x</p>` +
    LIST.replace('KEEP', 'data-move').replace('EXTRA', 'data-enter="fade" data-leave="fade"'), { script: ROWS });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await settled(t, page);
  let made = 0;
  const count = async () => { made += await page.evaluate(() => document.getAnimations().length + document.querySelectorAll('[data-xon-leaving]').length); };
  await page.click('#b'); await count();
  eq(await page.evaluate(() => m.hidden), false);
  await page.click('#b'); await count();
  eq(await page.evaluate(() => m.hidden), true);
  await page.evaluate(() => { const r = xon.data('rows'); r.push({ id: 4, title: 'four' }); xon.flush(); }); await page.waitForTimeout(40); await count();
  await page.evaluate(() => { const r = xon.data('rows'); r.reverse(); r.splice(1, 1); xon.flush(); }); await page.waitForTimeout(40); await count();
  eq(await page.evaluate(() => [...l.children].map(c => c.textContent).join()), 'four,two,one');
  const api = await page.evaluate(async () => { const P = xon.parts.animate; const a = await P.leave(x, 'fade'); const hid = x.hidden; const b = await P.enter(x, 'scale'); let ran = 0; const c = await P.flip(l, () => { ran++; xon.data('rows').reverse(); }); return [a, hid, b, x.hidden, ran, c, document.getAnimations().length, [...l.children].map(c => c.textContent).join()]; });
  eq(api, [false, true, false, false, 1, false, 0, 'one,two,four'], 'the API resolves at once, with the final state set');
  await count();
  eq(made, 0, 'not one animation, not one copy');
  // motion comes back when the person turns the setting off again (it is read each time)
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.click('#b');
  await t.until(page, () => m.getAnimations().length === 1);
});

test('ANIMATE API enter / leave / flip: promises, final states after interruption and after a cancel from outside, clamped duration', async t => {
  const page = await t.page(`<p id="pa" data-duration="99999">a</p><p id="pz" data-duration="0">z</p><p id="pc" data-duration="300">c</p><p id="pd" data-duration="300">d</p>
    <ul id="l" data-move data-duration="300"><li id="k1">1</li><li id="k2">2</li><li id="k3">3</li></ul><i data-enter="fade"></i>`);
  await settled(t, page);
  eq(await page.evaluate(() => { xon.parts.animate.leave(pa, 'scale'); return pa.getAnimations()[0].effect.getTiming().duration; }), 2000, 'data-duration is clamped to 2000');
  eq(await page.evaluate(async () => { const r = await xon.parts.animate.leave(pz, 'fade'); return [r, pz.hidden, pz.getAnimations().length]; }), [false, true, 0], 'duration 0 = no animation, the state is set');
  // leave interrupted by enter: visible in the end, and the first promise still resolves
  eq(await page.evaluate(async () => { const P = xon.parts.animate; const first = P.leave(pc, 'fade'); await new Promise(r => setTimeout(r, 60)); const second = P.enter(pc, 'fade'); const r1 = await first; const r2 = await second; return [r1, r2, pc.hidden, getComputedStyle(pc).opacity, pc.getAnimations().length]; }), [false, true, false, '1', 0]);
  // a leave that somebody else cancels still reaches its final state
  eq(await page.evaluate(async () => { const p = xon.parts.animate.leave(pd, 'slide'); await new Promise(r => setTimeout(r, 40)); pd.getAnimations().forEach(x => x.cancel()); const r = await p; return [r, pd.hidden, pd.getAnimations().length]; }), [true, true, 0]);
  // a leave that runs to its end: hidden, and no fill left that would keep it transparent when shown again
  eq(await page.evaluate(async () => { const P = xon.parts.animate; await P.enter(pd); const r = await P.leave(pd, 'fade'); const hid = pd.hidden; pd.hidden = false; return [r, hid, getComputedStyle(pd).opacity, pd.getAnimations().length]; }), [true, true, '1', 0]);
  // flip(): change the rows inside the function
  const f = await page.evaluate(async () => { const tops = () => [...l.children].map(c => Math.round(c.getBoundingClientRect().top)); const before = tops(); const p = xon.parts.animate.flip('#l', () => { l.appendChild(k1); }); const moving = [k1, k2, k3].map(k => k.getAnimations().length); await p; await Promise.all(document.getAnimations().map(x => x.finished)); return [moving, [...l.children].map(c => c.id).join(), before.join() === tops().join()]; });
  eq(f, [[1, 1, 1], 'k2,k3,k1', true]);
  eq(await page.evaluate(async () => [await xon.parts.animate.enter('#nope'), await xon.parts.animate.leave('a[b', 'fade'), await xon.parts.animate.flip(null, () => { window.ran = 1; }), window.ran]), [false, false, false, 1], 'a missing element is not an error; the change is still made');
});

test('ANIMATE data-move="transition": flip() uses the View Transitions API when the browser has it, and cleans up', async t => {
  const page = await t.page(`<ul id="l" data-move="transition"><li id="k1">1</li><li id="k2">2</li><li id="k3">3</li></ul><ol id="bad" data-move="sideways"><li>x</li></ol>`);
  await settled(t, page);
  const r = await page.evaluate(async () => { const has = typeof document.startViewTransition === 'function'; const p = xon.parts.animate.flip(l, () => { l.insertBefore(k3, k1); }); const named = [k1, k2, k3].map(k => k.style.viewTransitionName).filter(Boolean).length; const done = await p; return { has, named, done, order: [...l.children].map(c => c.id).join(), left: [k1, k2, k3].map(k => k.getAttribute('style') || '').join('') }; });
  assert(r.has, 'this browser has view transitions');
  eq([r.named, r.order, r.left], [3, 'k3,k1,k2', '']);
  assert((await page.evaluate(() => window.__errors.map(e => e.message))).some(m => /^XON702:/.test(m)), 'an unknown data-move value is explained');
  // reduced motion: no view transition at all, the change happens at once
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const q = await page.evaluate(async () => { let calls = 0; const real = document.startViewTransition; document.startViewTransition = function () { calls++; return real.apply(document, arguments); };
    const done = await xon.parts.animate.flip(l, () => { l.appendChild(k3); }); document.startViewTransition = real; return [calls, done, [...l.children].map(c => c.id).join(), [k1, k2, k3].map(k => k.style.viewTransitionName).join('')]; });
  eq(q, [0, false, 'k1,k2,k3', ''], 'prefers-reduced-motion: startViewTransition is not called');
  // a browser without View Transitions: rows glide with FLIP instead
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const f = await page.evaluate(async () => { const real = document.startViewTransition; document.startViewTransition = undefined; const p = xon.parts.animate.flip(l, () => { l.insertBefore(k3, k1); }); const anims = document.getAnimations().length; const done = await p; document.startViewTransition = real; return [done, [...l.children].map(c => c.id).join(), anims > 0]; });
  eq(f.slice(0, 2), [true, 'k3,k1,k2'], 'without the API: FLIP');
});

test('ANIMATE from markup: $xon.animate.leave / $xon.animate.enter are offered handlers; a wrong kind is explained (XON701)', async t => {
  const page = await t.page(`<button id="go" data-xon="@click$xon.animate.leave('#note', 'fade')">Dismiss</button><button id="back" data-xon="@click$xon.animate.enter('#note', 'slide')">Show</button>
    <p id="note" data-duration="250">note</p><p id="bad" data-enter="explode">bad</p>`);
  await settled(t, page);
  await page.click('#go');
  eq(await page.evaluate(() => [note.hidden, note.getAnimations().length]), [false, 1], 'still visible while it plays');
  await t.until(page, () => note.hidden && note.getAnimations().length === 0);
  await page.click('#back');
  eq(await page.evaluate(() => [note.hidden, note.getAnimations().length]), [false, 1]);
  await idle(t, page);
  const errors = await page.evaluate(() => window.__errors.map(e => e.message));
  eq(errors.length, 1); assert(/^XON701: data-enter="explode"/.test(errors[0]) && /fade/.test(errors[0]), errors[0]);
  eq(await page.evaluate(() => { bad.hidden = true; bad.hidden = false; return new Promise(r => setTimeout(() => r(bad.getAnimations().length), 30)); }), 0, 'an unknown kind does nothing');
  eq(t.pageErrors, []);
});

B.start().then(() => run({ label: 'browser/animate (' + B.BUILD + ')', context: B.context, after: B.stop }));
