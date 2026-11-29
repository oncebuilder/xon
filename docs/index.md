# XON documentation

XON 2.0.0. Start at the top and stop when you have what you need.

## Learn

1. [The guide](guide.md): level 1 (plain words), level 2 (your own functions), level 3 (symbols), with examples you can try.
2. [Plain words](words.md): every `data-…` word, what it does, what XON adds for accessibility, and its symbol spelling.
3. [Symbols](symbols.md): every symbol of `data-xon`, and which plain word it equals.

## Understand

- [Parts](parts.md): XON only downloads what your page uses. What loads which part, and how to write a part.
- [Security](security.md): markup can read on its own; it can only write when a person clicks or submits, and only to addresses the page allowed.
- [Error messages](errors.md): every message number and its sentence.
- [Debugging](debugging.md): debug mode, reading a message, your own error handler.

## Parts

- [Tables](table.md): sort, filter and pages (`data-table`).
- [Live](live.md): updates pushed by the server (`data-live`).
- [Offline](offline.md): pages that work without a network (`data-offline`).
- [Animate](animate.md): enter, leave and move animations (`data-enter`, `data-leave`, `data-move`).
- [Optimistic](optimistic.md): show the result first, take it back when the server says no (`data-optimistic`).
- [The debug panel](devpanel.md): what XON is doing on the page.

## Tools

Plain node scripts in `tools/`, with no dependencies:

| Command | What it does |
| --- | --- |
| `node tools/lint.js page.html …` | checks HTML files (or the examples of a Markdown file) for XON, HTML and accessibility problems, with the fix for each; exit code 1 on an error |
| `node tools/add-component.js <file or https address>` | installs a component into `components/` and checks its SHA-256 against the manifest |
| `node tools/vocab-build.js > xon.vocabulary.json` | merges [vocabulary/](vocabulary/core.json) into one file: every attribute, symbol and API, for editors and other tools |
| `node tools/errors-doc.js` | writes [errors.md](errors.md) from the source |

In the page, `xon.validate(markup)` runs the same checks as `tools/lint.js`.
