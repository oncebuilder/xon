// Minimal test harness shared by the node unit tests and the Playwright browser tests.
//   const { test, run, assert, eq } = require('../lib/harness');
//   test('name', async (t) => { ... });        t.page(html, { script, csp }) in browser suites
//   run();                                      prints PASS/FAIL lines and "N passed, M failed"
const tests = [];
function test(name, fn) { tests.push({ name, fn }); }
function assert(cond, message) { if (!cond) throw new Error(message || 'assertion failed'); }
function eq(actual, expected, message) {
  const a = JSON.stringify(actual), e = JSON.stringify(expected);
  if (a !== e) throw new Error((message ? message + ': ' : '') + 'expected ' + e + ' but got ' + a);
}
async function run(options) {
  options = options || {};
  const only = process.env.ONLY ? new RegExp(process.env.ONLY, 'i') : null;
  // tests named [full] need the dashboard layer / 2.3 names: skipped for the core-only build
  const skip = process.env.XON_BUILD === 'min' || process.env.XON_BUILD === 'core' || process.env.XON_BUILD === 'boot' ? /\[full\]/ : null;
  let passed = 0, failed = 0;
  if (options.before) await options.before();
  for (const t of tests) {
    if (only && !only.test(t.name)) continue;
    if (skip && skip.test(t.name)) continue;
    let ctx = null;
    try {
      ctx = options.context ? await options.context(t) : {};
      await t.fn(ctx);
      passed++;
      console.log('PASS ' + t.name);
    } catch (error) {
      failed++;
      console.log('FAIL ' + t.name + '\n     ' + String(error && error.message ? error.message : error).split('\n').slice(0, 4).join('\n     '));
    } finally {
      if (ctx && ctx.close) await ctx.close().catch(() => {});
    }
  }
  if (options.after) await options.after();
  console.log((options.label || 'tests') + ': ' + passed + ' passed, ' + failed + ' failed');
  process.exitCode = failed ? 1 : 0;
  return { passed, failed };
}
module.exports = { test, run, assert, eq };
