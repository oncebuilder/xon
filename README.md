# XON

HTML that does things. You add plain-word attributes to ordinary HTML, and the page reacts. No build step, no dependencies, one script tag.

Code, downloads and issues: [github.com/oncebuilder/xon](https://github.com/oncebuilder/xon). Version 2.0.0, MIT licence.

## A 60-second example

Put one script tag in the `<head>` of your page (and your own script after it):

```html
<script src="/xon/xon.min.js" defer></script>
<script src="/app.js" defer></script>
```

Then write HTML. This is the whole `<body>`:

```html xon-example=readme-start
<button type="button" data-toggle="menu">Menu</button>
<nav id="menu" hidden>
  <a href="/news" data-load-into="main">Today's news</a>
</nav>

<main id="main">
  <h2>Things to do</h2>
  <ul id="todos" data-each="todos">
    <li>{title}</li>
  </ul>
</main>

<form action="/subscribe" method="post" data-show-result-in="answer">
  <label for="email">Email</label>
  <input id="email" name="email" type="email" required>
  <button id="join">Join</button>
</form>
<p id="answer"></p>
```

And this is `app.js`. It gives the page its data, and says which address the page may send forms to:

```js xon-example=readme-start
xon.data('todos', [{ title: 'Buy tea' }, { title: 'Call Ada' }]);
xon.http.allowWrites('/subscribe');
```

What happens:

- **`data-toggle`**: the button shows and hides the menu. XON also tells screen readers whether the menu is open.
- **`data-load-into`**: the link loads `/news` into `<main>` without a page reload. Without JavaScript it is still a normal link.
- **`data-each`**: the list shows one `<li>` for every item of `todos`. Change the data, and the list changes.
- **`data-show-result-in`**: the form is sent without a page reload, and the answer of the server appears in `<p id="answer">`. Without JavaScript the form still works the normal way.

Your server answers with small pieces of HTML and one header, `X-Xon-Fragment: 1`, which says "this is HTML made for your page":

```html xon-server=readme-start /news
<h2>News</h2><p id="headline">The tea harvest is in.</p>
```

```html xon-server=readme-start /subscribe
<strong>Thank you. Check your inbox.</strong>
```

```text xon-expect=readme-start
count #todos li = 2
text #todos li:first-child = Buy tea
attr [data-toggle] aria-expanded = false
hidden #menu
click [data-toggle]
visible #menu
attr [data-toggle] aria-expanded = true
click [data-load-into]
text #headline = The tea harvest is in.
fill #email ada@example.com
click #join
text #answer = Thank you. Check your inbox.
attr #answer role = status
```

(The blocks above are a test: every example in these docs runs in a real browser before a release.)

## XON only downloads what your page uses

The core file is small and stays small. Everything optional is a **part**: a separate file in the folder `parts/` next to the core. The first time your page uses an attribute or a tag that belongs to a part, XON downloads that one file. A page that never uses it never downloads it.

You do nothing to make this work. Keep the folder `parts/` next to the core: `dist/parts/xon.<name>.min.js` goes with `dist/xon.min.js` (the readable `parts/xon.<name>.js` goes with the readable `xon.js`). Copy the whole folder, so every part a page may ask for is there.

| Part (file) | What it adds | Loaded by |
| --- | --- | --- |
| request (`xon.request.min.js`) | sending forms and loading fragments from the server | `data-show-result-in`, `data-load`, a `#get:` / `#post:` token, `xon.http.request()`, `xon.include.load()` |
| templates (`xon.templates.min.js`) | filling a template or a form from data | a `%` token |
| components (`xon.components.min.js`) | your own tags, such as `<user-card>`, from one HTML file each | a tag with a hyphen that the browser does not know |
| router (`xon.router.min.js`) | links and forms that swap a part of the page instead of loading a new one | `data-load-into`, `data-instant`, `data-xon-boost` |
| morph (`xon.morph.min.js`) | a swap that keeps focus, scroll and typed text | `data-swap="morph"`, the `\|morph` swap |
| resume (`xon.resume.min.js`) | a server-rendered page wired from a note instead of a full scan | `<script type="application/json" data-xon-resume>` |
| table (`xon.table.min.js`) | sortable, filterable tables with pages | `data-table` (with a name: `data-table="orders"`) |
| live (`xon.live.min.js`) | updates pushed by the server, and data kept the same in every tab | `data-live`, `data-live-ws`, `xon.data(…, { sync: true })` |
| offline (`xon.offline.min.js`, plus the worker `dist/xon.sw.js`) | pages that work without a connection; forms sent later | `data-offline` on `<html>` |
| animate (`xon.animate.min.js`) | enter, leave and move animations that respect "reduce motion" | `data-enter`, `data-leave`, `data-move` |
| validate (`xon.validate.min.js`) | form rules, steps and error messages | `data-rule`, `data-step`, `data-error-in`, `data-errors-in` |
| optimistic (`xon.optimistic.min.js`) | shows the result at once and takes it back if the server says no | `data-optimistic`, `data-optimistic-class` |
| virtual (`xon.virtual.min.js`) | very long lists that only draw the rows on screen | `data-virtual`, `data-table-virtual` |
| lint (`xon.lint.min.js`) | checks your markup and tells you how to fix it | `xon.validate()` |
| devpanel (`xon.devpanel.min.js`) | a panel that shows what XON is doing on the page | debug mode (`data-debug`) |

More in [docs/parts.md](docs/parts.md).

## Three levels

You can stop at any level. Each one is a different spelling of the same engine, so you can mix them on one page.

| Level | You write | Example |
| --- | --- | --- |
| 1. Plain words | attributes that say what they do | `data-toggle="menu"`, `data-text="cart.count"`, `data-load="/news"` |
| 2. Your own functions | a function in your script, named in the HTML | `data-on-click="addToCart"` and `xon.use(addToCart)` |
| 3. Symbols | one compact attribute, `data-xon` | `data-xon="@click#get:/news~>#list\|append"` |

The guide goes through them in order: [docs/guide.md](docs/guide.md).

## Server-first

Your server sends HTML, as it always did. XON asks for a piece of a page and puts it in place.

- XON sends `X-Xon-Request: 1` with every request it makes.
- The server marks a piece of HTML that is meant for the page with `X-Xon-Fragment: 1`. An answer without that mark is shown as plain text, never as HTML.

Any server language works.

## Security

- HTML can only call the functions your script offered with `xon.use()`. It cannot reach anything else.
- Text is shown as text. A value from your data or from a visitor never becomes HTML by accident.
- **Markup can read on its own; it can only write when a person clicks or submits, and only to addresses the page allowed** (`xon.http.allowWrites()`).
- An answer from the server is treated as HTML only when the server marked it.
- XON runs under a strict Content Security Policy (`script-src 'self'`) and with Trusted Types. It never uses `eval`.

More in [docs/security.md](docs/security.md).

## Tools

All of them are plain node scripts in `tools/`, with no dependencies:

- `node tools/lint.js page.html` checks your markup: XON words and symbols, HTML, accessibility. Each problem comes with the fix.
- `node tools/add-component.js https://…/user-card.html` installs a component and checks its SHA-256.
- `node tools/vocab-build.js > xon.vocabulary.json` writes every attribute and symbol as one JSON file, for editors and other tools.

## Documentation

Start with [docs/index.md](docs/index.md). The most used pages:

- [docs/guide.md](docs/guide.md): the guide, level 1 to level 3
- [docs/words.md](docs/words.md): every plain word
- [docs/symbols.md](docs/symbols.md): every symbol, and which plain word it equals
- [docs/parts.md](docs/parts.md): the parts, and how to write one
- [docs/security.md](docs/security.md): the security model
- [docs/errors.md](docs/errors.md): every error message, by number
- [docs/debugging.md](docs/debugging.md): debug mode and the panel

## Browser support

Current versions of Chrome, Edge, Firefox and Safari. XON uses newer browser features (the native `<dialog>`, popovers, view transitions and others) when the browser has them, and falls back when it does not. See [docs/parts.md](docs/parts.md#what-xon-hands-over-to-the-browser).

## Sizes

`./build.sh` writes `dist/` and prints the size of every file, minified and gzipped.

## Licence

MIT. See [LICENSE](LICENSE).
