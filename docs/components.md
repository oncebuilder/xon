# Components: your own tags

A component is **a file with blanks**. You write a piece of HTML once, in a file named after a new tag, and then use the tag as often as you like.

`components/price-box.html`:

```html
<div class="box">
  <h3>{title}</h3>
  <p class="price">{price}</p>
  <slot></slot>
</div>
<style>
  .box { border: 1px solid #ccc; padding: 1em }
</style>
```

Your page:

```html
<price-box title="Starter" price="£9 a month">Good for one site.</price-box>
```

The part "components" is downloaded the first time a page has a tag with a hyphen that the browser does not know. A page without such a tag downloads nothing more.

Ready-made components (tabs, menus, dialogs, a combobox and more) are in the folder `components/` of XON: see [ui.md](ui.md).

## The four rules

1. **The file name is the tag name**, and it has a hyphen: `price-box.html` is `<price-box>`. (A name with a hyphen is a valid custom element name; the browser leaves it alone.)
2. **`{word}` is a blank.** It is filled with the attribute of the same name: `{title}` with `title="Starter"`. A missing attribute leaves the blank empty.
3. **`<slot>` is where the content of the tag goes.** `<slot name="footer">` gets the children with `slot="footer"`. What a `<slot>` holds in the file is shown when the tag gives nothing.
4. **An optional `<style>` belongs to the component**, and an optional `<script src="price-box.js"></script>` names the file with its behaviour.

```html xon-server=comp-price /components/price-box.html
<div class="box">
  <h3>{title}</h3>
  <p class="price">{price}</p>
  <slot></slot>
</div>
<style>
  .box { border: 1px solid #ccc; padding: 1em }
</style>
```

```html xon-example=comp-price
<price-box title="Starter" price="£9 a month">Good for one site.</price-box>
<price-box title="Shop" price="£19 a month"></price-box>
```

```text xon-expect=comp-price
text price-box:first-of-type h3 = Starter
text price-box:first-of-type .price = £9 a month
text price-box:first-of-type .box = Starter £9 a month Good for one site.
text price-box:last-of-type h3 = Shop
```

## Blanks

- A blank can be **text** (`<h3>{title}</h3>`) or **the value of an attribute** (`<a href="{link}">`, `<img alt="{alt}" src="{photo}">`).
- The value is always put in **as text**. `title="<b>Hi</b>"` shows the characters `<b>Hi</b>`; it never makes an element.
- In an address (`href`, `src`, `action` ...) only a safe address is used: `javascript:` and the like become `#`.
- In `style`, only a plain CSS value is used.
- `{uid}` is a ready-made id, different for every copy of the component: use it for `id`, `for`, `aria-controls`, `aria-labelledby`.
- `{{word}}` is the text `{word}`.
- Blank names ignore case, like attribute names. `{$word}`, the older spelling, works too.
- When an attribute of the tag changes, its blanks are filled again in place: the elements stay, and what a person typed into a field stays.

A blank can **not** stand where an attribute *name* goes, or in `data-on-...` and `data-xon`: what a component does never comes from an attribute of the tag (XON409, XON410).

## Slots

```html xon-server=comp-card /components/info-card.html
<article class="card">
  <header><slot name="title">Untitled</slot></header>
  <slot></slot>
  <footer><slot name="footer"></slot></footer>
</article>
```

```html xon-example=comp-card
<info-card>
  <h2 slot="title">Opening hours</h2>
  <p>Monday to Friday, 9 to 5.</p>
  <small slot="footer">Closed on public holidays.</small>
</info-card>
<info-card><p>No title given.</p></info-card>
```

```text xon-expect=comp-card
text info-card:first-of-type header = Opening hours
text info-card:first-of-type footer = Closed on public holidays.
text info-card:last-of-type header = Untitled
```

The content of the tag is **moved** into the slots, not copied: it stays the page's own content. A button you wrote inside the tag still calls your page's functions.

Content that no slot asks for (a `slot="x"` that the file does not have, or anything when the file has no `<slot>`) is left out.

## Style

The `<style>` of a component file is added to the page once, however many copies there are, and every rule is scoped to the tag: `.box { }` becomes `price-box .box { }`. `:host` is the tag itself (`:host(.big)` is `price-box.big`). Rules inside `@media`, `@supports`, `@container` and `@layer` are scoped too.

There is no Shadow DOM: your site's CSS (and Tailwind, and the Xonry editor) reaches the inside of a component as usual.

With a Content Security Policy that limits styles, give the nonce on the script tag of XON: `<script src="xon.js" data-style-nonce="...">`.

## Behaviour

A component that does something has a second file next to it, with the same name and `.js`. The HTML file names it with `<script src="price-box.js"></script>`.

```html xon-server=comp-counter /components/click-counter.html
<p class="counter">
  <button type="button" data-on-click="add">{label}</button>
  <output data-text="count"></output>
</p>
<script src="click-counter.js"></script>
```

```js xon-server=comp-counter /components/click-counter.js type=application/javascript
xon.component('click-counter', {
  data: function () { return { count: 0 }; },
  add: function () {
    this.count = this.count + 1;
    this.send('counted', this.count);
  }
});
```

```html xon-example=comp-counter
<click-counter label="Add one" data-on-counted="showTotal"></click-counter>
<click-counter label="Add another"></click-counter>
<p id="total"></p>
```

```js xon-example=comp-counter
xon.use(function showTotal(event) {
  document.getElementById('total').textContent = 'The first counter says ' + event.detail;
});
```

```text xon-expect=comp-counter
text click-counter:first-of-type output = 0
click click-counter:first-of-type button
click click-counter:first-of-type button
text click-counter:first-of-type output = 2
text click-counter:nth-of-type(2) output = 0
text #total = The first counter says 2
```

What happened:

- `xon.component('click-counter', { ... })` describes the behaviour of the tag.
- `data()` gives each copy its **own** data: the second counter still says 0.
- Inside the file, `data-on-click="add"` calls the component's own `add`, and `data-text="count"` shows its own `count`. A name the component does not have (`data-text="cart.total"`, `data-on-click="save"`) is a name of the page, as everywhere else.
- `this.send('counted', value)` tells the page. The page hears it on the tag: `data-on-counted="showTotal"`. The value is `event.detail`. The event bubbles, so a parent element can listen too.

Inside every function of the component, `this` has:

| Name | What it is |
| --- | --- |
| `this.count` (any key of `data()`) | the data of this copy; change it and the page follows |
| `this.el` | the tag itself |
| `this.uid` | the same id as `{uid}` in the file |
| `this.attr('title')` | an attribute of the tag |
| `this.send('event', value)` | tells the page (`data-on-event` on the tag) |
| `this.add()` (any other function) | the other functions of the component |

And the component can have these functions; XON calls them, markup never can:

| Function | When it is called |
| --- | --- |
| `ready()` | the copy is in the page, filled in and working |
| `removed()` | the copy left the page |
| `changed(name, value, old)` | an attribute of the tag changed (after the blanks were filled again) |

A function called from markup gets `(event, element)`: the browser event and the element that has the attribute.

### Why the behaviour is in a second file

A `<script>` written inside the HTML file is **not run** (XON405). A page with a Content Security Policy (`script-src 'self'`) forbids script that arrives as text, and XON never runs code that comes as text. A `.js` file next to the component is a normal script of your site.

A component file may only name its own behaviour file (XON406). Load other libraries in the page.

### What markup can call

The functions of a component belong to it alone. Another component, the page, or a button a script made can not call them: each copy registers its functions under a private name, and a call is only taken when it comes from inside that copy (XON413). Nothing is put on `window`.

## Where the files come from

By default from the folder `components/` next to your site's XON folder (`xon.path + '/components/'`). Choose another folder on the script tag:

```html
<script src="/xon/xon.min.js" data-components="/parts-of-my-site/" defer></script>
```

or from a script, before the first component is met: `xon.part('components').then(function (c) { c.base = '/my/components/'; })`.

Component files are only read **from your own site** (XON401); a file that redirects elsewhere, or that is not sent as `text/html`, is refused (XON403). That folder is trusted author markup, like your pages. Put in it only files you wrote or checked: `node tools/add-component.js` installs a component and checks its SHA-256 against a manifest.

### Installing a component (`tools/add-component.js`)

```text
node tools/add-component.js path/to/user-card.html
node tools/add-component.js https://example.com/xon/components/user-card.html --sha256 sha256-<base64>
node tools/add-component.js https://example.com/xon/components/user-card.html --manifest ./their-manifest.json
```

- **A download needs a hash you trust**: `--sha256` from the author, or an entry in a manifest **on your computer**
  (`--manifest FILE`, your `components/manifest.json`, or the official `components/manifest.json` of XON). A
  `manifest.json` on the same server as the file is never asked: whoever can change the file there can change its
  manifest too. The success message says where the hash came from ("SHA-256 checked against …").
- Only `https://` addresses or files on your computer.
- **Only the component's own files** are installed: `user-card.html`, `user-card.js`, `user-card.css`. A manifest entry
  that lists any other file is refused, and an entry of another name never vouches for this component.
- Existing files are replaced only with `--force`. A file that your `components/manifest.json` records for **another**
  component is not replaced even with `--force`; add `--replace other-name` if you really mean it.
- The folder and the files in it must not be symbolic links. Files are first written to a new private temporary
  folder inside the target folder (each created exclusively) and then renamed into place: all files, or none.
- `--save` records the installed files and their hashes in `components/manifest.json`.

Each file is asked for once, however many copies of the tag a page has. A tag whose file is missing keeps its own content (XON402).

## A component the server already rendered

A server that renders pages (Xonry, PHP, anything) can send a component already filled in: for search engines, and so that nothing moves while the page loads. Mark the tag with `data-xon-rendered`. XON then keeps every node the server wrote and only wires the behaviour.

Because the server has already put the component's own words in place, the behaviour attributes are written with `data-c-` instead of `data-`:

```html
<like-button data-xon-rendered>
  <button type="button" data-c-on-click="like" data-c-attr-aria-pressed="liked">Like</button>
  <span data-c-text="count">0</span>
</like-button>
```

| The server writes | It means, inside the component |
| --- | --- |
| `data-c-on-click="like"` (any event) | `data-on-click="like"` |
| `data-c-text="count"` | `data-text="count"` |
| `data-c-if="open"` | `data-if="open"` |
| `data-c-model="note"` | `data-model="note"` |
| `data-c-attr-<name>="value"` | `data-attr-<name>="value"` |
| `data-c-class-<name>="value"` | `data-class-<name>="value"` |

The plain `data-...` attributes in a rendered component stay the page's own (for example content of a slot). Without `data-c-`, a server can still render a component that has no behaviour of its own, and XON leaves it as it is.

## The same thing in symbols

A component is a tag, not an attribute, so there is no symbol spelling of a component. Inside a component file every plain word and every symbol works; the names a component owns are renamed only in the plain words `data-on-*`, `data-text`, `data-model`, `data-each`, `data-if`, `data-attr-*` and `data-class-*`.

| Plain word in a component file | Symbol spelling it becomes |
| --- | --- |
| `data-on-click="add"` | `@click$<private name>.add($event, $this)` |
| `data-text="count"` | `:text(<private name>.count)` |

## From JavaScript

| Call | What it does |
| --- | --- |
| `xon.component('price-box', { ... })` | describes the behaviour of a tag (in `components/price-box.js`) |
| `xon.parts.components.load('price-box')` | asks for the file now; a Promise (null when the file can not be used) |
| `xon.parts.components.bind(el)` | makes a copy of a tag you put in the page yourself, or wires again a copy you took out and put back (its content and data were kept) |
| `xon.parts.components.has(el)` | true when the element is a working component |
| `xon.parts.components.base` | the folder of the files (see above) |

Tags that XON puts in the page itself (a fragment from the server, a `data-each` row) become components on their own.

## Messages

| Code | When |
| --- | --- |
| XON400 | `xon.component()` got a name without a hyphen, or no object |
| XON401 | the components folder is not on this site |
| XON402 | there is no file for a tag (the server answered 404 ...) |
| XON403 | the file went to another place, or was not sent as `text/html` |
| XON405 | a `<script>` with code inside the HTML file (it is not run) |
| XON406 | the file names a script other than its own `.js` file |
| XON407 | the behaviour file could not be loaded, or did not call `xon.component` |
| XON408 | a component uses itself, or components are nested more than 24 deep |
| XON409 | a blank in `data-on-...` or `data-xon` |
| XON410 | a blank where an attribute name goes |
| XON411 | a `data-c-...` attribute of a rendered component that is not understood |
| XON412 | `data()` did not give back an object |
| XON413 | a component function was called from outside its copy |

## Limits

- No Shadow DOM, on purpose. Two components can still have the same class names inside: their styles are scoped to their own tag.
- Values go in as attributes, so they are text. To give a component a list or an object, put it in `xon.data` and name it inside the file (`data-each="shop.items"`), or set it from `ready()`.
- A component is made when the core sees its tag; a tag defined with `customElements.define` is left to the browser.
- The behaviour of a tag must be described (`xon.component`) before its copies are made: put it in the `.js` file the HTML file names.
