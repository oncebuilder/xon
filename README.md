<h1 align="center">⚡ XON</h1>

<p align="center">
  <strong>HTML that does things.</strong><br>
  Add plain-word attributes to ordinary HTML and the page reacts.<br>
  No build step. No dependencies. One script tag.
</p>

<p align="center">
  <a href="https://github.com/oncebuilder/xon/releases/latest"><img src="https://img.shields.io/github/v/release/oncebuilder/xon?label=release&color=brightgreen" alt="Latest release"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="MIT licence"></a>
  <img src="https://img.shields.io/badge/core-30%20KB%20gzip-informational" alt="Core size: 30 KB gzip">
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
- ⚡ **Fast.** XON is the fastest or tied for fastest at list work in Chrome, Firefox and WebKit, both in script time and with paint included. In a local run of js-framework-benchmark's runner it placed 2nd of 8 by total time, after vanillajs. Creating 1,000 rows takes 5–14× less script time than Alpine, htmx or petite-vue, and 1.8× less total time than petite-vue in Chrome. See [Speed](#-speed).
- 🪶 **Small core, parts on demand.** The core stays small; extra features download only when a page uses them.
- 🔒 **Secure by default.** Markup can only call what your script offered, and can only write when a person clicks or submits. Works under a strict Content Security Policy and Trusted Types.
- ♿ **Accessible by default.** XON sets the ARIA states, manages focus and respects "reduce motion".
- 🖥️ **Server-first.** Your server sends HTML; XON puts pieces of it in place. Any server language.
- 🔣 **A short syntax when you want it.** Every plain word has a compact symbol form inside `data-xon`.

## 📦 Installation

### CDN

```html
<script src="https://cdn.jsdelivr.net/gh/oncebuilder/xon@2.2.0/dist/xon.min.js" defer></script>
```

Parts load from the `parts/` folder next to the core automatically, so the CDN needs nothing else.

### Download

Download the [latest release](https://github.com/oncebuilder/xon/releases/latest) and copy the `dist/` folder to your site:

```bash
curl -L -o xon.zip https://github.com/oncebuilder/xon/archive/refs/tags/v2.2.0.zip
unzip xon.zip && cp -r xon-2.2.0/dist ./xon
```

```html
<script src="/xon/xon.min.js" defer></script>
```

Keep `dist/parts/` next to `xon.min.js` — that is where the core finds its parts.

### Boot build (optional)

For the smallest download before the page starts, use `xon.boot.min.js` instead of `xon.min.js`. It is about 5.6 KB (gzip) and only listens and queues. The rest of XON, the engine, follows from `dist/parts/` once the page is idle, or with `data-engine="use"` only when the page first needs it:

```html
<script src="/xon/xon.boot.min.js" defer></script>
```

Your pages stay the same, and so do your scripts: every function of the API is there from the first moment (calls are queued and made on the engine; a function that returns a value gives its answer after `xon.ready()`), and `xon.ready()` works on both builds. See [Boot build](docs/parts.md#boot-build) for how it works and what you give up.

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

Twelve accessible components ship with XON: tabs, accordion, dialog, menu, toast, tooltip, combobox, multiselect (several values, with chips), date, countdown, pagination and table. See [docs/ui.md](docs/ui.md). Lists that people reorder by dragging or with the keyboard: `data-sortable` ([docs/sortable.md](docs/sortable.md)).

XON lives next to other libraries: values that are not XON's (Bootstrap's `data-toggle="tab"`, `data-show="#panel"`) are left alone, and `data-xon-words="off"` or `xon.config({ words: 'scoped' })` keeps the plain words out of another library's markup ([docs/guide.md](docs/guide.md#6-using-xon-with-other-libraries)).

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
| sortable (`xon.sortable.min.js`) | reorder a list or table rows by dragging or with the keyboard, announced to screen readers | `data-sortable` |
| virtual (`xon.virtual.min.js`) | very long lists that only draw the rows on screen | `data-virtual`, `data-table-virtual` |
| lint (`xon.lint.min.js`) | checks your markup and tells you how to fix it | `xon.validate()` |
| devpanel (`xon.devpanel.min.js`) | a panel that shows what XON is doing on the page | debug mode (`data-debug`) |

More in [docs/parts.md](docs/parts.md).

## 📊 Speed

What holds across every measurement we made of XON 2.1.1, on one desktop machine with a local server:

- **Lists: fastest or tied for fastest.** This holds in script time (Chrome 143) and in total time including paint (Chrome 143, Firefox 132, WebKit 18.2). It also holds in a local run of [js-framework-benchmark](https://github.com/krausest/js-framework-benchmark)'s own runner, where XON placed **2nd of 8** by total time (weighted geometric mean 1.06), after vanillajs (1.00) and ahead of Solid (1.08). By script time alone it was 3rd, just behind Solid (1.88 against 1.80). That was a local run (Chrome 143, software paint), not the published table.
- **Pages with many server-rendered elements start fast.** 10,000 interactive elements are ready in 18.6 ms of script time in Chrome, against Solid's 56.9 ms. Until painted, XON is fastest in all three browsers: 2.1–7.0× sooner than petite-vue.
- **The leads shrink once paint is counted.** In script time the list leads are 1.5–1.9×. In total time every list row is within 1.4× of the fastest other library: creating 1,000 rows is 1.19× faster than Solid in Chrome, 1.38× in Firefox, and 1.11× faster than Lit in WebKit.

Script time in Chrome 143, median of 7 cold pages, CPU 1x. Each row compares XON with the fastest of Alpine, petite-vue, htmx, Vue, React, Preact, Solid, Lit and Next.js; a difference under 1.5× counts as a tie. The "With paint" column is the total time until the next frame is drawn, XON against the fastest of petite-vue, Solid, Lit and Preact, in Chrome / Firefox / WebKit. Method, every scenario at 1× and 4×, and all caveats are in [bench/RESULTS.md](bench/RESULTS.md).

| Scenario | XON 2.1.1 (script) | XON boot build (script) | Fastest other (script) | Result (script) | With paint: Chrome / Firefox / WebKit |
| --- | ---: | ---: | --- | --- | --- |
| Create 1,000 rows | 18.5 ms | 18.2 ms | Vue 30.1 ms | fastest, 1.6× | fastest (1.19×) / fastest (1.38×) / fastest (1.11×) |
| Replace 1,000 rows | 17.9 ms | 17.1 ms | Solid 30.3 ms | fastest, 1.7× | fastest (1.12×) / fastest (1.13×) / fastest (1.13×) |
| Append 1,000 rows | 9.66 ms | 9.55 ms | Solid 14.8 ms | fastest, 1.5× | tie (Solid 1.10× faster) / tie / tie |
| Update every 10th row | 1.28 ms | 1.19 ms | petite-vue 1.25 ms | tie | tie / tie (Solid 1.11× faster) / tie |
| Swap two rows | 1.03 ms | 1.21 ms | htmx 1.36 ms | tie (fastest) | fastest (1.14×) / tie / fastest (1.13×) |
| Remove one row | 0.64 ms | 0.56 ms | htmx 0.68 ms | tie (fastest) | tie / tie / tie |
| Page with 10,000 elements: ready | 18.6 ms | 7.5 ms + engine in idle time | Solid 56.9 ms | fastest, 3.1× | fastest (2.1×) / fastest (7.0×) / fastest (2.2×) |
| First click, last of 10,000 elements | 0.21 ms | 0.08 ms (idle engine) · 23 ms (engine on use) | petite-vue 0.14 ms | tie · boot on use behind | tie / fastest / tie |
| 10,000 writes shown by 100 elements | 3.79 ms | 6.33 ms | Lit 7.19 ms | fastest, 1.9× | fastest (1.61×) / tie / **behind Lit 3.7×** |
| Empty page: eval + start | 15.8 ms | 5.8 ms | Preact 5.2 ms | core behind 3.1× · boot tied | tie / behind 2.2× / behind 1.19× |
| Navigation, pointer resting on link | 4.68 ms | 4.75 ms | htmx + preload 11.6 ms | fastest, 2.5× | not measured |
| Memory after 200 list cycles | 1.59 MB | 1.63 MB | Preact 1.35 MB | tie | js-framework-benchmark (local run): 5th of 8 |
| Download, list page (gzip) | 30.0 KB | 5.6 KB boot (+30.5 KB engine when needed) | petite-vue 6.9 KB | behind 4.3× | |

Against XON 2.0.1 in the same session (script time), 2.1.1 takes 6× less time to update every 10th row (8.11 to 1.28 ms) and 5× less to swap rows. It makes 10,000 elements ready 3.7× sooner. The first click on the last of 1,000 elements dropped from 6.0 ms to 0.28 ms. With paint counted, most of this is not visible to a user: updating every 10th row takes about 36 ms to paint in Chrome with any library.

Where XON is behind:
- **Download:** the core is 30 KB gzip, against 7–17 KB for petite-vue, Preact, Lit and htmx. In the local js-framework-benchmark run, XON is 7th of 8 on size and first paint.
- **Empty-page start of the default core:** 15.8 ms of script time against 5.2 ms for Preact. With paint it is 2.2× behind in Firefox and 1.19× behind in WebKit, and tied in Chrome. The boot build starts tied with the fastest.
- **Memory:** 5th of 8 in the local js-framework-benchmark run. Solid, Preact, Lit and vanillajs use less.
- **Rows lost with paint:** in WebKit, 10,000 writes shown by 100 elements take 27.6 ms against Lit's 7.5 ms (a tie in script time; a noisy row). In Firefox, updating every 10th row is 1.11× behind Solid. In WebKit, the boot build's first click on the last of 10,000 elements takes 11.2 ms against 7.5–10.5 ms for the others.
- **Boot build with `data-engine="use"`:** the first click must fetch and start the engine. That took 23–29 ms on this machine, and takes more on a slow network or phone.

All numbers come from one machine with a local server; start-up numbers of a few milliseconds varied by up to 3× between sessions.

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
| `node tools/lint.js page.html` | checks XON words and symbols, HTML and accessibility; every problem comes with the fix (`--json` for editors, CI and AI assistants) |
| `node tools/add-component.js https://…/user-card.html --sha256 …` | installs a component and checks its SHA-256 |
| `node tools/vocab-build.js > xon.vocabulary.json` | every attribute and symbol as one JSON file, for editors and tools |
| `node tools/schema-build.js` | the JSON Schema `dist/xon.schema.json`: every attribute, symbol and setting |

**Writing XON with an AI assistant?** Point it at [AGENTS.md](AGENTS.md) (the rules, the cheat sheet, the common mistakes and copy-ready patterns) and let it check its work with `node tools/lint.js --json`. [llms.txt](llms.txt) and [llms-full.txt](llms-full.txt) hold the docs in the [llmstxt.org](https://llmstxt.org) format.

## 📚 Documentation

Start with [docs/index.md](docs/index.md). The most used pages:

| Page | About |
| --- | --- |
| [docs/guide.md](docs/guide.md) | the guide, level 1 to level 3 |
| [docs/words.md](docs/words.md) | every plain word |
| [docs/symbols.md](docs/symbols.md) | every symbol, and which plain word it equals |
| [docs/parts.md](docs/parts.md) | the parts, and how to write one |
| [docs/ui.md](docs/ui.md) | the twelve official components |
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
