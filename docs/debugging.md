# Debugging: finding out what went wrong

Debug mode makes XON tell you about every mistake at once and puts a small panel on the page that shows the errors, the
attributes XON found, your data, the requests and accessibility problems.

Debug mode is for the time you build a page. Take it out before the page goes live.

## Turning debug mode on

Write `data-debug` on the script tag:

```html
<script src="xon.js" data-debug></script>
```

Or say it in your own script, before the page has finished loading:

```js
xon.config({ debug: true });
```

Three things change:

1. XON checks every attribute as soon as the page opens, not when it is first used. A typing mistake shows up at once.
2. XON writes more to the browser console (what it loaded, how long it took to start).
3. A button named **XON debug** appears in the bottom right corner. It opens the panel. The file of the panel
   (`parts/xon.devpanel.js`, next to `xon.js`) is downloaded only now; a page without debug mode never asks for it.

| You write | Where | What it does |
| --- | --- | --- |
| `data-debug` | on the `<script src="xon.js">` tag | turns debug mode on |
| `data-debug="false"` | on the same tag | turns it off without removing the attribute |
| `xon.config({ debug: true })` | in your script | the same, from JavaScript |

Debug mode has no symbol spelling: it is a setting of the page, not an attribute of an element.

### Example: the panel appears, and a mistake is counted

The button calls a function named `greet`, but the script never offered one. XON reports it; the panel button shows the
number 1. Open the panel to read the sentence.

```html xon-example=debug-on
<button id="hello" type="button" data-on-click="greet">Say hello</button>
```

```js xon-example=debug-on
xon.config({ debug: true });
```

```text xon-expect=debug-on
count #xon-devpanel = 1
click #hello
click #xdp-toggle
count #xon-devpanel[data-xon-ignore] = 1
errors 1
```

The fix is in the message itself: add `xon.use(greet)` to your script.

## Reading an error message

Every message of XON is one sentence that says three things: **what** is wrong, **where**, and **what to type** to fix it.

```text
run: XON181: unknown handler "greet" is not available to the page. Add  xon.use(greet)  in your script.  [data-xon="@click$greet($event, $this)"]
```

- `run` is the moment it happened. There are five: `parse` (an attribute is not written correctly), `bind` (XON could
  not connect an element), `run` (your function failed or does not exist), `request` (the server did not answer as
  expected), `security` (XON refused something to keep the page safe).
- `XON181` is the number of the message.
- The sentence tells you the fix.
- The part in square brackets is the attribute, written in symbols (the panel shows you both spellings).

### The number and the sentence

The readable file `xon.js` prints the whole sentence. The small production file `xon.min.js` leaves the sentences out to
stay small: it prints only the number and the values, like `XON181: greet`. So:

- while you build a page, use `xon.js` (and debug mode): you read sentences;
- when a visitor reports `XON181`, look the number up in the readable file (search for `fmt(181`) or in [errors.md](errors.md),
  and you have the sentence again.

Numbers from 900 to 949 belong to the panel itself (its accessibility hints).

### Your own error handler

`xon.onError` gives every report to a function of yours. Use it to send errors to your server or to show them your own
way. It works with and without debug mode.

```html xon-example=debug-onerror
<button id="save" type="button" data-on-click="saveAll">Save</button>
<p id="last" role="status"></p>
```

```js xon-example=debug-onerror
xon.onError(function (info) {
  // info.phase, info.message, info.element, info.token, info.url, info.status
  var number = info.message.split(':')[0];
  document.getElementById('last').textContent = info.phase + ' ' + number;
});
```

```text xon-expect=debug-onerror
click #save
text #last = run XON181
errors 1
```

## The panel

Click **XON debug** (or press Tab until it has the focus, then Enter). Arrow keys move between the tabs, Esc closes the
panel and puts the focus back where it was. The **Refresh** button reads the page again.

Wherever the panel shows an element, like `<button#save>`, click it: the page scrolls to that element and draws an
outline around it for a few seconds.

| Tab | What you see |
| --- | --- |
| **Errors** | Every report since the page opened, newest first: the moment, the sentence with its fix, the attribute, the address and the answer code of the server, and the element. The number on the closed button is the count. |
| **Bindings** | Every XON attribute that is in the page right now, in five groups: events, bindings, loads, forms, parts. For a plain word you also see the same thing in symbols, for example `data-text="cart.count"` and `:text(cart.count)`. |
| **Data** | Your named data (`xon.data('cart', ...)`) as a tree. Click a line to open or close it. The tree follows the data while you look at it. |
| **Requests** | The last 50 requests: method, address, answer code, how long it took, whether the server marked the answer as a fragment, and where the answer went. |
| **Accessibility** | Runs the checks of `xon.validate(document.body)` when you open the tab, and lists what the panel noticed while you used the page. |
| **Speed** | How many listeners and bindings XON made, how many elements are wired, long tasks, and the `xon:*` marks and measures of the browser's performance timeline. |

### What the Accessibility tab notices by itself

| Number | What happened | The fix |
| --- | --- | --- |
| `XON910` | You clicked something that reacts to a click but is not a button (a `<div data-on-click>`). The keyboard cannot reach it. | Use a `<button type="button">`. |
| `XON911` | `data-toggle`, `data-show`, `data-hide`, `data-open` or `data-tab` names an id that is not in the page. | Give the element that id, or correct the name. |
| `XON912` | New content replaced the element that had the keyboard focus, and the focus fell back to the top of the page. | Keep the control outside the replaced part, or put `autofocus` in the answer. |

### From the console

| You type | What it does |
| --- | --- |
| `xon.parts.devpanel.open()` | opens the panel; `open('data')` opens it on a tab (`errors`, `bindings`, `data`, `requests`, `a11y`, `speed`) |
| `xon.parts.devpanel.close()` | closes it |
| `xon.parts.devpanel.log` | everything the panel recorded, oldest first; try `console.table(xon.parts.devpanel.log)` |
| `xon.parts.devpanel.watch('cart')` | shows a store in the Data tab that no attribute of the page uses |
| `xon.parts.devpanel.highlight(element)` | outlines an element of the page |

## Before the browser: the command line

The same checks as the Accessibility tab, and the XON and HTML checks, run without a browser:

```text
node tools/lint.js index.html components/*.html
```

Each problem is printed with its line number and the fix. The command ends with exit code 1 when it found an error.

A Markdown file is checked example by example (its ```` ```html ```` blocks).

**An example that shows a mistake on purpose** (a refusal, a "do not do this") is skipped when you say so:

- in Markdown, write the fence as ```` ```html xon-bad ```` (or ```` ```html xon-lint-ignore ````): the whole block is skipped;
- in any markup, put a comment right before the element: `<!-- xon-lint-ignore -->` skips every finding of that
  element and of what is inside it; `<!-- xon-lint-ignore xon/write-token html/parent -->` skips only those rules
  (a group works too: `html`, `a11y`, `xon`). The comment works for `xon.validate()` in the browser as well.

Each finding says its rule (`rule: a11y/img-alt`), so you know what to write.

### Findings for programs: `--json`

Editors, CI jobs and AI assistants read the findings as JSON:

```text
node tools/lint.js --json page.html
cat page.html | node tools/lint.js --json --stdin             (markup from a pipe)
cat guide.md | node tools/lint.js --json --stdin --name guide.md   (a name ending in .md: the html examples are checked)
```

The answer is one list (empty when nothing was found). Each finding:

| Field | What it is |
| --- | --- |
| `file`, `line`, `col` | where: the file (or `(stdin)`, or the `--name`), line and column, counted from 1 |
| `code` | `XON…` for a XON rule (the number of [errors.md](errors.md)), else the rule: `a11y/img-alt`, `html/parent` |
| `severity` | `error` or `warning` |
| `message` | what is wrong, in plain words |
| `fix.description` | what to write instead |
| `fix.replacement` | only when the fix is one exact text: what replaces the attribute (or the attribute name) at `line`:`col`, like `data-on-click="save"` |
| `rule` | the rule, also for XON rules (`xon/handler-name`) |

The exit code is the same with and without `--json`: `0` no errors (warnings are allowed), `1` at least one error,
`2` the command was wrong (an unknown option, no file, a file that can not be read). `--errors` leaves the warnings
out; `--fragment` checks a piece of a page (no "the page has no `<h1>`").

## What the server must send

Nothing. The panel only needs the file `parts/xon.devpanel.js` next to `xon.js` on your own site. The Accessibility tab
also asks for `parts/xon.lint.js`; without it the tab says "checks not available" and still shows its own hints.

## Limits

- The panel shows text only. Data, attribute values, server answers and error messages are never treated as HTML.
- You can look at data, not change it.
- The Data tab lists the stores that the attributes of the page use. A store used only from JavaScript is not listed
  until you type `xon.parts.devpanel.watch('name')`.
- The Errors tab starts counting when the panel file has loaded. A mistake reported in the first moments of the page can
  be missing from the panel; it is always in the browser console.
- The answer code in the Requests tab comes from the browser's own measurements. An older browser shows "ok" instead
  of the number.
- While a `<dialog>` is open as a modal window, the browser lets nothing outside it be used. That includes the panel.
- The panel needs a browser with shadow DOM (every current browser). Without it there is no panel; the console still
  has every message.
- Do not ship debug mode. It makes XON check the whole page at start-up, which a visitor should not pay for.
