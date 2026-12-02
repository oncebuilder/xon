// The official accessible components in components/ (xon-tabs, xon-accordion, xon-dialog, xon-menu,
// xon-toast, xon-tooltip, xon-combobox, xon-date, xon-pagination, xon-table). Each page holds ONLY the
// component and the core script: nothing else of XON is used. Keys follow the WAI-ARIA Authoring Practices.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { test, run, assert, eq } = require('../lib/harness');
const B = require('../lib/browser');

const ready = (t, page, selector) => t.until(page, sel => !!(window.xon.parts && window.xon.parts.components) && document.querySelectorAll(sel).length > 0 && [...document.querySelectorAll(sel)].every(el => xon.parts.components.has(el)), selector, 6000);
const errors = page => page.evaluate(() => window.__errors.map(e => e.message));
const focused = page => page.evaluate(() => { const a = document.activeElement; return a ? (a.id || a.textContent.trim()) : null; });
const UI = ['xon-tabs', 'xon-accordion', 'xon-dialog', 'xon-menu', 'xon-toast', 'xon-tooltip', 'xon-combobox', 'xon-date', 'xon-pagination', 'xon-table', 'xon-multiselect', 'xon-countdown'];

test('UI the manifest lists every component with its version, files, size and sha256 integrity (and they match the files)', async () => {
  const dir = path.join(B.ROOT, 'components'), m = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
  eq(m.version, require(path.join(B.ROOT, 'package.json')).version);
  eq(m.components.map(c => c.name).sort(), UI.slice().sort());
  const sri = f => 'sha256-' + crypto.createHash('sha256').update(fs.readFileSync(path.join(dir, f))).digest('base64');
  for (const c of m.components) {
    assert(c.description && c.description.length > 10, c.name + ' has a description');
    eq(c.file, c.name + '.html');
    for (const f of [c.file, c.script].concat(c.style ? [c.style] : [])) {
      const entry = c.integrity[f];
      eq(entry, sri(f), c.name + ': integrity of ' + f + ' (run the manifest step again after a change)');
    }
    eq(c.bytes, fs.statSync(path.join(dir, c.file)).size + fs.statSync(path.join(dir, c.script)).size, c.name + ' bytes');
    assert(c.bytes < 10000, c.name + ' stays small: ' + c.bytes + ' bytes');
  }
});

test('UI xon-tabs: tabs from the panels; roles, aria-selected, roving tabindex; arrows wrap, Home / End; selected=""; "choose"', async t => {
  const page = await t.page(`<xon-tabs id="tb" label="Account" selected="2" data-on-choose="heard">
      <section data-label="Profile"><p>profile</p></section><section><h2>Password</h2><p>pw</p></section><section data-label="Billing">bill</section></xon-tabs>
    <button id="after">after</button><p id="out"></p>`, { script: `xon.use(function heard(e) { document.getElementById('out').textContent += e.detail.index + e.detail.label + ';'; });` });
  await ready(t, page, 'xon-tabs');
  const state = () => page.evaluate(() => { const h = document.getElementById('tb'), tabs = [...h.querySelectorAll('[role=tab]')], panels = [...h.querySelectorAll('[role=tabpanel]')];
    return { list: h.querySelector('[role=tablist]').getAttribute('aria-label'), names: tabs.map(b => b.textContent).join(), sel: tabs.map(b => b.getAttribute('aria-selected')).join(), tabindex: tabs.map(b => b.tabIndex).join(),
      hidden: panels.map(p => p.hidden).join(), labelled: panels.every((p, i) => p.getAttribute('aria-labelledby') === tabs[i].id && tabs[i].getAttribute('aria-controls') === p.id), attr: h.getAttribute('selected') }; });
  eq(await state(), { list: 'Account', names: 'Profile,Password,Billing', sel: 'false,true,false', tabindex: '-1,0,-1', hidden: 'true,false,true', labelled: true, attr: '2' });
  await page.keyboard.press('Tab');
  eq(await page.evaluate(() => document.activeElement.textContent), 'Password', 'Tab goes to the selected tab');
  await page.keyboard.press('ArrowRight'); eq((await state()).sel, 'false,false,true');
  await page.keyboard.press('ArrowRight'); eq((await state()).sel, 'true,false,false', 'wraps');
  await page.keyboard.press('ArrowLeft'); eq((await state()).sel, 'false,false,true');
  await page.keyboard.press('Home'); eq(await page.evaluate(() => document.activeElement.textContent), 'Profile');
  await page.keyboard.press('End'); eq((await state()).hidden, 'true,true,false');
  await page.keyboard.press('Tab');
  eq(await page.evaluate(() => document.activeElement.getAttribute('role')), 'tabpanel', 'Tab goes from the tab into its panel');
  await page.click('#tb [role=tab]:first-child'); eq((await state()).attr, '1');
  eq(await page.textContent('#out'), '2Billing;0Profile;2Billing;0Profile;2Billing;0Profile;');
  await page.evaluate(() => document.getElementById('tb').setAttribute('selected', '3'));
  await t.until(page, () => document.querySelectorAll('#tb [role=tabpanel]')[2].hidden === false);
  eq(await errors(page), []); eq(t.pageErrors, []);
});

test('UI xon-tabs: a server-rendered instance keeps its tabs and panels; vertical uses Up / Down', async t => {
  const page = await t.page(`<xon-tabs id="tb" vertical data-xon-rendered><div class="xon-tabs-list" role="tablist"><button id="t1">First</button><button id="t2" aria-selected="true">Second</button></div>
      <div id="p1">one</div><div id="p2">two</div></xon-tabs>`);
  await page.evaluate(() => { window.kept = document.getElementById('t2'); });
  await ready(t, page, 'xon-tabs');
  eq(await page.evaluate(() => [window.kept === document.getElementById('t2'), document.querySelector('[role=tablist]').getAttribute('aria-orientation'), t2.getAttribute('aria-controls'), p1.hidden, p2.hidden]), [true, 'vertical', 'p2', true, false]);
  await page.focus('#t2'); await page.keyboard.press('ArrowDown');
  eq(await page.evaluate(() => [document.activeElement.id, p1.hidden]), ['t1', false]);
  await page.keyboard.press('ArrowRight'); eq(await focused(page), 't1', 'left / right do nothing in vertical tabs');
  eq(await errors(page), []);
});

test('UI xon-accordion: native details; Up / Down / Home / End between the headers; single = one open at a time; "toggled"', async t => {
  const page = await t.page(`<xon-accordion id="ac" single data-on-toggled="heard">
      <details><summary id="s1">Delivery</summary><p>3 days</p></details><details open><summary id="s2">Returns</summary><p>30 days</p></details><details><summary id="s3">Payment</summary><p>card</p></details>
    </xon-accordion><p id="out"></p>`, { script: `xon.use(function heard(e) { document.getElementById('out').textContent += e.detail.index + (e.detail.open ? '+' : '-'); });` });
  await ready(t, page, 'xon-accordion');
  const open = () => page.evaluate(() => [...document.querySelectorAll('#ac details')].map(d => d.open).join());
  eq(await open(), 'false,true,false');
  await page.focus('#s1'); await page.keyboard.press('ArrowDown'); eq(await focused(page), 's2');
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown'); eq(await focused(page), 's1', 'wraps');
  await page.keyboard.press('End'); eq(await focused(page), 's3');
  await page.keyboard.press('Home'); eq(await focused(page), 's1');
  await page.keyboard.press('Enter');
  await t.until(page, () => document.querySelectorAll('#ac details')[0].open);
  eq(await open(), 'true,false,false', 'opening one closes the other');
  await page.keyboard.press('ArrowUp'); eq(await focused(page), 's3');
  await page.keyboard.press(' ');
  await t.until(page, () => document.querySelectorAll('#ac details')[2].open);
  eq(await open(), 'false,false,true');
  // the browser fires "toggle" later and merges quick changes of one <details>: only the last state of each is certain
  await t.until(page, () => /2\+/.test(document.getElementById('out').textContent));
  assert(/0[+-]/.test(await page.textContent('#out')), await page.textContent('#out'));
  eq(await errors(page), []);
});

test('UI xon-dialog: the open button, native modal dialog named by its title, Esc and Close return the focus; open attribute; data-open from the page; "closed"', async t => {
  const page = await t.page(`<xon-dialog id="dl" label="Sign up" button="Join" data-on-closed="heard"><p>Hello</p><label>Email <input id="em" type="email"></label><button id="done" data-close>Done</button></xon-dialog>
    <button id="other" data-open="dl">Other opener</button><p id="out"></p>`, { script: `xon.use(function heard(e) { document.getElementById('out').textContent += 'closed:' + e.detail.value + ';'; });` });
  await ready(t, page, 'xon-dialog');
  const st = () => page.evaluate(() => { const d = document.querySelector('#dl dialog'); return [d.open, d.matches(':modal'), document.getElementById(d.getAttribute('aria-labelledby')).textContent, document.getElementById('dl').hasAttribute('open')]; });
  eq(await page.evaluate(() => [document.querySelector('.xon-dialog-open').textContent, document.querySelector('.xon-dialog-open').getAttribute('aria-haspopup')]), ['Join', 'dialog']);
  await page.focus('.xon-dialog-open'); await page.keyboard.press('Enter');
  eq(await st(), [true, true, 'Sign up', true]);
  assert(await page.evaluate(() => document.querySelector('#dl dialog').contains(document.activeElement)), 'the focus is in the dialog');
  await page.keyboard.press('Escape');
  await t.until(page, () => !document.querySelector('#dl dialog').open && !document.getElementById('dl').hasAttribute('open'));
  eq(await page.evaluate(() => [document.activeElement.className, document.getElementById('dl').hasAttribute('open')]), ['xon-dialog-open', false], 'the focus went back to the button');
  await page.click('#other');
  eq((await st())[0], true, 'data-open="dl" opens it');
  await page.click('.xon-dialog-close');
  await t.until(page, () => document.activeElement && document.activeElement.id === 'other' && !document.getElementById('dl').hasAttribute('open'));
  await page.evaluate(() => document.getElementById('dl').setAttribute('open', ''));
  await t.until(page, () => document.querySelector('#dl dialog').open);
  await page.click('#done');
  await t.until(page, () => !document.querySelector('#dl dialog').open);
  await t.until(page, () => document.getElementById('out').textContent.split(';').length > 3);
  eq(await page.textContent('#out'), 'closed:;closed:close;closed:;');
  eq(await errors(page), []);
});

test('UI xon-dialog without button and label: the first heading names it; it opens from the page only', async t => {
  const page = await t.page(`<xon-dialog id="dl"><h2 id="h">Terms</h2><p>Read them.</p></xon-dialog><button id="o" data-open="dl">Terms</button>`);
  await ready(t, page, 'xon-dialog');
  eq(await page.evaluate(() => [document.querySelectorAll('#dl .xon-dialog-open, #dl .xon-dialog-title').length, document.querySelector('#dl dialog').getAttribute('aria-labelledby'), document.querySelector('.xon-dialog-close').textContent]), [0, 'h', 'Close']);
  await page.click('#o'); eq(await page.evaluate(() => document.querySelector('#dl dialog').open), true);
  eq(await errors(page), []);
});

test('UI xon-menu: menu button on a popover; Enter / Down open on the first item, Up on the last; arrows wrap; letters; Esc and Tab close; "choose"', async t => {
  const page = await t.page(`<xon-menu id="mn" label="Actions" data-on-choose="heard"><button type="button" value="edit">Edit</button><button type="button">Duplicate</button><hr><a href="#help">Help</a><button type="button" disabled>Gone</button></xon-menu>
    <button id="after">after</button><p id="out"></p>`, { script: `xon.use(function heard(e) { document.getElementById('out').textContent += e.detail.index + ':' + e.detail.value + ';'; });` });
  await ready(t, page, 'xon-menu');
  const st = () => page.evaluate(() => { const b = document.querySelector('.xon-menu-button'), m = document.querySelector('[role=menu]'); return [b.getAttribute('aria-expanded'), m.matches(':popover-open'), document.activeElement.textContent.trim()]; });
  eq(await page.evaluate(() => [[...document.querySelectorAll('#mn [role=menuitem]')].map(i => i.textContent + i.tabIndex).join(), document.querySelector('#mn hr').getAttribute('role'), document.querySelector('[role=menu]').getAttribute('aria-labelledby') === document.querySelector('.xon-menu-button').id]), ['Edit-1,Duplicate-1,Help-1', 'separator', true]);
  await page.focus('.xon-menu-button'); await page.keyboard.press('Enter');
  await t.until(page, () => document.activeElement.getAttribute('role') === 'menuitem');
  eq(await st(), ['true', true, 'Edit']);
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown'); eq((await st())[2], 'Help');
  await page.keyboard.press('ArrowDown'); eq((await st())[2], 'Edit', 'wraps; the disabled item is skipped');
  await page.keyboard.press('ArrowUp'); eq((await st())[2], 'Help');
  await page.keyboard.press('d'); eq((await st())[2], 'Duplicate', 'type-ahead');
  await page.keyboard.press('End'); eq((await st())[2], 'Help'); await page.keyboard.press('Home'); eq((await st())[2], 'Edit');
  await page.keyboard.press('Escape');
  await t.until(page, () => !document.querySelector('[role=menu]').matches(':popover-open'));
  eq(await st(), ['false', false, 'Actions'], 'Esc closes and the focus is on the button');
  await page.keyboard.press('ArrowUp');
  await t.until(page, () => document.activeElement.textContent === 'Help');
  await page.keyboard.press('Tab');
  await t.until(page, () => !document.querySelector('[role=menu]').matches(':popover-open'));
  await page.click('.xon-menu-button');
  await t.until(page, () => document.activeElement.textContent === 'Edit');
  await page.keyboard.press('Enter');
  await t.until(page, () => !document.querySelector('[role=menu]').matches(':popover-open'));
  eq((await st())[2], 'Actions');
  await page.click('.xon-menu-button'); await t.until(page, () => document.querySelector('[role=menu]').matches(':popover-open'));
  await page.click('#mn [role=menuitem]:nth-of-type(2)');
  eq(await page.textContent('#out'), '0:edit;1:Duplicate;');
  await page.click('.xon-menu-button'); await t.until(page, () => document.querySelector('[role=menu]').matches(':popover-open'));
  await page.mouse.click(5, 700);
  await t.until(page, () => !document.querySelector('[role=menu]').matches(':popover-open') && document.querySelector('.xon-menu-button').getAttribute('aria-expanded') === 'false');
  const box = await page.evaluate(() => { document.querySelector('.xon-menu-button').click(); return null; });
  await t.until(page, () => document.querySelector('[role=menu]').matches(':popover-open'));
  eq(await page.evaluate(() => { const b = document.querySelector('.xon-menu-button').getBoundingClientRect(), m = document.querySelector('[role=menu]').getBoundingClientRect(); return Math.abs(m.top - b.bottom) < 2 && Math.abs(m.left - b.left) < 2; }), true, 'placed under its button');
  eq(await errors(page), []); eq(box, null);
});

test('UI xon-toast: two live regions exist first; show() as text; urgent = alert; dismiss button; the timer waits while hovered or focused; message=""', async t => {
  const page = await t.page(`<xon-toast id="nt" timeout="300" message="Welcome"></xon-toast><button id="go">go</button>`, { script: `xon.use(function noop() {});` });
  await ready(t, page, 'xon-toast');
  eq(await page.evaluate(() => [[...document.querySelectorAll('#nt .xon-toast-list')].map(r => r.getAttribute('role')).join(), [...document.querySelectorAll('#nt .xon-toast-item p')].map(p => p.textContent).join()]), ['status,alert', 'Welcome']);
  await t.until(page, () => !document.querySelector('#nt .xon-toast-item'), null, 3000);
  await page.evaluate(() => { const n = document.getElementById('nt'); n.show('<b>Saved</b>'); n.show('Failed', { urgent: true, timeout: 0 }); });
  eq(await page.evaluate(() => [document.querySelector('[role=status] p').textContent, document.querySelectorAll('#nt b').length, document.querySelector('[role=alert] p').textContent, document.querySelector('[role=alert] button').getAttribute('aria-label')]), ['<b>Saved</b>', 0, 'Failed', 'Dismiss']);
  await page.hover('[role=status] .xon-toast-item');
  await page.waitForTimeout(500);
  eq(await page.evaluate(() => !!document.querySelector('[role=status] .xon-toast-item')), true, 'kept while the pointer is on it');
  await page.mouse.move(1, 1);
  await t.until(page, () => !document.querySelector('[role=status] .xon-toast-item'), null, 3000);
  await page.waitForTimeout(400);
  eq(await page.evaluate(() => !!document.querySelector('[role=alert] .xon-toast-item')), true, 'timeout 0: until dismissed');
  await page.focus('[role=alert] .xon-toast-dismiss'); await page.keyboard.press('Enter');
  eq(await page.evaluate(() => [document.querySelectorAll('.xon-toast-item').length, document.activeElement.id]), [0, 'nt'], 'the focus is not lost into <body>');
  await page.evaluate(() => document.getElementById('nt').setAttribute('message', 'Again'));
  await t.until(page, () => !!document.querySelector('.xon-toast-item'));
  await page.focus('.xon-toast-dismiss'); await page.keyboard.press('Escape');
  eq(await page.evaluate(() => document.querySelectorAll('.xon-toast-item').length), 0, 'Esc dismisses the focused message');
  eq(await errors(page), []);
});

test('UI xon-tooltip: aria-describedby; shows on focus and hover, stays while hovered, Esc hides it, blur hides it', async t => {
  const page = await t.page(`<p><xon-tooltip text="Copies the link"><button id="cp" type="button">Copy</button></xon-tooltip> <button id="far">far</button></p>`);
  await ready(t, page, 'xon-tooltip');
  const open = () => page.evaluate(() => document.querySelector('[role=tooltip]').matches(':popover-open'));
  eq(await page.evaluate(() => [document.getElementById(cp.getAttribute('aria-describedby')).textContent, document.querySelector('[role=tooltip]').getAttribute('role')]), ['Copies the link', 'tooltip']);
  eq(await open(), false);
  await page.focus('#cp'); eq(await open(), true, 'keyboard focus shows it');
  await page.keyboard.press('Escape'); eq(await open(), false, 'Esc hides it');
  await page.focus('#far'); await page.hover('#cp');
  await t.until(page, () => document.querySelector('[role=tooltip]').matches(':popover-open'));
  await page.hover('[role=tooltip]'); await page.waitForTimeout(250);
  eq(await open(), true, 'the pointer can move onto the tooltip (WCAG 1.4.13)');
  await page.mouse.move(1, 700);
  await t.until(page, () => !document.querySelector('[role=tooltip]').matches(':popover-open'));
  await page.evaluate(() => document.querySelector('xon-tooltip').setAttribute('text', 'New words'));
  await t.until(page, () => document.querySelector('[role=tooltip]').textContent === 'New words');
  eq(await errors(page), []);
});

test('UI xon-combobox: label, role=combobox, typing filters, Down / Up move with aria-activedescendant, Enter takes it, Esc twice empties; the form gets the value', async t => {
  t.fragment('/f/ui-save', '<p id="saved">ok</p>', { headers: { 'X-Xon-Fragment': '1' } });
  const page = await t.page(`<form id="f"><xon-combobox id="cb" label="Country" name="country" value="FR" data-on-choose="heard"><option value="FR">France</option><option value="DE">Germany</option><option value="GB">United Kingdom</option><option value="UA">Ukraine</option></xon-combobox></form><p id="out"></p>`,
    { script: `xon.use(function heard(e) { document.getElementById('out').textContent += e.detail.value + '=' + e.detail.label + ';'; });` });
  await ready(t, page, 'xon-combobox');
  const st = () => page.evaluate(() => { const i = document.querySelector('[role=combobox]'), l = document.querySelector('[role=listbox]'), a = i.getAttribute('aria-activedescendant');
    return { value: i.value, sent: new FormData(document.getElementById('f')).get('country'), expanded: i.getAttribute('aria-expanded'), hidden: l.hidden, options: [...l.children].map(o => o.textContent).join(), active: a ? document.getElementById(a).textContent : null, selected: [...l.querySelectorAll('[aria-selected=true]')].map(o => o.textContent).join(), status: document.querySelector('.xon-combobox-status').textContent, focus: document.activeElement === i }; });
  eq(await page.evaluate(() => [document.querySelector('label').textContent, document.querySelector('label').htmlFor === document.querySelector('[role=combobox]').id, document.querySelector('[role=combobox]').getAttribute('aria-controls') === document.querySelector('[role=listbox]').id]), ['Country', true, true]);
  let s = await st(); eq([s.value, s.sent, s.expanded, s.hidden], ['France', 'FR', 'false', true], 'the value shows its label');
  await page.fill('[role=combobox]', 'u');
  s = await st(); eq([s.options, s.expanded, s.active, s.status], ['United Kingdom,Ukraine', 'true', null, '2 suggestions'], 'typing filters; nothing is chosen yet (manual selection)');
  await page.keyboard.press('ArrowDown'); s = await st(); eq([s.active, s.selected, s.focus], ['United Kingdom', 'United Kingdom', true], 'the focus stays in the field');
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown'); eq((await st()).active, 'United Kingdom', 'wraps');
  await page.keyboard.press('ArrowUp'); eq((await st()).active, 'Ukraine');
  await page.keyboard.press('Enter');
  s = await st(); eq([s.value, s.sent, s.expanded, s.hidden], ['Ukraine', 'UA', 'false', true]);
  await page.keyboard.press('Alt+ArrowDown'); s = await st(); eq([s.expanded, s.active], ['true', null], 'Alt+Down opens without moving');
  await page.keyboard.press('Escape'); eq((await st()).expanded, 'false');
  await page.keyboard.press('Escape'); s = await st(); eq([s.value, s.sent], ['', ''], 'a second Esc empties the field');
  await page.keyboard.type('Ger'); await page.click('[role=option]');
  s = await st(); eq([s.value, s.sent, s.focus], ['Germany', 'DE', true]);
  await page.fill('[role=combobox]', 'Atlantis'); s = await st(); eq([s.sent, s.status, s.hidden], ['Atlantis', 'No suggestions', true], 'free text is kept');
  eq(await page.textContent('#out'), 'UA=Ukraine;DE=Germany;');
  eq(await errors(page), []);
});

test('UI xon-combobox: suggestions from this site (src) are data shown as text; another site is refused', async t => {
  t.fragment('/f/cities', (req, url) => JSON.stringify(['Paris', 'Porto', '<img src=x onerror=window.pwn=1>', { value: 'PL', label: 'Poland' }].filter(c => (typeof c === 'string' ? c : c.label).toLowerCase().indexOf(url.searchParams.get('q').toLowerCase()) > -1)), { type: 'application/json' });
  const page = await t.page(`<xon-combobox id="cb" label="City" src="/f/cities"></xon-combobox><xon-combobox id="far" label="Far" src="${B.OTHER}/f/cities"></xon-combobox>`);
  await ready(t, page, 'xon-combobox');
  await page.fill('#cb [role=combobox]', 'p');
  await t.until(page, () => document.querySelectorAll('#cb [role=option]').length === 4);
  eq(await page.evaluate(() => [[...document.querySelectorAll('#cb [role=option]')].map(o => o.textContent).join(), document.querySelector('#cb .xon-combobox-status').textContent]), ['Paris,Porto,<img src=x onerror=window.pwn=1>,Poland', '4 suggestions'], 'the answer is shown as text');
  await page.fill('#cb [role=combobox]', '<img');
  await t.until(page, () => document.querySelectorAll('#cb [role=option]').length === 1);
  eq(await page.evaluate(() => [document.querySelectorAll('#cb img').length, window.pwn || 0]), [0, 0]);
  const errs = await errors(page);
  eq(errs.length, 1); assert(/^XON450:/.test(errs[0]), errs[0]);
  eq(t.hitsFor(/cities/).every(h => h.path.indexOf('/f/cities?q=') === 0), true);
});

test('UI xon-date: native date field with label, hint in words, min / max, a message in words with aria-invalid; "choose"', async t => {
  const page = await t.page(`<form id="f"><xon-date id="dt" label="Arrival" name="arrival" min="2026-03-01" max="2026-03-31" required data-on-choose="heard"></xon-date><button id="go">Go</button></form><p id="out"></p>`,
    { htmlAttrs: 'lang="en-GB"', script: `xon.use(function heard(e) { document.getElementById('out').textContent += e.detail.value; });` });
  await ready(t, page, 'xon-date');
  const st = () => page.evaluate(() => { const i = document.querySelector('#dt input'); return { type: i.type, label: i.labels[0].textContent, name: i.name, required: i.required, desc: i.getAttribute('aria-describedby').split(' ').map(id => document.getElementById(id).textContent).join('|'), invalid: i.getAttribute('aria-invalid') }; });
  eq(await st(), { type: 'date', label: 'Arrival', name: 'arrival', required: true, desc: 'From 1 March 2026 to 31 March 2026.|', invalid: null });
  await page.fill('#dt input', '2026-04-02'); await page.keyboard.press('Tab');
  eq((await st()).desc, 'From 1 March 2026 to 31 March 2026.|Choose 31 March 2026 or earlier.'); eq((await st()).invalid, 'true');
  await page.fill('#dt input', '2026-03-10'); await page.keyboard.press('Tab');
  eq([(await st()).invalid, (await st()).desc.split('|')[1]], [null, '']);
  eq(await page.textContent('#out'), '2026-03-10');
  await page.fill('#dt input', ''); await page.click('#go');
  await t.until(page, () => document.querySelector('#dt input').getAttribute('aria-invalid') === 'true');
  eq((await st()).desc.split('|')[1], 'Enter a date.');
  eq(await errors(page), []);
});

test('UI xon-pagination: links in a <nav> (work without JavaScript) or buttons; aria-current; Page n names; the focus stays on Next', async t => {
  const page = await t.page(`<xon-pagination id="pl" pages="20" page="10" label="Result pages" href="/search?q=x&amp;page={page}"></xon-pagination>
    <xon-pagination id="pb" pages="9" page="1" data-on-choose="heard"></xon-pagination><p id="out"></p>`, { script: `xon.use(function heard(e) { document.getElementById('out').textContent += e.detail.page + ';'; });` });
  await ready(t, page, 'xon-pagination');
  const items = id => page.evaluate(id => [...document.querySelectorAll('#' + id + ' li')].map(li => { const e = li.firstElementChild; return !e ? li.textContent : (e.getAttribute('aria-current') ? '[' + e.textContent + ']' : e.textContent) + (e.tagName === 'SPAN' ? '(off)' : ''); }).join(' '), id);
  eq(await items('pl'), 'Previous 1 … 9 [10] 11 … 20 Next');
  eq(await page.evaluate(() => [document.querySelector('#pl nav').getAttribute('aria-label'), document.querySelector('#pl [aria-current]').getAttribute('href'), document.querySelector('#pl [aria-current]').getAttribute('aria-label'), document.querySelector('#pl li:last-child a').getAttribute('href'), document.querySelector('#pb nav').getAttribute('aria-label')]),
    ['Result pages', '/search?q=x&page=10', 'Page 10', '/search?q=x&page=11', 'Pages']);
  eq(await items('pb'), 'Previous(off) [1] 2 3 4 5 … 9 Next');
  await page.focus('#pb [data-page-kind=next]');
  await page.keyboard.press('Enter'); await page.keyboard.press('Enter'); await page.keyboard.press('Enter');
  eq(await page.evaluate(() => [document.activeElement.textContent, document.getElementById('pb').getAttribute('page')]), ['Next', '4']);
  eq(await items('pb'), 'Previous 1 2 3 [4] 5 … 9 Next');
  await page.click('#pb [aria-label="Page 9"]');
  eq(await items('pb'), 'Previous 1 … 5 6 7 8 [9] Next(off)');
  eq(await page.evaluate(() => document.activeElement.textContent), '9');
  eq(await page.textContent('#out'), '2;3;4;9;');
  await page.evaluate(() => document.getElementById('pb').setAttribute('pages', '3'));
  await t.until(page, () => document.querySelectorAll('#pb li').length === 5);
  eq(await items('pb'), 'Previous 1 2 [3] Next(off)');
  eq(await errors(page), []);
});

test('UI xon-table: the table part with a labelled filter, a status line, a pager and a scroll box the keyboard can reach', async t => {
  const page = await t.page(`<xon-table id="xt" filter="Filter people"><table data-table="people" data-page-size="2"><caption>People</caption>
      <thead><tr><th data-sort="name">Name</th><th data-sort="age" data-type="number">Age</th></tr></thead>
      <tbody><tr><td>{name}</td><td>{age}</td></tr></tbody></table></xon-table>`,
    { script: `xon.data('people', [{ name: 'Zoe', age: 30 }, { name: 'Adam', age: 41 }, { name: 'Bea', age: 25 }]);` });
  await ready(t, page, 'xon-table');
  await t.until(page, () => document.querySelector('#xt .xon-table-status').textContent === 'Page 1 of 2, 3 rows');
  eq(await page.evaluate(() => { const x = document.getElementById('xt'), box = x.querySelector('input[type=search]'), sc = x.querySelector('.xon-table-scroll');
    return [box.labels[0].textContent, sc.getAttribute('role'), sc.tabIndex, sc.getAttribute('aria-label'), x.querySelector('nav').getAttribute('aria-label'), x.querySelector('.xon-table-status').getAttribute('role'), x.querySelectorAll('tbody tr').length]; }),
    ['Filter people', 'region', 0, 'People', 'People pages', 'status', 2]);
  await page.click('#xt th:nth-child(2) button');
  eq(await page.evaluate(() => [...document.querySelectorAll('#xt tbody td:first-child')].map(td => td.textContent).join()), 'Bea,Zoe');
  await page.click('#xt [data-table-go="2"]');
  await t.until(page, () => document.querySelector('#xt tbody td').textContent === 'Adam');
  await page.fill('#xt input[type=search]', 'zo');
  await t.until(page, () => document.querySelector('#xt .xon-table-status').textContent === 'Page 1 of 1, 1 of 3 rows');
  eq(await page.evaluate(() => document.querySelector('#xt nav').hidden), true);
  eq(await errors(page), []);
});

// ---- 2.1.2: xon-multiselect, xon-countdown ----
/** the accessibility checks of the lint part (xon.validate) on the rendered component: no a11y / html error */
const a11y = (page, sel) => page.evaluate(s => xon.validate(document.querySelector(s).outerHTML).then(list => list.filter(f => f.severity === 'error' && /^(a11y|html)\//.test(f.rule)).map(f => f.rule + ': ' + f.message)), sel);

test('UI xon-multiselect: a <select multiple> inside is taken over; combobox + multi-select listbox; Down / Enter choose, max, chips, FormData name[]', async t => {
  const page = await t.page(`<form id="f"><xon-multiselect id="ms" label="Tags" max="2" data-on-choose="heard">
      <select name="tags[]" multiple><option value="a" selected>Alpha</option><option value="b">Beta</option><option value="c">&lt;b&gt;Gamma&lt;/b&gt;</option><option value="d" disabled>Delta</option></select>
    </xon-multiselect><button id="go">Go</button></form><p id="out"></p>`, { script: `xon.use(function heard(e) { document.getElementById('out').textContent += e.detail.values.join('+') + (e.detail.selected ? '(+' : '(-') + e.detail.label + ');'; });` });
  await ready(t, page, 'xon-multiselect');
  const st = () => page.evaluate(() => { const h = document.getElementById('ms'), i = h.querySelector('[role=combobox]'), l = h.querySelector('[role=listbox]');
    return { form: new FormData(document.getElementById('f')).getAll('tags[]').join(), chips: [...h.querySelectorAll('.xon-multiselect-chip')].map(c => c.getAttribute('aria-label')).join('|'), expanded: i.getAttribute('aria-expanded'),
      sel: [...l.querySelectorAll('[role=option]')].map(o => (o.getAttribute('aria-selected') === 'true' ? '+' : '-') + (o.getAttribute('aria-disabled') ? '!' : '')).join(''), status: h.querySelector('.xon-multiselect-status').textContent, value: h.value.join() }; });
  eq(await page.evaluate(() => { const h = document.getElementById('ms'), i = h.querySelector('[role=combobox]'), l = h.querySelector('[role=listbox]');
    return [i.labels[0].textContent, i.getAttribute('aria-controls') === l.id, l.getAttribute('aria-multiselectable'), l.getAttribute('aria-labelledby') === i.labels[0].id, h.querySelector('select').disabled, document.getElementById(i.getAttribute('aria-describedby')).textContent]; }),
    ['Tags', true, 'true', true, true, '1 chosen / 2']);
  eq(await st(), { form: 'a', chips: 'Remove Alpha', expanded: 'false', sel: '+---!', status: '', value: 'a' });
  await page.focus('#ms [role=combobox]');
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown');
  eq((await st()).expanded, 'true');
  eq(await page.evaluate(() => document.getElementById(document.querySelector('#ms [role=combobox]').getAttribute('aria-activedescendant')).textContent), 'Beta');
  await page.keyboard.press('Enter');
  eq(await st(), { form: 'a,b', chips: 'Remove Alpha|Remove Beta', expanded: 'true', sel: '++-!-!', status: 'Beta chosen. You can choose up to 2', value: 'a,b' });
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter');
  eq((await st()).form, 'a,b', 'full: Gamma can not be added');
  eq(await page.evaluate(() => document.querySelectorAll('#ms [role=option]')[2].textContent), '<b>Gamma</b>', 'labels are text');
  await page.keyboard.press('Backspace');
  eq((await st()).form, 'a', 'Backspace in the empty field removes the last chip');
  await page.keyboard.type('gam');
  eq(await page.evaluate(() => [[...document.querySelectorAll('#ms [role=option]')].map(o => o.textContent).join(), document.querySelector('#ms .xon-multiselect-status').textContent]), ['<b>Gamma</b>', '1 option']);
  await page.keyboard.press('Escape'); eq((await st()).expanded, 'false');
  await page.keyboard.press('Escape'); eq(await page.evaluate(() => document.querySelector('#ms [role=combobox]').value), '');
  eq(await page.textContent('#out'), 'a+b(+Beta);a(-Beta);');
  eq(await a11y(page, '#ms'), []);
  eq(await errors(page), []); eq(t.pageErrors, []);
});

test('UI xon-multiselect: chips by keyboard (Left from the field, Tab, Delete / Backspace), mouse, Select all / Clear, required, reset, el.value, options=', async t => {
  const page = await t.page(`<form id="f"><xon-multiselect id="ms" label="Colours" name="c" options="Red|Green|Blue" value="Red|Blue" required></xon-multiselect><button id="go">Go</button></form>`);
  await ready(t, page, 'xon-multiselect');
  const form = () => page.evaluate(() => new FormData(document.getElementById('f')).getAll('c').join());
  eq(await form(), 'Red,Blue');
  await page.focus('#ms [role=combobox]'); await page.keyboard.press('ArrowLeft');
  eq(await page.evaluate(() => [document.activeElement.getAttribute('aria-label'), document.querySelector('#ms .xon-multiselect-chips').getAttribute('aria-label')]), ['Remove Blue', 'Chosen']);
  await page.keyboard.press('Shift+Tab'); eq(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Remove Red');
  await page.keyboard.press('Delete');
  eq([await form(), await page.evaluate(() => document.activeElement.getAttribute('aria-label'))], ['Blue', 'Remove Blue'], 'the focus stays on the chips');
  await page.keyboard.press('Backspace');
  eq([await form(), await page.evaluate(() => document.activeElement.getAttribute('role'))], ['', 'combobox'], 'the last chip gone: the focus goes to the field');
  await page.evaluate(() => { document.getElementById('ms').value = 'Blue'; });
  await page.click('#ms .xon-multiselect-all'); eq(await form(), 'Blue,Red,Green');
  eq(await page.evaluate(() => document.querySelector('#ms .xon-multiselect-all').disabled), false);
  await page.click('#ms .xon-multiselect-chip'); eq(await form(), 'Red,Green', 'a click on a chip removes it');
  await page.click('#ms .xon-multiselect-none'); eq(await form(), '');
  eq(await page.evaluate(() => [document.getElementById('f').checkValidity(), document.querySelector('#ms [role=combobox]').validationMessage]), [false, 'Choose at least one.']);
  await page.click('#ms [role=combobox]'); await page.keyboard.press('ArrowDown');
  await page.click('#ms [role=option]:nth-child(2)');
  eq([await form(), await page.evaluate(() => document.getElementById('f').checkValidity())], ['Green', true]);
  await page.evaluate(() => { document.getElementById('ms').value = ['Blue', 'nope', 'Red']; });
  eq(await form(), 'Blue,Red');
  await page.evaluate(() => document.getElementById('f').reset());
  eq(await form(), 'Red,Blue', 'reset: the start values');
  eq(await a11y(page, '#ms'), []);
  eq(await errors(page), []);
});

test('UI xon-countdown: role=timer with words; no per-second announcement - only milestones and done; "done" once; finished', async t => {
  const page = await t.page(`<xon-countdown id="cd" label="Offer ends in" duration="3" milestones="2s" done="Over" data-on-done="heard"></xon-countdown><p id="out"></p>`,
    { script: `xon.use(function heard() { document.getElementById('out').textContent += 'done;'; });` });
  await ready(t, page, 'xon-countdown');
  await page.evaluate(() => { window.said = []; new MutationObserver(() => { const t = document.querySelector('#cd .xon-countdown-status').textContent; if (t) window.said.push(t); }).observe(document.querySelector('#cd .xon-countdown-status'), { childList: true, characterData: true, subtree: true }); });
  eq(await page.evaluate(() => { const tm = document.querySelector('#cd [role=timer]'); return [tm.getAttribute('aria-labelledby').split(' ').map(id => document.getElementById(id).textContent).join(' | '), document.querySelector('#cd time').textContent, document.querySelector('#cd time').getAttribute('aria-hidden'), document.querySelector('#cd .xon-countdown-status').getAttribute('role'), tm.getAttribute('aria-live')]; }),
    ['Offer ends in | 3 seconds', '00:03', 'true', 'status', null]);
  await t.until(page, () => document.getElementById('cd').hasAttribute('finished'), null, 6000);
  await page.waitForTimeout(300);
  eq(await page.evaluate(() => [window.said, document.querySelector('#cd time').textContent, document.getElementById('out').textContent]), [['2 seconds left', 'Over'], '00:00', 'done;']);
  eq(await a11y(page, '#cd'), []);
  eq(await errors(page), []); eq(t.pageErrors, []);
});

test('UI xon-countdown: to= a date (days in words), a past date is done at once, paused, off screen it does not tick, wrong values are reported', async t => {
  const page = await t.page(`<p lang="en"><xon-countdown id="far" label="Launch" to="2099-01-01T00:00:00Z"></xon-countdown></p>
    <xon-countdown id="past" to="2000-01-01T00:00:00Z" data-on-done="heard"></xon-countdown>
    <xon-countdown id="pz" duration="1m30s" paused></xon-countdown>
    <div style="margin-top:3000px"><xon-countdown id="away" duration="2" milestones="off"></xon-countdown></div>
    <xon-countdown id="bad" duration="soon"></xon-countdown><xon-countdown id="bad2" to="tomorrow"></xon-countdown><p id="out"></p>`,
    { script: `xon.use(function heard() { document.getElementById('out').textContent += 'done;'; });` });
  await ready(t, page, 'xon-countdown');
  eq(await page.evaluate(() => [/^[\d,.\u00a0]+ days \d\d:\d\d:\d\d$/.test(document.querySelector('#far time').textContent), /days?, /.test(document.querySelector('#far .xon-countdown-words').textContent), document.querySelector('#far time').getAttribute('datetime').charAt(0)]), [true, true, 'P']);
  await t.until(page, () => document.getElementById('out').textContent === 'done;');
  eq(await page.evaluate(() => [document.getElementById('past').hasAttribute('finished'), document.querySelector('#past .xon-countdown-status').textContent, document.querySelector('#past .xon-countdown-label').hidden]), [true, 'Time is up', true]);
  eq(await page.evaluate(() => document.querySelector('#pz time').textContent), '01:30');
  await page.evaluate(() => { window.ticks = 0; new MutationObserver(() => window.ticks++).observe(document.querySelector('#away time'), { childList: true, characterData: true, subtree: true }); });
  await page.waitForTimeout(1300);
  eq(await page.evaluate(() => [document.querySelector('#pz time').textContent, window.ticks]), ['01:30', 0], 'paused stays; off screen no tick');
  await t.until(page, () => document.getElementById('away').hasAttribute('finished'), null, 4000);
  await page.evaluate(() => document.getElementById('pz').removeAttribute('paused'));
  await t.until(page, () => document.querySelector('#pz time').textContent === '01:29', null, 3000);
  const errs = await errors(page);
  eq(errs.length, 2); assert(/^XON461:/.test(errs.join()) || errs.some(e => /^XON461:/.test(e)), errs.join()); assert(errs.some(e => /^XON460:/.test(e)), errs.join());
});

test('UI every component: no XON error, no page error, nothing downloaded twice, parts only on use; and nothing at all for a page without them', async t => {
  const first = t.hits.length, plain = await t.page(`<p>no components</p>`);
  await plain.waitForTimeout(150);
  eq(t.hits.slice(first).filter(h => /^\/(parts\/xon\.components|components\/)/.test(h.path)).length, 0, 'a page without components downloads nothing more');
  const before = t.hits.length;
  const page = await t.page(UI.map(n => n === 'xon-table' ? `<xon-table><table data-table="tt"><caption>T</caption><thead><tr><th>A</th></tr></thead><tbody><tr><td>1</td></tr></tbody></table></xon-table>` : `<${n} label="L" text="T"><button type="button">x</button></${n}>`).join('\n'));
  await ready(t, page, UI.join(','));
  const asked = t.hits.slice(before).map(h => h.path).filter(p => /^\/(components|parts)\//.test(p));
  eq(asked.length, new Set(asked).size, 'each file once: ' + asked.join(' '));
  eq(asked.filter(p => /^\/components\//.test(p)).length, UI.length * 2, 'one .html and one .js per component');
  eq(await errors(page), []); eq(t.pageErrors, []);
});

test('UI under Trusted Types: the components render and work', async t => {
  const page = await t.page(`<xon-tabs><section data-label="A">a</section><section data-label="B">b</section></xon-tabs><xon-combobox label="C" options="One|Two"></xon-combobox>`,
    { csp: "script-src 'self'; object-src 'none'; base-uri 'self'; require-trusted-types-for 'script'; trusted-types xon" });
  await ready(t, page, 'xon-tabs,xon-combobox');
  await page.click('[role=tab]:nth-child(2)');
  await page.fill('[role=combobox]', 't');
  eq(await page.evaluate(() => [document.querySelectorAll('[role=tabpanel]')[1].hidden, document.querySelectorAll('[role=option]').length]), [false, 1]);
  eq(await errors(page), []); eq(t.pageErrors, []);
});

B.start().then(() => run({ label: 'browser/ui (' + B.BUILD + ')', context: B.context, after: B.stop }));
