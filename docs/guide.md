# The XON guide

This guide takes you from your first attribute to the full syntax. It has three levels:

- **Level 1, plain words** (sections 1 to 3): attributes that say what they do. No JavaScript to write.
- **Level 2, your own functions** (section 4): the page calls functions from your script.
- **Level 3, symbols** (section 5): one compact attribute, `data-xon`, for everything.

You can stop after any section. Everything you learned before keeps working.

## Before you start

Every example below is the content of the `<body>` of a page like this one:

```html
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>My page</title>
  <script src="xon.js" defer></script>
  <script src="app.js" defer></script>
</head>
<body>
  ...
</body>
</html>
```

`app.js` is your own script. When an example has a JavaScript block, that block is `app.js`. Load it after XON.

**Use the readable file while you build.** `dist/xon.core.js` is the readable core: the very same code as the small file for visitors, `dist/xon.min.js`, with its comments and full error messages, such as `XON237: there is no element with id="menu" to show or hide`. `dist/xon.min.js` prints only the number and the values (`XON237: menu`) - look the number up in [errors.md](errors.md). Both load their parts from `dist/parts/`.

(`xon.js` at the top of the repository is the **source** of the full build: the core **plus** the dashboard layer - the classic `&` forms and older names such as `xon.show()` or `xon.submitForm()`. Code written against those names does not work with the core build. In debug mode the core build tells you when your code reaches for one of them, `XON913`.)

Errors appear in the browser console (press F12). Each line starts with `[XON]`.

---

## 1. Showing and hiding

### Show and hide

Put `data-toggle` on a button and write the `id` of the thing it shows and hides. Start the thing with the `hidden` attribute if it should be closed at first. `data-show` and `data-hide` do one half of the job each. XON adds `aria-expanded` and `aria-controls` to the button, so screen readers announce "collapsed" and "expanded".

```html xon-example=guide-toggle
<button type="button" id="menu-button" data-toggle="menu">Menu</button>
<nav id="menu" hidden>
  <a href="/prices">Prices</a>
  <a href="/contact">Contact</a>
</nav>

<button type="button" id="help-button" data-show="help">Show help</button>
<div id="help" hidden>
  <p>Write to us at any time.</p>
  <button type="button" id="help-close" data-hide="help">Hide help</button>
</div>
```

```text xon-expect=guide-toggle
hidden #menu
attr #menu-button aria-expanded = false
attr #menu-button aria-controls = menu
click #menu-button
visible #menu
attr #menu-button aria-expanded = true
click #menu-button
hidden #menu
click #help-button
visible #help
click #help-close
hidden #help
attr #help-button aria-expanded = false
```

> **Common mistakes**
>
> A `data-toggle="#menu"` (or `"my menu"`) that does nothing
> The value must be one `id`, without `#` and without spaces. A value that can not be an id is left to other libraries (Bootstrap uses `data-toggle` too), so nothing is reported as an error: in debug mode the console says `XON257` (see [Using XON with other libraries](#6-using-xon-with-other-libraries)).
>
> `XON237: there is no element with id="menu" to show or hide`
> No element on the page has that `id`. Check the spelling: `id="menu"` and `data-toggle="menu"` must match exactly, capital letters included.
>
> Use a real `<button>`. A `<div>` with `data-toggle` reacts to a mouse click, but nobody can reach it with the keyboard.

### Popups

For a popup, use the `<dialog>` element that browsers already have. `data-open` on a button opens it. `data-close` on a button inside it closes it. The browser does the hard parts: the rest of the page cannot be clicked while the dialog is open, the Esc key closes it, and focus returns to the button that opened it.

```html xon-example=guide-dialog
<button type="button" id="open-signup" data-open="signup">Sign up</button>

<dialog id="signup" aria-labelledby="signup-title">
  <h2 id="signup-title">Sign up</h2>
  <p>It takes one minute.</p>
  <button type="button" id="cancel" data-close>Cancel</button>
</dialog>
```

```text xon-expect=guide-dialog
hidden #signup
attr #open-signup aria-haspopup = dialog
click #open-signup
visible #signup
click #cancel
hidden #signup
focus #open-signup
click #open-signup
press Escape
hidden #signup
```

`data-open` also works with an element that has the `popover` attribute. For any other element it simply shows it.

> **Common mistakes**
>
> `XON238: there is no element with id="signup" to open`
> The `id` in `data-open` does not exist on the page.
>
> `XON236: data-close="#signup" - leave it empty inside the <dialog>, or write the id to close`
> Inside the dialog write just `data-close`. Outside it, write the `id` without `#`: `data-close="signup"`.
>
> Give every dialog a name: point `aria-labelledby` at its heading. XON cannot guess the name for you.

### Tabs

Wrap the tab buttons and their panels in one element with `data-tabs`. Each button gets `data-tab` with the `id` of its panel. Mark the panels that start closed with `hidden`. XON adds the roles, selects the first open panel, and makes the arrow keys, Home and End move between the tabs.

```html xon-example=guide-tabs
<div data-tabs>
  <button type="button" id="tab-a" data-tab="about">About</button>
  <button type="button" id="tab-p" data-tab="prices">Prices</button>

  <section id="about"><p>We sell tea.</p></section>
  <section id="prices" hidden><p>Tea costs 4 per box.</p></section>
</div>
```

```text xon-expect=guide-tabs
attr #tab-a role = tab
attr #tab-a aria-selected = true
attr #prices role = tabpanel
hidden #prices
click #tab-p
visible #prices
hidden #about
attr #tab-p aria-selected = true
press ArrowLeft
focus #tab-a
visible #about
```

> **Common mistakes**
>
> `XON236: data-tab="#prices" - write the id of the panel this tab shows, like data-tab="prices"`
> Write the `id` without `#`.
>
> A tab that does nothing: the button is not inside the element with `data-tabs`, or the panel `id` is misspelled. XON prints no error for a missing panel; the tab is selected and nothing is shown.

Every word of this section, with what XON adds for screen readers: [words.md](words.md#showing-and-hiding).

---

## 2. Showing data

### Data, text and fields

**Data** is a named set of values that your page shows. Create it in your script with `xon.data(name, values)`. In the HTML, a value is written as `name.value`: `user.name`, `cart.count`. When a value changes, every place that shows it changes too.

- `data-text` shows a value as text.
- `data-model` ties a form field to a value: typing changes the value, and changing the value changes the field.
- `data-if` shows the element only while a condition is true.
- `data-attr-<name>` sets an attribute from a value. `data-class-<name>` adds a class while a condition is true.

```html xon-example=guide-data
<label for="name">Name</label>
<input id="name" data-model="user.name">
<p>Hello, <strong id="hello" data-text="user.name"></strong>.</p>

<label for="news"><input id="news" type="checkbox" data-model="user.news"> Send me news</label>
<p id="news-on" data-if="user.news">You will get our news.</p>

<a id="profile" data-attr-href="user.page" data-class-important="user.news">My page</a>
```

```js xon-example=guide-data
xon.data('user', { name: 'Ada', news: false, page: '/people/ada' });
```

```text xon-expect=guide-data
text #hello = Ada
value #name = Ada
hidden #news-on
attr #profile href = /people/ada
fill #name Grace
text #hello = Grace
click #news
visible #news-on
class #profile important
```

To change data from your script, read it and assign: `xon.data('user').name = 'Grace';`. The page follows.

Conditions in `data-if` and `data-class-*` can compare and combine: `cart.count > 0`, `user.role == 'admin'`, `user.news && !user.paused`. The full list is in [Conditions](#conditions).

> **Common mistakes**
>
> `XON195: :model needs a store path (store.value)`
> You wrote `data-model="name"`. A value always has two parts: the data name, a dot, the value name. Write `data-model="user.name"`.
>
> `XON196: :model - not a store: ghost.name`
> There is no data called `ghost`. Create it first: `xon.data('ghost', { name: '' })`.
>
> `XON134: not a path or a literal: cart.count + 1`
> Attributes cannot calculate. Move the sum into your script with `xon.calc` (see below).
>
> An empty `data-text`: the data name is misspelled. XON prints no error for this, because the data may be created later. The element fills in as soon as data of that name exists.

### Lists

`data-each` repeats the content of an element once for every item of a list. Inside, write `{$title}` for the `title` of the current item and `{$index}` for its position (starting at 0). Values are always inserted as text: a `<` in your data is shown as `<`, it does not become a tag.

```html xon-example=guide-each
<ul id="todo-list" data-each="todos.items">
  <li>{$index}. {$title}</li>
</ul>
<p id="none" data-if="todos.items.length == 0">Nothing to do.</p>
<button type="button" id="clear" data-on-click="clearAll">Clear the list</button>
```

```js xon-example=guide-each
xon.data('todos', { items: [{ title: 'Buy <tea>' }, { title: 'Call Ada' }] });

function clearAll() {
  xon.data('todos').items = [];
}
xon.use(clearAll);
```

```text xon-expect=guide-each
count #todo-list li = 2
text #todo-list li:first-child = 0. Buy <tea>
hidden #none
click #clear
count #todo-list li = 0
visible #none
```

When items are added, removed or moved, XON changes only the rows that changed. If your items have a unique field, name it with `data-each-key="id"`: a row then keeps its place in the page (and what the visitor typed into it) when the list is reordered. Without a key, rows are matched by their position: when an item is added at the top or the list is sorted, each row shows the item now at its place, but what the visitor did in the row itself (a ticked box that no `data-model` follows, an open `<details>`, typed text) stays at that position - beside a different item. Use `data-each-key` for any list a visitor works in. Keep such state in data: a box with `data-model` (or `{checked}` from the item) and a `<details>` whose `open` comes from the item follow their item in every case - also in a keyed row whose markup is written again because a blank in it changed (`{index}` after an insert, a blank inside a `<textarea>`), where an unbound box or `<details>` goes back to what the markup says.

You can also write the blank without the dollar sign, `{title}`. Both mean the same.

A row can also use its blanks in `data-class-*`, `data-attr-*`, `data-text` and `data-if`, for example to mark the selected row:

```html xon-example=guide-each-selected
<ul id="people" data-each="team.people" data-each-key="id">
  <li data-class-selected="{id} == team.selected" data-attr-aria-current="{id} == team.selected">{name}</li>
</ul>
<button type="button" id="pick-grace" data-on-click="pickGrace">Select Grace</button>
```

```js xon-example=guide-each-selected
xon.data('team', { selected: 1, people: [{ id: 1, name: 'Ada' }, { id: 2, name: 'Grace' }] });

function pickGrace() {
  xon.data('team').selected = 2;
}
xon.use(pickGrace);
```

```text xon-expect=guide-each-selected
class #people li:first-child selected
click #pick-grace
class #people li:last-child selected
attr #people li:last-child aria-current = true
```

In a row, a blank is the row's value itself: `{id} == team.selected` compares the id of that row with `team.selected`, and the value is never read as part of the condition. Each such attribute is prepared once for the whole list, not once per row. When the condition compares the field named in `data-each-key` with one value (`==` or `!=`), a change of that value updates only the two rows it concerns, so this costs about the same as keeping a class name in each item (`class="{cls}"`). Other conditions are checked again for every row when the data they read changes, which is still one pass over the list, not one update per row.

> Performance note: a blank inside a `data-xon` attribute, raw HTML (`{!name}`), or a blank in `style` or inside a tag makes XON render that row as markup and patch it when it changes (with the part "morph", loaded with the list). That is slower for long lists; prefer the attributes above.

> **Common mistakes**
>
> A list that stays empty: `data-each` must name a list (an array). `data-each="todos"` works when `todos` itself is the list, `data-each="todos.items"` when the list is inside.
>
> `{$title}` printed as it is: the item has no value called `title`. Check the spelling against your data.
>
> `XON159: :each needs a store path`
> `data-each` takes a name only, no condition and no text.

Every data word next to its symbol: [words.md](words.md#data). For tables that sort and filter, see [table.md](table.md).

### Calculated values, watching, saving

- `xon.calc('cart.total', fn)` makes a value that is worked out from other values. In markup, use it like any other value: `data-text="cart.total"`. In your script, read it from what `xon.calc` returns: `var total = xon.calc(...); total.value` (`cart.total` itself is not a field of the store). It is worked out again only when something it used has changed.
- `xon.watch('cart.count', fn)` calls your function after a value changed. It gets the new and the old value.
- `xon.data(name, values, { save: 'local' })` keeps the data in the visitor's browser, so it is still there on the next visit.

```html xon-example=guide-calc
<label for="boxes">Boxes of tea</label>
<input id="boxes" type="number" min="0" data-model="cart.boxes">
<p>Total: <strong id="total" data-text="cart.total"></strong></p>
<p id="note" data-text="cart.note"></p>
```

```js xon-example=guide-calc
var cart = xon.data('cart', { boxes: 2, price: 4, note: '' }, { save: 'local' });

xon.calc('cart.total', function (cart) {
  return cart.boxes * cart.price;
});

xon.watch('cart.boxes', function (now, before) {
  cart.note = 'You had ' + before + ', now you have ' + now + '.';
});
```

```text xon-expect=guide-calc
text #total = 8
fill #boxes 5
text #total = 20
text #note = You had 2, now you have 5.
```

`xon.watch` returns an object. Call its `stop()` when you no longer want to be told.

Saved data is stored under the key `xon:` plus the name (here `xon:cart`). Saved values win over the values in your script on the next visit.

> **Common mistakes**
>
> `XON111: not a valid store name: my-cart`
> A data name may contain letters, digits and `_`. No hyphens, no dots.
>
> `XON112: a store must be a plain object or an array: cart`
> Pass an object or a list: `xon.data('cart', { boxes: 2 })`, not `xon.data('cart', 2)`.
>
> `XON110: reactivity: effects keep re-triggering each other (stopped after 100 rounds)`
> A watcher changes the value it watches. Change a different value inside the watcher.
>
> Do not save secrets with `{ save: 'local' }`. Anyone who uses the same browser can read them.

---

## 3. Loading from the server

### Load a piece of a page

`data-load` asks your server for a piece of HTML and puts it inside the element. Add `data-when-visible` to wait until the visitor scrolls to the element. Add `data-every="30s"` to ask again every 30 seconds (the shortest time is `250ms`; you can write `ms`, `s` or `m`).

While XON waits for the answer, the element has `aria-busy="true"` and the class `xon-loading`, so you can style a loading state with CSS.

```html xon-example=guide-load
<section id="news" data-load="/guide/news">Loading the news…</section>

<section id="rates" data-load="/guide/rates" data-every="1s">Loading the rates…</section>

<section id="comments" data-load="/guide/comments" data-when-visible>Comments appear when you scroll here.</section>
```

The server answers each address with a piece of HTML, and marks it with the header `X-Xon-Fragment: 1`:

```html xon-server=guide-load /guide/news
<h2>News</h2>
<p id="headline">The shop is open on Sundays now.</p>
```

```html xon-server=guide-load /guide/rates
<p id="rate">1 box = 4 coins</p>
```

```html xon-server=guide-load /guide/comments
<p id="first-comment">Great tea.</p>
```

```text xon-expect=guide-load
text #headline = The shop is open on Sundays now.
attr #news aria-live = polite
text #rate = 1 box = 4 coins
text #first-comment = Great tea.
```

Loading only **reads**. XON sends it with the method GET and never adds a secret token to it. Your server must not change anything when it answers a GET request.

> **Common mistakes**
>
> `XON218: the answer of "/guide/news" is not a marked fragment (text/html + X-Xon-Fragment: 1) - inserted as text`
> You see the HTML tags as text on the page. Your server forgot the header. In PHP: `header('X-Xon-Fragment: 1');`. See [security.md](security.md#5-the-server-marks-what-is-html).
>
> `XON236: data-load="https://other.example/news" - write an address on this site, like data-load="/latest-news"`
> `data-load` only loads from your own site.
>
> `XON172: could not be loaded (HTTP 404) - include "/guide/news"`
> The address does not exist. The element keeps its content and gets the class `xon-error`.
>
> `XON193: @every needs a time of at least 250ms, like @every(30s) - got "fast"`
> `data-every` needs a number and a unit: `500ms`, `30s`, `5m`.

### Forms

Write a normal form, with a real `action` and `method`. Then add `data-show-result-in` with the `id` of the element that should show the answer. XON sends the form without a page reload and puts the answer of the server into that element.

Because the form is a real form, it also works when JavaScript is switched off or has not loaded yet: the browser sends it the normal way.

The browser checks the fields first (`required`, `type="email"` and so on). While the form is being sent, its buttons are switched off, so nobody sends it twice.

```html xon-example=guide-form
<form action="/guide/contact" method="post" data-show-result-in="reply">
  <label for="email">Email</label>
  <input id="email" name="email" type="email" required>
  <button id="send">Send</button>
</form>
<p id="reply"></p>

<form action="/guide/search" data-show-result-in="results">
  <label for="q">Search</label>
  <input id="q" name="q" type="search">
  <button id="go">Search</button>
</form>
<div id="results"></div>
```

```js xon-example=guide-form
xon.http.allowWrites('/guide/contact');
```

```html xon-server=guide-form /guide/contact
Thank you. We will write back.
```

```html xon-server=guide-form /guide/search
<p id="found">3 results</p>
```

```text xon-expect=guide-form
fill #email ada@example.com
click #send
text #reply = Thank you. We will write back.
attr #reply role = status
fill #q tea
click #go
text #found = 3 results
```

**What "the page allowed this address" means.** A form with `method="post"` changes something on your server. XON sends such a form by itself only to addresses that your own script listed with `xon.http.allowWrites()`. The list is a list of beginnings, by whole path steps: `xon.http.allowWrites('/guide/')` allows every address inside `/guide/`; `xon.http.allowWrites('/guide/contact')` allows `/guide/contact`, `/guide/contact?x=1` and `/guide/contact/sent`, but not `/guide/contact-admin`.

**How the form is sent.** Like the browser sends it: `application/x-www-form-urlencoded` (`name=Ada&email=…`), or `multipart/form-data` when the form has a file field or `enctype="multipart/form-data"`. While the answer is on its way, the submit buttons get `aria-disabled="true"` and a second submit is ignored; they are not `disabled`, so the keyboard focus stays on the button you pressed.

**Error answers with a message.** When the server refuses the form (for example `422` with its validation messages), answer with the marked HTML (`X-Xon-Fragment: 1`) all the same: XON shows it in the `data-show-result-in` element, which also gets `data-xon-status="422"` and the class `xon-error-422` for your CSS. An unmarked error answer leaves the element as it was and is reported (`XON172`).

Why? HTML can come from many places, and some of it may not be yours (a comment, a product description). Your script is yours. So the rule is: HTML may ask for things, but only your script decides where the page may send changes.

**What happens otherwise.** If the address is not on the list, XON steps aside and the browser sends the form the normal way, with a page reload. Nothing is lost. XON tells you once in the console.

A search form (`method="get"`, or no method) only reads, so it needs no permission.

> **Common mistakes**
>
> `XON235: the form is sent the normal way (page reload): "/guide/contact" is not an address the page allowed for writes. Add  xon.http.allowWrites('/guide/contact')  in your script.`
> Do what the message says.
>
> `XON236: data-show-result-in="#reply" - put it on a <form> and write the id of the element that shows the answer`
> Write the `id` without `#`, and put the attribute on the `<form>`, not on the button.
>
> `XON236: action="https://other.example/send" - the form needs an action on this site and method="get" or "post"`
> XON only sends forms to your own site.
>
> The answer shows HTML tags as text: the server did not mark the answer. See the first mistake under "Load a piece of a page".

Every loading and form word next to its symbol: [words.md](words.md#loading-and-forms).

---

## 4. Your own functions

### Call a function

When the plain words are not enough, write a function in your script and name it in the HTML: `data-on-click="addToCart"`. The part after `data-on-` is the name of the event: `click`, `input`, `change`, `submit`, `keydown`, or an event of your own.

There is one extra step, and it is the heart of XON's security: **the page can only call functions that your script offered.** You offer a function with `xon.use(addToCart)`. A function that was not offered cannot be called from HTML, even if it exists.

Your function gets two things: the event, and the element that carries the attribute.

Four small helpers go next to `data-on-…`:

- `data-wait="300"` waits until the visitor has paused for 300 milliseconds. Good for search fields.
- `data-once` runs the function only the first time.
- `data-key="Enter"` runs it only for that key (with `data-on-keydown` or `data-on-keyup`).
- `data-confirm="Really delete?"` asks first, and runs the function only if the visitor says OK.

```html xon-example=guide-functions
<button type="button" id="add" data-on-click="addToCart" data-sku="green-tea">Add green tea</button>
<p>In your basket: <span id="count" data-text="cart.count"></span> (<span id="last" data-text="cart.last"></span>)</p>

<label for="q">Search</label>
<input id="q" type="search" data-on-input="search" data-wait="200">
<p id="looking" data-text="cart.search"></p>

<label for="code">Voucher code (press Enter)</label>
<input id="code" data-on-keydown="useCode" data-key="Enter">
<p id="voucher" data-text="cart.voucher"></p>

<button type="button" id="hello" data-on-click="greet" data-once>Say hello once</button>
<p id="greeted" data-text="cart.greeted"></p>
```

```js xon-example=guide-functions
var cart = xon.data('cart', { count: 0, last: 'nothing yet', search: '', voucher: '', greeted: 0 });

function addToCart(event, button) {
  cart.count++;
  cart.last = button.dataset.sku;
}
function search(event, field) {
  cart.search = 'Looking for ' + field.value;
}
function useCode(event, field) {
  cart.voucher = 'Code ' + field.value + ' accepted';
}
function greet() {
  cart.greeted++;
}

xon.use(addToCart, search, useCode, greet);
```

```text xon-expect=guide-functions
click #add
click #add
text #count = 2
text #last = green-tea
fill #q oolong
text #looking = Looking for oolong
fill #code TEA10
press Enter
text #voucher = Code TEA10 accepted
click #hello
click #hello
text #greeted = 1
```

`data-confirm` shows the browser's own question box:

```html
<button type="button" data-on-click="removeAll" data-confirm="Empty the basket?">Empty the basket</button>
```

`xon.use` takes the name from the function. You can also give names yourself: `xon.use('addToCart', function () { … })` or `xon.use({ addToCart: fn, search: fn2 })`.

> **Common mistakes**
>
> `XON181: unknown handler "addToCart" is not available to the page. Add  xon.use(addToCart)  in your script.`
> The function exists, but you did not offer it. Add the `xon.use` line. Also check that `app.js` is loaded.
>
> `XON236: data-on-click="addToCart()" - write only the name of your function, like data-on-click="showMenu" (and offer it with xon.use(showMenu))`
> Write the name only. No brackets, no code. HTML attributes in XON are never run as JavaScript.
>
> `XON239: xon.use() needs a named function - write  function showMenu() { }  or  xon.use('showMenu', fn)`
> You passed a function without a name, for example an arrow function. Give it a name.
>
> `XON113: registry: refused to register setTimeout`
> A few names can never be offered, because they turn text into code or into a request. The list is in [security.md](security.md).

### Functions that run by themselves

Some functions should run without a click: when the page opens (`data-on-load`), or when the element scrolls into view (`data-on-visible`). Nobody chose to run them, so XON is strict: a function may run by itself only if you offered it with `xon.use.auto()` instead of `xon.use()`.

The same holds for events that are not a deliberate action on the element: `data-on-mouseover`, `@mousemove`, `@focusin`, `@scroll`, and every listener on the whole page (`@click.outside`, `@keydown.window`). A function behind those needs `xon.use.auto()` too. A click, a key press, typing, a choice or a submit **on the element itself** is a deliberate action, and so is a custom event your own script dispatches.

Why must you mark them? Think of a function called `deleteAccount`. It is fine that a click on "Delete my account" runs it. It would be a disaster if a piece of HTML that someone slipped into a comment could run it the moment the page opens. With `xon.use.auto` you say: "this function only reads or shows things; it is safe to run without anybody asking."

```html xon-example=guide-auto
<p id="visits" data-on-load="countVisit">You have opened this page <span id="times" data-text="visits.count"></span> time(s).</p>
<button type="button" id="again" data-on-click="countVisit">Count again</button>
```

```js xon-example=guide-auto
var visits = xon.data('visits', { count: 0 });

function countVisit() {
  visits.count++;
}
xon.use.auto(countVisit);
```

```text xon-expect=guide-auto
text #times = 1
click #again
text #times = 2
```

A function offered with `xon.use.auto` can still be used with a click. When it runs by itself, there is no event: the first argument is `null`.

> **Common mistakes**
>
> `XON219: handler "countVisit" may not run by itself - only on a click or submit (register it with { auto: true } if it only reads)`
> You offered the function with `xon.use`. If it only reads or shows things, offer it with `xon.use.auto(countVisit)`. If it changes something on your server, do not: let a click run it.
>
> Do not mark everything `auto` to make the message go away. The mark is a promise about what the function does.

---

## 5. The symbols (level 3)

Everything above is a spelling. Each plain-word attribute is translated into a short **token** and handed to one engine. At level 3 you write the tokens yourself, in the attribute `data-xon`. It is more compact, it can do a few things that the plain words cannot, and it behaves exactly the same. The table of spellings is in [words.md](words.md).

A token is built like a sentence:

```text
@click       $addToCart('tea')      ~>#basket       |append       ~/basket
when         what                   where the       how it is     the address to
                                    result goes     put there     show in the bar
```

Written without spaces: `data-xon="@click$addToCart('tea')~>#basket|append"`. Several tokens in one attribute are separated by spaces.

| Symbol | Name | Meaning |
| --- | --- | --- |
| `@` | when | the event that starts the token: `@click`, `@submit`, `@load` |
| `.` | modifier | a detail of the event: `@click.once`, `@keydown.enter` |
| `$` | call or change | call a function you offered, or change data: `$save()`, `$cart.count++` |
| `#` | load | ask the server: `#get:/news`, `#post:/orders` |
| `~>` | target | where the result goes: `~>#list` |
| `\|` | swap | how the result is put there: `\|append` |
| `~/` | address | change the address bar: `~/news` |
| `:` | binding | tie the element to data: `:text(cart.count)` |
| `%` | template | fill a row pattern from a list of data: `%products` |
| `&` | send on | fire another event: `@click&submit~>#form` |

### `@` when

`@` names the event. Any browser event works, and so does an event of your own (`@cart:changed`). Four names are special, because no person causes them: `@load` (now, when XON finds the element; `@init` is the same), `@visible` (when it scrolls into view), `@every(30s)` (again and again) and `@destroy` (when the element leaves the page).

```html xon-example=guide-at
<button type="button" id="plus" data-xon="@click$clicks.count++">Count</button>
<p>Clicked <span id="n" data-xon=":text(clicks.count)"></span> times.</p>
<p id="ready" data-xon="@load$clicks.ready='The page is ready.' :text(clicks.ready)"></p>
```

```js xon-example=guide-at
xon.data('clicks', { count: 0, ready: '' });
```

```text xon-expect=guide-at
text #ready = The page is ready.
click #plus
click #plus
text #n = 2
```

> **Common mistakes**
>
> `XON160: unknown token (expected @event, $handler, #include, %template, ~/route, :binding or &directive)`
> You forgot the `@`: `click$go()` instead of `@click$go()`.
>
> A token without `@` runs **at once**, when the page opens: `data-xon="$go()"`.
>
> `an event needs an action ($handler, #include, %template, &event or ~/route)` followed by `XON202: not run: the attribute has a malformed token`
> There is a space between the event and the action: `@click $go()`. A space ends a token. Write `@click$go()`.
>
> A function behind `@load`, `@visible` or `@every` runs by itself, so it must be offered with `xon.use.auto` (section 4).

### `$` call a function or change data

`$name(…)` calls a function you offered with `xon.use`. You choose what it gets: text in quotes, numbers, `true` / `false`, lists `[1, 2]`, objects `{id: 3}`, values of your data (`cart.count`) and the [context variables](#context-variables).

`$` also changes data directly, without a function: `$cart.count++`, `$cart.count--`, `$cart.note='hello'`, and `+=`, `-=`, `*=`, `/=`. On a list you can call `push`, `pop`, `shift`, `unshift`, `splice` and `reverse`.

```html xon-example=guide-dollar
<button type="button" id="add" data-xon="@click$addItem('Green tea', 4)">Add green tea</button>
<button type="button" id="more" data-xon="@click$basket.boxes+=10">Add 10 boxes</button>
<button type="button" id="reset" data-xon="@click$basket.boxes=0">Start again</button>
<p><span id="boxes" data-xon=":text(basket.boxes)"></span> boxes. Last added: <span id="last" data-xon=":text(basket.last)"></span></p>
```

```js xon-example=guide-dollar
var basket = xon.data('basket', { boxes: 0, last: 'nothing' });

function addItem(name, price) {
  basket.boxes++;
  basket.last = name + ' for ' + price;
}
xon.use(addItem);
```

```text xon-expect=guide-dollar
click #add
text #boxes = 1
text #last = Green tea for 4
click #more
text #boxes = 11
click #reset
text #boxes = 0
```

A few functions are offered by XON itself, so you can use them without `xon.use`: `xon.ui.toggle('id')`, `xon.ui.show('id')`, `xon.ui.hide('id')`, `xon.ui.open('id')`, `xon.ui.close('id')`, and `xon.dom.addClass('name', 'selector')`, `xon.dom.removeClass`, `xon.dom.toggleClass`.

> **Common mistakes**
>
> `XON181: unknown handler "addItem" is not available to the page. Add  xon.use(addItem)  in your script.`
> Offer the function.
>
> `XON182: no store named "basket" (create it with xon.store) - cannot write basket.boxes`
> The data does not exist yet. Create it with `xon.data('basket', { boxes: 0 })`. (`xon.store` is an older name for `xon.data`.)
>
> `XON180: "basket.boxs" is neither a registered handler nor an existing value of the store "basket" (write a new value with $basket.boxs=value)`
> A typing mistake in the value name.

### `#` load from the server

`#get:/address` asks your server and puts the answer into the target. `#post:`, `#put:`, `#patch:` and `#delete:` send a change. On a form, the fields are sent along.

The rules of section 3 apply. A change is sent only when a person really clicks a button or a link, or submits a form, and only to an address your script allowed with `xon.http.allowWrites()`. The answer is treated as HTML only when the server marked it with `X-Xon-Fragment: 1`.

```html xon-example=guide-hash
<button type="button" id="tip-button" data-xon="@click#get:/guide/tip~>#tip">Show a tip</button>
<p id="tip">No tip yet.</p>

<button type="button" id="like" data-xon="@click#post:/guide/like~>#likes">Like</button>
<p id="likes">0 likes</p>
```

```js xon-example=guide-hash
xon.http.allowWrites('/guide/like');
```

```html xon-server=guide-hash /guide/tip
<em id="the-tip">Warm the pot first.</em>
```

```html xon-server=guide-hash /guide/like
<strong id="liked">1 like</strong>
```

```text xon-expect=guide-hash
click #tip-button
text #the-tip = Warm the pot first.
click #like
text #liked = 1 like
```

`#` followed by a plain file name, without a method, loads a file from your site: `#card` loads `card.html`, a piece of HTML you wrote, and binds the XON attributes in it. `#terms.txt` is put in as text. `#theme.css` adds a stylesheet.

If the server answers with JSON instead of HTML, send it to a function: `#get:/api/stock~>$showStock`. The function gets the data, the element and `{ ok, status, url }`.

> **Common mistakes**
>
> `XON220: POST request refused: a write needs a real click on a button / link or a form submit - "/guide/like"`
> The token tried to send a change without a person: from `@load`, from a timer, from a `<div>`, or from a click made by a script. Put it on a `<button>`.
>
> `XON221: POST request refused: "/guide/like" is not an address the page allowed for writes (xon.http.allowWrites)`
> Add `xon.http.allowWrites('/guide/like')` to your script.
>
> `XON170: needs a target (~>selector) - include "card"`
> Say where the content goes: `#card~>#box`.
>
> `XON173: answered JSON: name a handler (~>$handler) to receive it`
> The server sent JSON. JSON is data, so give it to a function.

### `~>` where the result goes

After an action, `~>` names the element that receives the result. After a function it receives what the function returned, **as text**. After `#` it receives the answer of the server.

Write a CSS selector (`~>#list`, `~>.note`). Put it in brackets if it has spaces: `~>(#list li.last)`. Some words are relative to the element itself: `this`, `parent`, `next`, `prev`, `(closest .card)`, `(find .price)`.

Directly after the event, `~>` means something else: "only for clicks on these children". `@click~>li$pick($this.id)` on a `<ul>` serves all its `<li>`, including the ones added later.

```html xon-example=guide-target
<button type="button" id="time" data-xon="@click$greeting()~>#out">Greet</button>
<p id="out"></p>

<div class="card">
  <button type="button" id="mark" data-xon="@click$stamp()~>(closest .card)|append">Stamp this card</button>
</div>

<ul id="fruit" data-xon="@click~>li$picked($this.id)~>#choice">
  <li id="apple">Apple</li>
  <li id="pear">Pear</li>
</ul>
<p id="choice"></p>
```

```js xon-example=guide-target
function greeting() { return 'Hello <b>there</b>'; }
function stamp() { return ' Stamped.'; }
function picked(id) { return 'You picked: ' + id; }
xon.use(greeting, stamp, picked);
```

```text xon-expect=guide-target
click #time
text #out = Hello <b>there</b>
click #mark
text .card = Stamp this card Stamped.
click #pear
text #choice = You picked: pear
```

Look at the first result: the function returned `<b>`, and the page shows the characters `<b>`. A result is text. If a function really must return HTML, it wraps it: `return xon.html('<b>there</b>');`. XON then cleans the HTML before it shows it (see [security.md](security.md)).

> **Common mistakes**
>
> `XON191: target not found: #out`
> No element matches the selector at the moment the result arrives.
>
> `XON150: expected a selector after ~>`
> Nothing follows the arrow.
>
> `XON179: not a valid selector: #list li >`
> The selector is not valid CSS.

### `|` how the result is put there

By default the result replaces the content of the target. A swap word after `|` changes that:

| Swap | What happens |
| --- | --- |
| `inner` | replaces the content of the target (the default) |
| `append` | adds it at the end, inside the target |
| `prepend` | adds it at the start, inside the target |
| `before` | puts it in front of the target |
| `after` | puts it behind the target |
| `replace` | replaces the target itself |
| `morph` | changes only what is different, so focus and typed text survive (part "morph") |

```html xon-example=guide-swap
<button type="button" id="older" data-xon="@click#get:/guide/more~>#log|append">Load older messages</button>
<button type="button" id="newer" data-xon="@click$newest()~>#log|prepend">Add a new message</button>
<div id="log">
  <p>Message 2</p>
</div>
```

```js xon-example=guide-swap
function newest() { return 'Message 3 '; }
xon.use(newest);
```

```html xon-server=guide-swap /guide/more
<p>Message 1</p>
```

```text xon-expect=guide-swap
click #older
count #log p = 2
text #log p:last-child = Message 1
click #newer
text #log = Message 3 Message 2 Message 1
```

> **Common mistakes**
>
> `XON151: unknown swap "|apend" (inner, replace, append, prepend, before, after)`
> A typing mistake in the swap word.
>
> The swap comes after the target: `~>#log|append`, not `|append~>#log`.

### `~/` the address bar

`~/path` at the end of a token changes the address in the browser after the content is in place, without loading a new page. The Back button then brings the old content back. `~/` alone uses the element's own `href` (or the `action` of a form), which keeps the link working without JavaScript.

```html xon-example=guide-route
<a id="help-link" href="/guide/help" data-xon-route data-xon="@click#get:/guide/help~>#main~/">Help</a>
<main id="main"><p>Welcome.</p></main>
```

```html xon-server=guide-route /guide/help
<h1 id="help-title">Help</h1>
```

```text xon-expect=guide-route
click #help-link
text #help-title = Help
attr #help-link aria-current = page
```

The attribute `data-xon-route` on a link asks XON to mark it as the current page (`aria-current="page"` and the class `xon-active`) while the address matches.

For whole-site navigation there is a shorter way: `data-load-into` on a link, or `data-instant` on the `<body>`; see [words.md](words.md#navigation).

> **Common mistakes**
>
> `XON208: router: not a path on this origin: https://other.example/`
> The address bar can only show addresses of your own site.
>
> Nothing happens with `~/` alone: the element has no `href` (or `action`) to take the address from. Write the path: `~/guide/help`.
>
> Make sure your server can answer the address as a full page too. A visitor may reload the page or open the link in a new tab.

### `.` modifiers

A modifier follows the event and changes when or how the token runs. You can chain them: `@keydown.ctrl.s.prevent`.

| Modifier | Meaning |
| --- | --- |
| `.prevent` | stops what the browser would do (follow the link, send the form) |
| `.stop` | does not let the event reach the elements around this one |
| `.once` | runs only the first time |
| `.self` | only when the event started on this very element, not inside it |
| `.outside` | only when the event happened outside this element (closing a menu) |
| `.window`, `.document` | listens on the window or the document (`@keydown.window.esc`) |
| `.debounce(300)` | waits until the events have paused for 300 ms (250 if you give no number) |
| `.throttle(300)` | runs at most once every 300 ms |
| `.confirm` | asks first; the question is the element's `data-confirm` text |
| `.passive`, `.capture` | the browser's listener options of the same names |
| `.enter` `.esc` `.space` `.tab` `.up` `.down` `.left` `.right` `.delete` `.backspace` | key events: only for this key. One letter or digit (`.s`) and `.f1` to `.f12` work too |
| `.ctrl` `.alt` `.shift` `.meta` | only while this key is held down |

XON does not stop the browser's own behaviour unless you ask with `.prevent`. There is one exception: a link or a form whose token loads content (`#…`) or changes the address (`~/…`) does not also navigate.

```html xon-example=guide-modifiers
<label for="search">Search (press Enter)</label>
<input id="search" data-xon="@keydown.enter$find.runs++">
<p>Searches: <span id="runs" data-xon=":text(find.runs)"></span></p>

<a id="skip" href="/somewhere-else" data-xon="@click.prevent.once$find.clicks++">Count me once, and stay here</a>
<p>Link clicks: <span id="clicks" data-xon=":text(find.clicks)"></span></p>
```

```js xon-example=guide-modifiers
xon.data('find', { runs: 0, clicks: 0 });
```

```text xon-expect=guide-modifiers
fill #search tea
press Enter
text #runs = 1
press a
text #runs = 1
click #skip
text #clicks = 1
```

> **Common mistakes**
>
> `XON192: unknown modifier .prevnet (ignored)`
> A typing mistake. The token still runs, without the modifier.
>
> Key names such as `.enter` only work on key events (`@keydown`, `@keyup`). On `@click` they are unknown modifiers.

### `:` bindings

A binding ties the element to data and keeps it up to date. These are the tokens behind `data-text`, `data-model` and the others.

| Token | Meaning |
| --- | --- |
| `:text(user.name)` | show the value as text |
| `:html(post.body)` | show the value as HTML, cleaned strictly first |
| `:show(cart.count > 0)` | show the element only while the condition is true |
| `:model(user.name)` | two-way tie between a form field and a value |
| `:each(todos.items)` | repeat the content for each item; `:each(todos.items, id)` names the key field |
| `:attr(href, user.page)` | set an attribute from a value |
| `:class(active, menu.open)` | add the class while the condition is true |

```html xon-example=guide-bindings
<label for="colour">Favourite colour</label>
<select id="colour" data-xon=":model(prefs.colour)">
  <option value="green">Green</option>
  <option value="black">Black</option>
</select>
<p id="choice" data-xon=":text(prefs.colour) :class(dark, prefs.colour == 'black') :attr(title, prefs.colour)"></p>
<p id="black-only" data-xon=":show(prefs.colour == 'black')">Black tea needs boiling water.</p>
<div id="story" data-xon=":html(prefs.story)"></div>
```

```js xon-example=guide-bindings
xon.data('prefs', { colour: 'green', story: 'Tea is <em>old</em>.<script src="/bad.js"></script>' });
```

```text xon-expect=guide-bindings
text #choice = green
hidden #black-only
count #story em = 1
count #story script = 0
```

`:attr` checks addresses: a value such as `javascript:…` in `href` or `src` becomes `#`. A value of `false` or nothing removes the attribute; `true` sets it without a value (good for `disabled`).

> **Common mistakes**
>
> `XON156: unknown binding (use :text :html :show :model :each :attr :class with (path))`
> A typing mistake after the colon, or missing brackets.
>
> `XON157: :attr takes 2 argument(s)`
> `:attr` and `:class` need a name and a value: `:attr(href, user.page)`.
>
> `XON194: :attr may not set onclick`
> Event attributes, `style`, `srcdoc` and `data-xon` cannot be set from data.

### `%` templates

`%name` fills the content of the element, used as a row pattern, once for every item of a list called `name`. The list can be data from your script, or JSON that the server wrote into the page inside `<script type="application/json" id="name">`. That second form needs no JavaScript of your own at all.

```html xon-example=guide-template
<ul id="tea-list" data-xon="%teas">
  <li>{$name}: {$price} coins</li>
</ul>

<script type="application/json" id="teas">
[{ "name": "Green", "price": 4 }, { "name": "Oolong", "price": 6 }]
</script>
```

```text xon-expect=guide-template
count #tea-list li = 2
text #tea-list li:last-child = Oolong: 6 coins
```

For data from your script, `:each` (or `data-each`) is the simpler choice: it follows changes by itself. `%name(cart.items)` does the same with a pattern, and `%%name` fills the fields of a form from the first item.

> **Common mistakes**
>
> `XON124: template data not found: #teas`
> There is no element with that `id` holding the JSON.
>
> `XON189: no row markup for the template %teas (put it into the element, a <template id>, or the target)`
> The element is empty, so there is no pattern to repeat.
>
> The JSON must be strict JSON: double quotes around names and text, no comma after the last item.

### `&` send an event on

`@event&other` fires another event, on the element itself or on a target. Use it to let one button press another, to submit a form from outside it, or to tell a different part of the page that something happened.

```html xon-example=guide-amp
<button type="button" id="buy" data-xon="@click&basket:changed~>#badge">Buy tea</button>
<span id="badge" data-xon="@basket:changed$shop.items++ :text(shop.items)"></span>
```

```js xon-example=guide-amp
xon.data('shop', { items: 0 });
```

```text xon-expect=guide-amp
text #badge = 0
click #buy
click #buy
text #badge = 2
```

An event that XON fires is not a person's click. So a token that listens for it cannot send a change to the server (`#post:` and the others are refused), whatever started the chain.

> **Common mistakes**
>
> `XON220: POST request refused: a write needs a real click on a button / link or a form submit - "/orders"`
> You tried to press a "save" button with `&click`. Put the `#post:` token on the button the person really clicks.
>
> `XON148: expected an event name after &`
> Nothing follows the `&`.

### Context variables

Inside the brackets of a function call you can pass these. They start with `$`.

| Variable | What it is |
| --- | --- |
| `$this` | the element the event is for. With `@click~>li` it is the `<li>` that was clicked. (`$el`, `$element` and `$target` mean the same.) |
| `$source` | the element that carries the `data-xon` attribute |
| `$event` | the event. `null` when the token runs by itself. |
| `$value` | the value of the field (`true` / `false` for a checkbox, a list for a multiple select; the text for other elements) |
| `$data` | the element's `data-*` attributes as an object: `data-sku="tea"` is `$data.sku` |
| `$index` | the position of the element among its siblings, starting at 0 |
| `$parent` | the parent element |
| `$children` | the child elements, as a list |

You can read properties with a dot: `$this.id`, `$event.key`, `$data.sku`, `$parent.id`. That is for reading values only. A function is never returned, at most six steps are followed, and no step leads to the document or the window.

```html xon-example=guide-context
<ul id="list" data-xon="@click~>li$pick($this.id, $data.price, $index, $event.type, $source.id)">
  <li id="green" data-price="4">Green</li>
  <li id="oolong" data-price="6">Oolong</li>
</ul>
<p id="picked" data-xon=":text(order.text)"></p>

<label for="amount">Amount</label>
<input id="amount" data-xon="@input$order.amount=$value">
<p id="shown" data-xon=":text(order.amount)"></p>
```

```js xon-example=guide-context
var order = xon.data('order', { text: '', amount: '' });

function pick(id, price, index, type, sourceId) {
  order.text = id + ' costs ' + price + ' (row ' + index + ', ' + type + ' on #' + sourceId + ')';
}
xon.use(pick);
```

```text xon-expect=guide-context
click #oolong
text #picked = oolong costs 6 (row 1, click on #list)
fill #amount 12
text #shown = 12
```

> **Common mistakes**
>
> A word without quotes and without `$` is read as the name of data. `$pick(green)` passes the data called `green` if there is one, and otherwise the text `green`. Write `$pick('green')` when you mean text.
>
> `XON132: not a valid reference: $this..id`
> A path has an empty step.
>
> `$window`, `$document` and `$xon` do not exist. They give nothing.

### Targets and swaps

Where a result goes, and how. This is the short reference; the examples are under [`~>`](#-where-the-result-goes) and [`|`](#-how-the-result-is-put-there).

| Target | Means |
| --- | --- |
| `~>#id`, `~>.class`, `~>(any css selector)` | every element on the page that matches |
| `~>this` | the element itself |
| `~>parent` | its parent |
| `~>next`, `~>prev` | the element after it, before it |
| `~>(closest .card)` | the nearest element around it that matches |
| `~>(find .price)` | the elements inside it that match |
| `~>$showResult` | a function you offered: it gets the result and the element |

| What arrives | How it is put in |
| --- | --- |
| what a function returned | as text. `null` or nothing leaves the target as it is. An object is shown as JSON. |
| what a function returned through `xon.html(…)` | as HTML, cleaned first |
| a server answer marked `X-Xon-Fragment: 1` | as HTML, with its XON attributes working |
| any other server answer | as text |

### Conditions

`data-if`, `data-class-*`, `:show`, `:class` and the value of `:attr` and `:text` take a condition. A condition is read by XON's own small parser. It is never run as JavaScript.

```text
condition  =  part  ||  part  ||  …          (or)
part       =  test  &&  test  &&  …          (and)
test       =  value                          (true when the value is not empty, 0 or false)
           |  value  ==  value               (also  !=  >  <  >=  <=)
           |  ! test                         (not)
           |  ( condition )
value      =  cart.count   'text'   12   true   false   null
```

- `==` and `!=` compare as text, so `cart.count == 2` and `cart.count == '2'` are the same. `>`, `<`, `>=` and `<=` compare as numbers.
- One comparison per test. Write `a > 1 && a < 5`, not `1 < a < 5`.
- There is no arithmetic. For `price * count`, use `xon.calc`.

```html xon-example=guide-conditions
<label for="count">Boxes</label>
<input id="count" type="number" data-model="box.count">
<label for="member"><input id="member" type="checkbox" data-model="box.member"> I am a member</label>

<p id="free" data-if="box.count >= 10 || box.member">Free delivery.</p>
<p id="paid" data-if="!(box.count >= 10 || box.member)">Delivery costs 3 coins.</p>
<p id="few" data-if="box.count > 0 && box.count < 3">Only a few boxes.</p>
```

```js xon-example=guide-conditions
xon.data('box', { count: 1, member: false });
```

```text xon-expect=guide-conditions
hidden #free
visible #paid
visible #few
fill #count 12
visible #free
hidden #paid
hidden #few
fill #count 5
hidden #free
click #member
visible #free
```

> **Common mistakes**
>
> `XON135: one comparison per condition (use && / ||): box.count > 1 > 2`
> Split it: `box.count > 1 && box.count < 5`.
>
> `XON134: not a path or a literal: box.count + 1`
> No sums in conditions. Use `xon.calc`.
>
> `XON136: a value is missing`
> Something like `box.count >` with nothing after it.

---

## 6. Using XON with other libraries

The plain words are ordinary `data-*` attributes, and other libraries use some of the same names: Bootstrap writes `data-toggle="tab"` and `data-table`, older code writes `data-show="#panel"` or `data-load="init"`. XON is careful with markup that is not its own, and you can tell it where its words apply.

**Values that can not be XON's are left alone.** `data-toggle`, `data-show`, `data-hide` and `data-open` take the id of an element. A value that is not an id (`#panel`, `.menu`, `0`, `a b`) - or a word Bootstrap uses (`tab`, `pill`, `collapse`, `dropdown`, `modal`, `tooltip`, `popover`, `button`, `buttons`, `offcanvas`, `list`) when no element has that id - is not XON's: nothing is bound, nothing is reported as an error, and in debug mode (`xon.config({ debug: true })`) the console gets a note (`XON257`) so you can see why the attribute does nothing. `data-load` next to `data-require`, or naming a function you offered with `xon.use`, is not an address and is left alone the same way (`XON258`). `data-table` on anything but a `<table>` is left to its owner (`XON800`, a debug note).

```html xon-example=guide-other-libraries
<ul class="nav">
  <li><a id="bs" href="#home" data-toggle="tab">Home</a></li>
</ul>
<button type="button" id="old" data-toggle=".menu-toggle">Old menu</button>
<button type="button" id="mine" data-toggle="menu">Menu</button>
<nav id="menu" hidden>Links</nav>
```

```text xon-expect=guide-other-libraries
noattr #bs aria-controls
noattr #old aria-controls
attr #mine aria-controls = menu
click #mine
visible #menu
```

**Switch the words off where another library owns the markup.** `data-xon-words="off"` on an element switches the plain words off for it and everything inside it; `data-xon-words="on"` inside switches them on again. The nearest one wins. Symbol tokens (`data-xon="..."`) and XON's own tags (`<xon-tabs>` and your file components) are not plain words and keep working.

```html xon-example=guide-words-off
<div data-xon-words="off">
  <button type="button" id="theirs" data-toggle="panel">Their script handles this</button>
  <div data-xon-words="on">
    <button type="button" id="ours" data-toggle="panel">Ours</button>
  </div>
</div>
<p id="panel" hidden>Panel</p>
```

```text xon-expect=guide-words-off
noattr #theirs aria-controls
click #theirs
hidden #panel
click #ours
visible #panel
```

**Or for the whole page**, with the setting `words`:

| Setting | Plain words work |
| --- | --- |
| `xon.config({ words: true })` | everywhere, except inside `data-xon-words="off"` (the default) |
| `xon.config({ words: 'scoped' })` | only inside `data-xon-words="on"` - for a page that is mostly another library's |
| `xon.config({ words: false })` | nowhere: only symbol tokens, components and your scripts (`data-xon-words="on"` is ignored) |

Write it before XON starts: in `window.xonConfig = { words: 'scoped' }` before the XON script, or in a script that runs before the page is ready. The words of an element are decided once, when XON first wires it.

**The dashboard build** (`dist/xon.dashboard.min.js`, for pages written in the classic forms of the first XON) leaves every element written in a classic form - `data-xon="&template"`, `&onload` ..., or `data-require` - to the classic layer: its `data-show`, `data-load` and the rest mean what they meant there, never a plain word.

> **Common mistakes**
>
> A Bootstrap tab that does not switch: check that Bootstrap's own script is on the page - XON leaves `data-toggle="tab"` to it.
>
> A XON toggle that does nothing: its value must be the id of an element, without `#`. Turn on `xon.config({ debug: true })` and look for `XON257` in the console.

## Where to go next

- [words.md](words.md) - every plain word next to its symbol spelling
- [symbols.md](symbols.md) - every symbol on one page
- [security.md](security.md) - why the rules are what they are
- [errors.md](errors.md) - every error number
- [parts.md](parts.md) - the optional parts and what loads them
- [sortable.md](sortable.md) - lists people reorder by dragging or with the keyboard
