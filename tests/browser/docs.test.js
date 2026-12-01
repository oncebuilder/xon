// The examples of README.md, AGENTS.md and docs/*.md are tests. An example is a set of fenced blocks sharing a name:
//   ```html xon-example=NAME      the page body               (required)
//   ```js xon-example=NAME        the page script             (optional; served as a file: CSP script-src 'self')
//   ```html xon-server=NAME /path [status=200] [type=text/html] [plain]
//                                 what the server answers at /path (a marked fragment unless "plain")
//   ```text xon-expect=NAME       steps, one per line         (required):
//        click SEL | fill SEL VALUE | press KEY | wait MS | hover SEL
//        text SEL = VALUE | count SEL = N | attr SEL NAME = VALUE | noattr SEL NAME | class SEL NAME | hidden SEL | visible SEL | focus SEL | value SEL = VALUE
// Every example must end without a XON error (unless a step says "errors N") and without a page error.
const fs = require('fs');
const path = require('path');
const { test, run, assert, eq } = require('../lib/harness');
const B = require('../lib/browser');
const files = ['README.md', 'AGENTS.md'].concat(fs.existsSync(path.join(B.ROOT, 'docs')) ? fs.readdirSync(path.join(B.ROOT, 'docs')).filter(f => /\.md$/.test(f)).sort().map(f => 'docs/' + f) : []).filter(f => fs.existsSync(path.join(B.ROOT, f)));
const examples = [];
for (const file of files) {
  const md = fs.readFileSync(path.join(B.ROOT, file), 'utf8').replace(/\r\n/g, '\n'), blocks = {};
  md.replace(/```(html|js|text) xon-(example|expect|server)=([\w-]+)([^\n]*)\n([\s\S]*?)```/g, (m, lang, kind, name, rest, body) => {
    const b = blocks[name] = blocks[name] || { servers: [] };
    if (kind === 'server') b.servers.push({ rest: rest.trim(), body }); else b[lang] = body;
    return m;
  });
  for (const name of Object.keys(blocks)) examples.push({ file, name, b: blocks[name] });
}

async function step(t, page, line) {
  let m;
  const settle = () => page.evaluate(() => new Promise(r => setTimeout(() => { window.xon.flush(); r(); }, 30)));
  const until = (fn, arg, describe) => t.until(page, fn, arg, 3000).catch(async () => { throw new Error(line + ' - got ' + JSON.stringify(await page.evaluate(describe, arg))); });
  if ((m = /^click (.+)$/.exec(line))) { await page.click(m[1]); return settle(); }
  if ((m = /^hover (.+)$/.exec(line))) { await page.hover(m[1]); return settle(); }
  if ((m = /^fill (.+?) (\S.*)$/.exec(line))) { await page.fill(m[1], m[2]); return settle(); }
  if ((m = /^press (\S+)$/.exec(line))) { await page.keyboard.press(m[1]); return settle(); }
  if ((m = /^wait (\d+)$/.exec(line))) { await page.waitForTimeout(+m[1]); return settle(); }
  if ((m = /^text (.+?) = (.*)$/.exec(line))) return until(a => { const e = document.querySelector(a[0]); return !!e && e.textContent.replace(/\s+/g, ' ').trim() === a[1]; }, [m[1], m[2]], a => { const e = document.querySelector(a[0]); return e ? e.textContent.replace(/\s+/g, ' ').trim() : '(no element)'; });
  if ((m = /^value (.+?) = (.*)$/.exec(line))) return until(a => { const e = document.querySelector(a[0]); return !!e && String(e.value) === a[1]; }, [m[1], m[2]], a => { const e = document.querySelector(a[0]); return e ? e.value : '(no element)'; });
  if ((m = /^count (.+?) = (\d+)$/.exec(line))) return until(a => document.querySelectorAll(a[0]).length === a[1], [m[1], +m[2]], a => document.querySelectorAll(a[0]).length);
  if ((m = /^attr (.+?) ([\w:-]+) = (.*)$/.exec(line))) return until(a => { const e = document.querySelector(a[0]); return !!e && e.getAttribute(a[1]) === a[2]; }, [m[1], m[2], m[3]], a => { const e = document.querySelector(a[0]); return e ? e.getAttribute(a[1]) : '(no element)'; });
  if ((m = /^noattr (.+?) ([\w:-]+)$/.exec(line))) return until(a => { const e = document.querySelector(a[0]); return !!e && !e.hasAttribute(a[1]); }, [m[1], m[2]], a => 'attribute present or no element');
  if ((m = /^class (.+?) ([\w-]+)$/.exec(line))) return until(a => { const e = document.querySelector(a[0]); return !!e && e.classList.contains(a[1]); }, [m[1], m[2]], a => { const e = document.querySelector(a[0]); return e ? e.className : '(no element)'; });
  if ((m = /^(hidden|visible) (.+)$/.exec(line))) return until(a => { const e = document.querySelector(a[0]); if (!e) return false; const off = e.hidden || getComputedStyle(e).display === 'none' || (e.tagName === 'DIALOG' && !e.open); return off === a[1]; }, [m[2], m[1] === 'hidden'], a => 'still ' + (a[1] ? 'visible' : 'hidden') + ' (or no element)');
  if ((m = /^focus (.+)$/.exec(line))) return until(a => document.activeElement === document.querySelector(a[0]), [m[1]], () => document.activeElement && (document.activeElement.id || document.activeElement.tagName));
  throw new Error('unknown step: ' + line);
}

test('the documentation has runnable examples', async () => { assert(examples.length >= 1, 'no examples found in ' + files.join(', ')); });
for (const ex of examples) test(ex.file + ' example "' + ex.name + '" works as written', async t => {
  const b = ex.b;
  assert(b.html && b.text, 'needs an html block and an expect block');
  for (const s of b.servers) {
    const m = /^(\S+)(.*)$/.exec(s.rest) || [], opts = m[2] || '';
    const status = +((/status=(\d+)/.exec(opts) || [])[1] || 200), type = (/type=(\S+)/.exec(opts) || [])[1] || 'text/html; charset=utf-8';
    t.fragment(m[1], s.body, { status, type, headers: /\bplain\b/.test(opts) ? {} : { 'X-Xon-Fragment': '1' } });
  }
  const page = await t.page(b.html, b.js ? { script: b.js } : {});
  let allowed = 0;
  for (const line of b.text.split('\n').map(l => l.trim()).filter(l => l && l.charAt(0) !== '#')) {
    const e = /^errors (\d+)$/.exec(line);
    if (e) allowed = +e[1]; else await step(t, page, line);
  }
  const errors = await page.evaluate(() => window.__errors.map(e => e.message));
  assert(errors.length === allowed, 'XON errors: ' + JSON.stringify(errors));
  eq(t.pageErrors, []);
});

B.start().then(() => run({ label: 'browser/docs (' + B.BUILD + ')', context: B.context, after: B.stop }));
