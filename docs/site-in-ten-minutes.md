# A site from plain files in ten minutes

You need a text editor and one file: `xon.site.min.js`. It is in the `dist/` folder of this release (`dist/xon.site.min.js`, the XON core and the part wireframes in one file); copy it into an empty folder.

## 1. `index.html`: the head every page shares
```html xon-site=ten file=index.html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>My site</title>
<link rel="stylesheet" href="/style.css">
<script src="/xon.site.min.js" defer></script>
</head>
<body><noscript>This site needs JavaScript.</noscript></body>
</html>
```

The `<link>` line is your styling: write `style.css` beside `index.html` (for example `body { font-family: sans-serif; }`).
Put it here, in the head, not in `wireframes.json`: the browser then has the rules before it paints.
(A `.css` file listed in `wireframes.json` also works, for rules of one page; the first paint can then be unstyled for a moment.) Visitors also ask your site for `/favicon.ico`; if you have none, the
browser console shows one red 404 line. That is harmless; add a `favicon.ico` file beside `index.html` to remove it.

## 2. The layers: files in the folder `layers/`
A layer is a piece of a page. `layers/nav.html`
```html xon-site=ten file=layers/nav.html
<nav aria-label="Main">
  <a href="/">Home</a> <a href="/about.html">About</a>
</nav>
```
`layers/home.html`
```html xon-site=ten file=layers/home.html
<h1>Welcome</h1>
<p>This site is made of plain files.</p>
```
`layers/about.html`
```html xon-site=ten file=layers/about.html
<h1>About</h1>
<p>We write every layer by hand.</p>
```
`layers/footer.html`
```html xon-site=ten file=layers/footer.html
<footer><p>Made by hand.</p></footer>
```
Every address you write starts with `/`: `/about.html`, `/img/cat.jpg`.

## 3. `wireframes.json`: which layers make which page
```json xon-site=ten file=wireframes.json
{
  "layout": ["nav.html", "@page", "footer.html"],
  "pages": { "/": ["home.html"], "/about": ["about.html"] }
}
```
`layout` is what every page has around it (here a menu above and `layers/footer.html` below), and `@page` is where the
page's own layers go. The first `<h1>` of a page is its title. A list is always written in `[ ]`, even with one name.
Your page layers sit inside `<main id="page">` (style it if you like), and an invisible `<div id="xon-announcer">` tells
screen readers the new title after each click. A mistake in `wireframes.json` (a misspelt key such as `titel`, a layout
without `@page`) is reported in the browser console: press F12 when something looks wrong.
A page's title, description and share picture go here too, never in a layer: write the page as an object,
`"/about": { "title": "About us", "description": "Who we are.", "layers": ["about.html"] }`; with `"url": "https://example.com"` at the top they also give the canonical link.

## 4. Each page gets a file
Copy `index.html` and name the copy `about.html`. It goes beside `index.html`, not into `layers/`. That file is what
opens when someone types the address of the page or reloads it, which is why links are written `/about.html`. If your
host also answers `/about`, you may leave the ending out.
The copy for a page in a sub-section is in a folder: `guides/brewing.html` for `/guides/brewing`. A layer may be in a folder of `layers/` too, and is listed with it: `guides/brewing.html`.

## 5. Look at it
A site needs a web server. **Double-clicking `index.html` shows an empty page**, because a browser does not let a
page read other files from your disk. No server on your computer? Do step 6 and look at it online. If you have Python
or PHP, run `python3 -m http.server 8000` or `php -S localhost:8000` in the folder and open http://localhost:8000.

The menu stays and only the page changes. If a layer file is missing, the page area says which file. Clicking the link of the page you are on changes nothing (a counter keeps its count).

## 6. Put it online
Upload the folder to your address, `example.com`. That is all. After a change, upload the changed file.
In a sub-folder (`example.com/mysite/`) add `<meta name="xon-base" content="/mysite/">` to the head of `index.html`
and write the folder in front of every address in `index.html` and in your layers: `/mysite/about.html`, `/mysite/style.css`. `wireframes.json` stays exactly as it is: its page names are still `/` and `/about` (and the layer names have no folder either). A page name that carries the folder (`/mysite/about`) is reported once in the browser console.

## 7. A layer that does something
`layers/counter.html` names its own script, `layers/counter.js`, with an ordinary tag
```html xon-site=ten file=layers/counter.html
<script src="/layers/counter.js" defer></script>
<h1>Counter</h1>
<p>Clicked <strong data-text="counter.clicks">0</strong> times.</p>
<button type="button" data-on-click="addOne">Add one</button>
```
```js xon-site=ten file=layers/counter.js
var counter = xon.data('counter', { clicks: 0 });
function addOne() { counter.clicks++; }
xon.use(addOne);
```
In `wireframes.json` add the page `"/counter": ["counter.html"]`, in `nav.html` the link
`<a href="/counter.html">Counter</a>`, and make the copy `counter.html` as in step 4. Count to three, go to About and
come back: it still says three.

A named script is loaded once, only when a page that uses the layer is shown, from your own site only (a `<link rel="stylesheet" href="/layers/counter.css">` works the same way); it offers functions (`xon.use`) and the layer calls them through its attributes (`data-on-click`). A `<script>` with code written inside a layer runs too, each time the layer is shown; if your site's policy forbids inline scripts, one message says so: name a file instead. An `onclick` is taken out. The event `xonroutechange` is sent each time a page has been shown.

A layer is shown as written before the script runs, and stays so with JavaScript off. That is why the counter has its
starting value, `0`, inside the `data-text` element, and why an element shown only by a condition starts with `hidden`:
`<p data-if="counter.clicks > 0" hidden>You clicked.</p>`. What a script keeps with `xon.data` stays
while the visitor moves between pages; a named script itself runs once.

## 8. For search engines and visitors without JavaScript
So far the browser builds each page, so a visitor without JavaScript and most search engines see only the line
in `index.html`. One command writes every page out complete: put `wireframes.php` (the file `tools/wireframes.php` of this release) into your
folder, run `php wireframes.php`, and upload the folder `publish/` instead. You only ever edit your own folder;
`publish/` is a copy you may delete at any time. It saves you the copies of step 4, checks your files first and names the file of each mistake. At
level 0 every page file is a copy of `index.html`, so a change in the shared head means making the copies again by hand; the command does that for you.

## 9. With Xonry
If your host runs Xonry (the PHP framework; this level needs a Xonry version that has the wireframes level, which is not part of this XON release), the same folder needs no command: Xonry writes each page at the moment
it is asked for, answers `/about` and `/about.html` alike, answers an unknown address with your `/404` page and a
real 404 status, and a layer may be a PHP file (`layers/clock.php`, listed like any other; it is asked for on every
visit and never kept). A PHP file of your project outside `layers/` also runs at its own address, as in every Xonry project: keep no helper script in the folder by accident. Never upload a `.php` layer to a host without PHP. A layer that is listed but has no file spoils
only the page that lists it (that page answers with the message and status 500); every other address is answered as usual. Xonry also writes each page's title, description and `sitemap.xml` as the tool does.

## What each level gives you

| | Level 0: just files | Level 1: `php wireframes.php` | Level 2: Xonry |
| --- | --- | --- | --- |
| Without JavaScript | one line | everything | everything |
| Search engines | those that run JavaScript | everything | everything |
| A real 404 status | only if your host sends it | only if your host sends it | yes |

## What is public

**Everything you upload is public**: `wireframes.json`, `layers/`, and every other file in the folder (a `notes.txt`
beside `index.html` is answered like the rest). A page that is not for everyone is not in the folder you upload.

## What has been tried

Chrome (all three levels, keyboard, no JavaScript, strict Content-Security-Policy) and Firefox (all three levels), and every example of this page in Chrome, are run by the tests. Not tried: Safari/WebKit (it cannot be started on the test machine), a real screen reader (only the
announcements and focus are checked), and real hosts: Apache, nginx, GitHub Pages, Netlify and Cloudflare Pages are
imitated by a small test server, not used.

## Optional: faster first clicks
Add `"preload": true` to `wireframes.json` and the browser fetches a page's layers while the pointer rests on its link (or the finger touches it, or the link gets keyboard focus), so the click finds them waiting. Without the line nothing changes; visitors with Save-Data on are left alone.
