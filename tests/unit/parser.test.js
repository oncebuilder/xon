// Tokenizer + grammar conformance (node, no DOM). One block per form of the published grammar;
// the 27-form table of the correctness audit is the checklist (form numbers in the names).
const { test, run, assert, eq } = require('../lib/harness');
const xon = require(process.env.XON_SRC || '../../xon.js');
const P = xon.parser;
const parse = t => P.parse(t);
// the minified builds print "XON123: values" - the text of a code is looked up in the readable source
const TEXTS = {};
require('fs').readFileSync(require('path').join(__dirname, '..', '..', 'xon.js'), 'utf8').replace(/\bfmt\((\d+), '((?:[^'\\]|\\.)*)'/g, (m, n, text) => { TEXTS[n] = text; return m; });
const readable = m => { const x = /^XON(\d+)(?:: ([\s\S]*))?$/.exec(m); if (!x || !TEXTS[x[1]]) return m; const v = (x[2] || '').split(' | '); return TEXTS[x[1]].replace(/\{(\d)\}/g, (y, i) => v[i] === undefined ? '' : v[i]); };
const fails = (t, re) => { let e = null; try { P.parse(t); } catch (err) { e = err; } assert(e, 'expected a parse error for ' + t); assert(e.name === 'XonParseError', 'XonParseError expected'); if (re) assert(re.test(e.message) || re.test(readable(e.message)), 'message "' + e.message + '" should match ' + re); };

test('loads in node without a DOM and exposes the namespaces', () => {
  eq(xon.version, '2.0.1');
  for (const ns of ['parser', 'utils', 'security', 'reactivity', 'registry', 'template', 'binder', 'router', 'dom', 'include', 'http', 'loader']) assert(typeof xon[ns] === 'object', 'missing xon.' + ns);
  assert(typeof globalThis.xon === 'undefined', 'no global is defined outside a browser');
});

test('01 attribute: any whitespace separates tokens; quotes and brackets protect it', () => {
  eq(P.tokenize('@click$a()  @click$b()'), ['@click$a()', '@click$b()']);
  eq(P.tokenize('@click$a()\n\t@click$b()\r\n:text(s.x)'), ['@click$a()', '@click$b()', ':text(s.x)']);
  eq(P.tokenize('@click$say("a b", \'c d\') $x({a: 1, b: [1, 2]})'), ['@click$say("a b", \'c d\')', '$x({a: 1, b: [1, 2]})']);
  eq(P.tokenize(''), []); eq(P.tokenize(null), []);
});
test('01b whitespace around ~> | and ~/ belongs to the token; bare selectors may continue', () => {
  eq(P.tokenize('#file ~> #target'), ['#file~>#target']);
  eq(P.tokenize('#a ~> #t | append ~/x'), ['#a~>#t|append~/x']);
  eq(P.tokenize('@click~>div.box ul li$pick() @click$other()'), ['@click~>div.box ul li$pick()', '@click$other()']);
});
test('03 event + call (with and without parentheses)', () => {
  const n = parse('@click$app.save()');
  eq([n.type, n.trigger.event, n.action.kind, n.action.name, n.action.called], ['action', 'click', 'call', 'app.save', true]);
  eq(parse('@click$toggleContent').action, { kind: 'call', name: 'toggleContent', args: [], called: false });
  eq(parse('@custom:event-name$x()').trigger.event, 'custom:event-name');
});
test('04 arguments: strings with commas and parentheses, escapes, numbers, booleans, null', () => {
  const a = parse('@click$f("a, b", \'c)d\', "q\\"q", 12, -1.5, 1e3, true, false, null, undefined)').action.args;
  eq(a.map(x => x.v), ['a, b', 'c)d', 'q"q', 12, -1.5, 1000, true, false, null, undefined]);
  assert(a.every(x => x.t === 'lit'));
});
test('04b arguments: object and array literals, nested', () => {
  const a = parse("@click$f({id: 3, name: 'Item, 3', tags: ['a', 'b'], on: true}, [1, [2, 3]])").action.args;
  eq(a[0].t, 'obj'); eq(a[0].pairs.map(p => p[0]), ['id', 'name', 'tags', 'on']);
  eq(a[0].pairs[1][1].v, 'Item, 3'); eq(a[0].pairs[2][1].items.map(i => i.v), ['a', 'b']);
  eq(a[1].items[1].items.map(i => i.v), [2, 3]);
  eq(parse('@click$f({"quoted key": 1})').action.args[0].pairs[0][0], 'quoted key');
});
test('04c arguments: context references and store paths are references, not strings', () => {
  const a = parse('@click$f($this, $event.target.value, $el, $data.id, cart.items.0.qty, $state.todos, word, this)').action.args;
  eq(a[0], { t: 'ctx', name: 'this', path: [] });
  eq(a[1], { t: 'ctx', name: 'event', path: ['target', 'value'] });
  eq(a[2], { t: 'ctx', name: 'el', path: [] });
  eq(a[3], { t: 'ctx', name: 'data', path: ['id'] });
  eq(a[4], { t: 'path', parts: ['cart', 'items', '0', 'qty'], raw: 'cart.items.0.qty' });
  eq(a[5], { t: 'ctx', name: 'state', path: ['todos'] });
  eq(a[6].t, 'path'); eq(a[7], { t: 'ctx', name: 'this', path: [] });
});
test('04d arguments: unbalanced input is an error, never a guess', () => {
  fails('@click$f("abc)'); fails('@click$f({a: 1)'); fails('@click$f([1, 2)'); fails('@click$f(');
});
test('05 event + call + content target, 06 without parentheses', () => {
  eq(parse('@click$render()~>#out').target, '#out');
  eq(parse('@click$render~>#out').target, '#out');
  eq(parse('@click$render()~>(#a .b > span)').target, '#a .b > span');
});
test('07 delegated event: bare selector, selector in parentheses, with target', () => {
  eq(parse('@click~>.item$pick($this)').trigger.delegate, '.item');
  eq(parse('@click~>(ul li.item)$pick($this)').trigger.delegate, 'ul li.item');
  eq(parse("@click~>([href$='.pdf'])$open()").trigger.delegate, "[href$='.pdf']");
  const n = parse('@click~>.btn$load()~>.content~/dashboard');
  eq([n.trigger.delegate, n.target, n.route.path], ['.btn', '.content', '/dashboard']);
});
test('08 store assignment and 09 increment / decrement, any store name, nested paths', () => {
  eq(parse('@click$state.count(5)').action.kind, 'call');
  eq(parse('@click$cart.count++').action, { kind: 'assign', path: 'cart.count', op: '++', value: null });
  eq(parse('@click$cart.user.visits--').action.op, '--');
  eq(parse("@click$cart.title='hello world'").action.value.v, 'hello world');
  eq(parse('@click$cart.total+=2').action, { kind: 'assign', path: 'cart.total', op: '+=', value: { t: 'lit', v: 2 } });
  eq(parse('@click$cart.total*=3~>#out').target, '#out');
  eq(parse('@click$state.todos[2].done($this.checked)').action.name, 'state.todos.2.done');
});
test('10 store method call with an object literal', () => {
  const a = parse("@click$state.items.push({id: 3, name: 'Item 3', price: 30})").action;
  eq([a.kind, a.name, a.args.length, a.args[0].t], ['call', 'state.items.push', 1, 'obj']);
});
test('11 event + include, 12 + target + route (with and without a path), swap', () => {
  eq(parse('@click#layers/_home').action, { kind: 'include', file: 'layers/_home', method: null });
  const n = parse('@click#layers/_features~>#content~/');
  eq([n.action.file, n.target, n.route.path], ['layers/_features', '#content', null]);
  eq(parse('@click#dashboard.html~>#content~/dashboard').route.path, '/dashboard');
  eq(parse('@click#list?page=2&q=a~>#list|append').swap, 'append');
  eq(parse('@click#list?page=2&q=a~>#list|append').action.file, 'list?page=2&q=a');
  fails('@click#x~>#t|sideways', /unknown swap/);
});
test('13 event + route, 14 call + route', () => {
  eq(parse('@click~/home').route.path, '/home');
  eq(parse('@click~/profile/user123?tab=1#x').route.path, '/profile/user123?tab=1#x');
  const n = parse('@click$load()~/dashboard');
  eq([n.action.name, n.target, n.route.path], ['load', null, '/dashboard']);
});
test('15 event + template, 16 form fill, template with a data source', () => {
  eq(parse('@click%userTemplate~>#out').action, { kind: 'template', name: 'userTemplate', form: false, priority: false, source: null });
  eq(parse('@click%%userData~>#userForm').action.form, true);
  eq(parse('%!userTemplate~>.t').action.priority, true);
  eq(parse('%row($state.todos)~>#list').action.source, { t: 'ctx', name: 'state', path: ['todos'] });
  eq(parse('%this(usersData)').action.source.raw, 'usersData');
  eq(parse('%this(#data/users.json)').action.source, { t: 'url', v: 'data/users.json' });
  eq(parse("@click%row([{id: 1, text: 'Task 1'}])~>#t").action.source.t, 'arr');
});
test('17 event trigger (re-dispatch)', () => {
  const n = parse('@click&submit~>#form');
  eq([n.action.kind, n.action.event, n.target], ['dispatch', 'submit', '#form']);
});
test('18 event modifiers: flags, key filters, debounce / throttle with arguments', () => {
  eq(parse('@submit.prevent$orders.save()').trigger.modifiers, [{ name: 'prevent', args: [] }]);
  eq(parse('@keydown.ctrl.s.prevent$doc.save()').trigger.modifiers.map(m => m.name), ['ctrl', 's', 'prevent']);
  eq(parse('@input.debounce(300)$search.run($value)').trigger.modifiers, [{ name: 'debounce', args: ['300'] }]);
  eq(parse('@click.once.stop.self$x()').trigger.modifiers.length, 3);
});
test('19 immediate call, 20 include on load, 21 route link, 22/23 template on load', () => {
  eq(parse("$xon.dom.removeClass('invisible','#header')").trigger, null);
  eq(parse('#layers/_navigation').action.kind, 'include');
  eq(parse('#modal.html~>.modal-content').target, '.modal-content');
  eq(parse('~/home').route.path, '/home');
  eq(parse('%userTemplate').action.name, 'userTemplate');
});
test('24 bindings', () => {
  eq(parse(':text(cart.count)').kind, 'text');
  eq(parse(':attr(href, cart.url)').name, 'href');
  eq(parse(':class(is-open, ui.menu.open)').name, 'is-open');
  eq(parse(':show(!cart.empty)').path.t, 'not');
  eq(parse(':model(form.email)').path.parts, ['form', 'email']);
  fails(':text', /binding/); fails(':nope(a.b)', /binding/); fails(':attr(href)', /2 argument/);
});
test('26 classic & forms', () => {
  eq(parse('&onclick'), { type: 'classic', directive: 'onclick', event: 'click', source: '&onclick' });
  eq(parse('&template').event, null);
  eq(parse('&onmouseover').event, 'mouseover');
});
test('27 malformed tokens raise one clear error', () => {
  fails('@', /event name/); fails('@click', /needs an action/); fails('@click$', /handler or store path/);
  fails('@click$fn(', /unbalanced/); fails('hello', /unknown token/); fails('@click$fn() junk'.replace(' ', ''), /unexpected/);
  fails('@click$fn()~>', /selector/);
  eq(P.parse('~/').route.path, null); // "~/" alone = the element's own href
});
test('parseAttribute never throws: good tokens survive a bad neighbour', () => {
  const r = P.parseAttribute('@click$ok() @click$broken( :text(a.b) nonsense');
  assert(r.nodes.length >= 1, 'good tokens parsed');
  assert(r.errors.length >= 1, 'errors collected');
  assert(r.nodes.some(n => n.type === 'action' && n.action.name === 'ok'));
});
test('SEC-02 / SEC-01: prototype segments never parse as a path', () => {
  fails("@click$state.__proto__.polluted('yes')", /not allowed/);
  fails('@click$a.constructor.constructor("x")', /not allowed/);
  fails('@click$a.prototype.x(1)', /not allowed/);
  fails('@click$f($this.__proto__.x)', /not a valid reference/);
  fails('@click$f({__proto__: 1})', /not allowed/);
  fails(':text(cart.__proto__.x)');
});
test('SEC-13: token length is capped and adversarial tokens parse in linear time', () => {
  fails('@click$f(' + 'a,'.repeat(1500) + ')', /longer than/);
  const evil = '@click~>' + '.a '.repeat(200) + '$f(' + '"x",'.repeat(200) + '1)~>' + '#t'.repeat(50);
  const t0 = Date.now();
  for (let i = 0; i < 200; i++) { try { P.parse(evil); } catch (e) { } try { P.tokenize(evil + ' ' + evil); } catch (e) { } }
  assert(Date.now() - t0 < 1500, 'parsing took ' + (Date.now() - t0) + ' ms');
});
test('C-V3-05 a space before $ after a delegate selector stays ONE token (never an immediate call)', () => {
  eq(P.tokenize("@click~>.item $rec('X', $this)"), ["@click~>.item$rec('X', $this)"]);
  eq(P.tokenize('@click~>(ul li) $pick() @click$b()'), ['@click~>(ul li)$pick()', '@click$b()']);
  eq(P.parse(P.tokenize('@click~>.item $rec()')[0]).trigger.delegate, '.item');
  eq(P.tokenize('@click$a() $b()'), ['@click$a()', '$b()'], 'after a finished action a $ starts a new token');
});
test('requests: #method:url, handler targets, and the condition grammar of bindings', () => {
  eq(P.parse('@submit#post:/orders~>#list|prepend').action, { kind: 'include', file: '/orders', method: 'POST' });
  eq(P.parse('@click#delete:orders/7?x=1~>$orders.removed').targetHandler, 'orders.removed');
  eq(P.parse('@click$a()~>$b.c').targetHandler, 'b.c');
  fails('@click#post:~>#x'); fails('@click$a()~>$b.__proto__.c', /not allowed/);
  const e = P.parse(":show(ui.tab == 'x' && !cart.empty || n.count >= 2)").path;
  eq([e.t, e.items[0].t, e.items[0].items[0].op, e.items[0].items[1].t, e.items[1].op], ['or', 'and', '==', 'not', '>=']);
  eq(P.parse(':class(on, (a.b != 1) && c.d)').path.items[0].op, '!=');
  fails(':text(a + b)', /not a path or a literal/); fails(':text(alert(1))'); fails(':show(a.b == 1 == 2)', /one comparison/); fails(':text(', /unbalanced/);
  fails(':show(a.b; c.d)'); fails(':model(a.b == 1)');
});
run({ label: 'unit/parser' });
