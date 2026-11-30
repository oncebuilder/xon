# Changelog

All notable changes to XON. The version follows [Semantic Versioning](https://semver.org): one number for the
core, the dashboard build and every part (`xon.version`, `package.json`, the banner of each file in `dist/`).

## 2.1.0 - 2026-11-30

### Faster
- **Lists:** rows are clones of one prepared row; only the values that changed are written. 1,000 rows: create
  16.5 ms (was 28.2), replace 18.5 (25.3), append 9.4 (18.2), update every 10th 1.3 (8.5), swap 1.0 (5.0),
  remove one 0.55 (3.4) - median of 7 cold runs at CPU 1x.
- **Start-up:** a page with 10,000 elements is ready in 15.7 ms (was 66.8); no XPath scan, wiring waits for idle time.
- **State:** a write through a store's own proxy is a plain write; 10,000 writes to 100 bindings 4.1 ms (was 13.8).
- **First click:** the event path is prepared at start; 0.28 ms on the last of 1,000 elements (was 5.7).
- **Memory:** no weak-table entry per row; 200 create + clear cycles grow the heap by about 0.2 MB (was 0.7).

### Added
- **Boot build** (optional): `dist/xon.boot.min.js`, 5.4 KB gzip, starts in about 3 ms and loads the engine
  (`dist/parts/xon.engine.min.js`, the same code as the core) in idle time or on first use. Events that arrive
  first are queued with the facts of their moment and replayed by the engine, which checks them as usual.
  See docs/parts.md, "Boot build".
- `xon.ready(fn)`: runs `fn(xon)` once XON runs (boot build: once the engine has arrived; core: at once); returns a
  promise. The same page works with either build.
- Budget tests for swap, remove, first click, the boot build, and tighter list / write / memory budgets.

### Security
- **The script tag can not be faked (S21-01).** XON reads its own `<script>` tag through the browser's real
  `document.currentScript` and only when it is a script element. Markup before the tag (`<img name="currentScript"
  data-parts="/uploads/" data-debug>`, DOM clobbering) chose the parts folder - in the boot build the engine itself -
  `data-path`, `data-trust` and debug mode; it no longer can. The engine of the boot build checks the tag it is handed.
- **Addresses are checked as a whole (S21-02).** A list blank in an address attribute is judged by the whole address
  the attribute gets, in both list forms and in `:attr`: `href="{a}{b}"` with `java` + `script:…`, or a blank before
  literal text, can not make a script address (the blank becomes `#`). The values an SVG `<set>` / `<animate>` writes
  (`to`, `from`, `by`, `values`) are checked as addresses; `srcdoc` and `attributeName` never take a blank.
- **`:attr` / `data-attr-*` may not set an attribute XON reads (S21-03):** `data-on-*`, `data-load*`, `data-each`,
  `data-xon`, `data-text`, `data-every` … (`XON194`), so data can not pick the function a click calls.
- **Boot build: the hand-over is the engine's only (S21-04).** It is given only to the engine script the boot file made,
  while it runs; a page script calling `xon.__boot()` gets nothing (no Trusted Types policy, no queue). The boot's
  policy accepts script addresses of the site (or of the boot file's site) only.
- **An element named `xon` is not XON (S21-05):** `<form id="xon"><input name="version">…` no longer switches XON off.
- Boot build: a write through an object that inherits from a store lands on that object, as with the core (S21-06);
  every documented function of the API exists before the engine (S21-07, see below).

### Fixed
- Lists made of another store's items (`t.open = t.items.filter(…)`, `t.sel = [t.items[0]]`) follow a change of an
  item again (2.1 regression).
- Boot build: text typed and boxes ticked before the engine arrive stay (they were wiped by the `data-model` bindings);
  when the engine can not be loaded (offline, 404) held links and forms work as plain HTML and the problem is reported
  once through `xon.onError` / `xon:error` (`XON233`); the engine is also looked for next to the boot file when the
  `data-parts` folder has none; a full queue no longer drops a click or holds a link forever (typing is kept per field,
  a click or submit takes the place of old typing, an event that is not queued is not held); a person's form or link
  whose moment is too old to write (engine took over 10 s) is sent / followed by the browser instead of being lost;
  `data-if` content and `data-each` row markup are not shown before the engine; `data-toggle` gets its
  `aria-expanded` / `aria-controls` before the engine.
- Boot build: every documented function of the API (`xon.http.request`, `xon.ui.*`, `xon.validate`, `xon.native`,
  `xon.template.*` …) exists before the engine; calls are queued and made on it, in order.
- A `data-on-*` value that is not a plain name (`data-on-click="hit()"`) is reported when the page loads, not at the
  first click.
- `e.stopPropagation()` in a handler stops an outer `data-on-click`.

### Changed
- The size limit of the core is 30,720 bytes gzip (was 27,648) for the new list engine and fast paths. The engine part
  of the boot build has its own budget: the core limit plus 512 bytes for the hand-over glue.
- The type checks of `xon.utils` (`isFunction`, `isObject`, `isArray`, `isNumeric`, `isJson`, `lookup`,
  `functionExists`) are in the dashboard build only; nothing in the core used them.
- Without `data-each-key`, what a visitor did inside a row (an unbound ticked box, an open `<details>`) stays at its
  position when items are added or reordered (2.0.1 reset it); docs/guide.md says so next to `data-each-key`.
- Production builds are ES2015.

## 2.0.1 - 2026-11-30

### Fixed
- **Memory.** After many large list renders, the JS heap no longer stays at its peak: 200 create + clear cycles
  of a 1,000-row list now end at about 2.05 MB of heap (was 4.04 MB). The cause was the browser's weak tables,
  which never shrink after their keys are collected: four reactivity tables are now one, and the "already bound"
  marks of the binder are removed as soon as they are used. No behaviour changes.

### Added
- A memory budget test (`memory200CyclesBytes` in `tests/budget.json`): the build fails if 200 create + clear
  cycles grow the heap past the limit, or if a cleared list leaves detached DOM nodes behind.

## 2.0.0 - 2026-11-29

The first stable release.

XON began as the small attribute library behind the Xonry dashboard: `data-xon` tokens, classic `&` directives
and a flat helper API. It was then rebuilt around one parser, one binder, one sanitizer and one registry of what
markup may call, audited for security and correctness, and finally given plain-word attributes for people who
know only HTML. 2.0.0 is that rebuild, released as one product.

### Hardening before release (security and correctness audits)
These change behaviour compared with the 2.0.0 previews; each is covered by `tests/browser/hardening.test.js`.
- **Writes** are sent only for a click / submit that started ON the element (its target, and the person's last
  pointer press or the keyboard focus, are inside it): a `<label for>` click, a click elsewhere, `.window`,
  `.document` and `.outside` never write; a write token with those modifiers is refused when parsed (`XON226`).
- **Functions without `auto`** run only for an activation on their own element (click, key press, input, change,
  submit ...) or a custom event your own script dispatches; hover, mouse moves, focus, scroll and page-wide
  listeners need `xon.use.auto()`. Dashboard layer: `$computed` and `&onmouseover` & co. follow the same rule.
- **`xon.http.allowWrites`** prefixes stop at a path step (`'/contact'` no longer allows `/contact-fail`); the same
  for `xon.include.trust`.
- **Blanks in XON attributes** (`data-xon`, `data-load`, `data-every`, `data-key`, `data-text` ...) may only hold
  `[A-Za-z0-9_.-]` (`XON227`); a `data-on-*` value is never taken from data (`XON228`). `data-every`, `data-key`
  and `data-wait` are validated (`XON250`-`XON252`).
- **Data can not ask for raw HTML** (`"raw": [...]` in an island or answer is ignored); `{!name}` in the markup does.
- **One HTML rule** (part request: `xon.http.isFragment` / `accepts`): text/html + the HEADER `X-Xon-Fragment: 1` (or a
  matching `X-Xon-Layout`), or a location the script trusted. A marker in the body never counts by itself.
  `#components` follow it too (`XON249`); `xon.include.trust(prefix, { scripts: false })` trusts a folder's markup
  without running its scripts (static sites, component folders).
- **Live fragments** are bound only where a person acts; markup that runs or requests by itself is removed
  (`XON632`) unless the element says `data-live-bind`.
- **`window.xonConfig`** counts only as a plain object; every `xon.config()` option is type-checked (`XON223`-`XON225`);
  parts load only from this site or the core's own site. The core no longer reads `window.xonryCsrf` (the dashboard
  layer reads it only as a string).
- **Router**: a `<title>` at the start of a fragment becomes the page title; a hover request is reused by the click
  and never started after it; an address that answered with a normal page is a plain link afterwards; no early
  requests for `data-no-prefetch`, `rel="nofollow"`, logout / delete-like addresses or addresses outside `xon.path`.
- **Forms** are sent urlencoded like the browser (multipart with a file field); pending submit buttons get
  `aria-disabled` instead of `disabled`, so the keyboard focus stays; a second submit while pending is ignored;
  a marked 4xx answer (422 + messages) is shown in the target.
- The symbol spelling of tabs works like `data-tab`; the `data-load-into` symbol equivalent is `#get:/url~>#id~/`.
- Component scoped CSS drops `@import`, statements and at-rules other than `@media` / `@supports` / `@container`
  / `@keyframes`. A resume note is read only as a child of `<head>` / `<body>` (`XON304`).
- A part that can not be loaded is reported once (`XON233`) and retried when the browser is back online.
- **Faster lists** (`data-each`, `:each`, `%templates`, the visible window of `data-virtual`): new rows of a first render,
  an append or a replace are built as ONE string with the same context-aware escaping and parsed in ONE pass, placed
  as one fragment per run of neighbours; a replace-all empties the host at once; a row is re-rendered only when one
  of its values changed; a keyed list depends on its length plus the fields its rows show (an index write counts as
  a change of the list); new rows are wired with one query, only for what must work without an event (event-only
  words such as `data-on-click` are wired by their first event, as at start-up), and the document observer does not
  scan them a second time. Small changes keep the in-place patch (focus and typed text survive; swap = 2 moves).
- New file `dist/xon.core.js`: the readable core (the code of `xon.min.js` with comments and messages, no dashboard
  layer). `xon.js` is the source of the full build. In debug mode the core build names dashboard-only APIs (`XON913`).

### The core (`dist/xon.min.js`)
- Plain words (level 1): `data-toggle` `data-show` `data-hide` `data-open` `data-close` `data-tabs`/`data-tab`
  `data-load` (+ `data-every`, `data-when-visible`) `data-show-result-in` `data-text` `data-model` `data-each`
  `data-if` `data-attr-*` `data-class-*` `data-on-<event>` (+ `data-wait`, `data-once`, `data-key`, `data-confirm`),
  `data-swap`, `data-instant`, `data-load-into`.
- Your own functions (level 2): `xon.use`, `xon.use.auto`; data: `xon.data`, `xon.calc`, `xon.watch`.
- The symbol syntax (level 3) inside `data-xon`, every symbol kept: `@ . $ # ~> | ~/ : % &`; new swap `|morph`.
- `{name}` is the standard blank of rows and components (`{$name}` still works, `{{name}}` is the text `{name}`).
- Keyed lists: rows are patched in place, a reorder moves the fewest nodes (swap = 2 moves); new rows are parsed
  in one pass.
- Secure by default: markup calls only what the page offered; writes need a real gesture (a trusted event AND,
  where the browser can say, `navigator.userActivation.isActive`) and an address in `xon.http.allowWrites`;
  answers become HTML only when the server marks them (`X-Xon-Fragment: 1`); one sanitizer; CSP
  `script-src 'self'` and Trusted Types.
- Accessibility built in: `aria-expanded`/`aria-controls` on toggles, tab roles and keys, native `<dialog>` and
  `popover`, `aria-busy`, `aria-*` states written as `"true"`/`"false"`, focus and announcements after navigation.
- `xon.native`: the hand-over table of browser features (dialog, popover, View Transitions, Navigation API,
  scheduler.yield / postTask, idle callbacks, ...) with `xon.native.transition(fn)` and `xon.native.yield()`.
- No start-up scan: one delegated listener per event type; elements are wired on first use or in idle slices.

### Parts (`dist/parts/`, loaded on first use through `xon.triggers`)
router, request, templates, morph, virtual, resume, components, live, offline (+ `dist/xon.sw.js`), animate,
table, validate, optimistic, devpanel, lint. The official accessible components ship in `components/`.

### Builds and tools
- `dist/xon.min.js` (core), `dist/xon.dashboard.min.js` (core + classic `&` layer + older names + compat),
  `dist/parts/*.min.js`, `dist/xon.sw.js`, `dist/xon.vocabulary.json`; `./build.sh --check` for CI.
- Production files carry short codes (`XON104`); the texts are in the readable `xon.js` and `docs/errors.md`.
- `xon.d.ts` types, MIT licence.

### Size
The core is 25 KB min + gzip (the design target is 15 KB). Navigation, the request layer, the `%` templates,
morphing, long lists and resume moved out into parts; what remains is the parser, the binder, the plain words,
the sanitizer, reactivity, the template compiler and the registry.
