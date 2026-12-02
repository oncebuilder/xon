// The part "sortable": reorder the children of a data-sortable element by dragging (pointer events) or with the
// keyboard (Space picks up, arrows move, Space drops, Esc puts back), with live-region announcements; a data-each
// list on the same element is reordered in the data. Event "sorted" { from, to, order }.
const { test, run, assert, eq } = require('../lib/harness');
const B = require('../lib/browser');

const errors = page => page.evaluate(() => window.__errors.map(e => e.message));
const ready = (t, page, sel) => t.until(page, s => !!(window.xon && xon.parts && xon.parts.sortable) && [...document.querySelectorAll(s + ' > *')].every(i => i.tabIndex === 0), sel || '[data-sortable]', 6000);
const order = (page, sel) => page.evaluate(s => [...document.querySelectorAll(s + ' > *')].map(e => e.textContent.trim()).join(), sel);
const live = page => page.evaluate(() => { const l = document.getElementById('xon-sortable-live'); return l ? l.textContent : null; });
const SCRIPT = `window.heard = []; xon.use(function heard(e) { window.heard.push(e.detail); });`;

test('SORTABLE the part is loaded by data-sortable only; items get tabindex and the instructions; one live region', async t => {
  const first = t.hits.length, plain = await t.page(`<ul><li>a</li></ul>`);
  await plain.waitForTimeout(150);
  eq(t.hits.slice(first).filter(h => /xon\.sortable/.test(h.path)).length, 0, 'not loaded without data-sortable');
  const page = await t.page(`<ul id="l" data-sortable><li>A</li><li tabindex="-1">B</li><li aria-describedby="own">C</li></ul><span id="own">own</span>`);
  await t.until(page, () => !!(window.xon.parts && xon.parts.sortable) && !!document.getElementById('xon-sortable-live'), null, 6000);
  eq(await page.evaluate(() => { const li = [...document.querySelectorAll('#l li')], help = document.getElementById('xon-sortable-help'), lv = document.getElementById('xon-sortable-live');
    return [li.map(x => x.tabIndex).join(), li.map(x => x.getAttribute('aria-describedby')).join('|'), /Space/.test(help.textContent), help.hidden, lv.getAttribute('aria-live'), lv.textContent, document.querySelectorAll('#xon-sortable-live').length]; }),
    ['0,-1,0', 'xon-sortable-help|xon-sortable-help|own xon-sortable-help', true, true, 'assertive', '', 1]);
  eq(t.hitsFor(/xon\.sortable/).length, 1);
  eq(await errors(page), []);
});

test('SORTABLE keyboard: Space picks up, arrows move, Space drops - announced at each step; "sorted" { from, to, order }', async t => {
  const page = await t.page(`<ol id="l" data-sortable data-on-sorted="heard"><li id="a">Apples</li><li id="b">Pears</li><li id="c" data-value="P">Plums</li></ol><button id="after">after</button>`, { script: SCRIPT });
  await ready(t, page);
  await page.focus('#a');
  await page.keyboard.press('ArrowDown');
  eq(await page.evaluate(() => document.activeElement.id), 'b', 'not picked up: arrows move the focus');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Space');
  eq(await live(page), 'Picked up Apples. Position 1 of 3.');
  eq(await page.evaluate(() => document.getElementById('a').classList.contains('xon-sortable-grabbed')), true);
  await page.keyboard.press('ArrowDown');
  eq([await order(page, '#l'), await live(page), await page.evaluate(() => document.activeElement.id)], ['Pears,Apples,Plums', 'Apples: position 2 of 3.', 'a']);
  await page.keyboard.press('End');
  eq(await order(page, '#l'), 'Pears,Plums,Apples');
  await page.keyboard.press('Space');
  eq([await live(page), await page.evaluate(() => [document.activeElement.id, document.getElementById('a').classList.contains('xon-sortable-grabbed')])], ['Dropped Apples at position 3 of 3.', ['a', false]]);
  eq(await page.evaluate(() => window.heard), [{ from: 0, to: 2, order: ['b', 'P', 'a'] }]);
  eq(await errors(page), []); eq(t.pageErrors, []);
});

test('SORTABLE keyboard: Esc (and Tab) put the item back; a drop at the same place sends no event', async t => {
  const page = await t.page(`<ul id="l" data-sortable data-on-sorted="heard"><li id="a">A</li><li id="b">B</li><li id="c">C</li></ul><button id="after">after</button>`, { script: SCRIPT });
  await ready(t, page);
  await page.focus('#b');
  await page.keyboard.press('Enter'); await page.keyboard.press('ArrowUp');
  eq(await order(page, '#l'), 'B,A,C');
  await page.keyboard.press('Escape');
  eq([await order(page, '#l'), await live(page), await page.evaluate(() => document.activeElement.id)], ['A,B,C', 'B is back at position 2 of 3.', 'b']);
  await page.keyboard.press('Space'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('Tab');
  eq(await order(page, '#l'), 'A,B,C', 'Tab leaves: put back');
  await page.focus('#c'); await page.keyboard.press('Space'); await page.keyboard.press('Space');
  eq(await page.evaluate(() => window.heard.length), 0);
  eq(await errors(page), []);
});

test('SORTABLE pointer: drag an item through the list; the click that ends a drag is not a click; Esc cancels a drag', async t => {
  const page = await t.page(`<ul id="l" data-sortable data-on-sorted="heard" style="list-style:none;padding:0"><li id="a" style="height:40px">A</li><li id="b" style="height:40px">B</li><li id="c" style="height:40px">C</li></ul>`,
    { script: SCRIPT + ` window.clicks = 0; document.getElementById('a').addEventListener('click', function () { window.clicks++; });` });
  await ready(t, page);
  const box = id => page.evaluate(id => { const r = document.getElementById(id).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, h: r.height }; }, id);
  const a = await box('a'), c = await box('c');
  await page.mouse.move(a.x, a.y); await page.mouse.down();
  await page.mouse.move(a.x, a.y + 10, { steps: 2 });
  eq(await page.evaluate(() => [document.getElementById('a').classList.contains('xon-sortable-dragging'), document.getElementById('l').classList.contains('xon-sortable-active')]), [true, true]);
  await page.mouse.move(c.x, c.y + c.h / 3, { steps: 6 });
  eq(await order(page, '#l'), 'B,C,A');
  await page.mouse.up();
  eq(await page.evaluate(() => [window.heard, window.clicks, document.getElementById('a').classList.contains('xon-sortable-dragging')]), [[{ from: 0, to: 2, order: ['b', 'c', 'a'] }], 0, false]);
  eq(await live(page), 'Dropped A at position 3 of 3.');
  await page.click('#a');
  eq(await page.evaluate(() => window.clicks), 1, 'a plain click still is a click');
  const b = await box('b');
  await page.mouse.move(b.x, b.y); await page.mouse.down(); await page.mouse.move(b.x, b.y + 60, { steps: 5 });
  eq(await order(page, '#l'), 'C,B,A');
  await page.keyboard.press('Escape'); await page.mouse.up();
  eq(await order(page, '#l'), 'B,C,A', 'Esc put it back');
  eq(await page.evaluate(() => window.heard.length), 1);
  eq(await errors(page), []);
});

test('SORTABLE pointer: table rows; a handle; buttons and fields inside an item stay usable; data-sortable-off', async t => {
  const page = await t.page(`<table><caption>Rows</caption><tbody id="tb" data-sortable data-sortable-handle=".grip">
      <tr id="r1"><td><span class="grip">::</span></td><td>One</td><td><button type="button" id="btn">x</button></td></tr>
      <tr id="r2"><td><span class="grip">::</span></td><td>Two</td><td></td></tr></tbody></table>
    <ul id="l" data-sortable><li id="a"><input id="in" value="type here"></li><li id="b">B</li></ul>`);
  await ready(t, page, '#tb'); await ready(t, page, '#l');
  const at = sel => page.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, sel);
  const rows = () => page.evaluate(() => [...document.querySelectorAll('#tb tr')].map(r => r.id).join());
  let p = await at('#r1 td:nth-child(2)');
  await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.move(p.x, p.y + 80, { steps: 5 }); await page.mouse.up();
  eq(await rows(), 'r1,r2', 'not by the row: only by the handle');
  p = await at('#r1 .grip');
  await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.move(p.x, p.y + 80, { steps: 5 }); await page.mouse.up();
  eq(await rows(), 'r2,r1');
  eq(await page.evaluate(() => getComputedStyle(document.querySelector('#r1 .grip')).touchAction), 'none');
  p = await at('#in');
  await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.move(p.x, p.y + 60, { steps: 5 }); await page.mouse.up();
  eq(await order(page, '#l'), ',B', 'a drag that starts in a field selects text, it does not move the item');
  const said = await live(page);
  await page.focus('#in'); await page.keyboard.press('End'); await page.keyboard.press('Space');
  eq(await page.evaluate(() => [document.getElementById('in').value, document.getElementById('xon-sortable-live').textContent]), ['type here ', said], 'Space in a field types a space');
  await page.evaluate(() => document.getElementById('l').setAttribute('data-sortable-off', ''));
  await page.focus('#b'); await page.keyboard.press('Space'); await page.keyboard.press('ArrowUp');
  eq(await page.evaluate(() => [...document.querySelectorAll('#l li')].map(l => l.id).join()), 'a,b');
  eq(await errors(page), []);
});

test('SORTABLE with data-each (keyed): the items of the data move, the row and the focus go with them; order = the keys', async t => {
  const page = await t.page(`<ul id="l" data-sortable data-each="todo.items" data-each-key="id" data-on-sorted="heard"><li>{title}</li></ul>`,
    { script: SCRIPT + ` xon.data('todo', { items: [{ id: 1, title: 'Write' }, { id: 2, title: 'Test' }, { id: 3, title: 'Ship' }] });` });
  await t.until(page, () => document.querySelectorAll('#l li').length === 3);
  await ready(t, page);
  await page.evaluate(() => { window.ship = document.querySelectorAll('#l li')[2]; window.ship.focus(); });
  await page.keyboard.press('Space'); await page.keyboard.press('ArrowUp'); await page.keyboard.press('ArrowUp');
  eq(await order(page, '#l'), 'Ship,Write,Test');
  await page.keyboard.press('Space');
  eq(await page.evaluate(() => [xon.data('todo').items.map(i => i.id).join(), [...document.querySelectorAll('#l li')].map(l => l.textContent).join(), document.activeElement === window.ship, document.querySelectorAll('#l li')[0] === window.ship]), ['3,1,2', 'Ship,Write,Test', true, true]);
  eq(await page.evaluate(() => window.heard), [{ from: 2, to: 0, order: [3, 1, 2] }]);
  // the data stays the truth: a later change of the data draws the rows in its order
  await page.evaluate(() => { xon.data('todo').items.push({ id: 4, title: 'Rest' }); });
  await t.until(page, () => document.querySelectorAll('#l li').length === 4);
  eq(await order(page, '#l'), 'Ship,Write,Test,Rest');
  eq(await page.evaluate(() => document.querySelectorAll('#l li')[3].tabIndex), 0, 'a row added later can take the focus');
  const a = await page.evaluate(() => { const r = document.querySelectorAll('#l li')[0].getBoundingClientRect(); return { x: r.left + 20, y: r.top + r.height / 2, h: r.height }; });
  await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(a.x, a.y + a.h * 1.6, { steps: 6 }); await page.mouse.up();
  eq(await page.evaluate(() => xon.data('todo').items.map(i => i.id).join()), '1,3,2,4');
  eq(await order(page, '#l'), 'Write,Ship,Test,Rest');
  eq(await errors(page), []); eq(t.pageErrors, []);
});

test('SORTABLE words in your language; a list inside data-xon-words="off" is not sortable', async t => {
  const page = await t.page(`<ul id="l" data-sortable data-sortable-grabbed="Wzięto {item} ({position}/{count})" data-sortable-label="x"><li data-sortable-label="Jabłka">A</li><li>B</li></ul>
    <div data-xon-words="off"><ul id="off" data-sortable><li>X</li><li>Y</li></ul></div>`);
  await ready(t, page, '#l');
  await page.focus('#l li'); await page.keyboard.press('Space');
  eq(await live(page), 'Wzięto Jabłka (1/2)');
  await page.waitForTimeout(100);
  eq(await page.evaluate(() => document.querySelector('#off li').hasAttribute('tabindex')), false);
  eq(await errors(page), []);
});

B.start().then(() => run({ label: 'browser/sortable (' + B.BUILD + ')', context: B.context, after: B.stop }));
