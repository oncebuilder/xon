# Form rules, messages and steps

The part "validate" adds what HTML forms lack: rules such as "the same as the other field", messages in your words next to the field, a list of all problems at the top of the form, and forms in several steps.

It builds on the browser's own validation. `required`, `type="email"`, `min`, `max`, `pattern` and `minlength` keep working exactly as before and are checked first; the part only adds its rules through the browser's `setCustomValidity`. So `:invalid` in your CSS, `form.checkValidity()` and "an invalid form is not sent" all keep working.

The part is downloaded only by a page that has `data-rule`, `data-error-in` or `data-step`.

## Rules: `data-rule`

```html
<label for="password">Password</label>
<input id="password" name="password" type="password" required minlength="8">
<label for="again">Password again</label>
<input id="again" name="again" type="password" data-rule="match:#password">
```

| Rule | The field is valid when |
| --- | --- |
| `match:#id` | it has the same value as the field `#id` of the same form |
| `required-if:#id` | it is filled in, if the field `#id` is filled in (or ticked) |
| `required-if:#id=value` | it is filled in, if the field `#id` has that value |
| `min-words:3` | it has at least 3 words (an empty field is the business of `required`) |
| `max-words:50` | it has at most 50 words |
| `one-of:red\|green\|blue` | its value is one of these (or it is empty) |

Several rules: separate them with spaces, `data-rule="min-words:3 max-words:50"`. The first rule that fails gives the message.

Rule values are data, never code: `#id` is looked up **inside the same form only**. A rule that can not be applied (a field that does not exist, a word that is not a rule) is reported once and never blocks the form.

## Your words: `data-message`

| Attribute | The message for |
| --- | --- |
| `data-message="..."` | any rule of `data-rule` |
| `data-message-match="..."`, `data-message-min-words="..."` ... | that rule only |
| `data-message-required="..."` | an empty `required` field |
| `data-message-type="..."` | a value of the wrong type (`type="email"`, `type="number"` ...) |
| `data-message-min`, `-max`, `-pattern`, `-minlength`, `-maxlength`, `-step` | the browser rule of the same name |

Without one, the browser's own message (in the visitor's language) or the part's English message is used.

## Where the message goes: `data-error-in`

`data-error-in="id"` shows the field's message, as text, in the element with that id. The field gets `aria-invalid="true"` and is described by the message (`aria-describedby`), so a screen reader reads it with the field.

```html xon-example=validate-match
<form>
  <label for="pw">Password</label>
  <input id="pw" name="pw" type="password" required minlength="8">
  <label for="pw2">Password again</label>
  <input id="pw2" name="pw2" type="password" data-rule="match:#pw" data-message-match="The two passwords are not the same" data-error-in="pw2-error">
  <p id="pw2-error"></p>
</form>
```

```text xon-expect=validate-match
fill #pw letmein123
fill #pw2 letmein
press Tab
attr #pw2 aria-invalid = true
text #pw2-error = The two passwords are not the same
attr #pw2 aria-describedby = pw2-error
fill #pw2 letmein123
noattr #pw2 aria-invalid
```

When is a message shown? When a person leaves a field (blur), and when a submit fails. After that, the field follows every key: the message goes away as soon as the value is right. Nobody is told off while still typing a first time.

A field without `data-error-in` (and a form without `data-errors-in`) keeps the browser's own bubble.

## All problems at the top: `data-errors-in`

`<form data-errors-in="id">` writes a summary into the element `id` when a submit fails: a heading ("There is a problem with 2 fields") and one link per problem. The focus moves to the summary, and a link takes you to its field. This is the pattern of the GOV.UK design system, and it is the most usable way to show many errors at once.

```html xon-example=validate-summary
<form action="/contact" method="post" data-errors-in="problems">
  <div id="problems" hidden></div>
  <label for="name">Name</label>
  <input id="name" name="name" required data-message-required="Enter your name">
  <label for="msg">Message</label>
  <textarea id="msg" name="msg" required data-rule="min-words:3" data-message-min-words="Write at least three words"></textarea>
  <button>Send</button>
</form>
```

```text xon-expect=validate-summary
fill #msg Hi there
click button
focus #problems
attr #problems role = alert
text #problems h2 = There is a problem with 2 fields
text #problems li:first-child a = Name: Enter your name
text #problems li:nth-child(2) a = Message: Write at least three words
click #problems li:nth-child(2) a
focus #msg
```

| Attribute | What it does |
| --- | --- |
| `data-errors-in="id"` on the `<form>` | the element that gets the summary (an empty `<div hidden>` at the top of the form) |
| `data-errors-title="..."` on the `<form>` | your own heading for the summary |

The summary gets `role="alert"` and `tabindex="-1"`, and it is hidden and emptied again after a valid submit. Each link is named after the field's `<label>`.

## A form in steps: `data-step`

```html xon-example=validate-steps
<form>
  <ol data-step-list></ol>
  <fieldset data-step>
    <legend>About you</legend>
    <label>Name <input name="n" required data-message-required="Enter your name" data-error-in="n-error"></label>
    <span id="n-error"></span>
    <button type="button" data-step-next>Next</button>
  </fieldset>
  <fieldset data-step>
    <legend>When</legend>
    <label>Day <input name="day" type="date" required></label>
    <button type="button" data-step-back>Back</button>
    <button>Book</button>
  </fieldset>
</form>
```

```text xon-expect=validate-steps
count ol li = 2
attr ol li:first-child aria-current = step
hidden fieldset:nth-of-type(2)
click [data-step-next]
text #n-error = Enter your name
fill input[name=n] Ada
click [data-step-next]
visible fieldset:nth-of-type(2)
hidden fieldset:nth-of-type(1)
attr ol li:nth-child(2) aria-current = step
focus input[name=day]
click [data-step-back]
visible fieldset:nth-of-type(1)
```

| Attribute | What it does |
| --- | --- |
| `data-step` on a `<fieldset>` (or any element) | one step. Only the current one is shown. `data-step="Contact"` names it; otherwise its `<legend>` or heading does |
| `data-step-next` on a `<button type="button">` | checks the fields of this step; when they are fine, goes to the next step |
| `data-step-back` | goes back one step (nothing is checked) |
| `data-step-list` on an `<ol>` | the list of steps; the current one has `aria-current="step"`. An empty list is filled with the names of the steps |

The Enter key in a field, and a submit button before the last step, mean Next: a step is never skipped. A failed submit goes to the step of the first problem. The focus moves to the first field of the new step. Every change of step sends the event `xon:step` (bubbling) with `{ index, count, step }`.

## Sending the form

The part never sends anything itself. A form that is valid is sent the way it would be without the part: by the browser, or by the core when the form has `data-show-result-in` (see [guide.md](guide.md)). The core does not send a form that is invalid.

## The same thing in symbols (level 3)

The rules have no symbol spelling: they are data on the field. The step buttons are spellings of registered functions:

| Plain word | Symbol spelling |
| --- | --- |
| `data-step-next` | `@click$xon.form.next($this)` |
| `data-step-back` | `@click$xon.form.back($this)` |
| (none) | `@click$xon.form.go($this, 3)` - go to step 3 (forward checks every step on the way) |
| (none) | `@click$xon.form.check($this)` - check now and show what is wrong |

## From JavaScript

| Call | What it does |
| --- | --- |
| `xon.parts.validate.check(target)` | checks a form, a step or one field (an element or a selector) and shows what is wrong. `true` when everything is valid |
| `xon.parts.validate.next(form)` | the next step, when the current one is valid |
| `xon.parts.validate.back(form)` | the step before |
| `xon.parts.validate.go(form, n)` | step number `n` (1 is the first) |

Everything that is in the browser stays available: `field.validity`, `field.validationMessage`, `form.checkValidity()`, `form.reportValidity()`.

## Messages

| Code | When |
| --- | --- |
| XON721 | `data-rule` has a word that is not a rule, or `min-words` / `max-words` without a number |
| XON722 | the field a rule names (`match:#id`) is not in the form |
| XON723 | `data-error-in` names an element that does not exist |
| XON724 | `data-rule`, `data-error-in` or `data-step` outside a `<form>` |

## Limits

- The part's own messages ("Please enter the same value again.") are English. Write `data-message-...` for your language; the browser's messages are already in the visitor's language.
- A form with `data-errors-in` but no `data-rule`, `data-error-in` or `data-step` on any field does not load the part, so the browser shows its own bubbles. Give one field `data-error-in` (or a rule).
- Rules are checked in the browser only. Always check the values on the server too.
