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
- **Page metadata lives in `wireframes.json`, never in a layer** (2.2.1). A page written as an object may have `title`, `description`, `keywords`, `image` (the share picture: `/img/share.jpg`, or a full `https://` address) and `robots` (each text in `" "`). The top-level `"url": "https://example.com"` is the address of the home page: with it every page gets its canonical link, `og:url` and an absolute `og:image`. The part sets `<title>`, `description`, `keywords`, `robots`, `og:title`, `og:description`, `og:image`, `og:url` and the canonical link in the head on every page change, with `setAttribute` (a value is never read as HTML), removes what the previous page set, and gives a page without a value the tag `index.html` has, or none. One tag of each kind, never two. A value that is not text, an image that is not an address, or a `url` that is not the home page address is left out and XON950 says so. Without `url` there is no canonical, no `og:url` and no relative `og:image`.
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
| `url` | top level | the home page address (`https://example.com`): canonical link, `og:url`, absolute `og:image`, and `sitemap.xml` at levels 1 and 2 |
| `keywords` | in a page | the `<meta name="keywords">` |
| `image` | in a page | the share picture (`og:image`): `/img/share.jpg` or a full `https://` address |
| `robots` | in a page | the `<meta name="robots">` (`noindex` also keeps the page out of `sitemap.xml`) |
| `layers` | in a page | list of layer names, the page's own |
| `@page` | in a `layout` list | the place of the page's own layers (exactly one) |

Any other key is reported and ignored (XON942).

## The three levels

| | Level 0: just files | Level 1: `php wireframes.php` | Level 2: Xonry |
| --- | --- | --- | --- |
| Without JavaScript | one line | everything | everything |
| Search engines | those that run JavaScript | everything | everything |
| A real 404 status | only if your host sends it | only if your host sends it | yes |

Level 1 is the optional tool `tools/wireframes.php` (`php wireframes.php [site-folder]`): it reads `index.html`, `wireframes.json` and `layers/`, checks them and names the file of each mistake, and writes every page complete into `publish/` (the only thing it writes; running it twice writes the same bytes; a `publish/` it did not make is refused). It writes the metadata of each page (`title`, `description`, `keywords`, `robots`, `og:*`) into its head, escaped, one tag of each kind (a tag `index.html` has for the same kind is replaced when the page has its own value), and, when `wireframes.json` has `"url"`, the canonical link, `og:url` and `publish/sitemap.xml` (pages in the order of the file, without `/404` and without `noindex`; a `sitemap.xml` you wrote is copied instead). Without `url` it prints one line saying so. A `<script>` written in a layer is written at the end of the complete page, just before `</body>`, in the order level 0 runs them (the layout's layers first, then the page's own), so it finds every element of the page, also those after it, as at level 0 (no error; in a page that has such a script the tool takes `defer` and `async` off the XON script of the head, `xon.site.min.js`, so XON exists when the script runs; your own scripts keep theirs); when `index.html` has a `Content-Security-Policy` meta with a `script-src`, the tool adds the sha256 of every script written in a layer (of this page and of the other pages, which a click or Back shows under this page's policy) to that `script-src` in the pages it writes, never in your files, and never when the policy allows `'unsafe-inline'`. Only static `.html` layers are hashed: what a `.php` layer prints (level 2) gets no hash, so a query value in it can never run under a strict policy. A policy that has only `default-src` gets a `script-src` with the same sources plus the hashes (script-src falls back to default-src); the hash is written for the text with its line breaks as the browser parses it (LF) and as the part sets it (CRLF), so a layer saved with Windows line endings works too. Under enforced Trusted Types a script written in a layer runs in the page opened by its address, not after a click (XON951 says so; XON adds no `createScript`). `on...=` and a script that is not plain JavaScript still stop the tool. A page address with a `.` or `..` part (also written `%2e`), a `\` or a control character stops the tool (level 2 leaves that page out, also of `/sitemap.xml`), and a layer or site file that is a symbolic link to a file outside the folder stops it too: the tool writes only inside `publish/`. A `.php` layer is refused: it needs Xonry. Level 2 needs a Xonry version with the wireframes level; with the 2.2.1 level (the Xonry patch of this release) it writes the same tags and answers `/sitemap.xml` from the same listed pages, and a script or style sheet a layer names must also pass the project's public rules (a file under `data/` or `vendor/` counts as missing: that page alone answers 500 with the file name).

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

- A script is what an ordinary page parses as one, at all three levels: a script tag inside a `<textarea>`, an attribute value, a `<template>`, `<noscript>`, `<title>`, `<xmp>`, `<style>` or a comment stays text and never runs; one inside `<svg>` (also its `<title>`) or `<select>` runs, as on any page. A page address in `wireframes.json` with a `.` or `..` part (also `%2e`), a `\` or a control character is left out (XON950), as the tool and Xonry do.
- Every layer is inserted with `xon.dom.setHTML` at the level `template`: the site's own markup stays, but `on...` handlers, `srcdoc` and script URLs are removed (XON947 says so; XON's way is `data-on-click`). **A `<script>` written in a layer runs** (2.2.1), as on an ordinary page: after the layer is in the page (the elements below it are there, and the code is run exactly as written, HTML comments in it included), in the order it stands (the layout's layers first, then the page's own), every time the layer is shown (not twice for one showing), as a real script element, so the site's own Content-Security-Policy applies to it. Where the policy forbids inline scripts (or Trusted Types is enforced) the browser blocks it and XON reports one message, XON951, naming the layer: move the code into a file and name it with `<script src="/layers/name.js" defer></script>`, or allow it in the policy. A script tag the browser reads as text (inside a `<textarea>`, an attribute value, a `<template>`, `<noscript>`, `<title>`, `<style>` or a comment) stays text and never runs, at every level, exactly as on an ordinary page. This holds for the layers of this part only; `xon.dom.setHTML` and `data-load-into` still remove scripts.
The layer below shows `The script ran` once its page is shown (with a policy that allows inline scripts, or at level 1 and 2 where the tool adds the hash):

```html xon-ref=inline file=layers/hello.html
<h1>Hello</h1>
<p id="hi">Waiting</p>
<script>document.getElementById('hi').textContent = 'The script ran';</script>
```

- **A layer names its own files** (2.2.1): `<script src="/layers/counter.js" defer></script>` and `<link rel="stylesheet" href="/layers/counter.css">` may stand anywhere in a layer (only `src`, `href`, `media`, `defer`, `async` are read; `type="module"` is not; a script with code between the tags is the one written in the layer above). The part takes the tag out of the text, and loads the file when a page that uses the layer is shown: sheets at once, scripts one after the other in the order of the layers and of the tags, just after the layer is in the page (so a script finds the elements the layer holds; a script listed in `wireframes.json` still runs before); each address once per visit, also when two layers name it, or `wireframes.json` lists it too, or `index.html` links it. The address starts with `/` (with the folder in a sub-folder site: `/mysite/layers/x.js`), has only letters, digits, `- _ .` and `/`, and ends `.js` or `.css`. Anything else (another site, `//`, `data:`, `javascript:`, no leading `/`, `..`, a query) is not loaded and XON949 says so; a style sheet from another site (a web font) goes into `index.html`. A named file that is missing is reported like a missing layer (XON946, naming the layer and the file). Listing `.js` and `.css` in `wireframes.json` keeps working.
- A listed `.js` runs once, before its layer is shown, and what it keeps (`xon.data`) stays while the visitor moves between pages (a count of 5 is still 5 after a visit to another page and back).
- A layer is shown as written before the script runs (and stays so with JavaScript off). Write the starting value in a `data-text` element (`<strong data-text="counter.clicks">0</strong>`) and put `hidden` on a `data-if` element that starts false (`<p data-if="counter.clicks > 0" hidden>`); otherwise a visitor sees an empty count and both lines at once until the script has run.
- Listed `.js` and `.css` files are loaded by `xon.requireScript` and `xon.loadStyle`: same site only, so `script-src 'self'; style-src 'self'` and Trusted Types need no exception. Every file is asked with `cache: 'no-cache'`: after an edit you upload the file and do nothing else.
- It adds `<main id="page" data-wireframe="/about" tabindex="-1">`, `aria-current="page"` on links to the page shown, `data-wireframe-style` on listed style sheets, and an invisible `<div id="xon-announcer" aria-live="polite">` that says the new title. Focus moves to `#page` after a click; Back and Forward restore the scroll.
- A page that is already complete (`<main data-wireframe>`, written by the wireframes tool or by Xonry) fetches no layers (it still reads `wireframes.json` once on load); the part only takes over clicks.
- **The part does nothing on an ordinary page** (2.2.1): it looks once after the page is parsed and starts only when the body holds `<main data-wireframe>` or holds nothing but `<noscript>`, `<script>`, white space and comments (the `index.html` of this guide). On any other page that loads `xon.site.min.js` there is no request for `wireframes.json` and no message. A level 0 `index.html` with a skip link or header in the body is therefore left as written: put that content into a layout layer. `data-wireframe="false"` on a link, or on an element around links, keeps them ordinary links.
- A layer that is missing, or a `wireframes.json` that cannot be read, is said in the page area and in the console (XON940, XON946); a click then becomes a normal page load. A layer that takes more than 8 seconds does the same (XON945).
- `xonroutechange` is sent on `window` each time a page has been shown (`detail.path`; `detail.first` for the first one).

`layers/` is public and must be writable only by the owner: its files are inserted as the site's own markup.
