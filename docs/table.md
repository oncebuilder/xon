# Tables: sort, filter and pages

The table part turns a normal HTML `<table>` into one that people can sort, filter and page through - with the mouse, the keyboard or a screen reader.

You write a real table. XON adds the rest. The part is a small extra file (`parts/xon.table.js`) that is downloaded only by pages that have a `data-table`.

## The shortest table

Give the table a name with `data-table`, write one row with blanks, and say which headers can be sorted with `data-sort`.

```html xon-example=table-orders
<table data-table="orders" data-page-size="2">
  <caption>Orders</caption>
  <thead>
    <tr>
      <th data-sort="id" data-type="number">No.</th>
      <th data-sort="customer">Customer</th>
      <th data-sort="total" data-type="number">Total</th>
      <th>Note</th>
    </tr>
  </thead>
  <tbody>
    <tr><td>{id}</td><td>{customer}</td><td>{total}</td><td>{note}</td></tr>
  </tbody>
</table>

<label>Filter orders <input type="search" data-table-filter="orders" data-wait="0"></label>
<nav data-table-pager="orders" aria-label="Orders pages"></nav>
<p data-table-status="orders"></p>
```

```js xon-example=table-orders
xon.data('orders', [
  { id: 1, customer: 'Zoe',  total: 10,   note: 'first order' },
  { id: 2, customer: 'Adam', total: 9.5,  note: 'gift' },
  { id: 3, customer: 'Bea',  total: 1200, note: '' },
  { id: 4, customer: 'Carl', total: 100,  note: 'gift wrap' },
  { id: 5, customer: 'Dana', total: 55,   note: '' }
]);
```

```text xon-expect=table-orders
count tbody tr = 2
text [data-table-status] = Page 1 of 3, 5 rows
attr th:nth-child(3) aria-sort = none
click th:nth-child(3) button
attr th:nth-child(3) aria-sort = ascending
text tbody tr:first-child td:nth-child(2) = Adam
click th:nth-child(3) button
attr th:nth-child(3) aria-sort = descending
text tbody tr:first-child td:nth-child(2) = Bea
click [data-table-go="2"]
attr [data-table-go="2"] aria-current = page
text [data-table-status] = Page 2 of 3, 5 rows
text tbody tr:first-child td:nth-child(2) = Dana
fill [data-table-filter] gift
wait 100
count tbody tr = 2
text [data-table-status] = Page 1 of 1, 2 of 5 rows
hidden [data-table-pager]
```

What happened:

- `xon.data('orders', [...])` made a list named `orders`. The table shows it, and shows it again whenever the list changes (`xon.data('orders').push({...})`).
- The row in the `<tbody>` is the pattern for every row. A blank like `{customer}` is filled with the field `customer` of one item. The value is always shown **as text** - if an item holds `<b>hi</b>`, people see exactly those characters.
- Each `<th data-sort="...">` got a real button. One press sorts from small to large, the next press from large to small.
- The search field, the pager and the status line find their table by its name.

## The words

| You write | Where | What it does |
|---|---|---|
| `data-table="orders"` | `<table>` | The name of the table. With a row that has blanks it is also the name of your `xon.data` list (`orders`, or a list inside a store: `shop.orders`). |
| `data-table-src="/orders.json"` | `<table>` | The server sorts, filters and pages. See [Rows from the server](#rows-from-the-server). |
| `data-page-size="20"` | `<table>` | How many rows one page shows (1 to 1000). Leave it out to show all rows. From the server the size is 20 unless you say otherwise. |
| `data-row-key="id"` | `<table>` | The field that is different in every row. With it a row keeps its element when the list is sorted or changed (focus and typed text survive). |
| `data-filter-fields="customer,note"` | `<table>` | The filter looks only in these fields. Leave it out to look in all fields. |
| `data-table-virtual` | `<table>` | For very long lists: only the rows you can see are in the page (uses the `virtual` part). See [Long lists](#long-lists). |
| `data-total="137"` | `<table>` | Only with `data-table-src` and rows the server already rendered: the number of all rows, so no request is needed at the start. |
| `data-sort="total"` | `<th>` | This column can be sorted by the field `total`. |
| `data-type="number"` | `<th>` | How to compare: `number`, `date`, or `text` (the default). |
| `aria-sort="descending"` | `<th>` | Written by you in the HTML: the table starts sorted by this column. |
| `data-value="2024-03-01"` | `<td>` | Only for plain rows: the value to sort by when the cell shows something else ("1 March"). |
| `data-table-filter="orders"` | `<input type="search">` | The filter box of the table. `data-wait="400"` changes how long it waits after the last key (250 ms). |
| `data-table-pager="orders"` | `<nav>` | The page buttons are built in here. Give the `<nav>` an `aria-label`. |
| `data-table-status="orders"` | `<p>` | "Page 2 of 7, 137 rows" is written here, and read out politely by screen readers. Errors are shown here as well. |

How the three kinds of sorting work:

- `text` - compared the way the language of the page does (`<html lang="pl">`): upper and lower case are equal, `É` sorts next to `E`, `item 2` comes before `item 10`.
- `number` - `1,200`, `12.50` and `€ 9` are read as numbers.
- `date` - anything the browser understands as a date; `2024-03-01` always works.

Rows without a value come last, in both directions. Rows that are equal keep the order they had.

## Three places the rows can come from

The part looks at your markup once and picks one:

1. **`data-table-src` is there** - the rows come from the server, page by page.
2. **The `<tbody>` has a row with blanks** (or a `<template>`) - the rows come from your `xon.data` list.
3. **The `<tbody>` has plain rows** - the rows that are already in the page are sorted, filtered and paged where they are. No list and no server address is needed.

### Plain rows: the table works without JavaScript

This is the most robust way: the server writes the whole table. Without JavaScript people see all rows. With XON they can also sort and filter.

```html xon-example=table-plain
<table data-table="team">
  <caption>Team</caption>
  <thead>
    <tr>
      <th data-sort="name">Name</th>
      <th data-sort="joined" data-type="date">Joined</th>
      <th data-sort="age" data-type="number">Age</th>
    </tr>
  </thead>
  <tbody>
    <tr><td>Zoe</td><td data-value="2024-03-01">1 March 2024</td><td>31</td></tr>
    <tr><td>Adam</td><td data-value="2019-11-12">12 November 2019</td><td>44</td></tr>
    <tr><td>Bea</td><td data-value="2021-06-30">30 June 2021</td><td>27</td></tr>
  </tbody>
</table>
<p data-table-status="team"></p>
```

```text xon-expect=table-plain
count tbody tr = 3
text [data-table-status] = 3 rows
attr thead th:first-child scope = col
click th:nth-child(1) button
text tbody tr:first-child td:first-child = Adam
attr th:nth-child(1) aria-sort = ascending
click th:nth-child(2) button
text tbody tr:first-child td:first-child = Adam
click th:nth-child(2) button
text tbody tr:first-child td:first-child = Zoe
attr th:nth-child(2) aria-sort = descending
attr th:nth-child(1) aria-sort = none
click th:nth-child(3) button
text tbody tr:first-child td:first-child = Bea
```

The same `<tr>` elements are moved, so links, buttons and anything else inside the rows keeps working.

### A list and rows from the server together

If you want server-rendered rows **and** a list, put the row with the blanks in a `<template>` inside the `<tbody>`. Browsers never show a `<template>`, so without JavaScript people see only the real rows:

```html
<tbody>
  <template><tr><td>{id}</td><td>{customer}</td></tr></template>
  <tr><td>1</td><td>Zoe</td></tr>
  <tr><td>2</td><td>Adam</td></tr>
</tbody>
```

## Rows from the server

For big tables let the server do the work. The table asks for one page at a time.

```html
<table data-table="orders" data-table-src="/orders.json" data-page-size="20">
  <caption>Orders</caption>
  <thead>
    <tr>
      <th data-sort="id" data-type="number">No.</th>
      <th data-sort="customer">Customer</th>
      <th data-sort="total" data-type="number">Total</th>
    </tr>
  </thead>
  <tbody>
    <tr><td>{id}</td><td>{customer}</td><td>{total}</td></tr>
  </tbody>
</table>
<input type="search" data-table-filter="orders" aria-label="Filter orders">
<nav data-table-pager="orders" aria-label="Orders pages"></nav>
<p data-table-status="orders"></p>
```

### What the table asks for

A normal `GET` request to your address, with these extra parts:

```text
GET /orders.json?sort=total&dir=desc&page=2&size=20&q=gift
```

| Part | Meaning | When it is sent |
|---|---|---|
| `page` | Which page, starting at 1 | always |
| `size` | Rows per page (`data-page-size`, else 20) | always |
| `sort` | The `data-sort` name of the pressed header | after a header was pressed |
| `dir` | `asc` or `desc` | together with `sort` |
| `q` | The text of the filter box (at most 200 characters) | when the box is not empty |

Anything you already wrote in the address (`/orders.json?shop=7`) is kept.

### What the server must send

Strict JSON, with `Content-Type: application/json`:

```json
{
  "rows": [
    { "id": 21, "customer": "Zoe", "total": 10 },
    { "id": 22, "customer": "Adam", "total": 9.5 }
  ],
  "total": 137
}
```

- `rows` - the rows of **this page only**, already sorted and filtered, as a list of objects.
- `total` - how many rows there are **in all** (after filtering), as a number. The table works out the number of pages from it.

Rules the server must keep:

- Treat `sort` as a name to look up in your own list of allowed columns. Never put it into a database query as it is. The same goes for `dir`, `page`, `size` and `q`: they come from the browser, so check them.
- Send data, not HTML. Every value is shown as text; markup inside a value is displayed, never run.
- Answer errors with an error status (`500`, `403`...). The status line then says "The rows could not be loaded (error 500). Try again." and the error is reported through `xon.onError`.

While the table waits for the answer it carries `aria-busy="true"` (and the class `xon-loading`). If a person presses three headers quickly, only the last answer is shown.

The address must be on your own site. An address on another site is refused (message `XON815`) unless the page allowed that site in `xon.config({ allowOrigins: [...] })`.

## Long lists

A list with many thousands of rows is slow as one page. Two ways out:

- `data-page-size="50"` - pages. Simple, always works.
- `data-table-virtual` on the `<table>` - one long list, but only the rows on screen are in the page. This uses the `virtual` part. If that part is not there, the table falls back to pages of 50 rows (or your `data-page-size`).

`data-table-virtual` works with a `xon.data` list only (not with `data-table-src` and not with plain rows).

## The same thing in symbols (level 3)

The plain words are spellings of XON's symbol engine. You can call the same built-in functions from any element:

| Plain word | Symbol form |
|---|---|
| `<th data-sort="total">` in the table `orders` | `<button data-xon="@click$xon.table.sort('orders', 'total')">` |
| a page button made by `data-table-pager="orders"` | `<button data-xon="@click$xon.table.page('orders', 2)">` |
| the Next / Previous buttons | `@click$xon.table.page('orders', 'next')` / `@click$xon.table.page('orders', 'prev')` |
| `<input data-table-filter="orders">` | `<input data-xon="@input.debounce(250)$xon.table.filter('orders', $this.value)">` |
| `<input data-table-filter="orders" data-wait="400">` | `@input.debounce(400)$xon.table.filter('orders', $this.value)` |

`xon.table.sort('orders', 'total')` switches between ascending and descending. A third value sets it: `xon.table.sort('orders', 'total', 'desc')`.

So a "Show the most expensive first" button is one line:

```html
<button type="button" data-xon="@click$xon.table.sort('orders', 'total', 'desc')">Most expensive first</button>
```

## From JavaScript

The part object is `xon.parts.table` once the part is loaded. `xon.part('table')` gives it to you when it is ready:

```js
xon.part('table').then(function (table) {
  var now = table.get('orders');
  // { rows: [...], page: 2, pages: 7, sort: 'total', dir: 'desc', total: 137, filter: '' }
  table.refresh('orders');           // show again; with data-table-src: ask the server again
  table.sort('orders', 'customer');  // the same functions the markup calls
  table.page('orders', 3);
  table.filter('orders', 'gift');
});
```

| Function | What it does |
|---|---|
| `get(name)` | What the table shows now: `rows` (the rows of this page), `page`, `pages`, `sort`, `dir` (`'asc'`, `'desc'` or `''`), `total` (rows after filtering), `filter`. `null` when there is no such table. |
| `refresh(name)` | Shows the table again. With `data-table-src` it asks the server again. Also finds a filter box or status line you added later. Returns a Promise. |
| `sort(name, field[, dir])`, `page(name, n)`, `filter(name, text)` | The built-in functions behind the plain words. |
| `bind(element)` | Binds a `<table data-table>` you put in the page yourself. Given a filter box, pager or status line made after its table (`data-table-filter` / `-pager` / `-status`), it links it to that table without asking the server again. |
| `words({ ... })` | The texts of the part in your language (see below). |

A ready-made table with its filter box, status line and pager around it is the component `<xon-table>`: see [ui.md](ui.md#tables-xon-table).

### Your language

All texts the part shows or speaks can be replaced. `{0}`, `{1}`... are filled in by the part:

```js
xon.part('table').then(function (table) {
  table.words({
    previous: 'Wstecz',
    next: 'Dalej',
    page: 'Strona {0}',
    status: 'Strona {0} z {1}, wierszy: {2}',
    sortAscending: '{0}, sortuj rosnąco',
    sortDescending: '{0}, sortuj malejąco'
  });
});
```

The full list: `sortAscending`, `sortDescending`, `previous`, `next`, `page`, `status`, `statusOne`, `statusFiltered`, `all`, `allOne`, `empty`, `emptyFiltered`, `failed`, `offline`, `unreadable`.

## Accessibility: what the part does for you, and what you must do

The part does this:

- Every header gets `scope="col"`.
- A sortable header holds a real `<button>`. Tab moves to it, Enter or Space sorts. Its name says what will happen: "Total, sort ascending".
- The sorted header carries `aria-sort="ascending"` or `aria-sort="descending"`, the other sortable headers `aria-sort="none"`. A small arrow (hidden from screen readers) shows the direction, so the state is not shown by colour alone.
- The pager is made of real buttons. The current page has `aria-current="page"`. Previous and Next stay focusable at the ends (`aria-disabled="true"`), so the keyboard focus is never lost.
- The status line becomes `role="status"`: a change is read out politely, without moving the focus.
- The table stays a table. There is no `grid` role, and the arrow keys are left to the screen reader.

You must do this:

- Write a `<caption>`. It is the name of the table for people who cannot see it. The part reports `XON810` when it is missing.
- Give the filter box a label (`<label>` or `aria-label`) and the pager `<nav>` an `aria-label`.
- Style the focus ring if you change the look of the buttons; do not remove it.

A little CSS makes the header buttons look like headers:

```css
th button { font: inherit; background: none; border: 0; padding: 0; cursor: pointer; }
[data-table-pager] [aria-current="page"] { font-weight: bold; text-decoration: underline; }
[data-table-pager] [aria-disabled="true"] { opacity: 0.5; cursor: default; }
```

## Messages

| Code | Meaning |
|---|---|
| `XON800` | `data-table` is not on a `<table>`: left to other scripts (Bootstrap and older code use the name), a debug note since 2.1.2. |
| `XON801` | The name is missing or has characters that are not allowed. |
| `XON802` | Two tables have the same name. |
| `XON803` | There is no `xon.data` list with the name of the table. |
| `XON804` | The table has no `<tbody>`. |
| `XON805` | `data-page-size` is not a whole number from 1. |
| `XON806` / `XON807` | `data-sort` is not a field name / `data-type` is not `number`, `date` or `text`. |
| `XON808` / `XON809` | `data-table-filter` is not on a text field / `data-filter-fields` is not a list of field names. |
| `XON810` | The `<caption>` is missing. |
| `XON811` | The server did not answer, or answered with an error. |
| `XON812` / `XON813` | The answer is not `{ "rows": [...], "total": n }` / `total` is missing. |
| `XON814` | `data-row-key` is not a field name. |
| `XON815` | `data-table-src` is not an address on this site. |
| `XON816` | A table with `data-table-src` has no row with blanks. |
| `XON820` / `XON821` | A function was called for a table that does not exist / with something that is not a field name. |

## Limits

- One `<tbody>` per table is used (the first). Header cells that span columns, and row headers, are left alone.
- With a `xon.data` list or plain rows, all rows are in the browser's memory. That is fine for a few thousand rows; beyond that use `data-table-src`.
- The filter is a simple "contains these words" search. For anything smarter, filter on the server.
- Sort, page and filter are not written into the address bar; after a reload the table starts again from the beginning.
- Selecting rows, editing cells, resizing and reordering columns are not part of this part.
- With `data-table-src` and rows the server already rendered, the table asks the server once at the start unless you add `data-total`.
- Plain rows are read once. If you add rows to the page yourself later, call `xon.parts.table.refresh(name)` while no sort and no filter is active.
