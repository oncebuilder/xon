# Animate: motion in plain words

The part **animate** plays a short entrance when something appears, an exit when it goes, and lets the rows of a list
glide to their new place. `parts/xon.animate.js` is downloaded the first time a page uses one of its attributes.

```html
<button data-toggle="menu">Menu</button>
<nav id="menu" hidden data-enter="slide" data-leave="fade">…</nav>
```

## The plain words

| You write | What happens |
| --- | --- |
| `data-enter="fade"` | Plays when the element appears: added to the page, or shown again (`hidden` removed, `data-if` true, `data-toggle`, a `<dialog>` opened). `fade` (the default for an empty value), `slide` or `scale`. |
| `data-leave="fade"` | Plays when the element is hidden or removed. |
| `data-move` | On a list (`data-each`, or any parent): rows that change place glide there (FLIP). New rows enter, removed rows leave, when the rows have `data-enter` / `data-leave`. |
| `data-move="transition"` | `xon.parts.animate.flip(list, change)` uses the browser's View Transitions when it has them, FLIP otherwise. |
| `data-duration="300"` | Milliseconds, 0 to 2000 (default 200). |

What is in the page when it loads does not animate: only what arrives or changes later.

## The page is never waiting for an animation

- The **state changes at once**. `data-leave` hides (or removes) the real element immediately; what fades away is a
  short-lived, inert copy (`inert`, `aria-hidden="true"`) in the same place. Focus, screen readers and your script see
  the new state right away.
- Showing an element again in the middle of its exit stops the exit: it never ends up invisible.
- Only `opacity` and `transform` move (cheap for the browser, no layout shift). Nothing is left behind: no style
  attribute text, no classes.
- The Web Animations API is used, not a stylesheet, so nothing needs to be allowed in a Content-Security-Policy.

## Reduced motion

When the visitor asked the system for less motion (`prefers-reduced-motion: reduce`), **nothing moves**: the states
change at once, `flip()` makes the change without a View Transition, and the promises below resolve immediately.
This is not an option you can turn off - it is a WCAG 2.2 requirement (2.3.3 Animation from Interactions).

## From your own script

| Call | Does |
| --- | --- |
| `xon.parts.animate.enter(el, kind)` | Shows `el` (removes `hidden`) and plays its entrance. A promise that resolves when it is over. |
| `xon.parts.animate.leave(el, kind)` | Plays the exit, then hides `el`. Resolves when it is hidden. |
| `xon.parts.animate.flip(list, function () { … })` | Makes the change (`xon.flush()` follows) and lets the rows glide. Resolves `true` when it animated, `false` when it did not (reduced motion, no list). |

From markup, the two handlers are offered by name:

```html
<button data-xon="@click$xon.animate.leave('#note', 'fade')">Dismiss</button>
```

## Messages

| Code | Means |
| --- | --- |
| `XON701` | `data-enter` / `data-leave` has an unknown kind - write `fade`, `slide` or `scale`. |
| `XON702` | `data-move` has an unknown value - write `data-move` or `data-move="transition"`. |
