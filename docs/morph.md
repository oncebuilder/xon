# Morph: update without losing the reader's place

The part `morph` (`parts/xon.morph.js`, built to `dist/parts/xon.morph.min.js`) changes the content of an
element to new markup **while keeping every node that can stay**. Focus, the caret, typed text, scroll
positions, open `<details>` and playing media survive the update. The core loads it the first time a page
uses the swap `morph`.

## Use it

```html
<!-- a refresh every 10 s that keeps what the reader is doing -->
<div data-load="/cart" data-every="10s" data-swap="morph"></div>

<!-- a form whose answer is morphed into #list -->
<form action="/todos" method="post" data-show-result-in="list">…</form>
<ul id="list" data-swap="morph">…</ul>

<!-- the symbol spelling -->
<button data-xon="@click#get:/list~>#list|morph">Refresh</button>

<!-- navigation (part "router") and live updates (part "live") -->
<main id="main" data-swap="morph">…</main>
<div data-live="/events/feed" data-live-swap="morph"></div>
```

`data-morph="keep"` on an element leaves it, and everything inside it, exactly as it is.

## How nodes are matched

For each level of children:

1. An element with an `id` or a `data-key` is matched to the old element with the same key and tag,
   wherever it is, and **moved** when the order changed. Give list rows a `data-key` (or an `id`).
2. Any other node is matched to the next old node of the same kind and tag.
3. A matched node is patched in place: attributes, text, and then its own children, the same way.
4. Old nodes nobody matched are removed; new nodes are inserted and bound (`data-xon`, plain words).

What the reader controls is never overwritten: the value and checked state of the field that has focus,
the `open` state of `<details>` and `<dialog>`.

## API

```js
xon.part('morph').then(function (morph) {
  morph.morph(element, fragment);        // a DocumentFragment or Node the caller made safe
  morph.morph(element, '<li>…</li>');    // a string is sanitized first (the template profile)
});
```

`xon.parts.morph.morph(element, content[, { level: 'strict' }])` returns the elements that were added and
fires `xon:morphed` (`detail: { target, added }`) on the element. Every swap in the core with the name
`morph` (`xon.dom.setHTML(el, html, { swap: 'morph' })`) goes through this function, after the one
sanitizer of the core. Without the part (it could not be loaded) the content is replaced (`inner`).
