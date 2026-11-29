#!/bin/sh
# Build dist/ from xon.js (the ONE source of the core) and parts/*.js (the optional, auto-loaded parts).
#
#   dist/xon.min.js                 the core, for sites
#   dist/xon.core.js                the SAME core, readable (comments and messages kept, no dashboard layer) - the
#                                   file to read, debug with, or point a package "main" at; it loads dist/parts/*.min.js
#   dist/xon.dashboard.min.js       core + the dashboard layer (classic "&" forms, 2.3 names, compat) - for Xonry
#                                   (xon.js, the source, is this full file: core + dashboard layer)
#   dist/parts/xon.<part>.min.js    every file of parts/, loaded by the core on first use (xon.triggers)
#   dist/xon.sw.js                  the service worker of the part "offline" - at the root of dist/, because
#                                   a worker controls only its own folder and below (serve it from the site root)
#   dist/xon.vocabulary.json        every attribute, symbol and API, machine-readable (tools/build-vocabulary.js,
#                                   else docs/vocabulary/*.json merged as they are)
#
#   ./build.sh            write dist/
#   ./build.sh --check    exit 1 when any dist file is not exactly what this script builds (CI)
#
# What happens to the source (node + a few regular expressions):
#   - xon.min.js only: everything between XON-DASHBOARD-START / -END markers is dropped;
#   - the text of diagnostics is dropped: fmt(123, 'text {0}', x) -> fmt(123, 0, x); the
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
	const text = fs.readFileSync(src, "utf8");
	const version = require(src).version;
	const wanted = JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8")).version;
	if (version !== wanted) { console.error("build: xon.js says " + version + ", package.json says " + wanted); process.exit(3); }
	const starts = (text.match(/>>> XON-DASHBOARD-START/g) || []).length, ends = (text.match(/<<< XON-DASHBOARD-END/g) || []).length;
	if (!starts || starts !== ends) { console.error("build: XON-DASHBOARD markers are unbalanced"); process.exit(3); }
	if (text.indexOf("var PART_FILE = \x27.js\x27;") === -1) { console.error("build: the line  var PART_FILE = \x27.js\x27;  is missing in xon.js"); process.exit(3); }
	const strip = s => s.replace(/\bfmt\((\d+), \x27(?:[^\x27\\]|\\.)*\x27/g, "fmt($1, 0");
	const built = s => s.replace("var PART_FILE = \x27.js\x27;", "var PART_FILE = \x27.min.js\x27;");
	const core = text.replace(/\/\* >>> XON-DASHBOARD-START \*\/[\s\S]*?\/\* <<< XON-DASHBOARD-END \*\//g, "");
	fs.writeFileSync(path.join(out, "core.js"), built(strip(core)));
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
	"$TERSER" "$TMPD/$1" --compress passes=2 --mangle --comments '/^!/' --output "$TMPD/out-$2"
	node --check "$TMPD/out-$2"
	FILES="$FILES $2"
}
min core.js xon.min.js
min full.js xon.dashboard.min.js
node --check "$TMPD/out-xon.core.js"; FILES="$FILES xon.core.js" 
node -e 'for (const f of process.argv.slice(2)) if (require(f).version !== process.argv[1]) process.exit(4)' "$VERSION" "$TMPD/out-xon.min.js" "$TMPD/out-xon.dashboard.min.js" "$TMPD/out-xon.core.js"
for p in "$TMPD"/part-*.js; do
	[ -f "$p" ] || continue; n=$(basename "$p" .js); n=${n#part-}
	# the service worker must be served from the site root: it is built next to the core, not into parts/
	if [ "$n" = xon.sw ]; then min "part-$n.js" xon.sw.js; else min "part-$n.js" "parts__$n.min.js"; fi
done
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
if [ "${1:-}" = "--check" ]; then
	BAD=0
	for f in $FILES; do
		d=$(echo "$f" | sed 's|__|/|')
		if [ -f "$DIR/dist/$d" ] && cmp -s "$TMPD/out-$f" "$DIR/dist/$d"; then :; else echo "build: dist/$d is NOT the build of the source - run ./build.sh" >&2; BAD=1; fi
	done
	[ "$BAD" = 0 ] && echo "build: dist/ is up to date (XON $VERSION, $(echo $FILES | wc -w | tr -d ' ') files)"
	exit $BAD
fi
mkdir -p "$DIR/dist/parts"
for f in $FILES; do
	d=$(echo "$f" | sed 's|__|/|')
	cp "$TMPD/out-$f" "$DIR/dist/$d"; chmod 644 "$DIR/dist/$d"
	echo "build: XON $VERSION  dist/$d  $(wc -c < "$DIR/dist/$d" | tr -d ' ') bytes ($(gzip -9 -c "$DIR/dist/$d" | wc -c | tr -d ' ') gzip)"
done
