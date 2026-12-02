# Plain words and their symbols

Every plain-word attribute is a **spelling**. When XON finds one, it translates it into a symbol token and hands that token to the same engine that reads `data-xon`. So there is one behaviour to learn: what a plain word does, its symbol spelling does too.

This page is the complete table. Use it to move from level 1 to level 3, or to read markup that someone else wrote. Every symbol on its own is explained in [symbols.md](symbols.md).

There is one difference between the two spellings, and it matters: **the accessibility attributes are added by the plain words only.** If you write the symbol form, you add them yourself. The column "What XON adds" lists them.

## The table

In the symbol column, `id`, `name`, `/url` and so on stand for the value you wrote in the plain-word attribute.

### Data

| Plain word | Symbol spelling | What XON adds | Where it goes |
| --- | --- | --- | --- |
| `data-text="a.b"` | `:text(a.b)` | nothing | any element; its content is replaced by the text |
| `data-model="a.b"` | `:model(a.b)` | nothing; give the field a `<label>` | `<input>`, `<select>`, `<textarea>` |
| `data-if="a.b > 1"` | `:show(a.b > 1)` | shows the element when the condition is true and hides it with `style="display: none"` when it is false (a `hidden` attribute it had is removed when it is shown) | any element |
| `data-each="list"` | `:each(list)` | nothing | the parent of the rows: `<ul>`, `<ol>`, `<tbody>`, `<div>`, … |
| `data-each="list"` + `data-each-key="id"` | `:each(list, id)` | nothing | the same element |
| `data-attr-href="a.url"` | `:attr(href, a.url)` | checks addresses in `href`, `src` and similar attributes | any element; any attribute name except `on…`, `style`, `srcdoc`, `data-xon` |
| `data-class-active="a.b"` | `:class(active, a.b)` | nothing | any element |

### Your own functions

| Plain word | Symbol spelling | What XON adds | Where it goes |
| --- | --- | --- | --- |
| `data-on-click="name"` | `@click$name($event, $this)` | nothing | a `<button>` or a link for clicks; any element for other events |
| `data-on-input="name"` + `data-wait="300"` | `@input.debounce(300)$name($event, $this)` | nothing | form fields |
| `data-on-click="name"` + `data-once` | `@click.once$name($event, $this)` | nothing | as above |
| `data-on-keydown="name"` + `data-key="Enter"` | `@keydown.enter$name($event, $this)` | nothing | only with `data-on-keydown` and `data-on-keyup` |
| `data-on-click="name"` + `data-confirm="Sure?"` | `@click.confirm$name($event, $this)` (the question stays in `data-confirm`) | nothing | as above |

`data-on-<event>` works for every event name, including your own (`data-on-cart-changed` listens for the event `cart-changed`). With several helpers on one element, the modifiers are added in this order: `.debounce`, `.once`, the key, `.confirm`.

Key names for `data-key`: write the key as the browser names it (`Enter`, `Tab`, `Delete`, `Backspace`, a letter). `Escape`, `ArrowUp`, `ArrowDown`, `ArrowLeft`, `ArrowRight` and a space become `.esc`, `.up`, `.down`, `.left`, `.right` and `.space`.

### Showing and hiding

| Plain word | Symbol spelling | What XON adds | Where it goes |
| --- | --- | --- | --- |
| `data-toggle="id"` | `@click$xon.ui.toggle('id', $this)` | `aria-controls="id"` and `aria-expanded` on the button, kept up to date | a `<button>` |
| `data-show="id"` | `@click$xon.ui.show('id', $this)` | the same | a `<button>` |
| `data-hide="id"` | `@click$xon.ui.hide('id', $this)` | the same | a `<button>` |
| `data-open="id"` | `@click$xon.ui.open('id', $this)` | `aria-controls="id"` and `aria-haspopup="dialog"` on the button | a `<button>`; the target is a `<dialog>`, an element with `popover`, or any element |
| `data-close` | `@click$xon.ui.close($this)` | nothing; the browser returns focus to the opener | a `<button>` inside a `<dialog>` or popover |
| `data-close="id"` | `@click$xon.ui.close('id')` | nothing | a `<button>` anywhere |
| `data-tabs` | (no token) | `role="tablist"` around the tabs, `role="tab"`, `aria-selected`, `aria-controls` and the right `tabindex` on each tab, `role="tabpanel"`, `aria-labelledby` and `tabindex="0"` on each panel | the element around the tabs and their panels |
| `data-tab="id"` | `@click$xon.ui.tab('id', $this) @keydown$xon.ui.tabKey($event, $this)` | arrow keys, Home and End; roles `tablist` / `tab` / `tabpanel` (the symbol spelling gets them on its first use: its parent becomes the group) | a `<button>` inside the `data-tabs` element |

### Loading and forms

| Plain word | Symbol spelling | What XON adds | Where it goes |
| --- | --- | --- | --- |
| `data-load="/url"` | `@load#get:/url~>(this)` | `aria-live="polite"` on the element (unless you set `aria-live` yourself); `aria-busy="true"` while loading | any element that can hold content |
| `data-load="/url"` + `data-when-visible` | `@visible.once#get:/url~>(this)` | the same | the same |
| `data-load="/url"` + `data-every="30s"` | `@load#get:/url~>(this) @every(30s)#get:/url~>(this)` | the same | the same |
| `<form action="/url" method="post" data-show-result-in="id">` | `@submit#post:/url~>#id` on the form | `role="status"` on the element `id` (unless it has a `role` or `aria-live`) | a `<form>` only |

For a form, the method in the token is the form's own `method` (`get` when there is none), and the address is its own `action` (the address of the page when there is none).

### Navigation

These words load another page into a part of this one, without a full page load (part "router"). The address bar, the title, the focus and the scroll position change as on a normal page load, and screen readers hear the new title. Without JavaScript the links are normal links.

| Plain word | Symbol spelling | What XON adds | Where it goes |
| --- | --- | --- | --- |
| `<a href="/url" data-load-into="id">` | `@click#get:/url~>#id~/` on the link (`~/` changes the address bar to the link's `href`) | focus moves to the new content; the title; `aria-current="page"` on the link of the page shown | an `<a href>` to this site |
| `data-instant="id"` | `data-xon-boost="#id"` | the same, for every link to this site inside; the answer is asked for early when the pointer rests on a link | the `<body>`, or any element around links (empty value: the `<main>` element) |
| `data-xon-boost="#id"` | (this is the router's own attribute) | the same, for links and forms inside | any element around links and forms |

The server answers these requests with a marked piece of HTML: the header `X-Xon-Fragment: 1` (XON sends `X-Xon-Fragment: 1` and `X-Xon-Target: <selector>` with the request, so the server knows). The answer may be just the part, or a full page - then XON takes the target's content out of it. The page title comes from the header `X-Xon-Title: <url-encoded title>`, from a `<title>` at the very start of the fragment (it becomes the title, not content), or from the `<title>` of a full page. Any other answer, such as an unmarked page or an error page, is loaded the normal way - and that address is then a plain link for the rest of the visit (one request per click, no early request).

**Layouts.** A site with two page shells (a shop and an admin area) names them: `<html data-xon-layout="shop">` or `<meta name="xon-layout" content="shop">` in `<head>`. The server may answer with `X-Xon-Layout: shop` instead of `X-Xon-Fragment: 1`; an answer for another layout is loaded the normal way. Only the **header** counts: a marker inside an answer's body never makes it a fragment (an uploaded page could carry one).

**A static site** (no server code, no headers): put the same `<meta name="xon-layout" content="site">` into every page and trust your own pages for markup in your script - `xon.include.trust('/', { scripts: false })`. Then a full page of the same layout is swapped in (only the target part, scripts do not run), with its title.

**Early requests.** `data-instant` asks for a page when the pointer rests on a link (or it gets the focus), and the click uses that answer: one request. It never asks early for a link with `data-no-prefetch` (or inside an element with it), `rel="nofollow"`, `download`, `target`, an address outside `xon.path`, or an address that looks like an action (`logout`, `sign-out`, `delete`, `remove`, `unsubscribe`), and not with Save-Data on. A GET must never change anything on your server anyway.

### Settings on the script tag

These go on the `<script>` tag that loads XON. They are read once, when XON starts.

| Attribute | What it does | Same as |
| --- | --- | --- |
| `data-debug` | turns on debug mode and the panel ([debugging.md](debugging.md)) | `xon.config({ debug: true })` |
| `data-path="/app"` | the folder of your application on this site | `xon.config({ path: '/app' })` |
| `data-parts="/static/xon-parts/"` | where the parts are loaded from ([parts.md](parts.md)) | `xon.config({ parts: '…' })` |
| `data-allow="app"` | the page may call every function of the object `app`; prefer `xon.use()` | `xon.allow('app')` |
| `data-trust="layers/"` | loaded HTML from this folder keeps its scripts ([security.md](security.md#6-trusted-locations)) | `xon.include.trust('layers/')` |
| `data-autoinit="false"` | XON does not start by itself; call `xon.init()` | `window.xonConfig = { autoInit: false }` before XON |

### Attributes of the optional parts

These plain words belong to parts. The first use downloads the part (see [parts.md](parts.md)). Their symbol spellings are listed on the page of each part.

| Plain word | Part | Page |
| --- | --- | --- |
| `data-virtual` | virtual | [parts.md](parts.md) |
| `data-live` | live | [live.md](live.md) |
| `data-offline` | offline | [offline.md](offline.md) |
| `data-table` | table | [table.md](table.md) |
| `data-enter`, `data-leave`, `data-move` | animate | [animate.md](animate.md) |
| `data-rule`, `data-step`, `data-error-in` | validate | [parts.md](parts.md) |
| `data-optimistic` | optimistic | [optimistic.md](optimistic.md) |

## What a value may look like

XON checks the value of a plain word before it builds the token. A value that does not fit is refused with error `XON236` and a hint. Nothing is bound.

Two exceptions, for pages that also use other libraries: a `data-toggle`, `data-show`, `data-hide` or `data-open` whose value can not be an id (`#panel`, `.menu`, `a b`) or is a Bootstrap word (`tab`, `pill`, `collapse`, `dropdown`, `modal` …) that no element has as its id, and a `data-load` next to `data-require` or naming a function you offered with `xon.use`, are not XON's: they are left alone with a debug note (`XON257`, `XON258`), not an error. `data-xon-words="off"` switches the plain words off for a part of the page; see [Using XON with other libraries](guide.md#6-using-xon-with-other-libraries).

| In | Allowed |
| --- | --- |
| an `id` (`data-toggle`, `data-open`, `data-tab`, `data-show-result-in`, …) | starts with a letter; then letters, digits, `_`, `-`, `.`, `:`. No `#`, no spaces. |
| a function name (`data-on-…`) | a name, or names joined by dots: `addToCart`, `shop.add`. No brackets. |
| an address (`data-load`, a form's `action`) | an address on your own site, made of letters, digits, `/`, `.`, `-` and `_`, with an optional `?query`. |
| a time (`data-every`) | a number with `ms`, `s` or `m`: `500ms`, `30s`, `2m` (`XON250` otherwise). |
| a key (`data-key`) | one key name: `Enter`, `Escape`, `a`, `F2` … (`XON251` otherwise). |
| a `{blank}` inside any of these | letters, digits, `_`, `.` and `-` only - and never in `data-on-*` (see [security.md](security.md#output)). |

## Proof: both spellings behave the same

Each example below has the plain word and the symbol next to each other. The steps run against both and expect the same result.

### Data

```html xon-example=words-data
<section>
  <h2>Plain words</h2>
  <label for="w-name">Name</label>
  <input id="w-name" data-model="guest.name">
  <p id="w-text" data-text="guest.name"></p>
  <p id="w-if" data-if="guest.count > 1">More than one guest.</p>
  <a id="w-link" data-attr-href="guest.page" data-class-vip="guest.vip">Page</a>
  <ul id="w-list" data-each="guest.friends" data-each-key="id"><li>{$name}</li></ul>
</section>

<section>
  <h2>Symbols</h2>
  <label for="s-name">Name</label>
  <input id="s-name" data-xon=":model(guest.name)">
  <p id="s-text" data-xon=":text(guest.name)"></p>
  <p id="s-if" data-xon=":show(guest.count > 1)">More than one guest.</p>
  <a id="s-link" data-xon=":attr(href, guest.page) :class(vip, guest.vip)">Page</a>
  <ul id="s-list" data-xon=":each(guest.friends, id)"><li>{$name}</li></ul>
</section>

<button type="button" id="more" data-on-click="more">One more guest</button>
```

```js xon-example=words-data
var guest = xon.data('guest', { name: 'Ada', count: 1, vip: false, page: '/ada', friends: [{ id: 1, name: 'Grace' }] });

function more() {
  guest.count++;
  guest.vip = true;
  guest.friends.push({ id: 2, name: 'Linus' });
}
xon.use(more);
```

```text xon-expect=words-data
text #w-text = Ada
text #s-text = Ada
value #s-name = Ada
hidden #w-if
hidden #s-if
attr #w-link href = /ada
attr #s-link href = /ada
count #w-list li = 1
count #s-list li = 1
fill #w-name Grace
value #s-name = Grace
text #w-text = Grace
text #s-text = Grace
click #more
visible #w-if
visible #s-if
class #w-link vip
class #s-link vip
count #w-list li = 2
count #s-list li = 2
```

### Your own functions

```html xon-example=words-functions
<button type="button" id="w-add" data-on-click="add">Add (plain word)</button>
<button type="button" id="s-add" data-xon="@click$add($event, $this)">Add (symbol)</button>
<p id="log" data-text="tally.log"></p>

<button type="button" id="w-once" data-on-click="once" data-once>Once (plain word)</button>
<button type="button" id="s-once" data-xon="@click.once$once($event, $this)">Once (symbol)</button>
<p id="onces" data-text="tally.once"></p>

<label for="w-key">Press Enter (plain word)</label>
<input id="w-key" data-on-keydown="enter" data-key="Enter">
<label for="s-key">Press Enter (symbol)</label>
<input id="s-key" data-xon="@keydown.enter$enter($event, $this)">
<p id="enters" data-text="tally.enter"></p>

<label for="w-wait">Type (plain word)</label>
<input id="w-wait" data-on-input="typed" data-wait="100">
<label for="s-wait">Type (symbol)</label>
<input id="s-wait" data-xon="@input.debounce(100)$typed($event, $this)">
<p id="typed" data-text="tally.typed"></p>
```

```js xon-example=words-functions
var tally = xon.data('tally', { log: '', once: 0, enter: 0, typed: '' });

function add(event, button) { tally.log += event.type + ' on ' + button.id + '. '; }
function once() { tally.once++; }
function enter() { tally.enter++; }
function typed(event, field) { tally.typed += field.id + '=' + field.value + ' '; }

xon.use(add, once, enter, typed);
```

```text xon-expect=words-functions
click #w-add
click #s-add
text #log = click on w-add. click on s-add.
click #w-once
click #w-once
click #s-once
click #s-once
text #onces = 2
fill #w-key x
press Enter
fill #s-key x
press Enter
text #enters = 2
fill #w-wait tea
wait 200
fill #s-wait tea
wait 200
text #typed = w-wait=tea s-wait=tea
```

### Showing and hiding

The symbol button carries `aria-controls` and `aria-expanded` by hand. XON keeps `aria-expanded` up to date on every button that has both.

```html xon-example=words-toggle
<button type="button" id="w-button" data-toggle="w-menu">Menu (plain word)</button>
<nav id="w-menu" hidden><a href="/one">One</a></nav>

<button type="button" id="s-button" aria-controls="s-menu" aria-expanded="false"
        data-xon="@click$xon.ui.toggle('s-menu', $this)">Menu (symbol)</button>
<nav id="s-menu" hidden><a href="/two">Two</a></nav>
```

```text xon-expect=words-toggle
attr #w-button aria-expanded = false
attr #w-button aria-controls = w-menu
click #w-button
click #s-button
visible #w-menu
visible #s-menu
attr #w-button aria-expanded = true
attr #s-button aria-expanded = true
click #w-button
click #s-button
hidden #w-menu
hidden #s-menu
attr #w-button aria-expanded = false
attr #s-button aria-expanded = false
```

### Popups

```html xon-example=words-dialog
<button type="button" id="w-open" data-open="w-dialog">Open (plain word)</button>
<dialog id="w-dialog" aria-label="Plain word dialog">
  <button type="button" id="w-close" data-close>Close</button>
</dialog>

<button type="button" id="s-open" aria-controls="s-dialog" aria-haspopup="dialog"
        data-xon="@click$xon.ui.open('s-dialog', $this)">Open (symbol)</button>
<dialog id="s-dialog" aria-label="Symbol dialog">
  <button type="button" id="s-close" data-xon="@click$xon.ui.close($this)">Close</button>
</dialog>
```

```text xon-expect=words-dialog
hidden #w-dialog
hidden #s-dialog
click #w-open
visible #w-dialog
click #w-close
hidden #w-dialog
focus #w-open
click #s-open
visible #s-dialog
click #s-close
hidden #s-dialog
focus #s-open
```

### Loading

```html xon-example=words-load
<div id="w-news" data-load="/words/news">Loading…</div>
<div id="s-news" aria-live="polite" data-xon="@load#get:/words/news~>(this)">Loading…</div>

<div id="w-later" data-load="/words/later" data-when-visible>Loading…</div>
<div id="s-later" aria-live="polite" data-xon="@visible.once#get:/words/later~>(this)">Loading…</div>
```

```html xon-server=words-load /words/news
<p class="headline">Fresh tea has arrived.</p>
```

```html xon-server=words-load /words/later
<p class="later">Loaded when visible.</p>
```

```text xon-expect=words-load
text #w-news .headline = Fresh tea has arrived.
text #s-news .headline = Fresh tea has arrived.
attr #w-news aria-live = polite
text #w-later .later = Loaded when visible.
text #s-later .later = Loaded when visible.
```

### Forms

```html xon-example=words-form
<form action="/words/join" method="post" data-show-result-in="w-answer">
  <label for="w-email">Email (plain word)</label>
  <input id="w-email" name="email" type="email" required>
  <button id="w-send">Join</button>
</form>
<p id="w-answer"></p>

<form action="/words/join" method="post" data-xon="@submit#post:/words/join~>#s-answer">
  <label for="s-email">Email (symbol)</label>
  <input id="s-email" name="email" type="email" required>
  <button id="s-send">Join</button>
</form>
<p id="s-answer" role="status"></p>
```

```js xon-example=words-form
xon.http.allowWrites('/words/join');
```

```html xon-server=words-form /words/join
<strong>Welcome.</strong>
```

```text xon-expect=words-form
fill #w-email a@example.com
click #w-send
text #w-answer = Welcome.
attr #w-answer role = status
fill #s-email b@example.com
click #s-send
text #s-answer = Welcome.
```

### Navigation

The plain word also moves the focus and sets the title; the symbol spelling with `~/` changes the address bar the same way, and without `~/` it only loads the page into the target.

```html xon-example=words-navigation
<a id="w-link" href="/words/about" data-load-into="w-main">About (plain word)</a>
<div id="w-main"><p>Home</p></div>

<a id="s-link" href="/words/about" data-xon="@click.prevent#get:/words/about~>#s-main">About (symbol)</a>
<div id="s-main"><p>Home</p></div>
```

```html xon-server=words-navigation /words/about
<p class="about">About us</p>
```

```text xon-expect=words-navigation
click #w-link
text #w-main = About us
click #s-link
text #s-main = About us
```

## When to use which

- Start with the plain words. They are easier to read, and they add the accessibility attributes for you.
- Use symbols when you need something the plain words do not have: your own arguments for a function (`$addItem('tea', 4)`), a target for the result (`~>#list|append`), a modifier such as `.prevent` or `.outside`, or changing data without a function (`$cart.count++`).
- You can put both on one element. They do not get in each other's way.

The symbols are explained one by one in [guide.md](guide.md#5-the-symbols-level-3).
