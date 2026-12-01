# Security

This page has two halves. The first explains the security model in plain words, for anyone who runs a site. The second lists the exact rules, for people who review code.

## The model in plain words

A web page mixes two kinds of things. Some of it is **yours**: your scripts, your templates. Some of it is **not**: a comment a visitor wrote, a product name from a supplier, an address someone typed. Attacks on web pages nearly always work the same way: something that is not yours gets treated as if it were.

XON is built so that HTML, wherever it came from, can do very little on its own. The power stays in your script.

### 1. Markup can only call what your script offered

HTML cannot run code. An attribute such as `data-on-click="addToCart"` is only a **name**. XON looks the name up in the list of functions that your script offered with `xon.use()`. If the name is not on the list, nothing runs.

So `xon.use(addToCart)` means: "the page may call this function". Everything you did not offer is out of reach: other functions in your scripts, `eval`, `fetch`, timers, the `window` object.

```html xon-example=security-use
<button type="button" id="ok" data-on-click="greet">Offered</button>
<button type="button" id="no" data-on-click="deleteEverything">Not offered</button>
<p id="out" data-text="page.message"></p>
```

```js xon-example=security-use
var page = xon.data('page', { message: 'Nothing yet.' });

function greet() { page.message = 'Hello.'; }
function deleteEverything() { page.message = 'Everything is gone!'; }

xon.use(greet);          // deleteEverything exists, but the page may not call it
```

```text xon-expect=security-use
click #no
text #out = Nothing yet.
click #ok
text #out = Hello.
errors 1
```

The one error is XON telling you what it refused: `XON181: unknown handler "deleteEverything" is not available to the page.`

### 2. Text is text

Every value XON writes into the page is written as text. If a visitor calls themselves `<script>alert(1)</script>`, the page shows exactly those characters. It never becomes a tag.

This is true for `data-text`, for the blanks in lists (`{$name}`), for what a function returns to a `~>` target, and for attributes. Addresses get an extra check: a value such as `javascript:…` in an `href` is replaced by `#`. The check looks at the **whole** address the attribute gets, not at each blank alone: `href="{a}{b}"` with `a = "java"` and `b = "script:…"` is refused too.

```html xon-example=security-text
<p id="name" data-text="visitor.name"></p>
<ul id="list" data-each="visitor.tags"><li>{$label}</li></ul>
<a id="link" data-attr-href="visitor.site">Visitor's site</a>
<button type="button" id="say" data-xon="@click$say()~>#said">Say</button>
<p id="said"></p>
```

```js xon-example=security-text
xon.data('visitor', {
  name: '<img src=x onerror=alert(1)>',
  tags: [{ label: '<b>bold?</b>' }],
  site: 'javascript:alert(1)'
});

function say() { return '<script>alert(1)</script>'; }
xon.use(say);
```

```text xon-expect=security-text
text #name = <img src=x onerror=alert(1)>
count #name img = 0
text #list li = <b>bold?</b>
count #list b = 0
attr #link href = #
click #say
text #said = <script>alert(1)</script>
count #said script = 0
```

When you really want HTML, you say so, and XON cleans it first: `:html(post.body)` in markup, or `return xon.html(markup)` from a function. Cleaning removes everything that could run (scripts, event attributes, forms, styles) and keeps formatting, links, lists, tables and images.

### 3. Markup can read on its own, but it cannot write on its own

This is the rule in one sentence: **markup can read on its own; it can only write when a person clicks or submits, and only to addresses the page allowed.**

- **Reading** means a GET request: `data-load`, `#get:`. It may happen by itself, when the page opens or on a timer. Your server must not change anything when it answers a GET.
- **Writing** means everything else: `post`, `put`, `patch`, `delete`. XON sends a write only if both of these are true:
  1. A person really did it: a real click on **that** button or link, or a real submit of **that** form. The click must start on the element (the pointer pressed on it, or the keyboard focus was in it): a click somewhere else on the page, a click the browser passes on from a `<label for="…">`, a click made by a script, a timer, a page load, or a message from the server does not count. A write token can therefore not listen on `.window`, `.document` or `.outside` - such a token is refused when the page is read (`XON226`).
  2. Your script listed the address: `xon.http.allowWrites('/orders')`. A prefix covers whole path steps: `'/orders'` allows `/orders`, `/orders?x=1` and `/orders/7`, but not `/orders-admin` or `/ordersdelete`. A prefix that ends with `/` is a folder.

Why both? Imagine that an attacker manages to get a piece of HTML into your page. Without rule 1, that HTML could send a "delete" request the moment the page opens. Without rule 2, it could wait for any click and send it wherever it likes. With both, it can do neither.

```html xon-example=security-write
<!-- xon-lint-ignore xon/write-token -->
<div id="sneaky" data-xon="@load#post:/security/delete-account~>#result">This element tries to send a change when the page opens.</div>
<p id="result">Nothing was sent.</p>
```

```js xon-example=security-write
xon.http.allowWrites('/security/');
```

```text xon-expect=security-write
wait 200
text #result = Nothing was sent.
errors 1
```

Even though the address is allowed, nothing is sent: nobody clicked. XON reports `XON220: POST request refused: a write needs a real click on a button / link or a form submit`.

A form that would write to an address you did not allow is not blocked. It is sent the normal way by the browser, with a page reload, exactly as if XON were not there.

### 4. Functions that run by themselves must be marked

A function behind a click runs because a person asked. A function behind `@load`, `@visible`, `@every` or `data-on-load` runs because some HTML said so. XON lets that happen only for functions you offered with `xon.use.auto()`. Use it for functions that only read or show things. See [guide.md](guide.md#functions-that-run-by-themselves).

"A person asked" means an **activation on the element itself**: a click, a key press, typing or a choice in a field, or a submit, whose target is the element (or something inside it). A mouse move, a hover, focus, a scroll, or a click elsewhere on the page (`.window`, `.document`, `.outside`) is not: a function behind those must be offered with `xon.use.auto()` too. A custom event your own script dispatches (`el.dispatchEvent(new CustomEvent('chosen'))`) counts, because only your script can make one; one that XON re-fires counts only when a person's activation started it.

### 5. The server marks what is HTML

When XON loads something from your server, it treats the answer as HTML only if the server said so: content type `text/html` **and** the header `X-Xon-Fragment: 1` (or `X-Xon-Layout: <name>` equal to the page's own layout). Any other answer is put into the page as plain text. This one rule holds for requests, for navigation (`data-instant`, `data-load-into`), for `#components`, and for 4xx answers (a marked `422` with your validation messages is shown in the target, which keeps its error state).

Only a **header** counts. A marker inside the answer's body (`<html data-xon-layout>`, `<meta name="xon-layout">`) never does on its own: any uploaded `.html` page could carry one. A component file (`#card`) needs the header too, or a folder your script trusted for markup: `xon.include.trust('components/', { scripts: false })` - then the files of that folder are live markup without the header, and their scripts still do not run. That is also the way for a static site with `data-instant`: `xon.include.trust('/', { scripts: false })` plus the same `<meta name="xon-layout" content="site">` on every page.

A live stream's `event: fragment` is sanitized and bound only where a person then acts: what would run or ask the server by itself is taken out, unless the element says `data-live-bind` ([live.md](live.md)).

The mark is called the **fragment marker**. It is a promise from your server: "I made this piece of HTML for a page, and I escaped the visitor's data in it." It stops a whole class of mistakes: an address that returns a file a visitor uploaded, an error page, a JSON answer, or a page of a different site can never end up as live HTML in your page.

Marked HTML still cannot run scripts. XON removes `<script>` tags and event attributes such as `onclick` from it. The XON attributes in it work, under all the rules on this page.

### 6. Trusted locations

Sometimes you do want a loaded piece of HTML to bring its own `<script>`: an admin screen made of several files, for example. You can name a folder on your own site as **trusted**: `xon.include.trust('layers/')` in your script, or `data-trust="layers/"` on the XON script tag. Content loaded from that folder is inserted as it is, and its scripts run. `xon.include.trust('components/', { scripts: false })` trusts a folder's **markup** only: it is accepted without the fragment header, its scripts do not run.

Only your script (or your own script tag) can trust a location. No attribute in the page can. XON finds its own script tag with the browser's real `document.currentScript` and accepts it only when it is a `<script>` element: markup placed before the tag (`<img name="currentScript" data-parts="/uploads/" data-debug>`, "DOM clobbering") can not stand in for it, so it can not choose the parts folder, the engine of the boot build, `data-path`, `data-trust` or debug mode. In the same way an element named `xon` (`<form id="xon">`) is not taken for XON already being there. Trust a folder only if nothing a visitor writes can ever be served from it. Prefixes cover whole path steps, like `allowWrites`.

The settings come from your script too. `window.xonConfig` is read only when it is a plain object your script made (an element with `id="xonConfig"` - "DOM clobbering" - is ignored), every option of `xon.config()` has one type (a wrong one is reported, `XON224`, and ignored), and the parts folder (`data-parts`, `xon.config({ parts })`) must be on your site or the site the core came from (`XON225`). The core reads no other global: the CSRF token is the one your script set with `xon.security.setCsrfToken()`.

### 7. Content Security Policy and Trusted Types

XON needs no exceptions in a strict Content Security Policy. It never uses `eval`, never builds code from text, and adds no inline scripts or inline event handlers. This header works:

```text
Content-Security-Policy: script-src 'self'; object-src 'none'; base-uri 'self'
```

With Trusted Types, allow the one policy XON creates. Its name is `xon`. Only XON holds it: in the boot build the policy is handed to the engine script the boot file made itself, while that script runs - a page script asking for the hand-over (`xon.__boot()`) gets nothing - and that policy accepts script addresses of your site (or of the site the XON files came from) only.

```text
Content-Security-Policy: script-src 'self'; object-src 'none'; base-uri 'self'; require-trusted-types-for 'script'; trusted-types xon
```

**The policy `xon` is narrow** (2.1.1). With Trusted Types on, the browser lets a string become HTML or a script only through a policy. XON's policy does not turn just any string into one:

| The policy makes | Only for | Anything else |
| --- | --- | --- |
| HTML (`createHTML`) | the string XON's own code is handing over at that moment: its one sink, which in the core parses only into containers where nothing runs (the sanitizer's `<template>`, a `DOMParser` document for a navigation, a `<textarea>` for entities); the nodes reach the page after the sanitizer cleaned them for their level, as the rows of a list made from your own markup with every value written as text, or - level `trusted` - as your script asked | refused: `XON255` |
| script text (`createScript`) | the inline `<script>` of content your script trusts with its scripts (`xon.include.trust('layers/')`, `data-trust`, `setHTML(…, { level: 'trusted', scripts: true })`) - nothing else uses it | refused: `XON255` |
| a script address (`createScriptURL`) | an `http:` / `https:` address of this page's site or of the site the XON script came from - the same rule as the parts folder | refused: `XON256` |

So even code that gets hold of the policy (`xon._.policy`; in the boot build the engine's) can not make HTML or a script out of its own string. Under Trusted Types a `<script src>` in trusted content must be on your site (or the XON script's site): a script of another site is left out and reported (`XON256`); `xon.config({ allowOrigins })` lets includes read from another site, but never makes a script of it. The part "offline" registers its worker through this policy too.

A strict policy means your own page cannot use inline `<script>` blocks either. Put your code in a file (`app.js`) and load it with `<script src>`.

### What XON cannot protect you from

- **Your own server.** XON decides what the browser does. It cannot decide what your server accepts. Check on the server who is logged in and what they may do, for every request. Check the CSRF token for every write. Never change anything in answer to a GET. Escape visitors' data in every piece of HTML you send. A marked fragment is trusted to be clean.
- **Your own functions.** A function you offer with `xon.use` can be called by any HTML in your page, with any arguments. Write it so that this is harmless: check its arguments, and let the server decide what is allowed. If a function puts HTML into the page itself (with `innerHTML`), XON's rules no longer cover that HTML.
- **Offering too much.** `xon.allow('app')` offers every function of an object. Offer single functions when you can.
- **Marking too much.** `xon.use.auto` on a function that changes things, or `xon.include.trust` on a folder visitors can write to, hands back the power that XON took away from markup.
- **Other scripts on your page.** A third-party script runs with full power. XON cannot limit it. A Content Security Policy can.
- **Your functions calling `form.requestSubmit()` or `button.click()`.** XON checks a write with the browser's "a person just acted" signal (`navigator.userActivation`), which stays on for about **five seconds** after a real click or key press, together with where that press landed. A function of yours that submits a form by script within that window, after the person pressed inside the same form, would pass. Do not submit forms from functions you offer to markup; let the person's own submit do it.
- **GET links that change things.** `data-instant` asks the server early when the pointer rests on a link. It never does so for links marked `data-no-prefetch` (or inside such an element), `rel="nofollow"`, downloads, addresses outside `xon.path`, or addresses that look like an action (`logout`, `sign-out`, `delete`, `remove`, `unsubscribe`) - but the real rule is yours: a GET must never change anything.

---

## The exact rules

### The registry

The registry is the only way a name in markup becomes a function.

| Call | Effect |
| --- | --- |
| `xon.use(fn, …)`, `xon.use('name', fn)`, `xon.use({ name: fn })` | offers functions under their names |
| `xon.use.auto(…)` | the same, and the functions may also run without a person's event |
| `xon.registry.register(name, fn, { auto, owner })` | the call behind `xon.use`; `owner` becomes `this` |
| `xon.allow(namespace)` / `xon.registry.allow(namespace, object?, { only, except, auto })` | offers the own functions of an object under `namespace.path`; `only` / `except` / `auto` are lists of paths such as `'save'`, `'cart.*'`, `'*'` |
| `xon.registry.deny(fn, …)` | these functions never resolve, wherever they sit |
| `xon.registry.resolve(name)` | `{ fn, owner, auto }` or `null` |

How a name is resolved:

1. A name longer than 200 characters, or with an empty step, or with a step called `__proto__`, `constructor` or `prototype`, is refused.
2. A function offered under exactly that name wins.
3. Otherwise the longest allowed namespace that starts the name is used, and the rest of the name is followed through **own** properties only. Inherited properties, and so prototypes and constructors, cannot be reached.
4. Nothing else resolves. `window` is never searched.

Offered by XON itself, callable without `xon.use` (all of them `auto`):

| Names | From | What they do |
| --- | --- | --- |
| `xon.ui.toggle`, `show`, `hide`, `open`, `close`, `tab`, `tabKey` | the core | show / hide / open elements of the page, select tabs |
| `xon.dom.addClass`, `removeClass`, `toggleClass`, `show`, `hide`, `toggle` | the core | classes and visibility of elements of the page |
| `xon.table.sort`, `page`, `filter` | part `table` | sort, page and filter a `data-table` (read-only GETs for a server table) |
| `xon.form.next`, `back`, `go`, `check` | part `validate` | move between the steps of a form, check its fields |
| `xon.animate.enter`, `leave` | part `animate` | play the enter / leave classes of an element |

None of them writes to the server or reads anything outside the page.

### Names and functions that are always refused

These can never be offered and never resolve, whatever was allowed.

| Refused | How it is recognised |
| --- | --- |
| `eval`, `Function`, `setTimeout`, `setInterval`, `setImmediate`, `requestAnimationFrame`, `alert`, `confirm`, `prompt`, `execScript`, `open`, `fetch`, `document.write`, `document.writeln`, `Function.prototype.call`, `apply`, `bind` | by identity: the function itself, under any name |
| a last name step of `eval`, `Function`, `fetch`, `loadScript`, `requireScript`, `loadStyle`, `requireStyle`, `loadJSON`, `importScripts`, `submitForm`, `submitFormText`, `commandURL`, `setHTML`, `insertAdjacentHTML`, `write`, `writeln`, `setTimeout`, `setInterval` | by name, in `xon.use` and inside every allowed namespace |
| XON's own loaders, request function, include loader, HTML output functions, `xon.render`, `xon.init`, `xon.config`, `xon.registry.register`, `xon.registry.allow` | by identity |

Trying to offer one of them reports `XON113: registry: refused to register <name>`.

### What a token can pass and read

- Arguments are literals (text, numbers, `true`, `false`, `null`, lists, objects), values of your data, and the context variables (`$this`, `$event`, `$value`, `$data`, …).
- A property path on a context variable (`$event.target.id`) is followed for at most six steps, never returns a function, and never passes through or ends at the document or the window (`ownerDocument`, `defaultView`, `view`, `parentWindow`, `contentWindow`, `contentDocument`, `top`, `self`, `frames`, `globalThis`, `opener`, `getRootNode`, `baseURI` and similar are refused).
- `$window`, `$document` and `$xon` do not exist.
- Conditions are parsed by XON's own grammar ([guide.md](guide.md#conditions)). Nothing in an attribute is evaluated as JavaScript.
- A token is at most 2000 characters, a `data-xon` attribute at most 4000.
- Data paths never step into `__proto__`, `constructor` or `prototype`. JSON from servers and from storage is parsed strictly, and `__proto__` keys are dropped.

### Output

There are two ways content gets into the page.

- `xon.dom.setContent(target, value)` writes **text**.
- `xon.dom.setHTML(target, html, { level })` parses HTML without running it, cleans it for the level, and moves the nodes in. All HTML passes this one function and one Trusted Types policy, which accepts only what XON's sink hands it (see [section 7](#7-content-security-policy-and-trusted-types)).

| Level | Used for | What is removed | What stays |
| --- | --- | --- | --- |
| `strict` (the default) | `:html(…)`, `xon.html(…)`, files loaded with an extension (`#page.html`) | Everything not on a short list. Removed with their content: `script`, `noscript`, `object`, `embed`, `applet`, `base`, `frame`, `frameset`, `style`, `iframe`, `template`, `svg`, `math`, `form`, `input`, `button`, `select`, `textarea`, `option`, `optgroup`, `meta`, `link`, `title`, `head`, `video`, `audio`, `source`, `track`, `canvas`, `marquee`, `dialog`. Other unknown tags are removed but their text is kept. All attributes not on the list, so also every `data-*` attribute, `style` and `on…`. | Headings, paragraphs, lists, tables, links, images, quotes, code, `details`, and similar formatting. Attributes: `class`, `id`, `title`, `alt`, `width`, `height`, `href`, `src`, `lang`, `dir`, `role`, `aria-*`, table attributes, and a few more. Addresses are checked. A link with `target` gets `rel="noopener noreferrer"`. |
| `template` | marked fragments from your server, files loaded as components (`#card`), `xon.html(markup, 'template')` | What can run by itself: `script`, `noscript`, `object`, `embed`, `applet`, `base`, `frame`, `frameset`, `<meta http-equiv>`, `on…` attributes, `srcdoc`, addresses with a script scheme. | Everything else, including forms and XON attributes. The XON attributes are then bound, under the rules of this page. |
| `trusted` | content from a trusted location | Nothing. | Everything. Its scripts run. |

Blanks in row patterns (`{$name}`) are made safe for the place they stand in:

| Place | Rule |
| --- | --- |
| text | escaped; always shown as text |
| inside a quoted attribute | escaped; cannot end the attribute |
| in an address attribute (`href="{$url}"`, `href="/u/{$id}"`, `href="{$a}{$b}"`) - also the values an SVG `<set>` / `<animate>` writes (`to`, `from`, `by`, `values`) | the **whole** address the attribute gets is checked: only relative, `http:`, `https:`, `mailto:` and `tel:` addresses pass (and `data:image/…` for images); otherwise the blank becomes `#` |
| `srcdoc`, an SVG `attributeName` | never from data: the blank is left empty |
| inside `style` | colours, numbers, units and keywords only |
| inside an `on…` attribute or a `<script>` | letters, digits, `_`, `.` and `-` only |
| inside an XON attribute (`data-xon`, `data-load`, `data-every`, `data-key`, `data-text`, `data-if`, `data-show-result-in`, `data-instant`, the parts' `data-live-*`, `data-table-*` …) | letters, digits, `_`, `.` and `-` only, so a value can never add a token (`"a') @click#post:/x"` is dropped, `XON227`) |
| a `data-on-*` attribute | never from data: the function a word calls is written by the author (`XON228`) |
| inside a tag, outside quotes (`<input {$state}>`) | a short list of plain attributes only |

A value that does not fit its place is dropped. `{!name}` (or `{!$name}`) asks for HTML on purpose: it is allowed in text only and goes through the `template` level. Only the markup can ask for that - data can not: a `"raw": [...]` list inside a JSON island or answer is ignored. (The classic `&template` forms of the dashboard build still read an island's `raw` list, for the dashboard's own server-written islands.)

### Addresses

| Where | Rule |
| --- | --- |
| a value written into `href`, `src`, `action` and similar (`:attr`, `data-attr-*`, list blanks) | the whole value: relative, `http:`, `https:`, `mailto:`, `tel:`; `data:image/…` (raster formats) for image attributes; nothing else; no backslashes |
| `:attr(name, …)` / `data-attr-<name>` | may not set `on…`, `srcdoc`, `style`, an SVG `attributeName`, or any attribute XON reads as a token, a name or an address (`data-xon`, `data-on-*`, `data-load*`, `data-each`, `data-text`, `data-if`, `data-every`, `data-key`, `data-wait`, `data-live*`, `data-table*` …): data can not pick the function a click calls or the address a word loads (`XON194`) |
| anything XON loads (`data-load`, `#…`, parts, components) | resolved against your site; `http` or `https`; the same origin, or an origin your script listed with `xon.config({ allowOrigins: […] })`; no `..` step, no backslash, no control character; inside `xon.path` when you set one |
| the address after `#` in a token | letters, digits, `_`, `/`, `.`, `-` and an optional query only, so a token cannot name another site at all |
| the address bar (`~/`, `xon.router.push`) | the same origin only |

### Requests

| Rule | Detail |
| --- | --- |
| Every request | carries `X-Xon-Request: 1`; cookies are sent to the same origin only |
| GET | may run without a person; never carries the CSRF token |
| A write token (`#post:`, `#put:`, `#patch:`, `#delete:`) | needs an event with `isTrusted === true` that XON did not fire itself, and that is either a `submit` of a `<form>` or a `click` on a `<button>`, an `<a>` or a submit input; its target must be that element (or inside it), and the person's last pointer press must have landed on it (or the keyboard focus was in it) - so no `<label for>` click; otherwise `XON220`. With `.window`, `.document` or `.outside` it is refused when parsed (`XON226`) |
| | needs an address at or below a prefix given to `xon.http.allowWrites()` (whole path steps); otherwise `XON221` |
| A form whose write is not allowed | is left to the browser (a normal submit); `XON235` is reported once |
| CSRF | when your script gave XON a token with `xon.security.setCsrfToken(token)`, every non-GET request to the same origin carries it in the header `X-CSRF-Token` |
| The answer | is HTML only when the content type is `text/html` (or XHTML), there is no `Content-Disposition` header, and it carries `X-Xon-Fragment: 1` (or a matching `X-Xon-Layout`); or when it comes from a trusted location (`xon.include.trust`, also `{ scripts: false }`). Never because of something inside the body. Otherwise it is inserted as text and `XON218` is reported |
| A 4xx answer | a marked one (`422` + `X-Xon-Fragment: 1`) is shown in the target, which keeps `data-xon-status` and `xon-error-422`; an unmarked one leaves the target as it was |
| A form body | `application/x-www-form-urlencoded`, like the browser; `multipart/form-data` when the form has a file field or `enctype="multipart/form-data"` |
| A JSON answer | is parsed strictly and handed to a function (`~>$name`); it is never inserted (`XON173`) |
| Requests from your own script | `xon.http.request(…)` is your application's own code and is not limited by the two write rules |

Before each request the event `xon:before-request` bubbles from the element. It can be cancelled, and its `detail.headers` can be changed.

A typical way to hand over the CSRF token under a strict CSP is a `<meta>` tag that your server writes, and one line in `app.js`:

```html
<meta name="csrf-token" content="…">
```

```js
xon.security.setCsrfToken(document.querySelector('meta[name="csrf-token"]').content);
```

### Functions that run without a person

A function must be offered as `auto` (`xon.use.auto`, `{ auto: true }`, or the `auto` list of `xon.allow`) to run in any of these cases:

- `@load`, `@init`, `@visible`, `@every`, `@destroy`, and the plain words built on them (`data-on-load`, `data-on-visible`);
- an event that is not an activation on the element: `mouseover`, `mousemove`, `focusin`, `scroll`, … and every listener on `.window`, `.document` or `.outside` (activations are `click`, `dblclick`, `contextmenu`, `submit`, `reset`, `input`, `change`, `keydown`, `keyup`, `paste`, `drop` - with their target inside the element);
- in the dashboard build: a `$computed` handler of a JSON container (it runs when bound), and the classic `&onmouseover` & co.;
- a token without an event (`data-xon="$start()"`);
- an event that XON fired (`&event`) in a chain that no real event started;
- `~>$name` after a read that ran by itself (`@load#get:/data~>$show`).

Otherwise XON reports `XON219` (or `XON216`, `XON217`, `XON222` for the other places) and does not call the function.

Changing data from markup (`$cart.count++`) is not a function call and needs no mark. It can only change data that your script created with `xon.data`.

### Loaded files

| Form | Treated as |
| --- | --- |
| `#get:/path` and the other methods | a request: HTML only when marked (see above) |
| `#name` (no extension) | a component file `name.html` from your site: only when it is `text/html` and marked (`X-Xon-Fragment: 1`), or from a folder your script trusted (`xon.include.trust('components/', { scripts: false })`) - else refused (`XON249`); then `template` level, XON attributes bound |
| `#file.html`, `#file.htm`, `#file.php` | content: `strict` level, not bound |
| `#file.txt` | text |
| `#file.css` | a stylesheet |
| `#file.js` | a script: only from a trusted location (`XON168` otherwise) |
| any other extension | refused (`XON166`) |

File names are at most 300 characters and may contain letters, digits, `_`, `/`, `.` and `-`. `..` and `//` are refused.

### Reporting a problem

If you find a way around one of these rules, please report it privately to the maintainer before you publish it. The contact is in the repository.
