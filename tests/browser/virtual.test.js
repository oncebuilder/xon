// Part "virtual": data-each + data-virtual keeps only the rows on screen in the page.
const { test, run, assert, eq } = require('../lib/harness');
const B = require('../lib/browser');
const LIST = n => `var a = []; for (var i = 0; i < ${n}; i++) a.push({ id: i, label: 'row ' + i }); xon.data('rows', a);`;

test('VIRTUAL 10,000 rows, fixed height: a window of rows, spacers keep the scroll height, scrolling swaps rows, sizes for screen readers', async t => {
  const page = await t.page(`<ul id="l" data-each="rows" data-each-key="id" data-virtual="20" style="height:200px;overflow:auto;margin:0;padding:0"><li style="height:20px">{label}</li></ul>`, { script: LIST(10000) });
  await t.until(page, () => document.querySelectorAll('#l li:not([data-virtual-spacer])').length > 0);
  const a = await page.evaluate(() => { const real = [...l.querySelectorAll('li:not([data-virtual-spacer])')]; return { n: real.length, first: real[0].textContent, size: real[0].getAttribute('aria-setsize'), pos: real[0].getAttribute('aria-posinset'), h: l.scrollHeight }; });
  assert(a.n < 40, 'only a window is in the page: ' + a.n);
  eq([a.first, a.size, a.pos, a.h], ['row 0', '10000', '1', 200000]);
  await page.evaluate(() => { l.scrollTop = 100000; });
  await t.until(page, () => [...l.querySelectorAll('li:not([data-virtual-spacer])')].some(li => li.textContent === 'row 5000'));
  // the data is reactive: a change of a row on screen shows
  await page.evaluate(() => { xon.data('rows')[5002].label = 'changed'; xon.flush(); });
  await t.until(page, () => [...l.querySelectorAll('li')].some(li => li.textContent === 'changed'));
  await page.evaluate(() => { xon.data('rows').splice(0, 9990); xon.flush(); });
  await t.until(page, () => l.querySelectorAll('li:not([data-virtual-spacer])').length === 10);
});

test('VIRTUAL measured rows of different heights; focusable rows: arrow keys and End walk the list, the focused row stays', async t => {
  const page = await t.page(`<ol id="l" data-each="rows" data-virtual style="height:150px;overflow:auto"><li tabindex="-1" style="height:{h}px">{label}</li></ol>`,
    { script: "var a = []; for (var i = 0; i < 500; i++) a.push({ label: 'r' + i, h: 10 + (i % 3) * 15 }); xon.data('rows', a);" });
  await t.until(page, () => document.querySelectorAll('#l li:not([data-virtual-spacer])').length > 0);
  await page.focus('#l li:not([data-virtual-spacer])');
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown');
  eq(await page.evaluate(() => document.activeElement.textContent), 'r2');
  await page.keyboard.press('End');
  await t.until(page, () => document.activeElement.textContent === 'r499');
  eq(await page.evaluate(() => document.activeElement.getAttribute('aria-posinset')), '500');
  eq(t.pageErrors, []);
});

B.start().then(() => run({ label: 'browser/virtual (' + B.BUILD + ')', context: B.context, after: B.stop }));
