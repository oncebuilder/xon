# Parts: XON only downloads what your page uses

XON is one small core file and a folder of **parts**. A part is an optional piece of XON in its own file, such as tables or live updates. The first time your page uses something that belongs to a part, XON downloads that one file. A page that never uses a part never downloads it.

You do nothing to make this work. Keep the folder `parts/` next to the core file. The readable `parts/xon.<name>.js` go with `xon.js`; the `.min.js` files in `dist/parts/` go with `dist/xon.min.js` (and `dist/xon.core.js`):

```text
dist/xon.min.js                  the core for visitors          -> loads dist/parts/xon.<name>.min.js
dist/xon.core.js                 the same core, readable        -> loads dist/parts/xon.<name>.min.js
dist/xon.boot.min.js             the boot build (see below)     -> loads dist/parts/xon.engine.min.js, then as the core
dist/parts/xon.table.min.js
dist/parts/xon.live.min.js
...
xon.js                           the source (core + dashboard)  -> loads parts/xon.<name>.js (the readable parts)
```

## What loads which part

| You write | Part that is downloaded | Read |
| --- | --- | --- |
| a tag with a hyphen that the browser does not know, like `<user-card>` | components | [components](#your-own-tags) below |
| `data-table` | table | [table.md](table.md) |
| `data-live`, or `xon.data(name, value, { sync: true })` | live | [live.md](live.md) |
| `data-offline` | offline | [offline.md](offline.md) |
| `data-enter`, `data-leave`, `data-move` | animate | [animate.md](animate.md) |
| `data-rule`, `data-step`, `data-error-in` | validate | |
| `data-optimistic` | optimistic | [optimistic.md](optimistic.md) |
| `data-virtual` | virtual | |
| `data-instant`, `data-load-into`, `data-xon-boost`, a `~/route` | router | [words.md](words.md#navigation) |
| a request: `data-load`, `data-show-result-in` (both bound by this part since 2.1.2), `#get:` / `#post:` …, `#component` (also prepared while the page is idle) | request | [guide.md](guide.md) |
| `data-swap="morph"`, `|morph`; a `data-each` list whose rows are rendered as markup (raw HTML `{!name}`, a blank in `style` or in a `data-xon` attribute): a changed row is patched in place with it | morph | [morph.md](morph.md) |
| `data-sortable` | sortable | [sortable.md](sortable.md) |
| `data-tabs`, or the first `$xon.ui.tab(...)` / `$xon.ui.tabKey(...)` (prepared while the page is idle) | tabs | [words.md](words.md) |
| a `%template` token | templates | [guide.md](guide.md) |
| `<script type="application/json" data-xon-resume>` | resume | [resume.md](resume.md) |
| nothing: the page is empty, so the part is included by a script tag (or the joined file `xon.site.min.js`) | wireframes | [wireframes.md](wireframes.md) |
| `xon.validate(markup)` | lint | [the checks](#checking-your-markup) below |
| debug mode (`<script src="xon.core.js" data-debug>`) | devpanel | [debugging.md](debugging.md) |

The list the core uses is `xon.triggers` (attribute name → part). You can read it in the browser console.

## Where the parts come from

- By default from the folder `parts/` next to the XON script: for `/js/xon.min.js` that is `/js/parts/`.
- Another folder on the same site: `<script src="/js/xon.min.js" data-parts="/static/xon-parts/" defer></script>`, or `xon.config({ parts: '/static/xon-parts/' })`.
- Parts are only loaded from your own site (or from the site the core itself came from). That is why they work under a strict Content Security Policy (`script-src 'self'`) without any exception. Page markup can not move the folder: `window.xonConfig` counts only as a plain object your script made.
- When a part can not be loaded, XON says so once (`XON233`, with the folder it tried) and tries again for the waiting elements when the browser comes back online.

## No extra request: include a part yourself

If a page always uses a part and you want it without the short wait of the first download, load it with a normal script tag after the core. XON then finds it already there:

```html
<script src="/js/xon.min.js" defer></script>
<script src="/js/parts/xon.table.min.js" defer></script>
```

## Checking your markup

The part **lint** holds the checks behind `xon.validate()` and the command line tool. It finds XON mistakes (a word that does not exist, a wrong value, a symbol that cannot be read), HTML mistakes (an element of your own without a hyphen, the same `id` twice, a `<li>` outside a list) and accessibility problems (something clickable that is not a button, a field without a label, a dialog without a name). Every finding says how to fix it.

In the page (the part is downloaded on the first call):

```js
xon.validate('<div data-toggle="menu">Menu</div>').then(function (problems) {
  problems.forEach(function (p) { console.log(p.level, p.message, '- fix:', p.fix); });
});
```

On your computer, with node (no install needed):

```text
node tools/lint.js index.html components/*.html
```

It prints the line, the problem and the fix, and ends with exit code 1 when it found an error, so you can use it in a build or a commit check.

## Your own tags

A tag with a hyphen, such as `<user-card>`, is a component: XON loads `components/user-card.html` and puts it in place. To add a component someone else made, use the installer. It checks that the file is exactly the one its manifest describes (by its SHA-256), accepts only `https://` addresses, and never replaces a file without `--force`:

```text
node tools/add-component.js https://example.com/xon/components/user-card.html
```

## Writing a part

A part is a script that registers itself with `xon.part(name, install)`. `install` gets `xon` and returns the part. When the part has a `bind(element)` function, XON calls it for every element that uses one of its attributes.

```html xon-example=parts-own
<p id="out">waiting</p>
```

```js xon-example=parts-own
xon.part('greeting', function (xon) {
  return {
    bind: function (element) { element.textContent = 'Hello from a part'; }
  };
});

xon.part('greeting').then(function (greeting) {
  greeting.bind(document.getElementById('out'));
});
```

```text xon-expect=parts-own
text #out = Hello from a part
```

To be loaded by itself, the file is called `xon.<name>.js` and sits in the parts folder. The rules a part follows:

- it registers once, with a lower-case name;
- it reports problems with `xon.report(kind, message, { element })`, with a number of its own (see [errors.md](errors.md));
- it writes text as text, and HTML only through XON's cleaner;
- it sends no write that a person did not ask for, and only to addresses allowed with `xon.http.allowWrites()`.

## Boot build

`dist/xon.boot.min.js` is a second way to load XON. It is for pages where the first moments count most: a small download before the page can start, a fast start on an empty page, and little memory until XON is needed. `dist/xon.min.js` stays the default. Use one or the other, never both.

```html
<script src="/js/xon/xon.boot.min.js" defer></script>
<script src="/js/app.js" defer></script>
```

The boot file is about 5.6 KB (gzip). It does only four things:

- It listens to the document for clicks, key presses, input and form submits.
- It checks whether an event reached XON markup: a plain word such as `data-on-click`, a `data-xon` token, or a custom tag.
- It loads the engine.
- It keeps a short queue of events and API calls until the engine has started.

It runs none of your page's markup itself.

The **engine** is the whole of XON: the parser, bindings, data, the HTML cleaner, templates, lists and the rest. It is the file `parts/xon.engine.min.js` in the parts folder next to the boot file (or in the folder named by `data-parts`; when that folder has no engine, the boot file looks in `parts/` next to itself). It is built from the same source and in the same build as `xon.min.js`, so a page behaves the same with either. The one difference is a short hand-over block that only the engine contains. Every browser test of XON also runs against the boot build.

### When the engine loads

| `data-engine` on the script tag | The engine loads … |
| --- | --- |
| *(not set)*, the default | as soon as the page has been read and the browser is idle. The first click usually finds it already there. |
| `"use"` | only when something needs it: an event on XON markup, markup that works without an event (`data-text`, `data-each`, `data-load`, `@load`, an attribute that belongs to a part …), or a call that waits for an answer (`xon.ready()`, `xon.part('name')`, `xon.watch`, `xon.calc`). A page whose XON markup is only buttons and links does not download the engine until a person uses one. |

You can also set it in `window.xonConfig = { engine: 'use' }` before the script.

### Before the engine is there

- **Events.** When a person clicks, types or submits on XON markup, the boot file writes down the facts of that moment: whether the browser marked the event as trusted, whether the person was really activating the page (`navigator.userActivation`), and which element they last pressed. Nothing of the page runs yet. When the engine arrives, it runs each queued event and checks it again by those facts. A person's own click before the engine arrives can still write, but only to an address allowed with `xon.http.allowWrites()`. A click made by a script is never treated as a person's. An event that waited more than 10 seconds still runs, but no longer counts as a person's gesture, so it can not write - XON does not send that form itself; the browser sends it the normal way (a page load), as on a page without XON, so the visitor's message is not lost. Typing is kept compactly (per field: the last `input`, the last character key; Enter, Escape and other keys stay), and the queue holds 100 events: when it is full, a click or a submit takes the place of the oldest typing record. An event that is not queued is not held back either, so nothing is ever lost silently.
- **What the person typed, ticked or chose.** Text typed into a field, a ticked box or a chosen option before the engine arrives stays: the engine wires the fields (its `data-model` bindings write the stores' values into them), then the boot file gives the person's values back as their own input, so they reach the store.
- **Links and forms.** When a link or a form is inside XON markup, the boot file holds back what it would normally do (follow the link, send the form), because XON may take it over: a `data-confirm` question, a form sent with `data-show-result-in`, or a link in a `data-instant` area. When the engine has decided, the click or the submit happens again. If XON does not take it over, the browser follows the link or sends the form as usual. Links that open in another tab or download a file are never held back.
- **Your script.** Every documented function of the API (`xon.d.ts`) is there before the engine: `xon.use(...)`, `xon.register(...)`, `xon.http.allowWrites(...)`, `xon.config(...)`, `xon.onError(...)`, `xon.dom.*`, `xon.ui.*`, `xon.http.request(...)`, `xon.validate(...)`, `xon.template.*` and the rest are kept in order and made on the engine before it starts (a call that needs the engine loads it at once). `xon.native` (the browser's features) answers at once. A function that returns a value (`xon.security.esc(...)`, `xon.dom.hasClass(...)`) can only give its real answer after the engine: call it inside `xon.ready(...)`. `xon.ready(fn)` exists in the default core too (it runs at once there), so a page written for the boot build runs on `xon.min.js` unchanged. `xon.data('cart', { items: [] })` returns an object you can use straight away. Until the engine arrives, your changes go into that plain object, and the engine builds its store from that same object. After that, the object passes every change to the engine's store, so the page updates. Calls that answer later (`xon.part('name')`, `xon.ready()`) return a Promise. `xon.ready(fn)` runs `fn(xon)` once the engine has started and run the queued events.
- **Security does not change.** There is no `eval` and nothing inline. Under `script-src 'self'` the engine loads from your own site, or from the site the boot file came from. With Trusted Types, the boot file creates the one `xon` policy and hands it to the engine - only to the engine script the boot file made itself, while it runs; a page script asking for the hand-over gets nothing - so `trusted-types xon` is still enough. The policy accepts script addresses of your site (or of the site the boot file came from) only.
- **When the engine can not be loaded** (offline, not found): the page works as plain HTML. Every link and form held back is followed or sent the normal way, nothing is held any more, and the problem is reported once (`XON233`, through `xon.onError` handlers, the `xon:error` event and the console). When the browser is online again, the engine is tried once more.

### What you give up

- **A click before the engine arrives waits for it.** With the default idle loading the engine is usually there before the first click. With `data-engine="use"`, the first click on such a page waits for the engine to download, run and start, and only then runs: about 20–35 ms from a server on the same machine, longer on a real network. The default core has no such wait.
- **More bytes in total.** The boot file and the engine together are about 6 KB more than `xon.min.js` alone. What shrinks is what the page needs before it can start.
- **The page before the engine is the page as written.** Until the engine runs, nothing is bound: `data-text` shows what is written in the element, `data-show` / `data-tab` panels are as the markup has them, and roles of tabs come with the engine. The boot file hides what would be wrong to show - an element with `data-if` and the row markup of `data-each` (with its `{blanks}`) are not visible until the engine starts (or until it could not be loaded) - and gives a `data-toggle` button its `aria-expanded` / `aria-controls` when the page is idle. Write the markup so that its first state is a good one (a `hidden` menu, a placeholder text in `data-text`).
- **Hover and focus before the engine are not queued.** Prefetching links on hover in a `data-instant` area starts once the engine is there. The same goes for handlers with `.outside` or `.window`, and for your own events (`data-on-chosen`) sent before then.
- **A form or link held back by the boot file runs its own event listeners twice.** Your page's listeners for that `submit` or `click` see the original event and then the repeated one. XON's own listeners see only the repeated one.
- **`xon.data` before the engine.** The object you get back is a stand-in that passes everything on to the store, so every write goes through one extra step. In a loop of 10,000 writes that can be measured. If that matters, read the store again with `xon.data('name')` once `xon.ready()` has resolved.

## What XON hands over to the browser

Where the browser has a feature, XON uses it instead of doing the work itself. Where it does not, XON falls back. `xon.native` tells you what this browser has (open the console and type `xon.native`).

| Browser feature | XON uses it for | Without it |
| --- | --- | --- |
| `<dialog>` (`dialog`) | `data-open` opens a modal dialog: focus moves in, Esc closes, focus returns | the element is simply shown |
| `popover` (`popover`) | `data-open` on an element with the `popover` attribute | the element is simply shown |
| View Transitions (`viewTransitions`) | animated swaps (`data-transition` on a navigation area, `data-move="transition"`) | the content is swapped without the animation |
| `IntersectionObserver` (`intersectionObserver`) | `data-when-visible` and `@visible` | the content is loaded at once |
| `scheduler.postTask` (`postTask`) | wiring the page in small steps after it opened, at background priority (never between a click and the frame that shows it) | `requestIdleCallback` (a long enough idle moment), else a short timer; the boot build loads its engine after the first frame is drawn |
| Trusted Types (`trustedTypes`) | the one policy, `xon`, that every HTML insert goes through | normal inserts, through the same cleaner |
| `EventSource` (`eventSource`) | `data-live` streams (Server-Sent Events) | use `data-live-ws` (a WebSocket) instead |
| `BroadcastChannel` (`broadcastChannel`) | keeping data the same in every tab | the `storage` event |
| Service workers (`serviceWorker`) | `data-offline`: pages saved for offline use | pages are not saved; forms sent while offline still wait and are sent later |
