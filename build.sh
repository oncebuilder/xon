#!/bin/sh
# Build dist/ from xon.js (the ONE source of the core) and parts/*.js (the optional, auto-loaded parts).
#
#   dist/xon.min.js                 the core, for sites
#   dist/xon.core.js                the SAME core, readable (comments and messages kept, no dashboard layer) - the
#                                   file to read, debug with, or point a package "main" at; it loads dist/parts/*.min.js
#   dist/xon.site.min.js            core (xon.min.js) + the part wireframes in ONE file: a site made of layer files (docs/wireframes.md)
#   dist/xon.dashboard.min.js       core + the dashboard layer (classic "&" forms, 2.3 names, compat) - for Xonry
#                                   (xon.js, the source, is this full file: core + dashboard layer)
#   dist/parts/xon.<part>.min.js    every file of parts/, loaded by the core on first use (xon.triggers)
#   dist/xon.boot.min.js            the BOOT build (optional, docs/parts.md "Boot build"): a ~2 KB file (xon.boot.js) that
#                                   listens and queues; the engine follows as dist/parts/xon.engine.min.js
#   dist/parts/xon.engine.min.js    the engine of the boot build: THE SAME core as xon.min.js (same source, same
#                                   build), plus the hand-over blocks (XON-BOOT-START / -END) that xon.min.js leaves out
#   dist/xon.sw.js                  the service worker of the part "offline" - at the root of dist/, because
#                                   a worker controls only its own folder and below (serve it from the site root)
#   dist/xon.vocabulary.json        every attribute, symbol and API, machine-readable (tools/build-vocabulary.js,
#                                   else docs/vocabulary/*.json merged as they are)
#   dist/xon.schema.json            the JSON Schema of the vocabulary, the attributes of an element and the settings
#                                   (tools/schema-build.js, from the same vocabulary)
#   AGENTS.md, llms.txt, llms-full.txt   (at the root) the files for AI assistants: the generated sections of AGENTS.md,
#                                   the llmstxt.org index and all docs in one file (tools/llms-build.js)
#
#   ./build.sh            write dist/
#   ./build.sh --check    exit 1 when any dist file is not exactly what this script builds (CI)
#
# What happens to the source (node + a few regular expressions):
#   - xon.min.js only: everything between XON-DASHBOARD-START / -END markers is dropped;
#   - every build but the engine: everything between XON-BOOT-START / -END markers is dropped;
#   - the text of diagnostics is dropped: fmt(123, 'text {0}', x) -> fmt(123, 0, x), fmt(123, 'text') -> fmt(123); the
#     production files report "XON123: x" (the table is docs/errors.md);
#   - the built core asks for parts/xon.<name>.min.js (the readable xon.js for parts/xon.<name>.js);
#   - the version of xon.js, of every part banner (/*! XON 2.0.0 part: name) and of package.json must agree;
#   - terser with fixed options: same source -> same bytes. The licence banner stays.
# Needs node and terser (https://terser.org): /usr/bin/terser, or TERSER=/path/to/terser. Nothing is downloaded.
set -eu
DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
SRC="$DIR/xon.js"
TERSER=${TERSER:-/usr/bin/terser}
[ -x "$TERSER" ] || TERSER=terser
command -v node >/dev/null 2>&1 || { echo "build: node not found" >&2; exit 2; }
command -v "$TERSER" >/dev/null 2>&1 || { echo "build: terser not found (install it or set TERSER=/path/to/terser)" >&2; exit 2; }
TMPD=$(mktemp -d "${TMPDIR:-/tmp}/xon-build.XXXXXX")
trap 'rm -rf "$TMPD"' EXIT
node --check "$SRC"
for p in "$DIR"/parts/xon.*.js; do [ -f "$p" ] && node --check "$p"; done
VERSION=$(node -e '
	const fs = require("fs"), path = require("path");
	const [src, out] = process.argv.slice(1), dir = path.dirname(src);
	let text = fs.readFileSync(src, "utf8");
	const version = require(src).version;
	const wanted = JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8")).version;
	if (version !== wanted) { console.error("build: xon.js says " + version + ", package.json says " + wanted); process.exit(3); }
	const starts = (text.match(/>>> XON-DASHBOARD-START/g) || []).length, ends = (text.match(/<<< XON-DASHBOARD-END/g) || []).length;
	if (!starts || starts !== ends) { console.error("build: XON-DASHBOARD markers are unbalanced"); process.exit(3); }
	if (text.indexOf("var PART_FILE = \x27.js\x27;") === -1) { console.error("build: the line  var PART_FILE = \x27.js\x27;  is missing in xon.js"); process.exit(3); }
	// (a message with no values loses the text argument too: fmt(123, 'text') -> fmt(123))
	const strip = s => s.replace(/\bfmt\((\d+), \x27(?:[^\x27\\]|\\.)*\x27\)/g, "fmt($1)").replace(/\bfmt\((\d+), \x27(?:[^\x27\\]|\\.)*\x27/g, "fmt($1, 0");
	const built = s => s.replace("var PART_FILE = \x27.js\x27;", "var PART_FILE = \x27.min.js\x27;");
	const bootStarts = (text.match(/>>> XON-BOOT-START/g) || []).length, bootEnds = (text.match(/<<< XON-BOOT-END/g) || []).length;
	if (bootStarts !== bootEnds) { console.error("build: XON-BOOT markers are unbalanced"); process.exit(3); }
	// the boot build: its engine is the core WITH the hand-over blocks; every other build is without them
	const noBoot = s => s.replace(/[ \t]*\/\* >>> XON-BOOT-START \*\/[\s\S]*?\/\* <<< XON-BOOT-END \*\/(?:[ \t]*\n)?/g, "");
	const withBoot = text.replace(/\/\* >>> XON-DASHBOARD-START \*\/[\s\S]*?\/\* <<< XON-DASHBOARD-END \*\//g, "");
	const core = noBoot(withBoot);
	text = noBoot(text);
	fs.writeFileSync(path.join(out, "core.js"), built(strip(core)));
	fs.writeFileSync(path.join(out, "engine.js"), built(strip(withBoot)));
	const bootSrc = path.join(dir, "xon.boot.js");
	if (fs.existsSync(bootSrc)) {
		const b = fs.readFileSync(bootSrc, "utf8"), banner = /^\/\*! XON (\S+) boot/.exec(b);
		if (!banner || banner[1] !== version) { console.error("build: xon.boot.js says XON " + (banner && banner[1]) + ", xon.js says " + version); process.exit(3); }
		fs.writeFileSync(path.join(out, "boot.js"), b);
	}
	// the READABLE core: the same code as xon.min.js (no dashboard layer), with its comments and messages
	fs.writeFileSync(path.join(out, "out-xon.core.js"), built(core.replace(/\n[ \t]*\n(?:[ \t]*\n)+/g, "\n\n")));
	fs.writeFileSync(path.join(out, "full.js"), built(strip(text)));
	for (const f of fs.readdirSync(path.join(dir, "parts")).filter(f => /^xon\.[\w-]+\.js$/.test(f)).sort()) {
		const part = fs.readFileSync(path.join(dir, "parts", f), "utf8");
		const banner = /^\/\*! XON (\S+) part/.exec(part);
		if (banner && banner[1] !== version) { console.error("build: parts/" + f + " says XON " + banner[1] + ", xon.js says " + version); process.exit(3); }
		fs.writeFileSync(path.join(out, "part-" + f), strip(part));
	}
	process.stdout.write(version);
' "$SRC" "$TMPD")
FILES=""
min() { # <input> <output name: "__" stands for "/">
	# ES2015 output (every supported browser has it), but NO arrow functions and no parentheses around function
	# arguments: V8 parses an arrow - and a "(function" - in full at once wherever its surroundings are compiled (the
	# whole file runs once at load), a plain function only when it is first called. Arrows were ~110 bytes (gzip)
	# smaller and ~0.3 ms (8%) slower to evaluate (tests/browser/budget.test.js evalEmptyMs).
	"$TERSER" "$TMPD/$1" --ecma 2015 --compress passes=3,arrows=false,unsafe_methods=true --mangle --format wrap_func_args=false --comments '/^!/' --output "$TMPD/out-$2"
	node --check "$TMPD/out-$2"
	FILES="$FILES $2"
}
min core.js xon.min.js
min full.js xon.dashboard.min.js
min engine.js parts__xon.engine.min.js
[ -f "$TMPD/boot.js" ] && min boot.js xon.boot.min.js
node --check "$TMPD/out-xon.core.js"; FILES="$FILES xon.core.js" 
node -e 'for (const f of process.argv.slice(2)) if (require(f).version !== process.argv[1]) process.exit(4)' "$VERSION" "$TMPD/out-xon.min.js" "$TMPD/out-xon.dashboard.min.js" "$TMPD/out-xon.core.js" "$TMPD/out-parts__xon.engine.min.js"
for p in "$TMPD"/part-*.js; do
	[ -f "$p" ] || continue; n=$(basename "$p" .js); n=${n#part-}
	# the service worker must be served from the site root: it is built next to the core, not into parts/
	if [ "$n" = xon.sw ]; then min "part-$n.js" xon.sw.js; else min "part-$n.js" "parts__$n.min.js"; fi
done
# the joined file of the wireframes part (docs/wireframes.md): the core and the part in ONE file, for a site made of layer files
# (no parts folder is needed: the part is already in it). Not a second build of anything: the two built files, one after the other.
if [ -f "$TMPD/out-parts__xon.wireframes.min.js" ]; then
	{ cat "$TMPD/out-xon.min.js"; printf '\n'; cat "$TMPD/out-parts__xon.wireframes.min.js"; printf '\n'; } > "$TMPD/out-xon.site.min.js"
	node --check "$TMPD/out-xon.site.min.js"; FILES="$FILES xon.site.min.js"
fi
# the machine-readable vocabulary (editors, visual builders, AI authoring)
if [ -f "$DIR/tools/build-vocabulary.js" ]; then
	node "$DIR/tools/build-vocabulary.js" "$TMPD/out-xon.vocabulary.json" >/dev/null && FILES="$FILES xon.vocabulary.json"
elif ls "$DIR"/docs/vocabulary/*.json >/dev/null 2>&1; then
	node -e '
		const fs = require("fs"), path = require("path"), [dir, out, version] = process.argv.slice(1);
		const merged = { name: "xon", version: version, parts: {} };
		for (const f of fs.readdirSync(dir).filter(f => /\.json$/.test(f)).sort()) {
			const j = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")), part = j.part || f.replace(/\.json$/, "");
			merged.parts[part] = { description: j.description || "" };
			for (const k of Object.keys(j)) if (Array.isArray(j[k])) merged[k] = (merged[k] || []).concat(j[k].map(e => Object.assign({ part: part }, e)));
		}
		fs.writeFileSync(out, JSON.stringify(merged, null, 1) + "\n");
	' "$DIR/docs/vocabulary" "$TMPD/out-xon.vocabulary.json" "$VERSION" && FILES="$FILES xon.vocabulary.json"
fi
# the JSON Schema (from the same vocabulary) and the files for AI assistants (from docs/ and the vocabulary)
if [ -f "$DIR/tools/schema-build.js" ]; then
	node "$DIR/tools/schema-build.js" "$TMPD/out-xon.schema.json" && FILES="$FILES xon.schema.json"
fi
ROOTFILES=""
if [ -f "$DIR/tools/llms-build.js" ] && [ -f "$DIR/AGENTS.md" ]; then
	mkdir -p "$TMPD/root"
	node "$DIR/tools/llms-build.js" --out "$TMPD/root" >/dev/null && ROOTFILES="AGENTS.md llms.txt llms-full.txt"
fi
if [ "${1:-}" = "--check" ]; then
	BAD=0
	for f in $ROOTFILES; do
		if [ -f "$DIR/$f" ] && cmp -s "$TMPD/root/$f" "$DIR/$f"; then :; else echo "build: $f is NOT what tools/llms-build.js writes from docs/ - run ./build.sh" >&2; BAD=1; fi
	done
	for f in $FILES; do
		d=$(echo "$f" | sed 's|__|/|')
		if [ -f "$DIR/dist/$d" ] && cmp -s "$TMPD/out-$f" "$DIR/dist/$d"; then :; else echo "build: dist/$d is NOT the build of the source - run ./build.sh" >&2; BAD=1; fi
	done
	[ "$BAD" = 0 ] && echo "build: dist/ is up to date (XON $VERSION, $(echo $FILES | wc -w | tr -d ' ') files$( [ -n "$ROOTFILES" ] && echo ", AGENTS.md / llms.txt / llms-full.txt"))"
	exit $BAD
fi
mkdir -p "$DIR/dist/parts"
for f in $ROOTFILES; do cp "$TMPD/root/$f" "$DIR/$f"; chmod 644 "$DIR/$f"; echo "build: XON $VERSION  $f  $(wc -c < "$DIR/$f" | tr -d ' ') bytes"; done
for f in $FILES; do
	d=$(echo "$f" | sed 's|__|/|')
	cp "$TMPD/out-$f" "$DIR/dist/$d"; chmod 644 "$DIR/dist/$d"
	echo "build: XON $VERSION  dist/$d  $(wc -c < "$DIR/dist/$d" | tr -d ' ') bytes ($(gzip -9 -c "$DIR/dist/$d" | wc -c | tr -d ' ') gzip)"
done
