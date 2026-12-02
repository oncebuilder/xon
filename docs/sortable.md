# Sortable: reorder by dragging or with the keyboard

The part `sortable` (`parts/xon.sortable.js`, built to `dist/parts/xon.sortable.min.js`) lets people put the items of
a list, or the rows of a table, in a new order: by dragging them with a mouse, a pen or a finger, or with the keyboard.
Every step is said to screen-reader users. The core loads it the first time a page has a `data-sortable` element.

## Use it

```html xon-example=sortable-list
<ol id="fruit" data-sortable data-on-sorted="saved">
  <li id="apples">Apples</li>
  <li id="pears">Pears</li>
  <li id="plums">Plums</li>
</ol>
<p id="said" role="status"></p>
```

```js xon-example=sortable-list
function saved(event) {
  document.getElementById('said').textContent = 'New order: ' + event.detail.order.join(', ');
}
xon.use(saved);
```

```text xon-expect=sortable-list
attr #apples tabindex = 0
click #apples
press Space
press ArrowDown
press Space
text #fruit li:first-child = Pears
focus #apples
text #said = New order: pears, apples, plums
```

The items are the element children of the `data-sortable` element: the `<li>`s of a list, the `<tr>`s of a `<tbody>`,
the cards of a `<div>`.

| Attribute | On | What it does |
| --- | --- | --- |
| `data-sortable` | the list | makes its children sortable. `data-sortable="horizontal"` / `"vertical"` says how the items are laid out (found by itself when left empty) |
| `data-sortable-handle=".grip"` | the list | items are dragged only by the element that matches (a grip icon); without it, by any place that is not a button, link or field |
| `data-sortable-off` | the list | sorting is paused (for example while saving) |
| `data-sortable-label="Apples"` | an item | the name that is said for the item (default: its text) |
| `data-value="42"` | an item | what the item is called in `event.detail.order` (else its `id`, else its old position) |
| `data-sortable-help`, `data-sortable-grabbed`, `data-sortable-moved`, `data-sortable-dropped`, `data-sortable-cancelled` | the list | the words said, in your language. `{item}`, `{position}` and `{count}` are filled in |

### With the mouse, a pen or a finger

Press on an item and move: the item moves through the list as you go; let go to drop it. Esc while dragging puts it
back. A click that ends a drag does not count as a click on the item. On a touch screen an item (or its handle) can
not be used to scroll the page: for long lists, give the items a handle.

### With the keyboard

| Key | What happens |
| --- | --- |
| Tab | goes to the list's items (each item can take the focus) |
| Up / Down (Left / Right) | move the focus to the item before / after |
| Space or Enter | picks the focused item up; again: drops it |
| Up / Down / Left / Right while picked up | move it one place |
| Home / End while picked up | move it to the start / the end |
| Esc (or Tab) while picked up | puts it back where it was |

Each item is described by the instructions ("Press Space to pick the item up ..."), and a live region says
"Picked up Apples. Position 1 of 3.", "Apples: position 2 of 3.", "Dropped Apples at position 2 of 3." - nothing is
said by a list nobody is moving.

## Lists made by `data-each`

When the same element has `data-each`, the data is the truth: on a drop the item is moved inside the list in your data
(one `splice`), and the list moves its row. Use `data-each-key` so that the row - and the focus - goes with its item.

```html xon-example=sortable-each
<ul id="tasks" data-sortable data-each="todo.items" data-each-key="id">
  <li>{title}</li>
</ul>
```

```js xon-example=sortable-each
xon.data('todo', { items: [{ id: 1, title: 'Write' }, { id: 2, title: 'Test' }, { id: 3, title: 'Ship' }] });
```

```text xon-expect=sortable-each
count #tasks li = 3
click #tasks li:last-child
press Space
press Home
press Enter
text #tasks li:first-child = Ship
text #tasks li:last-child = Test
```

`event.detail.order` is then the values of the key (`[3, 1, 2]`), ready to send to your server.

## The event

`sorted` on the list, after a drop that changed the order: `{ from, to, order }` - the old and the new position
(starting at 0) and the new order. Catch it with `data-on-sorted="yourFunction"`.

## Messages

The part reports nothing in normal use: a list without items, or a handle selector that matches nothing, simply has
nothing to drag.

## Limits

- Items move inside their own list; dragging from one list into another is not part of this part.
- The list does not scroll by itself while an item is dragged near its edge.
- The look of a dragged item is yours: the item has the class `xon-sortable-dragging` while it is dragged and
  `xon-sortable-grabbed` while it is picked up with the keyboard; the list has `xon-sortable-active` during a drag
  (`components/xon-ui.css` styles them).
