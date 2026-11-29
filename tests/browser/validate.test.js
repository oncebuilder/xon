// The optional part "validate": data-rule on top of native validation, messages as text, the error
// summary, and forms in steps. The core's "an invalid form is not sent" must keep working.
const { test, run, assert, eq } = require('../lib/harness');
const B = require('../lib/browser');
const FRAG = { headers: { 'X-Xon-Fragment': '1' } };

const partHits = t => t.hitsFor(/^\/parts\/xon\.validate\.js/).length;
const loaded = (t, page) => t.until(page, () => !!(window.xon.parts && window.xon.parts.validate));
const WRITES = `xon.http.allowWrites('/f/');`;

test('VALIDATE the part is downloaded only by a page that uses data-rule / data-error-in / data-step', async t => {
  const before = partHits(t);
  const plain = await t.page(`<form id="f"><input name="a" required><button>Go</button></form>`);
  await plain.click('button');
  await plain.waitForTimeout(100);
  eq(partHits(t), before, 'native validation alone needs no part');
  const page = await t.page(`<form id="f"><input name="a" data-rule="min-words:2"><button>Go</button></form>`);
  await loaded(t, page);
  eq(partHits(t), before + 1);
});

test('VALIDATE every rule sets the native validity (setCustomValidity): match, required-if, min-words, max-words, one-of, several rules', async t => {
  const page = await t.page(`<form id="f">
    <input id="pw" name="pw" type="password"><input id="pw2" name="pw2" type="password" data-rule="match:#pw">
    <input id="phone" name="phone"><input id="when" name="when" data-rule="required-if:#phone">
    <select id="how" name="how"><option value="post">post</option><option value="email">email</option></select><input id="mail" name="mail" data-rule="required-if:#how=email">
    <input id="agree" type="checkbox" name="agree" value="yes"><input id="sig" name="sig" data-rule="required-if:#agree">
    <textarea id="bio" name="bio" data-rule="min-words:3 max-words:5"></textarea>
    <input id="col" name="col" data-rule="one-of:red|green|blue">
    <button id="go">Go</button></form>`);
  await loaded(t, page);
  const st = () => page.evaluate(() => { const o = {}; for (const id of ['pw2', 'when', 'mail', 'sig', 'bio', 'col']) { const e = document.getElementById(id); o[id] = e.validity.valid ? '' : (e.validity.customError ? 'custom: ' : 'native: ') + e.validationMessage; } o.form = f.checkValidity(); o.css = document.querySelectorAll('input:invalid, textarea:invalid').length; return o; });
  eq(await st(), { pw2: '', when: '', mail: '', sig: '', bio: '', col: '', form: true, css: 0 }, 'an empty form breaks no rule');
  await page.fill('#pw', 'secret1'); await page.fill('#pw2', 'secret'); await page.fill('#phone', '123'); await page.selectOption('#how', 'email'); await page.check('#agree');
  await page.fill('#bio', 'two words'); await page.fill('#col', 'pink');
  eq(await st(), { pw2: 'custom: Please enter the same value again.', when: 'custom: Please fill in this field.', mail: 'custom: Please fill in this field.', sig: 'custom: Please fill in this field.',
    bio: 'custom: Please write at least 3 words.', col: 'custom: Please enter one of: red, green, blue.', form: false, css: 6 });
  await page.fill('#bio', 'one two three four five six');
  eq((await st()).bio, 'custom: Please write no more than 5 words.');
  // the other field changes: the rule follows
  await page.fill('#pw', 'secret'); await page.fill('#phone', ''); await page.selectOption('#how', 'post'); await page.uncheck('#agree'); await page.fill('#bio', ' a  b\n c '); await page.fill('#col', 'green');
  eq(await st(), { pw2: '', when: '', mail: '', sig: '', bio: '', col: '', form: true, css: 0 });
  // a value set by a script (no input event) is seen when the form is submitted
  await page.evaluate(() => { f.addEventListener('submit', e => { e.preventDefault(); window.sent = (window.sent || 0) + 1; }); pw.value = 'changed'; });
  await page.click('#go');
  eq(await page.evaluate(() => [window.sent || 0, pw2.validity.customError]), [0, true], 'the browser refuses the submit');
  await page.fill('#pw2', 'changed'); await page.click('#go');
  eq(await page.evaluate(() => window.sent), 1);
});

test('VALIDATE your own words: data-message, data-message-<rule>, data-message-required / -type / -min / -max / -pattern / -minlength', async t => {
  const page = await t.page(`<form id="f"><input id="pw" name="pw">
    <input id="pw2" name="pw2" data-rule="match:#pw min-words:2" data-message="Not right" data-message-match="Passwords do not match">
    <input id="n" name="n" required data-message-required="Tell us your name" data-rule="min-words:2" data-message="First and last name">
    <input id="e" name="e" type="email" data-message-type="That is not an email address">
    <input id="age" name="age" type="number" min="18" max="99" data-message-min="Adults only" data-message-max="Too old">
    <input id="zip" name="zip" pattern="[0-9]{5}" data-message-pattern="Five digits">
    <input id="nick" name="nick" minlength="3" data-message-minlength="At least 3 letters">
    <input id="plain" name="plain" required></form>`);
  await loaded(t, page);
  const msg = id => page.evaluate(id => document.getElementById(id).validationMessage, id);
  eq(await msg('n'), 'Tell us your name');
  await page.fill('#n', 'Ada'); eq(await msg('n'), 'First and last name', 'data-message is for the data-rule of the field');
  await page.fill('#n', 'Ada Lovelace'); eq(await msg('n'), '');
  await page.fill('#pw', 'a b'); await page.fill('#pw2', 'a'); eq(await msg('pw2'), 'Passwords do not match');
  await page.fill('#pw', 'a'); eq(await msg('pw2'), 'Not right', 'the next rule, the general message');
  await page.fill('#e', 'nope'); eq(await msg('e'), 'That is not an email address');
  await page.fill('#age', '5'); eq(await msg('age'), 'Adults only'); await page.fill('#age', '150'); eq(await msg('age'), 'Too old'); await page.fill('#age', '30'); eq(await msg('age'), '');
  await page.fill('#zip', '12'); eq(await msg('zip'), 'Five digits');
  await page.type('#nick', 'ab'); eq(await msg('nick'), 'At least 3 letters');
  const native = await msg('plain');
  assert(native && !/Tell us/.test(native), 'without data-message-required the browser keeps its own words: ' + native);
});

test('VALIDATE data-error-in: the message is TEXT, aria-invalid + aria-describedby are wired, shown on blur and then live - not while first typing', async t => {
  const page = await t.page(`<form id="f"><label for="pw">Password</label><input id="pw" name="pw">
    <label for="pw2">Again</label><input id="pw2" name="pw2" aria-describedby="hint" data-rule="match:#pw" data-message="<b>No</b> <img src=x onerror=alert(1)> match" data-error-in="pw2-error">
    <p id="hint">Type it twice</p><p id="pw2-error"></p><input id="last" name="last"></form>`);
  await loaded(t, page);
  await page.fill('#pw', 'abc');
  await page.focus('#pw2'); await page.keyboard.type('ab');
  eq(await page.evaluate(() => [document.getElementById('pw2-error').textContent, pw2.getAttribute('aria-invalid'), pw2.validity.valid]), ['', null, false], 'nothing is shown while the person is still typing the first time');
  await page.keyboard.press('Tab');
  const s = await page.evaluate(() => { const e = document.getElementById('pw2-error'); return [e.textContent, e.children.length, pw2.getAttribute('aria-invalid'), pw2.getAttribute('aria-describedby'), e.hasAttribute('role')]; });
  eq(s, ['<b>No</b> <img src=x onerror=alert(1)> match', 0, 'true', 'hint pw2-error', false], 'the message is text: no <b>, no <img>');
  // after the first failure the field follows every keystroke
  await page.focus('#pw2'); await page.keyboard.type('c');
  eq(await page.evaluate(() => [document.getElementById('pw2-error').textContent, pw2.getAttribute('aria-invalid'), pw2.getAttribute('aria-describedby')]), ['', null, 'hint pw2-error']);
  await page.keyboard.type('d');
  eq(await page.evaluate(() => [document.getElementById('pw2-error').children.length, pw2.getAttribute('aria-invalid')]), [0, 'true']);
  // ...also when it is the OTHER field that changes
  await page.fill('#pw', 'abcd');
  eq(await page.evaluate(() => [document.getElementById('pw2-error').textContent, pw2.getAttribute('aria-invalid')]), ['', null]);
  eq(t.pageErrors, []);
});

test('VALIDATE data-errors-in: a failed submit builds the summary (heading + links), focus moves to it, the core sends nothing; fixed -> sent', async t => {
  t.fragment('/f/v-save', '<p id="ok">saved</p>', FRAG);
  const before = t.hitsFor(/v-save/).length;
  const page = await t.page(`<form id="f" action="/f/v-save" method="post" data-show-result-in="out" data-errors-in="problems">
    <div id="problems" hidden></div>
    <label>Name: <input id="n" name="n" required data-message-required="Enter your <i>name</i>" data-error-in="n-error"></label><span id="n-error"></span>
    <label for="pw">Password</label><input id="pw" name="pw" required>
    <label for="pw2">Password again *</label><input id="pw2" name="pw2" data-rule="match:#pw" data-message-match="Passwords do not match">
    <button id="go">Save</button></form><div id="out"></div>`, { script: WRITES });
  await loaded(t, page);
  await page.fill('#pw2', 'x');
  await page.click('#go');
  const s = await t.until(page, () => document.activeElement === problems && { hidden: problems.hidden, role: problems.getAttribute('role'), head: problems.querySelector('h2').textContent, links: [...problems.querySelectorAll('ul > li > a')].map(a => a.getAttribute('href') + ' ' + a.textContent), html: problems.querySelectorAll('i').length,
    slot: document.getElementById('n-error').textContent, inv: [n, pw, pw2].map(e => e.getAttribute('aria-invalid')).join() });
  eq(s.links.length, 3);
  eq([s.hidden, s.role, s.head, s.html, s.slot, s.inv], [false, 'alert', 'There is a problem with 3 fields', 0, 'Enter your <i>name</i>', 'true,true,true']);
  eq(s.links[0], '#n Name: Enter your <i>name</i>'); eq(s.links[2], '#pw2 Password again: Passwords do not match');
  assert(/^#pw Password: /.test(s.links[1]), s.links[1]);
  await page.waitForTimeout(80);
  eq(t.hitsFor(/v-save/).length, before, 'the core does not send an invalid form');
  // a link of the summary goes to its field - by keyboard
  await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); await page.keyboard.press('Enter');
  eq(await page.evaluate(() => document.activeElement.id), 'pw');
  await page.keyboard.type('x'); await page.fill('#n', 'Ada');
  await page.click('#go');
  await t.until(page, () => !!document.getElementById('ok'));
  eq(t.hitsFor(/v-save/).length, before + 1);
  eq(await page.evaluate(() => [problems.hidden, problems.children.length, n.getAttribute('aria-invalid')]), [true, 0, null], 'the summary is gone after a valid submit');
  eq(await page.evaluate(() => window.__errors.length), 0);
});

test('VALIDATE without a place for the message the browser keeps its own bubble and focus (nothing is taken away)', async t => {
  const page = await t.page(`<form id="f"><input id="a" name="a"><input id="b" name="b" data-rule="match:#a"><button id="go">Go</button></form>`);
  await loaded(t, page);
  await page.evaluate(() => { window.prevented = null; b.addEventListener('invalid', e => setTimeout(() => { window.prevented = e.defaultPrevented; }, 0)); });
  await page.fill('#b', 'x'); await page.click('#go');
  await t.until(page, () => window.prevented !== null);
  eq(await page.evaluate(() => [window.prevented, document.activeElement.id, b.getAttribute('aria-invalid')]), [false, 'b', 'true']);
});

const STEPS = (extra) => `<form id="f" action="/f/v-steps" method="post" data-show-result-in="out" ${extra || ''}>
  <ol data-step-list id="sl"></ol>
  <fieldset data-step id="s1"><legend>About you</legend><label>Name <input id="n" name="n" required data-error-in="n-error"></label><span id="n-error"></span><button type="button" id="next1" data-step-next>Next</button></fieldset>
  <fieldset data-step="Contact" id="s2"><legend>How to reach you</legend><label>Email <input id="e" name="e" type="email" required data-error-in="e-error"></label><span id="e-error"></span>
    <button type="button" id="back2" data-step-back>Back</button><button type="button" id="next2" data-step-next>Next</button></fieldset>
  <fieldset data-step id="s3"><legend>Confirm</legend><label><input id="ok" name="ok" type="checkbox" required> I agree</label><button type="button" id="back3" data-step-back>Back</button><button id="send">Send</button></fieldset>
</form><div id="out"></div>`;
const view = page => page.evaluate(() => ({ shown: [s1, s2, s3].map(s => !s.hidden).join(), current: [...sl.children].map(li => li.getAttribute('aria-current') || '-').join(), focus: document.activeElement.id }));

test('VALIDATE steps by keyboard: only the current step is visible, Next checks that step only, Enter never skips, focus moves, submit only from the last', async t => {
  t.fragment('/f/v-steps', (req, url, hit) => '<p id="done">' + hit.body.length + '</p>', FRAG);
  const before = t.hitsFor(/v-steps/).length;
  const page = await t.page(STEPS(), { script: WRITES });
  await loaded(t, page);
  eq(await page.evaluate(() => [...sl.children].map(li => li.textContent).join('|')), 'About you|Contact|Confirm', 'an empty step list is filled from the steps');
  eq(await view(page), { shown: 'true,false,false', current: 'step,-,-', focus: '' });
  // Enter in an empty required field: stays, says why, sends nothing
  await page.focus('#n'); await page.keyboard.press('Enter');
  eq(await view(page), { shown: 'true,false,false', current: 'step,-,-', focus: 'n' });
  assert((await page.evaluate(() => document.getElementById('n-error').textContent)).length > 0, 'the problem of this step is shown');
  eq(await page.evaluate(() => [n.getAttribute('aria-invalid'), e.getAttribute('aria-invalid')]), ['true', null], 'later steps are not checked yet');
  await page.keyboard.type('Ada'); await page.keyboard.press('Enter');
  eq(await view(page), { shown: 'false,true,false', current: '-,step,-', focus: 'e' }, 'focus is on the first field of the new step');
  await page.keyboard.type('not-an-email'); await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); // Back, Next
  eq(await page.evaluate(() => document.activeElement.id), 'next2');
  await page.keyboard.press('Enter');
  eq((await view(page)).shown, 'false,true,false', 'an invalid step does not let you on');
  eq(await page.evaluate(() => document.activeElement.id), 'e', 'focus goes to the field with the problem');
  await page.fill('#e', 'ada@example.com'); await page.focus('#back2'); await page.keyboard.press('Space');
  eq(await view(page), { shown: 'true,false,false', current: 'step,-,-', focus: 'n' }, 'Back checks nothing');
  await page.keyboard.press('Enter'); await page.keyboard.press('Enter');
  eq(await view(page), { shown: 'false,false,true', current: '-,-,step', focus: 'ok' });
  await page.waitForTimeout(60);
  eq(t.hitsFor(/v-steps/).length, before, 'nothing was sent on the way');
  await page.keyboard.press('Space'); await page.focus('#send'); await page.keyboard.press('Enter');
  await t.until(page, () => !!document.getElementById('done'));
  eq(t.hitsFor(/v-steps/).length, before + 1, 'sent once, from the last step');
  const body = decodeURIComponent(t.hitsFor(/v-steps/).pop().body);
  assert(/Ada/.test(body) && /ada@example\.com/.test(body) && /(^|&)ok=/.test(body), 'all steps are in the one request (urlencoded, like the browser: COR-08)');
  eq(await page.evaluate(() => window.__errors.length), 0);
});

test('VALIDATE steps: a submit button or a requestSubmit() before the last step means Next; symbols $xon.form.next / back; summary + steps', async t => {
  t.fragment('/f/v-steps2', '<p id="done">ok</p>', FRAG);
  const before = t.hitsFor(/v-steps2/).length;
  const page = await t.page(`<form id="f" action="/f/v-steps2" method="post" data-show-result-in="out" data-errors-in="problems"><div id="problems" hidden></div>
    <section data-step id="s1"><label for="n">Name</label><input id="n" name="n" required><button id="sub1">Continue</button><button type="button" id="sym" data-xon="@click$xon.form.next($this)">Next (symbol)</button></section>
    <section data-step id="s2"><h3>Second</h3><p>Nothing to fill in here.</p><button type="button" id="symback" data-xon="@click$xon.form.back($this)">Back (symbol)</button><button id="send">Send</button></section>
  </form><div id="out"></div>`, { script: WRITES });
  await loaded(t, page);
  await page.click('#sub1');
  await t.until(page, () => document.activeElement === problems);
  eq(await page.evaluate(() => [s1.hidden, problems.querySelectorAll('a').length]), [false, 1]);
  await page.fill('#n', 'Ada');
  await page.click('#sub1');
  eq(await page.evaluate(() => [s1.hidden, s2.hidden, document.activeElement === s2, problems.hidden]), [true, false, true, true], 'a step without fields takes the focus itself');
  await page.click('#symback');
  eq(await page.evaluate(() => [s1.hidden, s2.hidden]), [false, true]);
  await page.evaluate(() => f.requestSubmit());
  eq(await page.evaluate(() => [s1.hidden, s2.hidden]), [true, false], 'a submit before the last step is turned into Next');
  await page.click('#symback'); await page.click('#sym');
  eq(await page.evaluate(() => [s1.hidden, s2.hidden]), [true, false]);
  await page.waitForTimeout(60);
  eq(t.hitsFor(/v-steps2/).length, before);
  // a field of an earlier step is broken later: the failed submit goes back to its step
  await page.evaluate(() => { n.value = ''; });
  await page.click('#send');
  await t.until(page, () => document.activeElement === problems && !s1.hidden && s2.hidden);
  eq(t.hitsFor(/v-steps2/).length, before);
  await page.fill('#n', 'Ada'); await page.click('#sub1'); await page.click('#send');
  await t.until(page, () => !!document.getElementById('done'));
  eq(t.hitsFor(/v-steps2/).length, before + 1);
});

test('VALIDATE rule values are data: a selector is looked up inside the form only, a bad one is explained, unknown rules are reported once', async t => {
  const page = await t.page(`<input id="outside" value="x"><form id="f"><input id="a" name="a" data-rule="match:#outside"><input id="b" name="b" data-rule="match:a[b"><input id="c" name="c" data-rule="regex:^(a+)+$ shout"><input id="d" name="d" data-rule="min-words:many" data-error-in="nowhere"></form>
    <input id="lonely" data-rule="min-words:2">`);
  await loaded(t, page);
  await page.fill('#a', 'y'); await page.fill('#b', 'y'); await page.fill('#c', 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaa!'); await page.fill('#d', 'one'); await page.fill('#c', 'again'); await page.focus('#d'); await page.keyboard.press('Tab');
  eq(await page.evaluate(() => ['a', 'b', 'c', 'd'].map(id => document.getElementById(id).validity.valid).join()), 'true,true,true,true', 'a rule that cannot be applied never blocks the form');
  const errors = await page.evaluate(() => window.__errors.map(e => e.message.slice(0, 7)).sort());
  eq(errors, ['XON721:', 'XON721:', 'XON721:', 'XON722:', 'XON722:', 'XON723:', 'XON724:']);
  eq(await page.evaluate(() => { const r = [xon.parts.validate.check('#f'), xon.parts.validate.check('nope['), typeof xon.registry.resolve('xon.form.next').fn]; return r; }), [true, false, 'function']);
  eq(t.pageErrors, []);
});

B.start().then(() => run({ label: 'browser/validate (' + B.BUILD + ')', context: B.context, after: B.stop }));
