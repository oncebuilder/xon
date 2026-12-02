# The official components: tabs, menus, dialogs and more

Twelve ready-made tags that work with the mouse, the keyboard and a screen reader: `<xon-tabs>`, `<xon-accordion>`, `<xon-dialog>`, `<xon-menu>`, `<xon-toast>`, `<xon-tooltip>`, `<xon-combobox>`, `<xon-multiselect>`, `<xon-date>`, `<xon-countdown>`, `<xon-pagination>` and `<xon-table>`. (To let people reorder a list, see the part [sortable](sortable.md).)

Each one is an ordinary [file component](components.md): a small `.html` file and its `.js` file in the folder `components/`. You do not have to know how components work to use them. Write the tag, and XON downloads the two files the first time the page uses it.

## Getting started

1. Copy the folder `components/` of XON next to your page (or only the files of the tags you want: `xon-tabs.html` and `xon-tabs.js`, and so on).
2. Load XON as usual: `<script src="/xon/xon.min.js" defer></script>`.
3. If you like the look that comes with them, add the optional stylesheet: `<link rel="stylesheet" href="/components/xon-ui.css">`. Every component works without it.

```html
<link rel="stylesheet" href="/components/xon-ui.css">
<xon-tabs label="Plans">
  <section data-label="Monthly">£9 a month.</section>
  <section data-label="Yearly">£90 a year.</section>
</xon-tabs>
<script src="/xon/xon.min.js" defer></script>
```

That is the whole page. Nothing else of XON is needed.

What all twelve have in common:

- **Native elements first.** The dialog is a real `<dialog>`, the menu and the tooltip are native popovers, the accordion is made of `<details>`, the date field is the browser's own `<input type="date">`, links are real links. What the browser already does well is left to the browser.
- **The keyboard works** as the [WAI-ARIA Authoring Practices](https://www.w3.org/WAI/ARIA/apg/) describe for each pattern. Every component's keys are listed below.
- **Roles and states are set for you** (`role="tab"`, `aria-selected`, `aria-expanded`, `aria-activedescendant`, `aria-current` ...) and kept up to date.
- **Light DOM.** The content stays in your page: your CSS reaches it, search engines read it, and without JavaScript the content is still there (tabs show all panels, links still go to their page).
- **Words are text.** Every attribute you write is put in the page as text, never as HTML.
- **Events in plain words.** A component tells the page what happened with an event you can catch with `data-on-<event>`: most of them say `choose`.

```html
<xon-menu label="Actions" data-on-choose="picked">...</xon-menu>

<script src="/js/xon.min.js" defer></script>
<script src="/js/app.js" defer></script>
```

```js
// /js/app.js - a file of its own: no inline script, so it works under  Content-Security-Policy: script-src 'self'
function picked(event) { console.log(event.detail.text); }
xon.use(picked);
```

Why this order works: scripts with `defer` run one after the other, in the order they are written, after the page
is read. So `app.js` runs after `xon.min.js` (and `xon` exists), and before XON wires the page (it does that when
the page is ready), so `picked` is known when the first `choose` arrives. Do not write the handler in an inline
`<script>` before XON: it is blocked by the Content Security Policy, and without one it runs before the deferred
XON file, when `xon` does not exist yet.

## Tabs: `<xon-tabs>`

Every element inside the tag is a panel. Its `data-label` names its tab (or, without one, its first heading).

```html xon-example=ui-tabs
<xon-tabs label="Plans">
  <section data-label="Monthly"><p>£9 a month, stop any time.</p></section>
  <section data-label="Yearly"><p>£90 a year: two months free.</p></section>
  <section data-label="Team"><p>£25 a month for five people.</p></section>
</xon-tabs>
```

```text xon-expect=ui-tabs
attr [role=tab]:first-child aria-selected = true
hidden xon-tabs section:nth-of-type(2)
click [role=tab]:nth-child(2)
attr [role=tab]:nth-child(2) aria-selected = true
visible xon-tabs section:nth-of-type(2)
hidden xon-tabs section:nth-of-type(1)
press ArrowRight
focus [role=tab]:nth-child(3)
attr xon-tabs selected = 3
press Home
focus [role=tab]:nth-child(1)
```

| Attribute | What it does |
| --- | --- |
| `label="Plans"` | the name of the tab list, read by screen readers |
| `selected="2"` | which tab is selected (1 is the first). It changes when someone picks a tab, and you can set it from a script |
| `vertical` | the tabs stand in a column: Up and Down move between them |
| `data-label="..."` on a panel | the words on its tab |

| Key | What happens |
| --- | --- |
| Tab | goes to the selected tab, then into its panel |
| Right / Left (Down / Up with `vertical`) | the next / previous tab, and it is shown at once; from the last one back to the first |
| Home / End | the first / last tab |

Event: `choose` with `event.detail` = `{ index, label }` (index 0 is the first tab).

The core also has the plain words `data-tabs` and `data-tab` ([words.md](words.md)) for tabs you write button by button. `<xon-tabs>` writes the buttons for you.

## Accordion: `<xon-accordion>`

A group of `<details>`. The browser opens and closes them (Enter and Space on a header); the component adds the arrow keys between the headers and, with `single`, keeps only one open.

```html xon-example=ui-accordion
<xon-accordion single>
  <details><summary>Delivery</summary><p>Three working days.</p></details>
  <details><summary>Returns</summary><p>Thirty days, free of charge.</p></details>
  <details><summary>Payment</summary><p>Card or bank transfer.</p></details>
</xon-accordion>
```

```text xon-expect=ui-accordion
count xon-accordion .xon-accordion = 1
click details:nth-of-type(1) summary
count details[open] = 1
click details:nth-of-type(2) summary
count details[open] = 1
count details:nth-of-type(2)[open] = 1
press ArrowDown
focus details:nth-of-type(3) summary
press Home
focus details:nth-of-type(1) summary
```

| Attribute | What it does |
| --- | --- |
| `single` | opening one closes the others (the browser's own `<details name>` where it has it) |
| `open` on a `<details>` | that one starts open |

| Key | What happens |
| --- | --- |
| Enter / Space | opens or closes the section (the browser does this) |
| Down / Up | the next / previous header (and round again) |
| Home / End | the first / last header |

Event: `toggled` with `{ index, open }`.

## Dialog: `<xon-dialog>`

A modal dialog on the native `<dialog>`: while it is open the rest of the page cannot be reached, Esc closes it, and the focus goes back to the button that opened it. The browser does all three.

```html xon-example=ui-dialog
<xon-dialog label="Newsletter" button="Sign up">
  <p>One email a month. No spam.</p>
  <label>Email <input type="email" name="email"></label>
</xon-dialog>
```

```text xon-expect=ui-dialog
text .xon-dialog-open = Sign up
hidden dialog
click .xon-dialog-open
visible dialog
focus dialog input
count xon-dialog[open] = 1
press Escape
hidden dialog
focus .xon-dialog-open
noattr xon-dialog open
```

| Attribute | What it does |
| --- | --- |
| `label="Newsletter"` | the title of the dialog (a heading inside it, and its accessible name). Without it, your first heading names the dialog |
| `button="Sign up"` | the words on the button that opens it. Without it there is no button: open it from your own `<button data-open="id">` (give the tag an `id`) |
| `close="Close"` | the words on the close button (default "Close") |
| `open` | the dialog is open. Set it or remove it from a script to open or close the dialog |

A `<button data-close>` inside your content closes the dialog too (a core word). From a script: `document.getElementById('news').showModal()` and `.close()`.

Event: `closed` with `{ value }` (the dialog's return value, "close" when the close button was used).

## Menu: `<xon-menu>`

A menu button. The buttons and links you write inside the tag are the menu items. The menu is a native popover: a click anywhere else closes it.

```html xon-example=ui-menu
<xon-menu label="Actions" data-on-choose="picked">
  <button type="button">Edit</button>
  <button type="button">Delete</button>
  <hr>
  <a href="#help">Help</a>
</xon-menu>
<p id="said" role="status"></p>
```

```js xon-example=ui-menu
xon.use(function picked(event) {
  document.getElementById('said').textContent = 'You chose ' + event.detail.text;
});
```

```text xon-expect=ui-menu
attr .xon-menu-button aria-expanded = false
click .xon-menu-button
attr .xon-menu-button aria-expanded = true
focus [role=menuitem]:first-child
press ArrowDown
focus [role=menuitem]:nth-child(2)
press Enter
text #said = You chose Delete
attr .xon-menu-button aria-expanded = false
focus .xon-menu-button
```

| Attribute | What it does |
| --- | --- |
| `label="Actions"` | the words on the menu button |
| `value="..."` or `data-value="..."` on an item | what `event.detail.value` says (default: the item's words) |

| Key | What happens |
| --- | --- |
| Enter / Space / Down on the button | opens the menu on the first item |
| Up on the button | opens the menu on the last item |
| Down / Up in the menu | the next / previous item (and round again) |
| Home / End | the first / last item |
| a letter | the next item that starts with it |
| Enter / Space on an item | chooses it; the menu closes and the focus goes back to the button |
| Esc | closes the menu; the focus goes back to the button |
| Tab | closes the menu and goes on |

Event: `choose` with `{ index, text, value }`. A disabled `<button>` is left out. An `<hr>` becomes a separator.

## Messages: `<xon-toast>`

Short messages such as "Saved". Put one `<xon-toast>` in the page; show a message with `.show(text)`. The messages are read out by screen readers (politely, or at once with `urgent`), stay while the pointer or the keyboard focus is on them, and have a button to dismiss them.

```html xon-example=ui-toast
<xon-toast id="note" timeout="0"></xon-toast>
<button type="button" data-on-click="save">Save</button>
```

```js xon-example=ui-toast
xon.use(function save() {
  document.getElementById('note').show('Your changes are saved');
});
```

```text xon-expect=ui-toast
count xon-toast [role=status] = 1
click button
text [role=status] p = Your changes are saved
attr .xon-toast-dismiss aria-label = Dismiss
click .xon-toast-dismiss
count .xon-toast-item = 0
```

| Attribute | What it does |
| --- | --- |
| `timeout="6000"` | how long a message stays, in milliseconds (default 6000). `0`: until it is dismissed |
| `message="Saved"` | shows this message - also when the page arrives (a message from the server) or when it changes (`data-attr-message="app.notice"`) |
| `urgent` | the `message` attribute is urgent (see below) |
| `dismiss="Close message"` | the name of the dismiss button (default "Dismiss") |

From a script: `el.show(text)` or `el.show(text, { urgent: true, timeout: 0 })`. Urgent messages are in a `role="alert"` region and are read out at once; use them for errors only. `show()` gives back `{ close() }`.

Esc dismisses the message that has the focus. At most five messages are kept; the oldest goes first.

## Tooltip: `<xon-tooltip>`

A short description of the control inside the tag. It shows when the pointer is on the control and when the control has the keyboard focus. The pointer can move onto the tooltip without it going away, and Esc hides it (WCAG 1.4.13).

```html xon-example=ui-tooltip
<xon-tooltip text="Copies the address of this page">
  <button type="button">Copy link</button>
</xon-tooltip>
```

```text xon-expect=ui-tooltip
count [role=tooltip] = 1
count button[aria-describedby] = 1
hidden [role=tooltip]
press Tab
visible [role=tooltip]
press Escape
hidden [role=tooltip]
```

| Attribute | What it does |
| --- | --- |
| `text="..."` | what the tooltip says. It can change at any time |

A tooltip only describes. It never holds a link or a button - for that, use `<xon-menu>` or `<xon-dialog>`. The control must still have a name of its own (its words, or `aria-label`): the tooltip is extra.

## Suggestions: `<xon-combobox>`

A text field that suggests values as you type. The suggestions are the `<option>`s of a `<datalist>` you write inside the tag, a `<datalist>` elsewhere in the page (`list="its-id"`), a list in `options="Red|Green|Blue"`, or the answer of your server (`src`). The form receives the value of the chosen option.

```html xon-example=ui-combobox
<xon-combobox label="Colour" name="colour">
  <datalist>
    <option value="r">Red</option>
    <option value="g">Green</option>
    <option value="b">Blue</option>
  </datalist>
</xon-combobox>
```

The `<datalist>` is what keeps this valid HTML: an `<option>` may only stand inside `<select>`, `<datalist>` or
`<optgroup>`. Bare `<option>`s directly inside `<xon-combobox>` still work (older pages keep working), but they are
not valid HTML and `node tools/lint.js` reports them.

```text xon-expect=ui-combobox
count [role=combobox] = 1
fill [role=combobox] r
count [role=option] = 2
text .xon-combobox-status = 2 suggestions
press ArrowDown
attr [role=option]:first-child aria-selected = true
focus [role=combobox]
press Enter
value [role=combobox] = Red
value input[type=hidden] = r
attr [role=combobox] aria-expanded = false
```

| Attribute | What it does |
| --- | --- |
| `label="Colour"` | the label of the field (a real `<label>`) |
| `name="colour"` | the name the form sends. It sends the `value` of the chosen option, or the typed text |
| `value="r"` | the value at the start |
| `options="Red\|Green\|Blue"` | suggestions without `<option>`s |
| `list="colours"` | the `<option>`s of `<datalist id="colours">` elsewhere in the page |
| `src="/cities"` | suggestions from your server (see below) |
| `placeholder`, `required`, `disabled` | as on an `<input>` |
| `count="{n} results"`, `count-one="1 result"`, `none="Nothing found"` | what a screen reader hears after each key (default "{n} suggestions", "1 suggestion", "No suggestions") |

| Key | What happens |
| --- | --- |
| typing | the list shows the suggestions that contain the text |
| Down / Up | opens the list, and moves through it (the focus stays in the field; `aria-activedescendant` says which suggestion is meant) |
| Alt+Down | opens the list without moving |
| Enter | takes the suggestion |
| Esc | closes the list; a second Esc empties the field |

Event: `choose` with `{ value, label }`.

### What the server must send

With `src="/cities"`, the component asks `/cities?q=<the typed text>` (a GET, at most one every 200 ms, the last answer wins) and expects JSON: a list of words, or a list of `{ "value", "label" }`.

```text
GET /cities?q=par     ->   ["Paris", "Parma"]
GET /countries?q=fr   ->   [{ "value": "FR", "label": "France" }]
```

The answer is data: it is read as strict JSON and shown as text. `src` must be an address on your own site.

## Several values: `<xon-multiselect>`

A field to choose several values from one list: typing filters the list, each chosen value becomes a chip with a button
that removes it, and two buttons choose everything shown or nothing. It replaces libraries such as SlimSelect or
Select2 for multiple choice. Write a native `<select multiple>` inside it: without JavaScript the page still has a
working list, and with it the component takes the select's options, its `name`, `required` and the options that are
`selected` (the select itself then sends nothing).

```html xon-example=ui-multiselect
<form id="post">
  <xon-multiselect label="Tags" max="2">
    <select name="tags[]" multiple aria-label="Tags">
      <option value="news" selected>News</option>
      <option value="tips">Tips</option>
      <option value="events">Events</option>
    </select>
  </xon-multiselect>
</form>
```

```text xon-expect=ui-multiselect
count .xon-multiselect-chip = 1
attr .xon-multiselect-chip aria-label = Remove News
fill [role=combobox] ti
count [role=option] = 1
text .xon-multiselect-status = 1 option
press ArrowDown
press Enter
count .xon-multiselect-chip = 2
count input[type=hidden][name="tags[]"] = 2
text .xon-multiselect-count = 2 chosen / 2
attr [role=listbox] aria-multiselectable = true
```

The form receives one value per chosen option under the `name` - with `name="tags[]"` PHP reads an array, and
`new FormData(form).getAll('tags[]')` gives the list. `el.value` is the list of chosen values; set it to choose others
(`el.value = ['news', 'events']`).

| Attribute | What it does |
| --- | --- |
| `label="Tags"` | the label of the field (a real `<label>`) |
| `name="tags[]"` | the name the form sends (or the `name` of the `<select>` inside) |
| `options="Red\|Green\|Blue"` | the options without a `<select>` |
| `value="Red\|Blue"` | the values chosen at the start |
| `max="3"` | at most this many: the other options are then marked unavailable, and a screen reader hears why |
| `placeholder`, `required`, `disabled` | as on an `<input>` (`required`: at least one; the form is not sent without it) |
| `select-all="All"`, `select-none="None"` | the words of the two buttons (default "Select all", "Clear") |
| `count`, `count-one`, `added`, `removed`, `full`, `remove`, `chosen`, `chosen-count`, `required-message` | what a screen reader hears ("{n} options", "{label} chosen", "{label} removed", "You can choose up to {n}", "Remove {label}", "Chosen", "{n} chosen", "Choose at least one.") |

| Key | What happens |
| --- | --- |
| typing | the list shows the options that contain the text |
| Down / Up | opens the list and moves through it (the focus stays in the field; `aria-activedescendant` says which option is meant) |
| Enter | chooses the option, or un-chooses it - the list stays open for the next one |
| Esc | closes the list; a second Esc empties the filter |
| Backspace in the empty field | removes the last chip |
| Left in the empty field | goes to the last chip; Tab / Shift+Tab move between the chips |
| Delete or Backspace on a chip, Enter / Space | removes that value |

Events: `choose` with `{ values, labels, value, label, selected }` (and a `change` that bubbles from the tag).

## Date: `<xon-date>`

The browser's own date field, with what it lacks: a label, the allowed dates in words, and a message in words when the date is outside them.

```html xon-example=ui-date
<xon-date label="Arrival" name="arrival" min="2026-06-01" max="2026-06-30" hint="Any day in June 2026." message="Choose a day in June 2026."></xon-date>
```

```text xon-expect=ui-date
text .xon-date-label = Arrival
text .xon-date-hint = Any day in June 2026.
fill input[type=date] 2026-07-02
press Tab
attr input[type=date] aria-invalid = true
text .xon-date-error = Choose a day in June 2026.
fill input[type=date] 2026-06-12
press Tab
noattr input[type=date] aria-invalid
```

| Attribute | What it does |
| --- | --- |
| `label`, `name`, `value` | as on a field; `value` is written `YYYY-MM-DD` |
| `min`, `max` | the first and last date allowed (`YYYY-MM-DD`) |
| `hint="..."` | the words under the field. Without it: "From 1 June 2026 to 30 June 2026." in the language of the page (`<html lang>`) |
| `message="..."` | your words when the date is not allowed. Without it XON says which date is the first or last allowed one |
| `required`, `disabled`, `readonly` | as on an `<input>` |

Keys: everything the browser's date field does, plus Alt+Down to open the calendar. Event: `choose` with `{ value }` when a valid date is entered.

## Pages: `<xon-pagination>`

Previous, the page numbers and Next in a `<nav>`. With `href` they are real links (your server renders each page, and they work without JavaScript). Without `href` they are buttons and the component tells your script which page was chosen.

```html xon-example=ui-pagination
<xon-pagination label="Result pages" pages="9" page="1" data-on-choose="show"></xon-pagination>
<p id="shown" role="status">Page 1</p>
```

```js xon-example=ui-pagination
xon.use(function show(event) {
  document.getElementById('shown').textContent = 'Page ' + event.detail.page;
});
```

```text xon-expect=ui-pagination
attr [aria-current=page] aria-label = Page 1
click [data-page-kind=next]
text #shown = Page 2
attr [aria-current=page] aria-label = Page 2
focus [data-page-kind=next]
click [aria-label="Page 9"]
attr xon-pagination page = 9
```

The same with links:

```html xon-example=ui-pagination-links
<xon-pagination label="Result pages" pages="20" page="10" href="/search?q=tea&amp;page={page}"></xon-pagination>
```

```text xon-expect=ui-pagination-links
attr [aria-current=page] href = /search?q=tea&page=10
attr [data-page-kind=next] href = /search?q=tea&page=11
count xon-pagination li = 9
```

| Attribute | What it does |
| --- | --- |
| `pages="20"` | how many pages there are |
| `page="3"` | the current page (1 is the first) |
| `href="/news?page={page}"` | makes links; `{page}` becomes the number |
| `label="..."` | the name of the `<nav>` (default "Pages") |
| `previous`, `next`, `page-label="Page {n}"` | the words, in your language |

At most seven places are shown: the first page, the last page and the pages around the current one, with "…" between. The current page has `aria-current="page"`. Pressing Next again and again with the keyboard keeps the focus on Next.

## Tables: `<xon-table>`

A `<table data-table>` - sorted, filtered and paged by the [table part](table.md) - with what goes around it: a labelled filter box, the status line, the pager, and a box that scrolls sideways on small screens and that the keyboard can scroll too.

```html xon-example=ui-table
<xon-table filter="Filter people">
  <table data-table="people" data-page-size="2">
    <caption>People</caption>
    <thead><tr><th data-sort="name">Name</th><th data-sort="age" data-type="number">Age</th></tr></thead>
    <tbody><tr><td>{name}</td><td>{age}</td></tr></tbody>
  </table>
</xon-table>
```

```js xon-example=ui-table
xon.data('people', [
  { name: 'Zoe', age: 30 },
  { name: 'Adam', age: 41 },
  { name: 'Bea', age: 25 }
]);
```

```text xon-expect=ui-table
text .xon-table-status = Page 1 of 2, 3 rows
click th:nth-child(2) button
text tbody tr:first-child td:first-child = Bea
fill input[type=search] zo
wait 300
text .xon-table-status = Page 1 of 1, 1 of 3 rows
```

| Attribute | What it does |
| --- | --- |
| `filter="Filter people"` | the label of the filter box (default "Filter") |
| `no-filter` | no filter box |
| `pages="Pages of people"` | the name of the pager (default: the caption + " pages") |
| `label="..."` | the name of the scroll box (default: the caption) |

Everything else - sorting, `data-table-src`, page sizes, your language - is the table part's: see [table.md](table.md).

## Time left: `<xon-countdown>`

The time left until a moment (`to`) or for a duration (`duration`). The visible clock is a `role="timer"`, which a
screen reader does not read out by itself: people who use one hear the time left only at a few milestones and when the
time is up - never every second. While the page is hidden or the tag is scrolled out of view, the clock stops ticking
(the end still comes on time).

```html xon-example=ui-countdown
<p><xon-countdown label="Your seat is held for" duration="10m"></xon-countdown></p>
<p><xon-countdown id="over" label="The sale ended" to="2020-01-01T00:00:00Z" done="The sale is over"></xon-countdown></p>
```

```text xon-expect=ui-countdown
text xon-countdown time = 10:00
attr xon-countdown [role=timer] aria-labelledby = xc1-label xc1-words
text #over .xon-countdown-status = The sale is over
text #over time = 00:00
```

| Attribute | What it does |
| --- | --- |
| `to="2026-12-31T23:59:59Z"` | the moment to count down to (a date and time; with `Z` or an offset it is the same moment everywhere) |
| `duration="10m"` | a duration from when the tag appears: `90` (seconds), `90s`, `10m`, `1h30m`, `2d` |
| `label="Offer ends in"` | what is counted down (part of the timer's name) |
| `milestones="1h 10m 1m 10s"` | when the time left is said (this is the default); `milestones="off"`: only at the end |
| `done="Time is up"` | what is said at the end (the default) |
| `left="{time} left"` | how the time left is said at a milestone |
| `paused` | stops a duration where it is; remove it to go on (`to` is a fixed moment and does not pause) |
| `finished` | set by the component when the time is up (for your CSS) |

`el.restart()` starts a duration again. The time is said in the language of the page (`lang`), with the browser's own
words for days, hours, minutes and seconds.

Event: `done` (once, when the time is up).

## Pages that the server renders

Your server can send a component already rendered (for search engines, or so that nothing moves while the page loads). Mark the tag with `data-xon-rendered`; XON keeps what the server wrote and only adds the behaviour. For the official components, write the same markup the component file makes:

```html
<xon-tabs data-xon-rendered>
  <div class="xon-tabs-list" role="tablist">
    <button type="button" role="tab" id="monthly-tab" aria-selected="true" aria-controls="monthly">Monthly</button>
    <button type="button" role="tab" id="yearly-tab" aria-selected="false" aria-controls="yearly" tabindex="-1">Yearly</button>
  </div>
  <section id="monthly" role="tabpanel" aria-labelledby="monthly-tab" tabindex="0">£9 a month.</section>
  <section id="yearly" role="tabpanel" aria-labelledby="yearly-tab" tabindex="0" hidden>£90 a year.</section>
</xon-tabs>
```

The rules are in [components.md](components.md#a-component-the-server-already-rendered).

## Your look

`components/xon-ui.css` is a small, optional stylesheet. It uses a few custom properties you can change:

```css
:root { --xon-ui-accent: #0a7d4f; --xon-ui-radius: 0; }
```

Without it, the components still work: what must be hidden is hidden with the `hidden` attribute, and the popovers place themselves next to their button. Every component's markup has plain class names (`.xon-menu-button`, `.xon-toast-item` ...) for your own CSS. Focus outlines are never removed.

## Changing a component

The files are yours. Copy `xon-menu.html` and `xon-menu.js` to `my-menu.html` and `my-menu.js`, change the name inside the `.js` file (`xon.component('my-menu', ...)`) and use `<my-menu>`. See [components.md](components.md) for how a component file works.

`components/manifest.json` lists every file with its SHA-256. `node tools/add-component.js components/xon-tabs.html --dir my-site/components` copies one component and checks its files.

## Messages

| Code | When |
| --- | --- |
| XON450 | `<xon-combobox src>` names another site: suggestions only come from your own site |
| XON451 | the `src` of a `<xon-combobox>` did not answer a JSON list |
| XON455 | `<xon-table>` has no `<table data-table>` inside |
| XON460 | the `to` of a `<xon-countdown>` is not a date and time |
| XON461 | the `duration` of a `<xon-countdown>` is not a duration |

Everything about loading the files (a missing file, a file from another site) is reported by the components part: XON400 - XON419, see [components.md](components.md#messages).

## Limits

- The words the components add ("Close", "Previous", "2 suggestions", the date hint) are English by default; every one of them can be replaced with an attribute.
- `<xon-combobox>` shows at most 50 suggestions and filters by "contains". It is not a `<select>`: a person can type a value that is not in the list (check it on the server).
- `<xon-multiselect>` filters by "contains" and shows every option that matches; for thousands of options use a
  `<xon-combobox src>` that asks your server.
- `<xon-countdown>` counts with the clock of the visitor's device.
- `<xon-date>` is the browser's date field, so its look and its calendar are the browser's.
- `<xon-menu>` and `<xon-tooltip>` place themselves under / above their control when they open; they do not follow the page while it scrolls.
- The components are made for current browsers (native `<dialog>` and popover). In a browser without popovers, the menu and the tooltip fall back to the `hidden` attribute.
