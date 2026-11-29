# Optimistic: update first, roll back when the server refuses

The part **optimistic** makes a form feel instant: the new row is on screen the moment a person sends the form, and
it disappears again if the server says no. `parts/xon.optimistic.js` is downloaded the first time a page uses
`data-optimistic`. It never sends anything itself - it only follows the request XON makes for the form.

```html
<template id="todo-row"><li>{$title}</li></template>

<form action="/todos" method="post" data-show-result-in="todos" data-optimistic="todo-row">
  <label for="title">New task</label> <input id="title" name="title" required>
  <button>Add</button>
</form>
<ul id="todos"></ul>
```

```js
xon.http.allowWrites('/todos');
```

## What happens

1. A person sends the form. At once a row made from `<template id="todo-row">` appears in `#todos`, filled with the
   form's values - **always as text**: what someone typed never becomes markup (`{!$name}` is read as `{$name}`).
   The row has `data-pending` and `aria-busy="true"` (style it: `[data-pending] { opacity: .6 }`). The form is emptied.
2. The server answers. Its answer is put in as usual and the waiting row is removed - the server's version is the
   one that stays.
3. The server refuses (an error status, no network): the row goes away, **the fields come back** with what the
   person typed, and a `role="alert"` message says "Could not save. Please try again." (or your own words). The
   message is an `<li>` in a list, a `<p>` elsewhere, and is removed on the next try.

## The plain words

| You write | What happens |
| --- | --- |
| `data-optimistic="todo-row"` | On the form: the id of the `<template>` the waiting row is made from. Empty: no row (use it with `data-optimistic-class`). |
| `data-optimistic-add="#list"` | Put the row there instead of the element of `data-show-result-in`. |
| `data-optimistic-first` | Put the row on top instead of at the end. |
| `data-optimistic-keep` | Do not empty the form. (A form with a chosen file is never emptied.) |
| `data-optimistic-error="Not saved."` | Your own words for the alert. |
| `data-optimistic-class="liked"` | On a submit button: the class and `aria-pressed` flip at once, and flip back on a refusal. Put `data-optimistic` on its form (that attribute loads the part). |

```html
<form action="/like/42" method="post" data-show-result-in="likes" data-optimistic>
  <button data-optimistic-class="liked" aria-pressed="false">Like</button>
</form>
<span id="likes"></span>
```

## Only for a person's own request

- Only a submit or click a **person** made: `form.requestSubmit()` or `button.click()` from a script shows nothing
  (checked with `event.isTrusted` and the browser's user activation).
- Only for a write XON really sends: to an address the page allowed with `xon.http.allowWrites`. A refused address
  changes nothing on screen.
- One gesture, one optimistic update. `GET` forms are not optimistic.

`xon.parts.optimistic.pending()` says how many updates are waiting for their answer.

## Messages

| Code | Means |
| --- | --- |
| `XON741` | `data-optimistic` names no `<template>` with that id - the form is sent as usual, without a waiting row. |
| `XON742` | The waiting row has no place: write `data-optimistic-add="#list"` or `data-show-result-in`. |
| `XON743` | `data-optimistic-class` must be one class name. |

## Limits

- A script that runs within a few seconds of a real click still counts as that click (the browser's user activation
  lasts that long).
- The rollback restores text fields, checkboxes, radios and selects; chosen files are not touched.
