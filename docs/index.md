# XON documentation

XON 2.2. Start at the top and stop when you have what you need.

## Learn

1. [The guide](guide.md): level 1 (plain words), level 2 (your own functions), level 3 (symbols), with examples you can try.
2. [Plain words](words.md): every `data-…` word, what it does, what XON adds for accessibility, and its symbol spelling.
3. [Symbols](symbols.md): every symbol of `data-xon`, and which plain word it equals.
4. [A site from plain files in ten minutes](site-in-ten-minutes.md): layer files and one `wireframes.json`, no tool ([reference](wireframes.md)).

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
- [Sortable](sortable.md): lists and table rows people reorder by dragging or with the keyboard (`data-sortable`).
- [Optimistic](optimistic.md): show the result first, take it back when the server says no (`data-optimistic`).
- [Wireframes](wireframes.md): a site from layer files and one `wireframes.json` (`xon.site.min.js`).
- [The debug panel](devpanel.md): what XON is doing on the page.

## Tools

Plain node scripts in `tools/`, with no dependencies:

| Command | What it does |
| --- | --- |
| `node tools/lint.js page.html …` | checks HTML files (or the examples of a Markdown file) for XON, HTML and accessibility problems, with the fix for each; exit code 1 on an error; `--json` for programs ([debugging.md](debugging.md#findings-for-programs---json)) |
| `node tools/add-component.js <file or https address>` | installs a component into `components/` and checks its SHA-256 against the manifest |
| `node tools/vocab-build.js > xon.vocabulary.json` | merges [vocabulary/](vocabulary/core.json) into one file: every attribute, symbol and API, for editors and other tools |
| `node tools/errors-doc.js` | writes [errors.md](errors.md) from the source |
| `node tools/schema-build.js` | writes the JSON Schema `dist/xon.schema.json` from the vocabulary (below) |
| `php tools/wireframes.php site-folder` | optional: writes every page of a wireframes site complete into `publish/` ([wireframes.md](wireframes.md)) |
| `node tools/llms-build.js` | writes the files for AI assistants: the generated tables of `AGENTS.md`, `llms.txt`, `llms-full.txt` |

In the page, `xon.validate(markup)` runs the same checks as `tools/lint.js`.

## Machine-readable files

For editors, visual builders, linters and AI assistants. All of them are written from the same source,
[vocabulary/](vocabulary/core.json), and `./build.sh --check` fails when one is out of date.

- `dist/xon.vocabulary.json`: every attribute (plain word), symbol, setting and API, with what it does, its value,
  the elements it belongs on, its symbol form, and its accessibility and security notes.
- `dist/xon.schema.json`: a JSON Schema (draft 2020-12). The root describes `xon.vocabulary.json` itself. For your
  own checks use its parts: `#/$defs/attributes` checks the XON attributes of one element given as an object
  (`{ "data-every": "30s", "data-on-click": "save" }`: an id without `#`, a time, a function name without `( )`, an
  address that is not a script address …; your own `data-*` attributes pass), `#/$defs/config` the settings of
  `xon.config()`, `#/$defs/symbol`, `#/$defs/word`, `#/$defs/api` the names. Every entry has its description and
  `x-xon-…` notes. Try it: `node tools/schema-build.js --validate-attributes '{"data-every":"soon"}'`.
- [AGENTS.md](../AGENTS.md): how to write XON correctly, for AI assistants (and people). `llms.txt` is the index of
  the docs in the [llmstxt.org](https://llmstxt.org) format, `llms-full.txt` all the docs in one file.
