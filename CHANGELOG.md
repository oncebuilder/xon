# Changelog

All notable changes to XON. The version follows [Semantic Versioning](https://semver.org): one number for the
core, the dashboard build and every part (`xon.version`, `package.json`, the banner of each file in `dist/`).

## 2.2.1 - 2026-12-12

The part `wireframes` grows up: a layer is plain HTML that may carry its own scripts, every page's details live in
`wireframes.json`, and search engines get complete pages at levels 1 and 2. The core is unchanged.

### Added
- **A script written in a layer runs**, as on an ordinary page: each time its layer is shown, after the layer is in the
  page, in order. The part creates it with `document.createElement('script')`, so the site's own Content-Security-Policy
  decides; a policy (or enforced Trusted Types) that forbids it gives one message, **XON951**, with the two ways out. Only
  layers of the part run scripts: `xon.dom.setHTML` and `data-load-into` still remove them. `on...=` stays removed (XON947).
- **A layer may name its own files**: `<script src="/layers/counter.js" defer></script>` and
  `<link rel="stylesheet" href="/layers/counter.css">`. Each loads once per visit, only when a page using the layer is
  shown, and only from this site (anything else is refused with **XON949**). Listing `.js` and `.css` in `wireframes.json`
  still works.
- **Page details in `wireframes.json`**: per page `title`, `description`, `keywords`, `image` and `robots`; once per site
  `url`, from which every page gets its canonical address and `og:url`. Level 0 sets them in the head on every page
  change; the tool (level 1) and Xonry (level 2) write them into each complete page and write `sitemap.xml`.
- **Strict policies at levels 1 and 2**: when `index.html` has a Content-Security-Policy meta with a `script-src`, the
  tool and Xonry add the sha256 of each script written in a layer to the pages they write, so a strict site keeps
  working without `'unsafe-inline'`. A policy with `'unsafe-inline'` is left alone.

### Changed
- **The part does nothing on an ordinary page.** `xon.site.min.js` used as a general XON file no longer asks for
  `wireframes.json` and shows no message: it starts only on a wireframes page.
- Scripts and named files are found as the browser parses the layer, so a script tag inside a `<textarea>`, a
  `<template>`, a `<noscript>` or an attribute value stays text, at every level.
- XON947 now speaks of `on...=` only.

### Security
- The tool refuses a page address with a `.` or `..` part (also `%2e`), a backslash or a control character (**XON950**):
  such an address could write outside `publish/`. Level 0 leaves such a page out, and Xonry leaves it out of the site and
  of `sitemap.xml`.
- The tool refuses a layer that is a symbolic link out of the site's folder; Xonry never reads, runs or hashes a layer
  that is not a file inside `layers/`.
- A layer answered by a redirect to another site is refused; a control character in `url` or a metadata value is refused
  (XON950); every value written into a page or `sitemap.xml` is escaped.
- The click that comes last wins: scripts of a page that is no longer shown do not run.

### Sizes (gzip, as the budget test measures)
- Core `xon.min.js` 30,628 bytes, as in 2.2.0. Part `xon.wireframes.min.js` 6,646 (limit 6,656, raised by 2 KB for this
  release). Joined `xon.site.min.js` 36,570.

## 2.2.0 - 2026-12-06

### Added - the part `wireframes`: a site from plain files
You write layer files with real names in a folder `layers/` and one small `wireframes.json` that lists each page's
layers by name; XON reads it in the browser and swaps layers on a click. No tool, no build step (docs/wireframes.md).
- **`parts/xon.wireframes.js`** (`dist/parts/xon.wireframes.min.js`, 4,555 bytes gzip -9 (as the budget test measures), budget `wireframesGzipBytes`). It has no
  trigger (an empty page has no markup): include it after the core with a script tag, or use the new joined file.
- **`dist/xon.site.min.js`** = `xon.min.js` + the part, built by `build.sh` as the two built files one after the other
  (34,590 bytes gzip -9, as the budget test measures; budget `siteGzipBytes`). The core is unchanged: nothing is added to it and `coreGzipBytes` is as in 2.1.2.
- Layers are inserted by `xon.dom.setHTML` at the level `template`, listed `.js` / `.css` files by `xon.requireScript` /
  `xon.loadStyle`: same site only, so `script-src 'self'; style-src 'self'` with Trusted Types needs no exception.
- New messages **XON940 to XON948** (docs/errors.md); new vocabulary entries `data-wireframe`, `data-wireframe-style`.
- Documentation: `docs/site-in-ten-minutes.md` (the ten-minute guide), `docs/wireframes.md` (the reference: every key, the three levels, what is public, the limits), the optional tool `tools/wireframes.php` (level 1: writes complete pages into `publish/`), `examples/first-site`, and AGENTS.md, llms.txt, llms-full.txt regenerated. Every code sample of the two pages is run by `tests/browser/wireframes-docs.test.js`.
- A fresh reader's corrections: the documents now say a layer is shown as written before its script runs (starting value in `data-text`, `hidden` on a `data-if` that starts false), the favicon 404, the page file `guides/brewing.html`, layers in folders, links written `/about.html` on a bare host, that a listed `.js` runs once, the two expected lint findings of the shell, and that a complete page fetches no layers. The part no longer creates an empty `<meta name="description">` on a page without a description.
- Tests: `tests/browser/wireframes.test.js` (14 tests, run on all five builds and on the joined file).

### Changed
- The version of the core, the boot file, the dashboard build, every part and every component is 2.2.0.

## 2.1.2 - 2026-12-02

### Fixed - XON next to other libraries
Plain words are ordinary `data-*` attributes, and other libraries use some of the same names. A page that mixed XON
with Bootstrap or older code (the Xonry dashboard) saw `data-load="app.init"` next to `data-require` fetched as an
address, `data-show="#panel"` on classic `&template` rows reported as `XON236`, Bootstrap's `data-toggle="tab|pill|
dropdown|collapse|modal|tooltip|popover|button"` bound as XON toggles, and `data-table` on list items loading the table
part. The fix, for any page (docs/guide.md, "Using XON with other libraries"):
- **Values that can not be XON's are left alone** - a debug note, not an error: `data-toggle` / `data-show` /
  `data-hide` / `data-open` whose value is not an id, or is a Bootstrap word (tab, pill, collapse, dropdown, modal,
  tooltip, popover, button, buttons, offcanvas, list) that no element has as its id (`XON257`, which replaces the
  errors `XON240` / `XON241`); `data-load` next to `data-require` or naming a function offered with `xon.use`
  (`XON258`); `data-table` on anything but a `<table>` (`XON800`, now a debug note). The boot build gives
  `data-toggle` its `aria-controls` / `aria-expanded` only for an element of the page, outside `data-xon-words="off"`
  and only with the plain words on (`words` setting), and inside `data-xon-words="off"` only `data-xon` and tags count
  as XON markup for its event queue.
- **`data-xon-words="off"`** switches the plain words off for an element and everything inside it, `"on"` back on
  inside; the nearest wins. Symbol tokens (`data-xon`) and component tags keep working (a component's own markup is
  XON's). **`xon.config({ words: true | 'scoped' | false })`** (also `window.xonConfig.words`): everywhere (default),
  only inside `data-xon-words="on"`, or nowhere. The lint skips the plain-word checks inside `data-xon-words="off"` and
  reports a value XON leaves to other scripts as a warning.
- **Dashboard build:** an element in a classic form (`data-xon="&template"`, `&onload` ..., or `data-require`) is left
  to the classic layer - its `data-show`, `data-load`, `data-toggle` are never read as plain words. The Xonry
  dashboard can drop its workaround (`xon.binder.level1.bind = null`).

### Added
- **`<xon-multiselect>`**: several values from one list - a filter field (WAI-ARIA combobox), a multi-select listbox
  (`aria-multiselectable`, `aria-activedescendant`), chips that remove a value, Select all / Clear, `max`, `required`
  (the field's own validity), form values as `name="tags[]"` (one hidden field per value, `FormData.getAll`), form
  reset, `el.value`, a `<select multiple>` inside as the no-JavaScript fallback; event `choose`. Replaces SlimSelect.
- **`<xon-countdown>`**: the time left until `to` or for a `duration`; `role="timer"` named by the label and the time in
  words; a status region speaks only at the milestones (`milestones="1h 10m 1m 10s"`) and at the end, never every
  second; it stops ticking while the page is hidden or the tag is off screen; `paused`, `el.restart()`, event `done`.
- **The part `sortable`** (`data-sortable`, docs/sortable.md): reorder a list or table rows by dragging (pointer
  events: mouse, pen, touch; `data-sortable-handle`) or with the keyboard (Space / Enter picks up and drops, arrows and
  Home / End move, Esc puts back), each step said in an `aria-live` region and the instructions as the items'
  description; with `data-each` on the same element the data list is reordered (the list moves the row); event
  `sorted` `{ from, to, order }`. Words in any language (`data-sortable-help`, `-grabbed`, `-moved`, `-dropped`,
  `-cancelled`).
- `components/xon-ui.css` styles the two components and the sortable states; components/manifest.json lists twelve
  components.

### Changed
- `data-show-result-in` is bound by the part **request** (like `data-load` since 2.1.1); the core keeps the trigger and
  prepares the part while the page is idle (boot build: a form submitted before the engine waits for the part). This
  paid for the new core code: core 30,629 bytes gzip (limit 30,720), engine 31,126 (31,232), boot 5,926 (6,144).

## 2.1.1 - 2026-12-01

### Changed - speed
- **A row's plain words with blanks** (`data-class-selected="{id} == app.selected"`, `data-attr-*`, `data-text`,
  `data-if` in a `data-each` row) are compiled once per list, with each blank a parameter (the row's value, never parsed
  into the condition), and need no effect per row: one effect per word and list. When the condition compares the list's
  key with one value, a change of that value updates the two rows it concerns. Rows stay in the fast cloned form
  (before: each row was rendered as markup and each condition parsed and tracked on its own - 4-10x slower).
- **The wiring of the page** runs at background priority (`scheduler.postTask`, else a long enough
  `requestIdleCallback` moment, else a timer) and no longer queries 30+ attribute selectors over the whole page: the
  plain words are found in the same pass as `data-attr-*` / `data-class-*`. A first click no longer waits for it
  (Firefox, 10,000 elements: click to painted 18 ms -> 0.4 ms).
- **Boot build:** without `requestIdleCallback` (Safari) the engine loads after the first frame is drawn (a frame, then
  a task), not before the first paint (WebKit, 10,000 elements: ready to painted 265 ms -> 41 ms).
- **Boot build, first click as the engine arrives:** the veil that hides `data-if` / row markup until the engine runs
  is now switched off with a class of `<html>` (the sheet stays), not by taking the style sheet away - that restyled
  and repainted the whole page in the frame of the first click; a page with nothing to hide drops it once parsed.
  Without idle scheduling (Safari) the engine's search of the whole page runs in ~1 ms slices. Boot build, first click
  on the last of 10,000 elements, click to painted (total time, median of 7): WebKit 28.4 ms before this fix -> 11.2 ms
  (other libraries 7.5-10.5 ms); Firefox 47.9 ms in 2.1.0 -> 0.26 ms.
- Core size: tabs are the new part **tabs** (loaded by `data-tabs` or the first `$xon.ui.tab`), the word `data-load` is
  bound by the part **request** (which every request needs anyway), and the in-place patch of a changed markup-form
  row is in the part **morph** (loaded with such a list; without it the row is replaced).

### Fixed
- An explicit render (`xon.render()`, the dashboard build at start) no longer binds the row markup of a `data-each` that
  the list already took out of the page (it reported `XON129` for every `{blank}` in a plain word).

### Added - AI-ready
- **AGENTS.md**: how to write XON 2.1 correctly, for AI coding assistants and people - the rules, a cheat sheet of the
  symbols and every plain word, the settings and the API, the security essentials, common mistakes with their fixes,
  and copy-ready patterns (counter, form, list with a key, fetch into a target, navigation, component, boot build).
  Every pattern is a test: it passes `tools/lint.js` and runs in Chrome on every build (tests/browser/docs.test.js).
- **llms.txt** (the [llmstxt.org](https://llmstxt.org) index of the docs) and **llms-full.txt** (AGENTS.md, README and
  every page of docs/ in one file).
- `tools/llms-build.js` writes llms.txt, llms-full.txt and the tables of AGENTS.md from docs/ and the vocabulary;
  `./build.sh --check` fails when one of them is stale.
- **`tools/lint.js --json`**: a list of `{ file, line, col, code, severity, message, fix: { description, replacement? }, rule }`;
  `--stdin` (with `--name`), exit codes 0 (no errors) / 1 (errors) / 2 (the command was wrong). See docs/debugging.md.
- **dist/xon.schema.json**: a JSON Schema (draft 2020-12) of every attribute, symbol, setting and API name, written
  from the vocabulary by `tools/schema-build.js` (checked by `./build.sh --check`). `#/$defs/attributes` checks the
  XON attributes of one element, `#/$defs/config` the settings. See docs/index.md, "Machine-readable files".
- The vocabulary lists the settings of `xon.config()` / `window.xonConfig` (`config`, in docs/vocabulary/core.json).

### Security
- **The Trusted Types policy `xon` is narrow (all builds).** `createHTML` and `createScript` accept only the string
  XON's own sink is handing over at that moment (its callers in the core parse only into inert containers: the
  sanitizer's `<template>`, a `DOMParser` document, a `<textarea>`; script text only for the inline scripts of content
  your script trusts with its scripts); any other string is refused with `XON255`. `createScriptURL` accepts only
  http(s) addresses of this page's site or of the site of the XON script - the rule of the part loader - and refuses
  anything else with `XON256`. Before, the policy passed every string through, and `xon._.scriptURL()` (reachable
  by any page script) turned any address into a trusted script address; it is gone - the part "offline" uses
  `xon._.policy`. The boot build's policy follows the same
  rules (the engine gives it the markup rule when it takes over; until then it refuses markup).
- Under Trusted Types a `<script src>` of another site inside trusted content is left out and reported (`XON256`)
  instead of being loaded.

### Changed
- `xon._.policy`: the policy itself, for the parts and for tests (it refuses what it was not handed).
- Core 30,720 bytes gzip (limit 30,720, unchanged): the new policy rules were paid for by sharing one address check
  (`ours`) between the policy, the part loader and `xon.config({ parts })`, and by moving the worker address helper
  out of the core.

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
