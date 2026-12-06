#!/bin/bash
# XON test suite.   ./tests/run.sh [unit|browser|quick|all]      (default: all)
#   unit     node tests: grammar, arguments, path safety, registry, reactivity, template compiler
#   browser  Playwright (Chrome) tests on the builds: source | min (core) | dashboard (full) | core (readable min)
#            | boot (dist/xon.boot.min.js, which loads the engine part).
#            Every page is served with Content-Security-Policy: script-src 'self'.
#   quick    unit + browser on the readable source only
# Needs: node, and the "playwright" module reachable through NODE_PATH (it is not a dependency
# of the package: nothing is installed by the tests). Fixture server: ports 8161 / 8162
# (XON_TEST_PORT=<n> uses n and n+1).
HERE="$(cd "$(dirname "$0")" && pwd)"; ROOT="$(dirname "$HERE")"
# playwright: from NODE_PATH, else from a node_modules folder of this repository. Nothing is installed here.
[ -z "${NODE_PATH:-}" ] && [ -d "$ROOT/node_modules" ] && NODE_PATH="$ROOT/node_modules"
export NODE_PATH=${NODE_PATH:-}
if [ "${1:-all}" != unit ] && ! node -e 'require("playwright")' >/dev/null 2>&1; then
  echo "tests: the browser tests need the Playwright module (and Chrome). It is not a dependency of XON, so" >&2
  echo "       point NODE_PATH at a node_modules folder that has it, for example:" >&2
  echo "         NODE_PATH=/path/to/node_modules bash tests/run.sh quick" >&2
  echo "       (or run only the node tests: bash tests/run.sh unit)" >&2
  exit 2
fi
WHAT=${1:-all}
OUT=$(mktemp)
runit() { echo "--- $*"; "$@" 2>&1 | tee -a "$OUT" | grep -v '^PASS' ; }
cd "$HERE"
BROWSER=$(ls browser/*.test.js | sed 's|browser/||; s|\.test\.js||')
if [ "$WHAT" != browser ]; then
  for src in xon.js dist/xon.min.js dist/xon.dashboard.min.js; do
    [ "$WHAT" = quick ] && [ "$src" != xon.js ] && continue
    B=source; [ "$src" = dist/xon.min.js ] && B=min
    for f in unit/*.test.js; do XON_BUILD=$B XON_SRC="$ROOT/$src" runit node $f; done
  done
fi
if [ "$WHAT" != unit ]; then
  for b in source min dashboard core boot; do   # core = dist/xon.core.js (readable production core); boot = dist/xon.boot.min.js + its engine part
    [ "$WHAT" = quick ] && [ "$b" != source ] && continue
    for f in $BROWSER; do XON_BUILD=$b runit node browser/$f.test.js; done
  done
fi
if [ "$WHAT" = all ]; then   # the joined file of the part wireframes (dist/xon.site.min.js): the same tests, no parts folder needed
  XON_JOINED=1 XON_BUILD=min XON_MIN="$ROOT/dist/xon.site.min.js" runit node browser/wireframes.test.js
fi
if [ "$WHAT" = all ]; then
  echo "--- build check"; if "$ROOT/build.sh" --check; then echo "PASS dist/ is the build of the source" >> "$OUT"; else echo "FAIL dist/ differs from the build of the source" | tee -a "$OUT"; fi
fi
P=$(grep -c '^PASS' "$OUT"); F=$(grep -c '^FAIL' "$OUT")
echo "=== XON tests: $P passed, $F failed"
rm -f "$OUT"
[ "$F" = 0 ]
