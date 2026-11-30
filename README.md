<h1 align="center">⚡ XON</h1>

<p align="center">
  <strong>HTML that does things.</strong><br>
  Add plain-word attributes to ordinary HTML and the page reacts.<br>
  No build step. No dependencies. One script tag.
</p>

<p align="center">
  <a href="https://github.com/oncebuilder/xon/releases/latest"><img src="https://img.shields.io/github/v/release/oncebuilder/xon?label=release&color=brightgreen" alt="Latest release"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="MIT licence"></a>
  <img src="https://img.shields.io/badge/core-27%20KB%20gzip-informational" alt="Core size: 27 KB gzip">
  <img src="https://img.shields.io/badge/build%20step-none-success" alt="No build step">
  <img src="https://img.shields.io/badge/tests-1470%20passing-success" alt="1470 tests passing">
  <a href="https://github.com/oncebuilder/xon/issues"><img src="https://img.shields.io/github/issues/oncebuilder/xon" alt="GitHub issues"></a>
  <a href="https://github.com/oncebuilder/xon/stargazers"><img src="https://img.shields.io/github/stars/oncebuilder/xon?style=social" alt="GitHub stars"></a>
</p>

<p align="center">
  <a href="#-why-xon">Why XON</a> •
  <a href="#-installation">Installation</a> •
  <a href="#-quick-start">Quick start</a> •
  <a href="#-examples">Examples</a> •
  <a href="#-three-levels">Three levels</a> •
  <a href="#-parts">Parts</a> •
  <a href="#-speed">Speed</a> •
  <a href="#-security">Security</a> •
  <a href="#-documentation">Docs</a>
</p>

<p align="center">
  <a href="https://xonjs.com">🌐 Website</a> •
  <a href="docs/index.md">📚 Documentation</a> •
  <a href="bench/RESULTS.md">📊 Benchmark</a> •
  <a href="https://github.com/oncebuilder/xon/issues/new">🐛 Report a bug</a>
</p>

---

## ✨ Why XON?

XON lets you build interactive pages with the HTML you already know. A button that opens a menu, a link that loads a page without a reload, a form that shows the server's answer, a list that follows your data — each one is a single attribute.

- 🧩 **Plain words first.** `data-toggle`, `data-load-into`, `data-each`, `data-show-result-in` — attributes that say what they do. Valid HTML, works without JavaScript where it can.
- ⚡ **Fast.** Among ten libraries measured, XON is the fastest or tied for fastest at building lists, and 3.5–15× faster than Alpine, htmx and petite-vue on list work. See [Speed](#-speed).
- 🪶 **Small core, parts on demand.** The core stays small; extra features download only when a page uses them.
- 🔒 **Secure by default.** Markup can only call what your script offered, and can only write when a person clicks or submits. Works under a strict Content Security Policy and Trusted Types.
- ♿ **Accessible by default.** XON sets the ARIA states, manages focus and respects "reduce motion".
- 🖥️ **Server-first.** Your server sends HTML; XON puts pieces of it in place. Any server language.
- 🔣 **A short syntax when you want it.** Every plain word has a compact symbol form inside `data-xon`.

## 📦 Installation

### CDN

```html
<script src="https://cdn.jsdelivr.net/gh/oncebuilder/xon@2.0.1/dist/xon.min.js" defer></script>
```

Parts load from the `parts/` folder next to the core automatically, so the CDN needs nothing else.

### Download

Download the [latest release](https://github.com/oncebuilder/xon/releases/latest) and copy the `dist/` folder to your site:

```bash
curl -L -o xon.zip https://github.com/oncebuilder/xon/archive/refs/tags/v2.0.1.zip
unzip xon.zip && cp -r xon-2.0.1/dist ./xon
```

```html
<script src="/xon/xon.min.js" defer></script>
```

Keep `dist/parts/` next to `xon.min.js` — that is where the core finds its parts.

### npm

Coming soon. Until then, use the CDN or the download.

## 🚀 Quick start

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

## 📖 Examples

### Counter

```html xon-example=readme-counter
<p>Clicked <strong id="count" data-text="counter.clicks"></strong> times.</p>
<button type="button" id="add" data-on-click="addOne">Add one</button>
```

```js xon-example=readme-counter
xon.data('counter', { clicks: 0 });
function addOne() { xon.data('counter').clicks++; }
xon.use(addOne);
```

```text xon-expect=readme-counter
text #count = 0
click #add
text #count = 1
click #add
text #count = 2
```

### Live form fields

```html xon-example=readme-model
<label for="name">Name</label>
<input id="name" data-model="user.name">
<p>Hello, <strong id="hello" data-text="user.name"></strong>.</p>
```

```js xon-example=readme-model
xon.data('user', { name: 'Ada' });
```

```text xon-expect=readme-model
text #hello = Ada
fill #name Grace
text #hello = Grace
```

### Components

Write a component once as an HTML file — the file name is the tag name:

```html
<!-- components/price-box.html -->
<div class="box">
  <h3>{title}</h3>
  <p class="price">{price}</p>
  <slot></slot>
</div>
```

Use it anywhere:

```html
<price-box title="Starter" price="£9">Good for one site.</price-box>
```

Ten accessible components ship with XON: tabs, accordion, dialog, menu, toast, tooltip, combobox, date, pagination and table. See [docs/ui.md](docs/ui.md).

More examples in the [guide](docs/guide.md) — every one of them runs as a test before each release.

## 🎚️ Three levels

You can stop at any level. Each one is a different spelling of the same engine, so you can mix them on one page.

| Level | You write | Example |
| --- | --- | --- |
| 1. Plain words | attributes that say what they do | `data-toggle="menu"`, `data-text="cart.count"`, `data-load="/news"` |
| 2. Your own functions | a function in your script, named in the HTML | `data-on-click="addToCart"` and `xon.use(addToCart)` |
| 3. Symbols | one compact attribute, `data-xon` | `data-xon="@click#get:/news~>#list\|append"` |

| Symbol | Means |
| --- | --- |
| `@` | event |
| `$` | call a function |
| `#` | load or include |
| `~>` | target |
| `~/` | route |
| `\|` | how to insert |
| `.` | modifier |
| `:` | binding |
| `%` | template |
| `&` | classic forms |

The guide goes through the levels in order: [docs/guide.md](docs/guide.md). Every symbol and its plain-word twin: [docs/symbols.md](docs/symbols.md).

## 🧱 Parts

The core file is small and stays small. Everything optional is a **part**: a separate file in the folder `parts/` next to the core. The first time your page uses an attribute or a tag that belongs to a part, XON downloads that one file. A page that never uses it never downloads it — you do nothing to make this work.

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

## 📊 Speed

XON 2.0.1, measured in Chrome 143, cold pages, median of 7 runs (other library ÷ XON; under 1.5× counts as a tie). Full method, all scenarios and caveats: [bench/RESULTS.md](bench/RESULTS.md).

| Scenario | XON | Faster than | Tie | Slower than |
| --- | ---: | --- | --- | --- |
| Create 1,000 rows | 28.2 ms | Alpine 12×, htmx 5.7×, petite-vue 3.6×, Preact 1.9×, React 1.7×, Lit 1.6× | Vue, Solid | — |
| Replace 1,000 rows | 25.3 ms | Alpine 10×, htmx 7.7×, petite-vue 3.8×, Lit 2.6×, React 1.8×, Preact 1.7× | Vue, Solid | — |
| Append 1,000 rows | 18.2 ms | Alpine 17×, htmx 5.7×, petite-vue 5.2×, Vue 1.55× | React, Preact, Lit, Solid | — |
| Swap two rows | 5.0 ms | React 16×, petite-vue 5.4×, Alpine 4.3×, Vue 2.1×, Preact 2.0× | Solid | htmx, Lit |
| Page with 10,000 elements ready | 67 ms | Vue 4.3×, htmx 2.9×, Alpine 2.9× | React, petite-vue, Preact, Lit, Solid | — |
| Navigation, pointer resting on link | 5.4 ms | htmx 2.4× | — | — |
| Update every 10th row | 8.5 ms | htmx 4.3× | Vue, Preact, React | petite-vue, Solid, Alpine, Lit |
| Download, list page (gzip) | 27 KB | Vue, React | Solid, Alpine | htmx, Lit, Preact, petite-vue |
| Memory after 200 list cycles | 2.05 MB | Vue | petite-vue, Alpine, React, Lit, Solid, htmx | Preact |

Where XON is behind today: updating scattered rows, empty-page start-up against Preact and Solid, and download size. These are the targets for the next release.

## 🔒 Security

- HTML can only call the functions your script offered with `xon.use()`. It cannot reach anything else.
- Text is shown as text. A value from your data or from a visitor never becomes HTML by accident.
- **Markup can read on its own; it can only write when a person clicks or submits, and only to addresses the page allowed** (`xon.http.allowWrites()`).
- An answer from the server is treated as HTML only when the server marked it with `X-Xon-Fragment: 1`.
- XON runs under a strict Content Security Policy (`script-src 'self'`) and with Trusted Types. It never uses `eval`.

More in [docs/security.md](docs/security.md).

## 🖥️ Server-first

Your server sends HTML, as it always did. XON asks for a piece of a page and puts it in place.

- XON sends `X-Xon-Request: 1` with every request it makes.
- The server marks a piece of HTML that is meant for the page with `X-Xon-Fragment: 1`. An answer without that mark is shown as plain text, never as HTML.

Any server language works.

## 🛠️ Tools

Plain node scripts in `tools/`, no dependencies:

| Command | What it does |
| --- | --- |
| `node tools/lint.js page.html` | checks XON words and symbols, HTML and accessibility; every problem comes with the fix |
| `node tools/add-component.js https://…/user-card.html --sha256 …` | installs a component and checks its SHA-256 |
| `node tools/vocab-build.js > xon.vocabulary.json` | every attribute and symbol as one JSON file, for editors and tools |

## 📚 Documentation

Start with [docs/index.md](docs/index.md). The most used pages:

| Page | About |
| --- | --- |
| [docs/guide.md](docs/guide.md) | the guide, level 1 to level 3 |
| [docs/words.md](docs/words.md) | every plain word |
| [docs/symbols.md](docs/symbols.md) | every symbol, and which plain word it equals |
| [docs/parts.md](docs/parts.md) | the parts, and how to write one |
| [docs/ui.md](docs/ui.md) | the ten official components |
| [docs/security.md](docs/security.md) | the security model |
| [docs/errors.md](docs/errors.md) | every error message, by number |
| [docs/debugging.md](docs/debugging.md) | debug mode and the panel |

## 🌍 Browser support

Current versions of Chrome, Edge, Firefox and Safari. XON uses newer browser features (the native `<dialog>`, popovers, view transitions and others) when the browser has them, and falls back when it does not. See [docs/parts.md](docs/parts.md#what-xon-hands-over-to-the-browser).

## 🧪 Development

```bash
./build.sh            # writes dist/ and prints every file's size
./build.sh --check    # fails if dist/ is not the build of the source
tests/run.sh all      # unit + browser tests on every build (needs Playwright)
```

## 🤝 Contributing

Issues and pull requests are welcome. Please run `tests/run.sh all` and `node tools/lint.js` on changed HTML before opening a pull request, and keep examples in the docs runnable — they are tests.

## 📄 Licence

MIT — see [LICENSE](LICENSE). Release notes are in [CHANGELOG.md](CHANGELOG.md).

<p align="center">Made with ❤️ for people who know HTML.</p>
<p align="center"><sub>If XON helps you, a ⭐ on GitHub helps others find it.</sub></p>
