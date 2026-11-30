# Virtual lists: thousands of rows, a few in the page

The part `virtual` (`parts/xon.virtual.js`) keeps only the rows on screen (plus a few) in the page. Scrolling
swaps them; spacers above and below keep the scroll bar honest.

```html
<ul data-each="rows" data-virtual style="max-height: 400px; overflow: auto">
  <li>{label}</li>
</ul>

<!-- every row is 32 px: nothing is measured -->
<ul data-each="rows" data-virtual="32" style="max-height: 400px; overflow: auto">
  <li>{label}</li>
</ul>

<!-- the part "table" uses it for its <tbody> -->
<table data-table="orders" data-table-virtual>
  <caption>Orders</caption>
  <thead><tr><th scope="col">Order</th></tr></thead>
  <tbody><tr><td>1001</td></tr></tbody>
</table>
```

- **Heights.** Without a number, rows are measured as they appear, so rows of different heights work; an
  estimate stands in for rows not seen yet. A number is faster still.
- **Scrolling.** The list scrolls inside its nearest scrolling ancestor (or itself), else with the page.
- **Data.** The list follows its data like `data-each`: rows on screen update when their item changes, the
  window moves when items are added or removed. Rows are keyed with `data-each-key`.
- **Screen readers** hear the real size: `aria-setsize` / `aria-posinset` on list items, `aria-rowcount` on
  the table and `aria-rowindex` on its rows.
- **Keyboard.** Rows that can take focus (`tabindex`) are walked with Up / Down, Page Up / Page Down, Home
  and End; the next row is brought on screen first. While the visitor scrolls or moves with the keys, the row that
  has focus is never taken out of the page. When the data changes so that the focused item leaves the window
  (`rows.reverse()`, a sort), its row goes too and the focus returns to the page.

## API

```js
var handle = xon.parts.virtual.mount(host, '<tr><td>{name}</td></tr>', rows, { key: 'id', height: 32 });
handle.update(newRows);   // plain array: give it the new list
handle.scrollTo(500);     // bring row 500 on screen
handle.range();           // [first, last, total] of the rows in the page
handle.destroy();
```

`rows` may also be a function that returns the list: the part then reads it inside an effect and follows the
data by itself (this is how `data-each data-virtual` works). Without the part, `data-each data-virtual`
renders the whole list like a plain `data-each`.
