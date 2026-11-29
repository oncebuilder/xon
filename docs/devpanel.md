# Devpanel: the debug panel

The part **devpanel** is the small panel of debug mode. The full guide - every tab, the keyboard, and what each
message means - is in [debugging.md](debugging.md). This page is the short version.

```html
<script src="/xon.js" data-debug></script>
```

With `data-debug` a button appears in a corner of the page; `parts/xon.devpanel.js` is downloaded only then. A page
without debug mode never asks for the file. Never ship `data-debug` to visitors.

## The tabs

| Tab | Shows |
| --- | --- |
| Errors | Every XON message, as text (nothing in a message is ever run or parsed as HTML). |
| Bindings | The XON attributes of the page, grouped, in plain words with their symbol spelling. Click one to outline its element. |
| Data | The stores the page's attributes use, as a tree that follows the data while the tab is on screen. A store no attribute uses is not listed until you call `xon.parts.devpanel.watch('name')`. |
| Requests | Method, address, status, time, marked fragment or not, target - failures too. |
| Accessibility | Runs `xon.validate` when opened and lists live warnings (not a button, a missing target, lost focus). |
| Speed | Counts from the binder and the `xon:*` performance marks. |

## It costs the page nothing

The panel lives in a shadow root: the page's CSS does not reach it and its CSS does not reach the page; XON binds
nothing inside it. No layout shift, no timers while it is idle, and it works under a strict CSP and Trusted Types.

Keyboard: Tab reaches the button, Enter opens, arrow keys / Home / End change tabs, Esc closes and puts the focus back.

## From the console

`xon.parts.devpanel.open('data')`, `.close()`, `.toggle()`, `.watch('store')`, `.highlight(element)`, and
`console.table(xon.parts.devpanel.log)`.
