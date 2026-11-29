# Parts: XON only downloads what your page uses

XON is one small core file and a folder of **parts**. A part is an optional piece of XON in its own file, such as tables or live updates. The first time your page uses something that belongs to a part, XON downloads that one file. A page that never uses a part never downloads it.

You do nothing to make this work. Keep the folder `parts/` next to the core file. The readable `parts/xon.<name>.js` go with `xon.js`; the `.min.js` files in `dist/parts/` go with `dist/xon.min.js` (and `dist/xon.core.js`):

```text
dist/xon.min.js                  the core for visitors          -> loads dist/parts/xon.<name>.min.js
dist/xon.core.js                 the same core, readable        -> loads dist/parts/xon.<name>.min.js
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
| a request: `data-load`, `data-show-result-in`, `#get:` / `#post:` …, `#component` (also prepared while the page is idle) | request | [guide.md](guide.md) |
| `data-swap="morph"`, `|morph` | morph | [morph.md](morph.md) |
| a `%template` token | templates | [guide.md](guide.md) |
| `<script type="application/json" data-xon-resume>` | resume | [resume.md](resume.md) |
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

## What XON hands over to the browser

Where the browser has a feature, XON uses it instead of doing the work itself. Where it does not, XON falls back. `xon.native` tells you what this browser has (open the console and type `xon.native`).

| Browser feature | XON uses it for | Without it |
| --- | --- | --- |
| `<dialog>` (`dialog`) | `data-open` opens a modal dialog: focus moves in, Esc closes, focus returns | the element is simply shown |
| `popover` (`popover`) | `data-open` on an element with the `popover` attribute | the element is simply shown |
| View Transitions (`viewTransitions`) | animated swaps (`data-transition` on a navigation area, `data-move="transition"`) | the content is swapped without the animation |
| `IntersectionObserver` (`intersectionObserver`) | `data-when-visible` and `@visible` | the content is loaded at once |
| `scheduler.postTask` (`postTask`) | wiring the page in small steps after it opened | a short timer |
| Trusted Types (`trustedTypes`) | the one policy, `xon`, that every HTML insert goes through | normal inserts, through the same cleaner |
| `EventSource` (`eventSource`) | `data-live` streams (Server-Sent Events) | use `data-live-ws` (a WebSocket) instead |
| `BroadcastChannel` (`broadcastChannel`) | keeping data the same in every tab | the `storage` event |
| Service workers (`serviceWorker`) | `data-offline`: pages saved for offline use | pages are not saved; forms sent while offline still wait and are sent later |
