# Wireframes: a site from plain files

The part **wireframes** (`parts/xon.wireframes.js`, new in 2.2.0) shows a page as a list of files. You write layer
files with real names in a folder `layers/` and one small `wireframes.json` that says which layers make which page.
XON reads it in the browser and swaps layers on a click. No tool is needed.

The ten-minute guide, with every file typed out, is [A site from plain files in ten minutes](site-in-ten-minutes.md); this page is the reference.

## Use it

The page has no markup to trigger a part, so the part is included with a script tag. The simplest way is the joined
file `dist/xon.site.min.js` (`xon.min.js` followed by the part):

```text
<script src="/xon.site.min.js" defer></script>
```

or the two files, the part after the core: `<script src="/xon.min.js" defer></script>` and
`<script src="/parts/xon.wireframes.min.js" defer></script>` (`xon.part('wireframes')` also loads it from the parts folder).

## wireframes.json

```json xon-ref=sample file=wireframes.json
{ "layout": ["nav.html", "@page", "footer.html"],
  "pages": { "/": ["home.html"], "/about": ["about.html"],
             "/counter": { "title": "Counter", "layers": ["counter.html", "counter.js"] } } }
```

- A **name** is a file in `layers/` (`.html`, `.css`, `.js`, and `.php` where a server runs it). Letters, digits, `-`, `_`, `.` and folders; no space. A layer may be in a folder of `layers/` and is listed with the folder: `layers/guides/brewing.html` is listed as `guides/brewing.html`.
- `layout` is what every page has around it; `@page` is where the page's own layers go. A page may have its own `layout`.
- An **address** (a key of `pages`) may be written `/about`, `/about/` or `/about.html`; `/index.html` is `/`. That is about the keys of `pages` only. **Links in layers** are written `/about.html` (`/guides/brewing.html`), because on a bare file host `/about` is a 404; write `/about` only when your host also answers it. The page file of a sub-section is a copy of `index.html` too: `guides/brewing.html` for `/guides/brewing`.
- The title is `title`, else the first `<h1>`. Optional: `description`, and `"preload": true` (fetch a page's layers while the pointer rests on its link).
- A site in a sub-folder says so once: `<meta name="xon-base" content="/folder/">` in the head.
- An unknown key, a layout that is one string and a layout without `@page` are reported (XON942 to XON944). In a sub-folder, `wireframes.json` stays as it is; a page name that starts with the folder is reported once (XON948).

### Every key

| Key | Where | What it is |
| --- | --- | --- |
| `layout` | top level, or in a page | list of layer names; `@page` marks where the page's own layers go |
| `pages` | top level | object: an address (`/`, `/about`) to a list of layers, or to an object with the keys below |
| `preload` | top level | `true` fetches a page's layers while the pointer rests on its link; off unless written |
| `title` | in a page | the page title; else the text of the first `<h1>` |
| `description` | in a page | the `<meta name="description">` (written by every level; at level 0 the part sets it when the page is shown, and a page without `description` keeps the one in `index.html`, or has none) |
| `layers` | in a page | list of layer names, the page's own |
| `@page` | in a `layout` list | the place of the page's own layers (exactly one) |

Any other key is reported and ignored (XON942).

## The three levels

| | Level 0: just files | Level 1: `php wireframes.php` | Level 2: Xonry |
| --- | --- | --- | --- |
| Without JavaScript | one line | everything | everything |
| Search engines | those that run JavaScript | everything | everything |
| A real 404 status | only if your host sends it | only if your host sends it | yes |

Level 1 is the optional tool `tools/wireframes.php` (`php wireframes.php [site-folder]`): it reads `index.html`, `wireframes.json` and `layers/`, checks them and names the file of each mistake, and writes every page complete into `publish/` (the only thing it writes; running it twice writes the same bytes; a `publish/` it did not make is refused). A `.php` layer is refused: it needs Xonry. Level 2 needs a Xonry version with the wireframes level.

## What is public

Everything you upload: `wireframes.json`, `layers/` and every other file of the folder. A page that is not for everyone is not in the folder you upload.

## Check and favicon

- Lint the shell and the layers separately: `node tools/lint.js index.html` reports `a11y/page-h1` and `a11y/page-main` every time, as expected for the index.html of a wireframes site (its `<body>` holds a `<noscript>`; the `<h1>` and `<main>` come from the layers). Lint layers with `--fragment` (`node tools/lint.js --fragment layers/home.html`).
- Visitors ask for `/favicon.ico`; with none, the browser console shows one 404 line on first load. It is harmless; add a `favicon.ico` beside `index.html` to remove it.

## Limits, said plainly

- At level 0 a visitor without JavaScript sees one line, and a search engine that does not run JavaScript sees the same.
- Pages made from data (one layer for many addresses, a list of products) are not there yet: every page is written in `wireframes.json`.
- At level 0 every page file is a copy of `index.html`; a change in the shared head means making the copies again (level 1 does it).
- A real 404 status needs level 2 or a host that sends one.
- Names: letters, digits, `-`, `_`, `.`, folders; no space; the ending is `.html`, `.css`, `.js` (or `.php` at level 2). A layer waits at most 8 seconds.
- Not tried: Safari/WebKit and a real screen reader.

## What the part does to the page

- Every layer is inserted with `xon.dom.setHTML` at the level `template`: the site's own markup stays, but `<script>`, `on...` handlers, `srcdoc` and script URLs are removed (XON947 says so when a layer has one). Put code in a listed `.js` file and write `data-on-click`.
- A listed `.js` runs once, before its layer is shown, and what it keeps (`xon.data`) stays while the visitor moves between pages (a count of 5 is still 5 after a visit to another page and back).
- A layer is shown as written before the script runs (and stays so with JavaScript off). Write the starting value in a `data-text` element (`<strong data-text="counter.clicks">0</strong>`) and put `hidden` on a `data-if` element that starts false (`<p data-if="counter.clicks > 0" hidden>`); otherwise a visitor sees an empty count and both lines at once until the script has run.
- Listed `.js` and `.css` files are loaded by `xon.requireScript` and `xon.loadStyle`: same site only, so `script-src 'self'; style-src 'self'` and Trusted Types need no exception. Every file is asked with `cache: 'no-cache'`: after an edit you upload the file and do nothing else.
- It adds `<main id="page" data-wireframe="/about" tabindex="-1">`, `aria-current="page"` on links to the page shown, `data-wireframe-style` on listed style sheets, and an invisible `<div id="xon-announcer" aria-live="polite">` that says the new title. Focus moves to `#page` after a click; Back and Forward restore the scroll.
- A page that is already complete (`<main data-wireframe>`, written by the wireframes tool or by Xonry) fetches no layers (it still reads `wireframes.json` once on load); the part only takes over clicks. `data-wireframe="false"` on a link, or on an element around links, keeps them ordinary links.
- A layer that is missing, or a `wireframes.json` that cannot be read, is said in the page area and in the console (XON940, XON946); a click then becomes a normal page load. A layer that takes more than 8 seconds does the same (XON945).
- `xonroutechange` is sent on `window` each time a page has been shown (`detail.path`; `detail.first` for the first one).

`layers/` is public and must be writable only by the owner: its files are inserted as the site's own markup.
