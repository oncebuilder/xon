# Symbols (level 3)

Every plain word has a shorter spelling made of symbols. You write the symbols in one attribute, `data-xon`. One attribute can hold several **tokens**, separated by spaces:

```html
<button type="button" data-xon="@click$addToCart('tea', 1) @click.once$thank()">Add tea</button>
```

A token reads from left to right: **when** (`@click`), **what** (`$addToCart('tea', 1)`), **where the result goes** (`~>#cart`), **how it is put there** (`|append`). Only the "what" is needed.

You never have to use symbols. They are for when the plain words are not enough: your own arguments, a result target, a modifier such as `.prevent`.

## The ten symbols

| Symbol | Means | Example |
| --- | --- | --- |
| `@` | when: an event | `@click`, `@submit`, `@input`, `@load`, `@every(30s)`, `@visible` |
| `.` | a modifier of the event | `@click.prevent`, `@input.debounce(300)`, `@keydown.enter` |
| `$` | call a function, or change data | `$showMenu()`, `$cart.count++` |
| `#` | load from the server | `#get:/news`, `#post:/orders`, `#header` |
| `~>` | where the result goes | `~>#list`, `~>(closest tr)`, `~>$showStats` |
| `\|` | how the result is put there | `\|inner`, `\|replace`, `\|append`, `\|prepend`, `\|before`, `\|after` |
| `~/` | change the address bar | `~/about` |
| `:` | keep the element in step with data | `:text(user.name)`, `:show(cart.count > 0)`, `:each(todos)` |
| `%` | a template | `%row(todos)~>#list`, `%%profile` |
| `&` | send the event on under another name | `@click&refresh` |

## Plain words and their symbols

Each row does exactly the same thing in both spellings. The plain words also add the accessibility attributes (such as `aria-expanded`) for you; with symbols you add them yourself. The full table, with what XON adds and where each word goes, is in [words.md](words.md).

| Plain word (level 1) | Symbols (level 3) |
| --- | --- |
| `data-text="user.name"` | `:text(user.name)` |
| `data-model="user.name"` | `:model(user.name)` |
| `data-if="cart.count > 0"` | `:show(cart.count > 0)` |
| `data-each="todos"` | `:each(todos)` |
| `data-each="todos"` + `data-each-key="id"` | `:each(todos, id)` |
| `data-attr-href="user.url"` | `:attr(href, user.url)` |
| `data-class-active="menu.open"` | `:class(active, menu.open)` |
| `data-on-click="save"` | `@click$save($event, $this)` |
| `data-on-input="search"` + `data-wait="300"` | `@input.debounce(300)$search($event, $this)` |
| `data-on-click="save"` + `data-once` | `@click.once$save($event, $this)` |
| `data-on-keydown="add"` + `data-key="Enter"` | `@keydown.enter$add($event, $this)` |
| `data-on-click="remove"` + `data-confirm="Sure?"` | `@click.confirm$remove($event, $this)` (the question stays in `data-confirm`) |
| `data-toggle="menu"` | `@click$xon.ui.toggle('menu', $this)` |
| `data-show="help"` | `@click$xon.ui.show('help', $this)` |
| `data-hide="help"` | `@click$xon.ui.hide('help', $this)` |
| `data-open="signup"` | `@click$xon.ui.open('signup', $this)` |
| `data-close` | `@click$xon.ui.close($this)` |
| `data-tab="one"` (inside `data-tabs`) | `@click$xon.ui.tab('one', $this) @keydown$xon.ui.tabKey($event, $this)` (on its first use the buttons get their `data-tab` and roles, and their parent becomes the `data-tabs` group) |
| `data-load="/news"` | `@load#get:/news~>(this)` |
| `data-load="/news"` + `data-every="30s"` | `@load#get:/news~>(this) @every(30s)#get:/news~>(this)` |
| `data-load="/news"` + `data-when-visible` | `@visible.once#get:/news~>(this)` |
| `<form action="/join" method="post" data-show-result-in="answer">` | `@submit#post:/join~>#answer` on the form |
| `<a href="/pricing" data-load-into="main">` | `@click#get:/pricing~>#main~/` on the link (`~/` = the address bar shows the link's `href`; the focus move and the title are added by the plain word only) |

## Proof: the same thing, two spellings

The two buttons below do the same. So do the two lines of text.

```html xon-example=symbols-both
<button type="button" id="word" data-toggle="word-menu">Menu (plain word)</button>
<nav id="word-menu" hidden><a href="/a">A</a></nav>

<button type="button" id="sym" data-xon="@click$xon.ui.toggle('sym-menu', $this)">Menu (symbols)</button>
<nav id="sym-menu" hidden><a href="/b">B</a></nav>

<p id="t1" data-text="shop.name"></p>
<p id="t2" data-xon=":text(shop.name)"></p>

<button type="button" id="more" data-xon="@click$shop.count++">One more</button>
<p id="count" data-text="shop.count"></p>
```

```js xon-example=symbols-both
xon.data('shop', { name: 'Tea House', count: 0 });
```

```text xon-expect=symbols-both
click #word
click #sym
visible #word-menu
visible #sym-menu
text #t1 = Tea House
text #t2 = Tea House
click #more
click #more
text #count = 2
```

## Every symbol

### `@` when

| Form | What it does | Example |
| --- | --- | --- |
| `@event` | runs the token when the event happens. Any event name works, your own too (`@cart-changed`). | `@click$showMenu()` |
| `@load` | runs once, as soon as XON wires the element. | `@load#get:/news~>(this)` |
| `@every(time)` | runs again and again: at least `250ms`; write `ms`, `s` or `m`. Stops while the tab is hidden. | `@every(30s)#get:/news~>(this)` |
| `@visible` | runs when the element scrolls into view (`.once` for the first time only). | `@visible.once#get:/comments~>(this)` |
| `@destroy` | runs when the element leaves the page. | `@destroy$cleanUp()` |
| `@event~>selector` | one listener for many children: runs for the child that matches the selector, which is `$this`. | `@click~>.item$pick($this)` |

A token without `@` runs when the element is wired, like `@load`.

**Security:** `@load`, `@every` and `@visible` happen without a person. They may read (`#get:`) and call only functions offered with `xon.use.auto()`. A write is refused.

### `.` modifiers

| Form | What it does |
| --- | --- |
| `.prevent` | stops what the browser would do (follow the link, send the form) |
| `.stop` | the event does not travel further up the page |
| `.once` | only the first time |
| `.self` | only when the event started on the element itself |
| `.outside` | only when the event happened outside the element |
| `.window`, `.document` | listen on the window or the document |
| `.passive`, `.capture` | listener options of the browser |
| `.debounce(ms)` | wait until the events stop for that long (250ms when empty) |
| `.throttle(ms)` | at most once in that time |
| `.confirm` | ask the question of `data-confirm` first |
| `.ctrl`, `.alt`, `.shift`, `.meta` | only while that key is held down |
| `.enter`, `.esc`, `.space`, `.tab`, `.up`, `.down`, `.left`, `.right`, `.delete`, `.backspace`, a letter, `f1` to `f12` | on `@keydown` and `@keyup`: only that key |

### `$` call a function or change data

| Form | What it does | Example |
| --- | --- | --- |
| `$name(arguments)` | calls a function your script offered with `xon.use()` | `$addToCart($data.id, 1)` |
| `$path=value` | changes a value of your data. Also `+=`, `-=`, `*=`, `/=`, `++`, `--`. | `$cart.count++` |

Arguments are values, never code: text in quotes, numbers, `true`, `false`, `null`, a path of your data, and the context words `$this` (the element), `$event`, `$value` (the value of a field), `$data`, `$index`, `$parent`.

### `#` load from the server

| Form | What it does | Example |
| --- | --- | --- |
| `#get:/url` | reads the address and puts the answer into the element (or the `~>` target) | `@click#get:/help~>#panel` |
| `#post:/url`, `#put:`, `#patch:`, `#delete:` | sends a change. A form sends its fields. | `@submit#post:/subscribe~>#answer` |
| `#name` | loads a file of your app, such as a piece of a page | `#header` |

**Security:** a write (`post`, `put`, `patch`, `delete`) is sent only when a person really clicks a button or a link, or submits a form, and only to an address your script allowed with `xon.http.allowWrites('/subscribe')`. The answer becomes HTML only when the server marks it with `X-Xon-Fragment: 1`; otherwise it is shown as text.

### `~>` where the result goes

| Form | Where | Example |
| --- | --- | --- |
| `~>selector` | the element the CSS selector finds. Use brackets for a selector with spaces: `~>(#list li)`. | `~>#panel` |
| `~>(this)`, `~>(parent)`, `~>(next)`, `~>(prev)` | the element itself, or its neighbours | `~>(this)` |
| `~>(closest sel)`, `~>(find sel)` | the nearest parent that matches, or a child that matches | `~>(closest tr)` |
| `~>$name` | hands the result to a function offered with `xon.use()` | `~>$showStats` |

**Accessibility:** give an element that receives answers `role="status"`, so that screen readers read the answer. The plain word `data-show-result-in` does it for you.

### `|` how the result is put there

`|inner` (the default: the content is replaced), `|replace` (the whole element is replaced), `|append`, `|prepend` (added at the end or the start), `|before`, `|after` (added next to the element).

```html
<button type="button" data-xon="@click#get:/more~>#list|append">More</button>
<ul id="list"><li>First</li></ul>
```

### `~/` the address bar

`~/path` puts the path into the address bar after the token ran. `~/` alone uses the element's own `href` or `action`.

### `:` bindings

| Form | What it does | Example |
| --- | --- | --- |
| `:text(path)` | shows a value as text | `:text(user.name)` |
| `:html(path)` | shows a value as HTML, cleaned first: scripts, event attributes, forms and styles are removed | `:html(article.body)` |
| `:show(condition)` | shows the element while the condition is true | `:show(cart.count > 0)` |
| `:model(path)` | a form field and your data stay the same, both ways | `:model(user.name)` |
| `:each(list)`, `:each(list, key)` | repeats the row inside for every item | `:each(todos, id)` |
| `:attr(name, path)` | sets an attribute. Never `on…`, `style`, `srcdoc` or `data-xon`; an address such as `javascript:` becomes `#`. | `:attr(href, user.url)` |
| `:class(name, condition)` | adds the class while the condition is true | `:class(active, menu.open)` |

A condition can use paths of your data, text in quotes, numbers, `!`, `&&`, `||`, `==`, `!=`, `>`, `<`, `>=`, `<=` and brackets. It cannot call anything.

### `%` templates

| Form | What it does | Example |
| --- | --- | --- |
| `%name`, `%name(source)` | fills a template once per item of a list (your data, or an address that answers JSON) | `%row(todos)~>#list` |
| `%!name` | the same, before the other tokens of the element | `%!row(todos)~>#list` |
| `%%name` | fills the fields of a form from your data | `%%profile` |

The blanks of a row, `{title}`, are filled with text, never HTML.

### `&` send the event on

`@click&refresh` sends the event `refresh` from the element after the click. Another element can listen for it with `@refresh`.

## When a token is wrong

A token that cannot be read is reported once, with its number and a fix (see [errors.md](errors.md)), and the rest of the page keeps working. To check markup before it reaches a browser, run `node tools/lint.js page.html`, or call `xon.validate(markup)` in the page.

The same list, machine-readable, is `dist/xon.vocabulary.json` (built from [vocabulary/core.json](vocabulary/core.json)).
