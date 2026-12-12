# AGENTS.md - writing XON correctly

For AI coding assistants (and people) who write pages with XON 2.1. Read this page first; it is enough for most work.
The full docs are in [docs/](docs/index.md) and in one file, [llms-full.txt](llms-full.txt). The tables marked
"generated" are written by `node tools/llms-build.js` from `docs/vocabulary/*.json`, so they match the code.

**After you write markup, check it:** `node tools/lint.js --json page.html` (or `--stdin`). Every finding has a fix.
Fix every `error`; read every `warning`. See [Check what you wrote](#check-what-you-wrote).

## What XON is

XON makes ordinary HTML react through `data-*` attributes. There is no build step and no virtual DOM: one script
tag, your own script file next to it, and HTML that your server sends. The same feature has up to three spellings,
and they can be mixed:

1. **Plain words** - `data-toggle="menu"`, `data-text="cart.count"`, `data-load="/news"`. Prefer these.
2. **Your own functions** - `data-on-click="addToCart"` plus `xon.use(addToCart)` in your script.
3. **Symbols** - one attribute, `data-xon="@click#get:/news~>#list|append"`. Use when a plain word can not say it.

## The rules

1. **Valid HTML.** Only `data-*` attributes and tags with a hyphen (`<price-box>`). Native elements first: a
   `<button type="button">` for actions, `<a href>` for navigation, a real `<form action method>` for forms.
2. **Markup never contains code.** An attribute holds a *name*, a *store path*, a *condition* or a *symbol token* -
   never JavaScript. `data-on-click="save"`, not `data-on-click="save()"`, not `onclick="…"`.
3. **Functions are offered by your script.** Markup can call only what `xon.use(fn)` offered (by the function's
   name). A function that runs without a person (`data-on-load`, `@visible`, hover, `.outside`) needs `xon.use.auto(fn)`.
4. **Data is named.** `xon.data('cart', { count: 0 })` makes the store `cart`; markup writes `cart.count`. A store
   name is letters, digits and `_`. Change it from your script by assignment: `xon.data('cart').count++`.
5. **Ids without `#`.** `data-toggle="menu"`, `data-show-result-in="answer"`. Selectors (with `#`) only after `~>`.
6. **Values are text.** `data-text`, `{blank}`s and function results are written as text, never as HTML. To show
   HTML from a function: `return xon.html(markup)` (sanitized).
7. **Writes need a person and a permission.** A `POST` / `PUT` / `PATCH` / `DELETE` (a form with `method="post"`,
   `#post:` …) is sent only on a real click or submit on that element, and only to an address your script allowed:
   `xon.http.allowWrites('/api/')`. Reads (`GET`, `data-load`) need neither.
8. **The server marks HTML.** An answer is inserted as HTML only when it is `text/html` with the header
   `X-Xon-Fragment: 1` (or comes from a folder your script trusted). Otherwise it is inserted as text (`XON218`).
9. **Your script is a file.** Pages run under `Content-Security-Policy: script-src 'self'`: no inline `<script>`
   code, no `on…=` attributes. Load `app.js` with `<script src="/app.js" defer>` after the XON script.
10. **Accessibility is built in - keep it.** XON sets `aria-expanded`, `aria-controls`, `aria-busy`, `role="status"`
    and focus. Give every field a `<label>`, every image an `alt`, every button text.

## Plain words and symbols - cheat sheet

The ten symbols of `data-xon`, in the order a token is written:

| Symbol | Means | Example |
| --- | --- | --- |
| `@` | when (the event) | `@click`, `@submit`, `@load`, `@every(30s)`, `@visible` |
| `.` | modifier of the event | `@click.once`, `@keydown.enter`, `@input.debounce(300)` |
| `$` | call a function you offered, or change data | `$save()`, `$cart.count++`, `$menu.open=true` |
| `#` | load from the server | `#get:/news`, `#post:/orders`, `#card` (a component file) |
| `~>` | where the result goes | `~>#list`, `~>(closest .card)`, `~>$showStock` (JSON to a function) |
| `\|` | how it is put there | `\|inner` (default), `\|append`, `\|prepend`, `\|before`, `\|after`, `\|replace`, `\|morph` |
| `~/` | the address bar | `~/news` (push the URL after the swap) |
| `:` | binding to data | `:text(cart.count)`, `:show(menu.open)`, `:model(user.name)`, `:class(on, menu.open)` |
| `%` | template from data | `%products` |
| `&` | send an event on | `@click&submit~>#form` |

A full token: `data-xon="@click$addToCart('tea')~>#basket|append"`. Several tokens: separate them with spaces.

### Plain words (generated)

<!-- llms-build: words -->
Plain words of the core (XON 2.2.1, from `docs/vocabulary/core.json`). Value shapes: an **id** is written without `#`; a **store path** is `name.value`; a **function** is only its name.

| Word | Value | What it does | Symbol form |
| --- | --- | --- | --- |
| `data-toggle` | id of the element to show or hide | A click shows the element with this id when it is hidden and hides it when it is shown. A value that is not an id (#panel, .menu, two words), or a Bootstrap word (tab, pill, collapse, dropdown, modal ...) that no element has as its id, is left to other scripts: nothing is bound (debug note XON257). | `@click$xon.ui.toggle('menu', $this)` |
| `data-show` | id of the element to show | A click shows the element with this id. A value that is not an id (#panel, .menu, two words), or a Bootstrap word (tab, pill, collapse, dropdown, modal ...) that no element has as its id, is left to other scripts: nothing is bound (debug note XON257). | `@click$xon.ui.show('help', $this)` |
| `data-hide` | id of the element to hide | A click hides the element with this id. A value that is not an id (#panel, .menu, two words), or a Bootstrap word (tab, pill, collapse, dropdown, modal ...) that no element has as its id, is left to other scripts: nothing is bound (debug note XON257). | `@click$xon.ui.hide('help', $this)` |
| `data-open` | id of the \<dialog> to open | A click opens the \<dialog> with this id as a modal dialog (an element with the popover attribute opens as a popover; anything else is simply shown). A value that is not an id (#panel, .menu, two words), or a Bootstrap word (tab, pill, collapse, dropdown, modal ...) that no element has as its id, is left to other scripts: nothing is bound (debug note XON257). | `@click$xon.ui.open('signup', $this)` |
| `data-close` | empty inside the dialog, or the id of the dialog to close | A click closes the \<dialog> or popover the element is in (empty value), or the one with the given id. | `@click$xon.ui.close($this)` |
| `data-tab` | id of the panel this tab shows | A tab button: a click shows the panel with this id and hides the other panels of the data-tabs group. | `@click$xon.ui.tab('one', $this) @keydown$xon.ui.tabKey($event, $this)` |
| `data-load` | address on this site | Fills the element with what the address answers, when the page opens. Next to data-require, or naming a function offered with xon.use, it is not an address and is left alone (debug note XON258). | `@load#get:/latest-news~>(this)` |
| `data-every` | a time of at least 250ms: 30s, 500ms, 2m | With data-load: loads again after every period, while the tab is visible. | `@every(30s)#get:/latest-news~>(this)` |
| `data-when-visible` | no value | With data-load: loads only when the element scrolls into view, once. | `@visible.once#get:/comments~>(this)` |
| `data-show-result-in` | id of the element that shows the answer | Sends the form in the background (method and action of the form) and shows the answer in the element with this id. | `@submit#post:/subscribe~>#result` |
| `data-text` | store path or condition: user.name | Shows a value of your data as text and keeps it up to date. Text is never read as HTML. | `:text(user.name)` |
| `data-model` | store path with a dot: user.name | Two-way: the field shows the value and typing changes it. | `:model(user.name)` |
| `data-each` | store path of a list: todos | Repeats the one element inside it for every item of a list. {field} in the row is the item's field, {$index} its position. | `:each(todos)` |
| `data-each-key` | name of a field: id | With data-each: the field that identifies an item, so that rows are moved instead of rebuilt. | `:each(todos, id)` |
| `data-if` | condition: cart.count > 0 | Shows the element while the condition is true (and lifts the hidden attribute). | `:show(cart.count > 0)` |
| `data-attr-<name>` | store path or condition | Sets the attribute \<name> from your data; false / null removes it. Never sets on*, style, srcdoc or data-xon, and a script address in href / src becomes "#". | `:attr(href, user.url)` |
| `data-class-<name>` | condition: menu.open | Adds the class \<name> while the condition is true. | `:class(active, menu.open)` |
| `data-on-<event>` | name of your function (only the name) | Calls one of your functions when the event happens: yourFunction(event, element). The function must be offered with xon.use(). | `@click$showMenu($event, $this)` |
| `data-wait` | milliseconds: 300 | With data-on-\<event>: waits until the events stop for this many milliseconds (300 when empty). | `@input.debounce(300)$search($event, $this)` |
| `data-once` | no value | With data-on-\<event>: the function runs only the first time. | `@click.once$welcome($event, $this)` |
| `data-key` | name of a key: Enter | With data-on-keydown / data-on-keyup: only for this key (Enter, Escape, ArrowUp, a letter …). | `@keydown.enter$add($event, $this)` |
| `data-confirm` | the question to ask | With data-on-\<event> (or the .confirm modifier): asks this question first; the function runs only after OK. | `@click.confirm$removeItem($event, $this)` |
| `data-xon` | symbol tokens | The symbol syntax (level 3): one or more tokens separated by spaces. See "symbols". |  |
| `data-xon-words` | off \| on | Switches the plain words (data-toggle, data-text, data-on-click ...) off for this element and everything inside it ("off"), or on again inside an "off" area or a page with xon.config({ words: 'scoped' }) ("on"). The nearest one wins; symbol tokens (data-xon) and component tags keep working. For pages that mix XON with Bootstrap or other libraries. |  |
| `data-xon-boost` | CSS selector of the element the pages load into: #content | Links and forms inside go through the router: the answer is put into the element the selector names, without a full page load (when the server marks the answer as a fragment). |  |
| `data-xon-route` | no value | On a link outside a data-xon-boost area: XON marks it as the link of the current page (class xon-active and aria-current="page") when its address is the page shown. |  |
| `data-xon-key` | name of a field: id | Older spelling of data-each-key (also read by % templates). | `:each(todos, id)` |
| `data-path` | a path: /app | On the XON script tag: the folder of the application on this site. #file includes and the addresses of xon.http.allowWrites() are below it. |  |
| `data-allow` | object names, separated by spaces or commas: app | On the XON script tag: names of objects whose functions the page may call (like xon.allow('app')). Prefer offering single functions with xon.use(). |  |
| `data-trust` | folders, separated by spaces or commas: layers/ | On the XON script tag: folders on this site whose loaded HTML is inserted as it is, scripts included (like xon.include.trust()). |  |
| `data-autoinit` | false | On the XON script tag: "false" stops XON from starting by itself; call xon.init() when you are ready. |  |
| `data-parts` | a folder on this site: /static/xon-parts/ | On the XON script tag: the folder the optional parts are loaded from, when it is not parts/ next to the core. |  |
| `data-xon-state` | error | Written by XON, not by you: "error" on an element whose request failed. Style it with [data-xon-state="error"]. |  |
| `data-xon-status` | a number: 404 | Written by XON, not by you: the HTTP status of the failed request ("0" when there was no answer). XON also adds the classes xon-error, xon-error-\<status> or xon-offline. |  |

Words of the parts (each part downloads by itself the first time a page uses one of its words; details in the page of the part):

- **animate**: `data-enter`, `data-leave`, `data-move`, `data-duration`
- **components**: `data-components`, `data-style-nonce`, `data-xon-rendered`, `data-c-on-<event>`, `data-c-text`, `data-c-if`, `data-c-model`, `data-c-attr-<name>`, `data-c-class-<name>`
- **devpanel**: `data-debug`
- **live**: `data-live`, `data-live-into`, `data-live-ws`, `data-live-swap`, `data-live-max`, `data-live-status`, `data-live-reconnecting`, `data-live-stopped`, `data-live-credentials`, `data-live-state`, `data-live-bind`
- **morph**: `data-swap`, `data-morph`
- **offline**: `data-offline`, `data-offline-pages`, `data-offline-save`, `data-offline-fallback`, `data-offline-version`, `data-offline-max`, `data-offline-assets`, `data-offline-status`, `data-offline-text-<state>`, `data-offline-queued`, `data-offline-state`
- **optimistic**: `data-optimistic`, `data-optimistic-add`, `data-optimistic-first`, `data-optimistic-keep`, `data-optimistic-error`, `data-optimistic-class`
- **resume**: `data-xon-resume`
- **router**: `data-load-into`, `data-instant`, `data-xon-layout`, `data-transition`, `data-no-prefetch`
- **sortable**: `data-sortable`, `data-sortable-handle`, `data-sortable-off`, `data-sortable-label`, `data-sortable-help`
- **table**: `data-table`, `data-table-src`, `data-page-size`, `data-row-key`, `data-filter-fields`, `data-table-virtual`, `data-total`, `data-sort`, `data-type`, `data-value`, `data-table-filter`, `data-table-pager`, `data-table-status`
- **tabs**: `data-tabs`
- **validate**: `data-rule`, `data-message`, `data-message-<rule>`, `data-error-in`, `data-errors-in`, `data-errors-title`, `data-step`, `data-step-next`, `data-step-back`, `data-step-list`
- **virtual**: `data-virtual`
- **wireframes**: `data-wireframe`, `data-wireframe-style`
<!-- /llms-build -->

### Symbols (generated)

<!-- llms-build: symbols -->
Every symbol form of `data-xon` (from the vocabulary). Several tokens in one attribute are separated by spaces.

| Form | What it does | Plain word | Example |
| --- | --- | --- | --- |
| `@event` | Runs the action when the event happens on the element. Any DOM event name works (@click, @submit, @input, @keydown, @my-event). | `data-on-<event>` | `@click$showMenu()` |
| `@load` | Runs the action once, as soon as the element is wired (also @init). Nobody clicked: only reads and functions offered with xon.use.auto() run. | `data-load` | `@load#get:/latest-news~>(this)` |
| `@every(time)` | Runs the action again and again (at least 250ms; ms, s or m) while the element is in the page and the tab is visible. Reads only. | `data-every` | `@every(30s)#get:/latest-news~>(this)` |
| `@visible` | Runs the action when the element scrolls into view. | `data-when-visible` | `@visible.once#get:/comments~>(this)` |
| `@destroy` | Runs the action when the element leaves the page. |  | `@destroy$cleanUp()` |
| `@event~>selector` | One listener on the container for all descendants that match the selector; $this is the matched descendant. |  | `@click~>.item$pick($this)` |
| `.prevent` | Stops what the browser would do by itself (follow the link, submit the form). |  | `@click.prevent$showMenu()` |
| `.stop` | The event does not travel further up the page. |  | `@click.stop$pick()` |
| `.once` | Only the first time. | `data-once` | `@click.once$welcome()` |
| `.self` | Only when the event started on the element itself, not inside it. |  | `@click.self$closePanel()` |
| `.outside` | Only when the event happened outside the element. |  | `@click.outside$closePanel()` |
| `.window / .document` | Listens on the window (or the document) instead of the element. |  | `@keydown.window.esc$closePanel()` |
| `.passive / .capture` | Listener options of the browser: passive (never blocks scrolling) and capture. |  | `@scroll.passive$onScroll()` |
| `.debounce(ms)` | Waits until the events stop for that many milliseconds (250 when empty). | `data-wait` | `@input.debounce(300)$search($value)` |
| `.throttle(ms)` | At most once per that many milliseconds. |  | `@scroll.throttle(500)$onScroll()` |
| `.confirm` | Asks the question in the element's data-confirm attribute first ("Are you sure?" when there is none). | `data-confirm` | `@click.confirm$removeItem()` |
| `.ctrl .alt .shift .meta` | Only while that key is held down. |  | `@click.shift$selectRange()` |
| `.enter .esc .space .tab .up .down .left .right .delete .backspace` | On @keydown / @keyup: only for that key. A single letter or digit and f1-f12 work too. | `data-key` | `@keydown.enter$add($value)` |
| `$function(args)` | Calls a function the page offered with xon.use(). Arguments are literals, values of your data, or $this $event $value $data $index $parent - never code. | `data-on-<event>` | `@click$addToCart($data.id, 1)` |
| `$store.path=value` | Writes a value of your data (xon.data). |  | `@click$cart.count++` |
| `#file` | Loads a file component (a name without extension, from the app folder) or a file, and puts it into the element or the ~> target. |  | `#header` |
| `#method:url` | Sends a request and puts the answer into the element or the ~> target. A form's fields are sent with it. Writes (post put patch delete) only run on a real click of a button / link or a real form submit, and only to addresses allowed with xon.http.allowWrites(). | `data-load, data-show-result-in` | `@submit#post:/subscribe~>#result` |
| `~>selector` | Where the result goes: a CSS selector in the page. | `data-show-result-in` | `@click#get:/help~>#panel` |
| `~>(this)` | A target relative to the element. |  | `@click#get:/row~>(closest tr)` |
| `~>$function` | Hands the result (the JSON answer of a request) to a function offered with xon.use(). |  | `@click#get:/api/stats~>$showStats` |
| `\|swap` | How the result is put into the target (default: inner). |  | `@click#get:/more~>#list\|append` |
| `~/route` | Puts the path into the address bar after the action ("~/" alone uses the element's own href / action). |  | `@click#get:/about~>#content~/about` |
| `:text(expr)` | Shows a value as text. | `data-text` | `:text(user.name)` |
| `:html(expr)` | Shows a value as HTML, through the strict sanitizer. |  | `:html(article.body)` |
| `:show(expr)` | Shows the element while the condition is true. Conditions: paths, literals, ! && \|\| == != > \< >= \<= and ( ). | `data-if` | `:show(cart.count > 0)` |
| `:model(path)` | Two-way binding of a form field. | `data-model` | `:model(user.name)` |
| `:each(list[, key])` | Repeats the element's own markup for every item. | `data-each, data-each-key` | `:each(todos, id)` |
| `:attr(name, expr)` | Sets an attribute. | `data-attr-<name>` | `:attr(href, user.url)` |
| `:class(name, expr)` | Adds a class while the condition is true. | `data-class-<name>` | `:class(active, menu.open)` |
| `&event` | Sends the event on under another name (needs a trigger). |  | `@click&refresh` |
| `&onclick / &on<event>` | Classic form (only in the dashboard build): runs the command named in data-command on the event (data-query / data-queries pick descendants). | `data-on-<event>` | `&onclick` |
| `&onload` | Classic form (only in the dashboard build): runs the command on every render that covers the element. |  | `&onload` |
| `&trigger` | Classic form (only in the dashboard build): a click runs the element's trigger command. |  | `&trigger` |
| `&template / &pretemplate / &tpl / &bind` | Classic markers of template rows (only in the dashboard build); nothing is attached to them. | `data-each` | `&template` |
| `%template` | Renders the row markup once per item of the named data, a store path or a URL that answers JSON. "!" renders before the other tokens. | `data-each` | `%row(todos)~>#list` |
| `%%form` | Fills the fields of a form from the named data. |  | `%%profile` |
<!-- /llms-build -->

### Settings (generated)

<!-- llms-build: config -->
Settings: `xon.config({ … })` in your script, or `window.xonConfig = { … }` before the xon script. A setting of the wrong type is reported (`XON224`) and ignored.

| Setting | Type | What it does |
| --- | --- | --- |
| `debug` | `boolean` | Debug mode: XON explains what it does in the console (log / info / warn); errors are always shown. Script tag: data-debug. |
| `path` | `string` | The URL prefix of the application ('' = the site root): includes may not leave it. Script tag: data-path. |
| `api` | `string|function` | Where #file includes are fetched: '' (files under path), an address with {file}, or a function that returns the address. |
| `parts` | `string` | The folder of the optional parts (default: parts/ next to the xon script). Must be on this site or on the site of the xon script, else ignored and reported (XON225). Script tag: data-parts. Parts are scripts: the same rule as the Trusted Types policy - this site or the xon script's site only. |
| `autoInit` | `boolean` | false: XON does not start by itself when the page is ready; call xon.init(). Script tag: data-autoinit="false". |
| `words` | `boolean|string` | Where the plain words work: true (the default) everywhere except inside data-xon-words="off"; "scoped" only inside data-xon-words="on"; false nowhere (symbol tokens, components and scripts only). Also window.xonConfig.words. |
| `allow` | `string|string[]` | Object names whose functions markup may call (as xon.registry.allow). Prefer xon.use(fn). Script tag: data-allow. Everything inside an allowed object becomes callable from markup. |
| `trust` | `string|string[]` | Folders whose loaded HTML is inserted as it is and whose scripts run (as xon.include.trust). Script tag: data-trust. Only folders visitors can not write to. |
| `allowOrigins` | `string|string[]` | Other sites (origins) includes and data-require may load from. Empty = this site only. Under Trusted Types a script is still loaded only from this site or the xon script's site (XON256). |
| `offline` | `object` | The settings of the part "offline" (docs/offline.md): the worker address and its options - never read from markup. |
| `engine` | `string` | Boot build only: "idle" (default) loads the engine when the page is idle, "use" only when something needs it. Script tag: data-engine. Read from window.xonConfig. |
| `assetVersion` | `string|number` | Dashboard build only: one cache key added to the assets XON loads (?v=). |
| `assetVersions` | `object` | Dashboard build only: a cache key per asset file. |
<!-- /llms-build -->

## Security model essentials

- **The registry.** `xon.use(fn, …)` / `xon.use('name', fn)` / `xon.use({ name: fn })` is THE list of what markup may
  call. Nothing else resolves: not your other functions, not `window`. `$window`, `$document` and `$xon` do not exist.
  `eval`, `Function`, timers, `fetch`, `alert` and similar can never be offered (`XON113`).
- **Auto handlers are opt-in.** `xon.use.auto(fn)` is a promise that `fn` only reads or shows things.
- **Writes:** a real gesture on the element *and* `xon.http.allowWrites(prefix)`. A write from `@load`, a timer,
  `.window`, a `<div>` or a script's `click()` is refused (`XON220`); an address not allowed is refused (`XON221`,
  forms fall back to a normal page load: `XON235`).
- **Fragments:** the server sends `X-Xon-Fragment: 1` on HTML meant for the page. Never because of the body.
- **No eval, no inline code:** works under `script-src 'self'` and Trusted Types
  (`require-trusted-types-for 'script'; trusted-types xon`). XON's one policy `xon` accepts only HTML its own
  sanitizer / sink hands over (`XON255` otherwise) and script addresses of your site or of the XON script's site
  (`XON256`). In your own code never assign `innerHTML`; use `xon.dom.setHTML(target, html)` (sanitized) or
  `xon.dom.setContent(target, text)`.
- **Trusted folders** (`xon.include.trust('layers/')`, `data-trust`) insert HTML as it is and run its scripts: only
  for folders visitors can not write to. Details: [docs/security.md](docs/security.md).

## Common mistakes and their fixes

| You (or another framework) wrote | Problem | Write instead |
| --- | --- | --- |
| `onclick="save()"`, `data-on-click="save()"` | code in markup (lint `XON863`, `XON236`) | `data-on-click="save"` + `xon.use(save)` |
| forgot `xon.use(save)` | `XON181: unknown handler "save"` | add `xon.use(save)` in your script |
| `xon.use(() => …)` | `XON239`: the function needs a name | `function save() { }` then `xon.use(save)`, or `xon.use('save', fn)` |
| `data-on-load="track"` with `xon.use(track)` | `XON219`: runs without a person | `xon.use.auto(track)` (only if it only reads) |
| `data-model="name"` | `XON195`: needs `store.value` | `data-model="user.name"` with `xon.data('user', { name: '' })` |
| `xon.data('my-cart', …)` | `XON111`: not a store name | `xon.data('myCart', …)` |
| `data-text="cart.count + 1"` | `XON134`: attributes do not calculate | `xon.calc('cart.next', c => c.count + 1)`, then `data-text="cart.next"` |
| `{{ title }}`, `${title}`, `x-text`, `v-for`, `hx-get` | not XON | `{title}` (or `{$title}`) in a `data-each` row; `data-text`; `data-each`; `data-load` |
| `data-toggle="#menu"` | an id is written without `#` | `data-toggle="menu"` |
| `<div data-toggle="menu">` | not reachable by keyboard (lint `a11y/click-non-interactive`) | `<button type="button" data-toggle="menu">` |
| `<form method="post" data-show-result-in="out">` without permission | `XON235`: sent the normal way | `xon.http.allowWrites('/the/action')` in your script |
| `data-xon="@load#post:/hit"` | `XON220`: a write needs a person | a `<button>` click or a form submit |
| server answer without the header | `XON218`: inserted as text | send `X-Xon-Fragment: 1` with `Content-Type: text/html` |
| `data-load="https://other.site/x"` | `XON236`: only this site | a path on your site: `data-load="/x"` |
| `data-every="fast"` | `XON193`: needs a time ≥ 250ms | `data-every="30s"` |
| `~>` missing after `#card` | `XON170`: no target | `#card~>#box` |
| JSON answer into an element | `XON173` | `~>$handler` - JSON goes to a function |
| `\|append~>#log` | swap before target | `~>#log\|append` |
| `el.innerHTML = html` in your script | refused under Trusted Types, unsafe without | `xon.dom.setHTML(el, html)` |

Every message number with its sentence: [docs/errors.md](docs/errors.md). The production build prints only the
number and the values (`XON181: save`); look the number up there. In the page, `xon.onError(fn)` receives
`{ phase, message, token, element, url, status }`.

## A site from plain files (part wireframes)

Use `dist/xon.site.min.js` (core + part) when the person wants pages as files. Rules, in full in docs/wireframes.md:
- The folder holds `index.html` (the shared head, `<script src="/xon.site.min.js" defer></script>`, `<body>` with only a `<noscript>`), one copy of it per page (`about.html` for `/about`, `guides/brewing.html` for `/guides/brewing`), `wireframes.json` and `layers/`.
- A layer is a file in `layers/` with a real name (`nav.html`, `about.html`, `counter.js`): letters, digits, `-`, `_`, `.`; no space; never invent generated names. A layer may be in a folder of `layers/` and is listed with it (`guides/brewing.html`).
- `wireframes.json` is `{ "layout": ["nav.html", "@page", "footer.html"], "pages": { "/": ["home.html"], "/about": ["about.html"] } }`. Every list is in `[ ]`, even with one name. `layout` needs exactly one `@page`. Keys: `layout`, `pages`, `preload`; in a page `title`, `description`, `layers`, `layout`. Another key is ignored (XON942).
- Links and assets start with `/` and are written `/about.html` (not `/about`) unless the host also answers `/about`; on a bare host `/about` is a 404. The page title is the first `<h1>` of the page's layers.
- A `<script>` written in a layer runs (after the layer is in the page, at each showing); a strict policy blocks it with one message, XON951. No `onclick` in a layer (taken out, XON947). Better, put code in a `.js` file that calls `xon.use(fn)`, name it in the layer with `<script src="/layers/name.js" defer></script>` (own site only, loaded once; another site is XON949), and write `data-on-click="fn"` in the layer. A style sheet may be named the same way with `<link rel="stylesheet" href="/layers/name.css">`; shared ones go in the head of `index.html`.
- A listed `.js` runs once, and its data stays while the visitor moves between pages. A layer is shown as written before the script runs (and with JavaScript off): write the starting value in a `data-text` element and put `hidden` on a `data-if` that starts false.
- Add a `favicon.ico` beside `index.html`, else the console shows one harmless 404 for it. Lint: `index.html` always reports `a11y/page-h1` and `a11y/page-main` (expected for the wireframes shell); lint layers with `--fragment`.
- `php tools/wireframes.php folder` (optional) writes complete pages into `publish/`; it needs no other setup. Pages made from data are not supported yet.

## Copy-ready patterns

Each pattern below is a test: the `html` block is the page body, the `js` block is `app.js`, the `xon-server`
blocks are what the server answers, and the `text` block is what a browser checks before every release.

### Counter

```html xon-example=agents-counter
<p>Clicked <strong id="count" data-text="counter.clicks"></strong> times.</p>
<button type="button" id="add" data-on-click="addOne">Add one</button>
<button type="button" id="reset" data-on-click="reset" data-confirm="Start again?">Reset</button>
```

```js xon-example=agents-counter
var counter = xon.data('counter', { clicks: 0 });
function addOne() { counter.clicks++; }
function reset() { counter.clicks = 0; }
xon.use(addOne, reset);
```

```text xon-expect=agents-counter
text #count = 0
click #add
click #add
text #count = 2
```

### Form that shows the server's answer

A real form: without JavaScript it still works. The script allows the address it writes to.

```html xon-example=agents-form
<form action="/agents/subscribe" method="post" data-show-result-in="answer">
  <label for="email">Email</label>
  <input id="email" name="email" type="email" required>
  <button id="join">Join</button>
</form>
<p id="answer"></p>
```

```js xon-example=agents-form
xon.http.allowWrites('/agents/subscribe');
```

```html xon-server=agents-form /agents/subscribe
<strong id="thanks">Thank you. Check your inbox.</strong>
```

```text xon-expect=agents-form
fill #email ada@example.com
click #join
text #thanks = Thank you. Check your inbox.
attr #answer role = status
```

### List with a key

`data-each` repeats its one child per item; `{title}` is the item's field, written as text. `data-each-key` keeps
each row with its item when the list changes.

```html xon-example=agents-list
<label for="new-title">New task</label>
<input id="new-title" data-model="todo.draft">
<button type="button" id="add-task" data-on-click="addTask">Add</button>
<ul id="tasks" data-each="todo.items" data-each-key="id">
  <li><span>{title}</span> <button type="button" data-on-click="removeTask" data-id="{id}">Remove</button></li>
</ul>
<p id="empty" data-if="todo.items.length == 0">Nothing to do.</p>
```

```js xon-example=agents-list
var todo = xon.data('todo', { draft: '', next: 3, items: [{ id: 1, title: 'Buy <tea>' }, { id: 2, title: 'Call Ada' }] });

function addTask() {
  if (!todo.draft.trim()) return;
  todo.items.push({ id: todo.next++, title: todo.draft });
  todo.draft = '';
}
function removeTask(event, button) {
  var id = Number(button.dataset.id);
  todo.items = todo.items.filter(function (item) { return item.id !== id; });
}
xon.use(addTask, removeTask);
```

```text xon-expect=agents-list
count #tasks li = 2
text #tasks li:first-child span = Buy <tea>
hidden #empty
fill #new-title Water the plants
click #add-task
count #tasks li = 3
text #tasks li:last-child span = Water the plants
click #tasks li:first-child button
click #tasks li:first-child button
click #tasks li:first-child button
count #tasks li = 0
visible #empty
```

### Fetch HTML into a target

`data-load` reads when the page opens (add `data-every="30s"` to repeat, `data-when-visible` to wait). A button
reads on click with a symbol token: `#get:` an address, `~>` the target, `|` how.

```html xon-example=agents-fetch
<section id="news" data-load="/agents/news">Loading the news…</section>

<button type="button" id="more" data-xon="@click#get:/agents/more~>#log|append">Load more</button>
<div id="log"><p>First message</p></div>
```

```html xon-server=agents-fetch /agents/news
<h2 id="headline">The shop is open on Sundays.</h2>
```

```html xon-server=agents-fetch /agents/more
<p>Older message</p>
```

```text xon-expect=agents-fetch
text #headline = The shop is open on Sundays.
click #more
count #log p = 2
text #log p:last-child = Older message
```

JSON instead of HTML goes to a function: `data-xon="@click#get:/api/stock~>$showStock"` (the function gets the
data, the element and `{ ok, status, url }`).

### Navigation without a page reload

A normal link; `data-load-into` names the element the page goes into. Without JavaScript it is a normal link.

```html xon-example=agents-nav
<nav aria-label="Main">
  <a id="to-about" href="/agents/about" data-load-into="main">About</a>
</nav>
<main id="main"><h1>Home</h1></main>
```

```html xon-server=agents-nav /agents/about
<h1 id="about">About us</h1>
```

```text xon-expect=agents-nav
click #to-about
text #about = About us
```

For a whole site: `<nav data-xon-boost="#main">` makes every link inside it load into `#main`, with the address
bar, the title, focus and Back handled (docs/words.md, "Navigation").

### Component

A component is an HTML file named after its tag (with a hyphen): `components/user-card.html`. `{name}` blanks are
filled from the tag's attributes (as text); `<slot>` gets the tag's content.

```html xon-server=agents-component /components/user-card.html
<article class="card">
  <h2>{name}</h2>
  <p class="job">{job}</p>
  <slot></slot>
</article>
```

```html xon-example=agents-component
<user-card name="Ada" job="Engineer">Writes the first program.</user-card>
```

```text xon-expect=agents-component
text user-card h2 = Ada
text user-card .job = Engineer
text user-card .card = Ada Engineer Writes the first program.
```

Twelve accessible components ship with XON (`<xon-tabs>`, `<xon-dialog>`, `<xon-menu>`, `<xon-combobox>`,
`<xon-multiselect>`, `<xon-countdown>` …): [docs/ui.md](docs/ui.md). A list people reorder by dragging or with the
keyboard is `data-sortable` (part sortable, [docs/sortable.md](docs/sortable.md)).

### Pages that also use other libraries

Bootstrap and older scripts use some of the same `data-*` names. A `data-toggle` / `data-show` / `data-hide` /
`data-open` value that is not an id (`"#x"`, `".menu"`) or is a Bootstrap word (`tab`, `pill`, `dropdown` …) with no
such element is left alone (debug note `XON257`); so is a `data-load` that names a function. Mark another library's
area with `data-xon-words="off"` (`"on"` switches back inside), or set `xon.config({ words: 'scoped' })` (plain words
only inside `data-xon-words="on"`) or `{ words: false }`. Symbol tokens and component tags always work.
See [docs/guide.md](docs/guide.md#6-using-xon-with-other-libraries).

### Boot build

For the smallest start (a 5.6 KB download), the page loads the boot file instead of the core; the engine follows when the page is
idle (or, with `data-engine="use"`, when something needs it). Markup and scripts stay the same:

```html
<script src="/xon/xon.boot.min.js" defer></script>
<script src="/app.js" defer></script>
```

What needs XON to be running goes into `xon.ready()`: it works with both builds (in the core it runs at once).

```html xon-example=agents-ready
<p>XON is <strong id="state" data-text="app.state"></strong>.</p>
```

```js xon-example=agents-ready
xon.data('app', { state: 'loading' });
xon.ready(function (xon) {
  xon.data('app').state = 'running ' + xon.version.split('.')[0];
});
```

```text xon-expect=agents-ready
text #state = running 2
```

## Check what you wrote

```text
node tools/lint.js page.html components/*.html     # a person reads it
node tools/lint.js --json page.html                 # a program reads it
cat page.html | node tools/lint.js --json --stdin   # markup from a pipe (--name page.md: Markdown with ```html blocks)
```

`--json` prints one list. Each finding:

```json
{ "file": "page.html", "line": 3, "col": 9, "code": "XON854", "severity": "error",
  "message": "data-on-click=\"hit()\" - the value must be only the name of your function",
  "fix": { "description": "write data-on-click=\"hit\" and offer the function with xon.use(hit)", "replacement": "data-on-click=\"hit\"" },
  "rule": "xon/handler-name" }
```

- `code`: `XON…` for a XON rule (look it up in [docs/errors.md](docs/errors.md)), else the rule (`a11y/img-alt`).
- `fix.replacement` (only when the fix is one exact text): what replaces the attribute (or the attribute name) at
  `line`:`col`.
- Exit code: `0` no errors (warnings are allowed), `1` at least one error, `2` the command was wrong.
- `--errors` only errors; `--fragment` a piece of a page (no "page has no `<h1>`" checks).

Machine-readable facts, for tools: `dist/xon.vocabulary.json` (every attribute, symbol, setting and API) and the
JSON Schema `dist/xon.schema.json` (`#/$defs/attributes` checks the XON attributes of one element,
`#/$defs/config` the settings). In the browser, `xon.validate(markup)` runs the same checks as `tools/lint.js`.

## The script API (generated)

<!-- llms-build: api -->
The script API (from the vocabulary; types in `xon.d.ts`).

- `xon.use(fn, … | name, fn | { name: fn })` - Offers functions to the page: only offered functions can be called from markup. The name of the function is the name markup uses.
- `xon.use.auto(fn, …)` - Offers functions that may also run without a click (on load, on a timer). Only for functions that just read.
- `xon.data(name[, initial, { save: 'local', sync: true }])` - Creates named data the page shows (change it and the page follows) or reads it back. save keeps it in this browser; sync keeps the tabs of the site in step (part "live").
- `xon.calc(name, fn(store))` - A value worked out from data, readable like data.
- `xon.watch(path | fn, callback(value, previous)[, { immediate }])` - Calls the callback after the watched value changed. Returns { stop }.
- `xon.flush()` - Finishes pending wiring and data updates now instead of in the next microtask.
- `xon.http.allowWrites(pathPrefix, …)` - Lists the addresses markup may write to (post, put, patch, delete). Nothing is allowed by default.
- `xon.http.request({ url, method, body, headers, target, source })` - A request from your own script. Resolves to { ok, status, text, url, response, aborted }.
- `xon.onError(fn({ phase, message, element, url, status, token }))` - Receives every problem XON reports (phases: parse, bind, run, request, security). Returns a function that stops listening. The same detail bubbles as the xon:error event.
- `xon.validate(markup text | element)` - Checks markup with the lint part (loaded on first use). Resolves to a list of { rule, level, message, fix, where }.
- `xon.ready(fn (optional))` - Runs fn(xon) once XON runs and resolves to xon: in the boot build after the engine has arrived and run what was queued, in the core at once. The same page works with either build.
- `xon.render([element | selector])` - Wires markup you inserted yourself, now. (Inserted markup is also wired automatically.)
- `xon.destroy(element | selector)` - Removes everything XON attached to the element and its descendants.
- `xon.part(name)` - Loads an optional part on first use and resolves to it.
- `xon.config({ debug, path, api, parts, allow, trust, allowOrigins })` - Settings: path = URL prefix of the app, parts = folder of the optional parts, trust = include folders whose scripts may run, allowOrigins = other sites includes may load from.
- `xon.dom.setContent(element, text[, swap])` - Puts text into the page (never parsed as HTML).
- `xon.dom.setHTML(element, html, { level: 'strict' | 'template' | 'trusted', swap, render })` - Puts HTML into the page through the sanitizer.
- `xon.router.go(url[, { target }])` - Navigates through the router.
- `xon.ui.toggle / show / hide / open / close / tab(id[, element])` - The built-in functions behind data-toggle, data-show, data-hide, data-open, data-close and data-tab; callable from symbols as $xon.ui.toggle('id').
- `xon.native()` - Which browser features XON hands the work to: dialog, popover, viewTransitions, navigation, intersectionObserver, trustedTypes, …
- `xon.native.transition(fn)` - Runs fn inside a View Transition when the browser has one and motion is welcome, else at once.
- `xon.parts.animate.enter(element or selector, [kind])` - Shows the element and plays its entrance. Promise that resolves when it is over (at once with reduced motion). From markup: $xon.animate.enter('#id', 'slide'). *(part animate)*
- `xon.parts.animate.leave(element or selector, [kind])` - Plays the exit, then hides the element. Resolves when it is hidden. From markup: $xon.animate.leave('#id', 'fade'). *(part animate)*
- `xon.parts.animate.flip(list, function that changes it)` - Makes the change (then xon.flush()) and lets the rows glide. Promise of true when it animated, false when it did not (reduced motion). *(part animate)*
- `xon.component(tag, { data(), ready(), removed(), changed(name, value, old), ...functions })` - Describes the behaviour of a file component (written in components/\<tag>.js). Inside: this.\<data key>, this.el, this.uid, this.attr(name), this.send(event, value) -> data-on-\<event> on the tag. *(part components)*
- `xon.parts.components.load(tag)` - Fetches and parses the file of a tag now. A Promise of the parsed file, or null when it can not be used. *(part components)*
- `xon.parts.components.bind(element)` - Makes a component of a tag you put in the page yourself, or wires again one that was taken out and put back (its content and data were kept). *(part components)*
- `xon.parts.components.has(element)` - true when the element is a working component instance. *(part components)*
- `xon.parts.components.base(a folder on this site (a property))` - The folder of the component files; default xon.path + '/components/'. Set it before the first component is met. *(part components)*
- `xon.parts.components.scopeCSS(css, tag)` - The CSS with every selector scoped to the tag (what a component's \<style> becomes). *(part components)*
- `xon.parts.devpanel.open([tab] - one of 'errors', 'bindings', 'data', 'requests', 'a11y', 'speed')` - Opens the debug panel (on the given tab) and moves the focus to the selected tab. *(part devpanel)*
- `xon.parts.devpanel.close(none)` - Closes the panel, stops the live Data tree and puts the focus back where it was. *(part devpanel)*
- `xon.parts.devpanel.toggle(none)` - Opens the panel when it is closed, closes it when it is open. *(part devpanel)*
- `xon.parts.devpanel.log(an array, not a function)` - Everything the panel recorded, oldest first (the last 300): { kind: 'error' \| 'request' \| 'a11y', time, ... }. Try console.table(xon.parts.devpanel.log). *(part devpanel)*
- `xon.parts.devpanel.watch(name - the name of a store made with xon.data(name, ...))` - Lists that store in the Data tab even when no attribute of the page uses it. *(part devpanel)*
- `xon.parts.devpanel.highlight(element)` - Scrolls to an element of the page and outlines it for four seconds. Returns false when the element is no longer in the page. *(part devpanel)*
- `xon.parts.live.connect(address, { data: 'storeName', max: number, ws: boolean, credentials: boolean, message: function (parsedMessage), state: function (state) })` - Opens (or joins) the stream of that address and keeps the store current. Returns { url, state, close() }, or null when the address was refused. *(part live)*
- `xon.parts.live.close(element | address)` - close(element): that element stops using its stream. close(address): closes the stream for every user on the page. *(part live)*
- `xon.parts.live.state(address)` - Returns 'connecting', 'open' or 'closed'. *(part live)*
- `xon.parts.live.reconnect(address (optional))` - A fresh round of attempts now for that stream (or every stream), also after the part stopped trying. Returns true when there was such a stream. *(part live)*
- `xon.parts.live.bind(element)` - Binds one element that carries data-live (or data-live-ws). Idempotent; the page calls it for you. *(part live)*
- `xon.parts.live.sync(storeName)` - Keeps the store the same in every tab of this site that also asked for it. Called by xon.data(name, value, { sync: true }). *(part live)*
- `xon.parts.live.unsync(storeName)` - Stops the cross-tab sync of that store in this tab. *(part live)*
- `xon.parts.live.options({ backoff: 1000, cap: 30000, stable: 5000, giveUp: 12, pause: 30000, maxMessage: 1048576 })` - Settings: first wait and longest wait of the part's own reconnect (ms), how long a stream must stay open to count as working again (ms), how many attempts in a row without a working stream before the part stops (0 = never), how long a tab may be hidden before its streams close (ms), the longest message accepted (characters). *(part live)*
- `xon.parts.morph.morph(element, fragment | markup)` - Makes the content of element equal to the new content, keeping every node that can stay. A string is sanitized first. *(part morph)*
- `xon.parts.offline.ready(a promise, not a function)` - Resolves with the ServiceWorkerRegistration once the worker controls the page, or null when there is no worker. *(part offline)*
- `xon.parts.offline.queue(none)` - Promise of the waiting submissions, oldest first: [{ key, url, method, at, fields }]. *(part offline)*
- `xon.parts.offline.flush(none)` - Sends what is waiting now, in order. Promise of true when the queue is empty afterwards. *(part offline)*
- `xon.parts.offline.clear([what] - nothing (the queue), 'cache' (saved pages and files) or 'all')` - Forgets the waiting submissions and/or empties the saved copies. Call clear('all') (or dispatch xon:signout on the document) on sign-out. *(part offline)*
- `xon.parts.offline.update(none)` - Looks for a new worker file now and lets it take over. Promise of true when a worker runs. *(part offline)*
- `xon.parts.offline.canInstall(none)` - true when the browser offered to install the site as an app. *(part offline)*
- `xon.parts.offline.installPrompt(none (call it from a click))` - Shows the browser's install question. Promise of 'accepted', 'dismissed' or 'unavailable'. *(part offline)*
- `xon.parts.offline.maxFileBytes(a number, not a function (default 1000000))` - A form with a larger file is not stored for later. *(part offline)*
- `xon.parts.optimistic.pending(none)` - How many optimistic updates are waiting for their answer. *(part optimistic)*
- `xon.router.push(path[, detail])` - Adds a history entry for a path on this site (the content is already in place). *(part router)*
- `xon.router.on('navigate' | 'change', fn)` - A hook before a navigation (return false to take it over) or after the URL changed. Returns the function that removes it. *(part router)*
- `xon.parts.table.get(name)` - What the table shows now: { rows, page, pages, sort, dir, total, filter }, or null when there is no such table. *(part table)*
- `xon.parts.table.refresh(name)` - Shows the table again (with data-table-src: asks the server again). Returns a Promise. *(part table)*
- `xon.parts.table.sort(name, field[, 'asc' | 'desc'])` - Sorts by a field; without a direction it switches ascending / descending. Callable from markup as $xon.table.sort('orders', 'total'). *(part table)*
- `xon.parts.table.page(name, number | 'next' | 'prev')` - Shows a page. Callable from markup as $xon.table.page('orders', 2). *(part table)*
- `xon.parts.table.filter(name, text)` - Shows only the rows that hold every word of the text. Callable from markup as $xon.table.filter('orders', $this.value). *(part table)*
- `xon.parts.table.words({ previous, next, page, status, ... })` - Replaces the texts the part shows and speaks (for other languages). Returns the current texts. *(part table)*
- `xon.parts.table.bind(tableElement)` - Called by the core for every element with data-table; safe to call again. Given a data-table-filter / -pager / -status element made after its table, it links it to the table. *(part table)*
- `xon.parts.validate.check(form, step, field or selector)` - Checks now and shows what is wrong. true when everything is valid. Markup: $xon.form.check($this). *(part validate)*
- `xon.parts.validate.next(the form or anything inside it)` - The next step, when the current one is valid. Markup: $xon.form.next($this). *(part validate)*
- `xon.parts.validate.back(the form or anything inside it)` - The step before (nothing is checked). Markup: $xon.form.back($this). *(part validate)*
- `xon.parts.validate.go(form, n)` - Step number n (1 = first); going forward checks every step on the way. Markup: $xon.form.go($this, n). *(part validate)*
- `xon.parts.virtual.mount(host, markup, rows | getter, { key, height })` - Renders a long list windowed into host. Returns { update(rows), scrollTo(index), range(), destroy() }. *(part virtual)*
<!-- /llms-build -->
