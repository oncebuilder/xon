# Resume: zero start-up work for server-rendered pages

A server such as Xonry renders the finished page. It also knows which elements in it need XON. With a
**resume note** it tells the browser, and XON does no work at start-up at all: nothing is searched for,
nothing is bound. The listed elements are wired on the first interaction; every other element is wired when
an event first reaches it (that is how the core treats clicks, input and keys anyway).

```html
<script type="application/json" data-xon-resume>
{"v": 1, "wire": ["#cart", ".price"], "events": ["chosen"], "data": {"cart": {"count": 2}}, "when": "interaction"}
</script>
```

The core sees the note, sets `xon.binder.resumed = true` and loads the part `resume` (`parts/xon.resume.js`).

## The contract (version 1)

| key | required | meaning |
|---|---|---|
| `v` | yes | `1`. Another value is not read: the page is wired the usual way. |
| `wire` | no | CSS selectors of the elements that must work **without an event**: `data-text`, `data-if`, `data-each`, `data-attr-*`, `data-class-*` bindings, `data-load`, `@load` / `@visible` / `@every` tokens, part attributes (`data-live`, `data-table` …). Elements that only react to an event (`data-on-click`, `data-toggle`, `@click…`) are **not** listed. |
| `events` | no | custom event types the markup listens for (`data-on-chosen` → `"chosen"`). `click`, `submit`, `input`, `change`, `keydown`, `keyup`, `focusin`, `focusout`, `mouseover`, `touchstart` are always heard. |
| `data` | no | the stores the page was rendered with: `{ "name": { … } }`. Each becomes `xon.data(name, value)` unless the page's own script created it first. |
| `parts` | no | optional parts to fetch while wiring, like `["table"]`. |
| `when` | no | `"interaction"` (default): the first pointer down, key, focus, touch or wheel. `"idle"`: when the browser is idle (use it when data changes without the reader: timers, live updates). `"now"`: right after start. |

Rules for a server:

- The bindings' **current text must already be in the HTML** (the server rendered it). Until the element is
  wired, what the server wrote is what the reader sees.
- Write the note with the same escaping as any JSON island (in PHP: `JSON_HEX_TAG | JSON_HEX_AMP`).
- A malformed note is reported (`XON301`, `XON303`) and the page is wired the usual way; nothing breaks.
- A selector that is not valid is reported (`XON302`) and skipped.
- Put the note in `<head>` (or as a direct child of `<body>`). A note anywhere else is not read (`XON304`), and a
  note in content inserted later (a fragment, a live message) is never read: only the page's first note, at start-up.

## What a note can do (security)

A note is page markup, so it is written by the server, like the rest of the page. It can not call, bind or load more
than the page itself offers: `wire` only binds elements that are already there, `parts` loads parts by their safe
names, `events` only makes the page listen. `data` **seeds** stores: a store named there is created with that value
when the page's script has not created it yet. This is accepted and documented: a server that lets visitors write
raw HTML into the page before its own note could also seed a store the application creates later (lazily) - so create
your stores in your script before you need them (`xon.data('cart', …)` at start), and never let visitor HTML into the
page unsanitized.

## Cost

The test suite measures it (`tests/browser/budget.test.js`, `resumeStartupWork`): a page with 10,000 bound
elements and a note makes **0** bindings at start-up; the first interaction wires the listed ones.

## Xonry

Xonry knows, when it renders a layer, which of its elements carry bindings. It collects their ids (or one
class per layer) into `wire`, the stores it rendered from into `data`, and writes the note once before
`</body>`.
