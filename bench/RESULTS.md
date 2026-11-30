# XON 2.0.1 benchmark: results

Measured on 2026-11-29 (XON: 2026-11-30) by `bench/run.js` (Playwright driving Chrome 143.0.7499.169, headless). Every number on this page was measured by the harness in this folder; nothing is copied from elsewhere. Raw runs: `bench/results/<library>.json`.

## Summary

Ratios below are "other library ÷ XON" on the medians in the tables further down, at CPU 1x unless a throttle is named (above 1 = XON faster). Anything between about 0.67 and 1.5 is a tie. XON numbers are for the 2.0.1 build (hash below); the other libraries' numbers are from the same harness and machine.

| Scenario | XON 2.0.1 @1x | XON clearly faster than (≥1.5x) | Tie (within 1.5x) | XON clearly slower than (≥1.5x) |
|---|---:|---|---|---|
| Shipped bytes, list page (gzip) | 27.0 KB | Vue 62.0, React 46.2 | Solid 29.9 (unminified), Alpine 19.4 | htmx 16.5, Lit 9.2, Preact 7.0, petite-vue 6.9 |
| Eval + start, empty page | 14.5 ms | React (2.1x) | Alpine, Vue, Lit, petite-vue, htmx | Preact (3.3x), Solid (3.2x) |
| Start-up, 10,000 elements, ready | 66.8 ms | Vue (4.3x), htmx (2.9x), Alpine (2.9x) | React, petite-vue, Preact, Lit, Solid | - |
| Start-up, 10,000 elements, all work | 105 ms | Vue (2.7x), htmx (1.9x), Alpine (1.9x) | petite-vue, Preact, Lit, React | Solid (1.9x) |
| First click, last of 1,000 elements | 5.7 ms | - | - | every other library (0.2–1.8 ms) |
| List: create 1,000 rows | 28.2 ms | Alpine (12x), htmx (5.7x), petite-vue (3.6x), Preact (1.9x), React (1.7x), Lit (1.6x) | Vue, Solid | - |
| List: replace all 1,000 | 25.3 ms | Alpine (10x), htmx (7.7x), petite-vue (3.8x), Lit (2.6x), React (1.8x), Preact (1.7x) | Vue, Solid | - |
| List: update every 10th | 8.5 ms | htmx (4.3x) | Vue, Preact, React | petite-vue (7.1x), Solid (6.7x), Alpine (3.1x), Lit (2.1x) |
| List: swap 2 rows | 5.0 ms | React (16x), petite-vue (5.4x), Alpine (4.3x), Vue (2.1x), Preact (2.0x) | Solid | htmx (3.6x), Lit (1.9x) |
| List: remove 1 row | 3.4 ms | petite-vue (11x), Alpine (9.4x), Vue (2.7x), Preact (2.4x), Solid (2.1x) | - | htmx (4.5x), Lit (3.0x), React (2.6x) |
| List: append 1,000 | 18.2 ms | Alpine (17x), htmx (5.7x), petite-vue (5.2x), Vue (1.55x) | React, Preact, Lit, Solid | - |
| List: clear | 16.0 ms | Lit (37x, see caveats), htmx (8.9x), Alpine (3.5x), React (1.8x), petite-vue (1.8x) | Vue, Preact, Solid | - |
| 10,000 writes → 100 bindings | 13.8 ms | Alpine (6.0x), petite-vue (3.4x) | Vue, Solid | Lit (2.2x), React (1.9x), Preact (1.6x) |
| In-site navigation, repeated | 5.1 ms | - | htmx (5.2 ms; at 4x 18.2 vs 14.7 ms) | - |
| Warm navigation (pointer rested on the link) | 5.4 ms | htmx without the preload extension (13.0 ms, 2.4x); with it (11.3 ms, 2.1x) | htmx + preload extension at 4x (15.0 vs 10.5 ms, 1.4x) | - |
| JS heap after 200 create+clear cycles | 2.05 MB | Vue (3.03 MB) | petite-vue 2.47, Alpine 2.45, React 2.15, Lit 1.84 (30 cycles), Solid 1.59, htmx 1.46 | Preact 1.35 MB (1.5x) |

At CPU 4x the list picture holds:
- **Create:** 83.2 ms. That ties Solid, Lit and Vue, and is 1.6–1.8x faster than Preact and React.
- **Update every 10th row:** 29.5 ms. That is 7.5x faster than Alpine and about 5.6–5.9x slower than petite-vue and Solid.
- **Start-up "all work" on 10,000 elements:** 307 ms, against Solid's 100 ms and React's 176 ms.

**Where XON wins.**
- **Lists:** XON is the fastest or tied for fastest at building lists. It creates, replaces and appends 1,000 rows faster than every library measured except Vue and Solid, which tie it. Against the other libraries that work on the server's HTML it wins by a wide margin: 3.6–12x on create and 5.2–17x on append against Alpine, htmx and petite-vue.
- **DOM changes:** on every list operation it makes the smallest possible set of changes, the same as plain DOM code: 100 text writes for "update every 10th", 2 moves for a swap, and no extra attribute or text writes. React makes 997 moves for a swap, and petite-vue makes 499 moves to remove one row.
- **Start-up:** a 10,000-element page is ready 2.9–4.3x faster than with Alpine, htmx or Vue.
- **Navigation:** in-site navigation ties htmx's `hx-boost`. Because XON prefetches while the pointer rests on a link, a warm click is about 2x faster than htmx's at 1x, even with htmx's preload extension.
- **Idle:** it uses no per-element listeners and runs no timers while idle.
- **Memory:** this is no longer a weak point. After 200 create+clear cycles of 1,000 rows the JS heap is 2.05 MB, about 0.71 MB above the page at start. That is mid-field: below Vue, petite-vue, Alpine and React, and above Solid, htmx and Preact. It no longer grows after the first 100 cycles (−237 bytes per cycle over the second 100).

**Where XON loses.**
- **Download size:** its core is the fourth-largest download measured. It is 27.0 KB gzip, or 34.1 KB with the router and request parts on a navigation page. That is about 4x Preact or petite-vue and 1.6x htmx.
- **Empty-page start:** Preact and Solid evaluate and start about 3x faster.
- **First click:** XON wires elements lazily, so the first click on the last of 1,000 elements costs 5.7 ms, against 0.2–1.8 ms elsewhere.
- **Full start-up work:** for 10,000 elements it takes 105 ms, which is 1.9x Solid's.
- **Update every 10th row:** 8.5 ms, which is 2.1–7.1x slower than petite-vue, Solid, Alpine and Lit, even though XON writes only the 100 texts.
- **Remove one row:** 2.6–4.5x slower than htmx, Lit and React.
- **10,000 writes:** Lit, React and Preact are 1.6–2.2x faster.
- **Memory:** Preact, htmx and Solid grow far less than XON over the cycles (43–57 KB against 549 KB from cycle 2 to 200).

**Caveats.**
- **One machine, one browser:** desktop Chrome 143, headless, on Linux. Mobile CPUs are slower: see the 4x columns.
- **Different start-up work:** the "server HTML" libraries (XON, Alpine, petite-vue, htmx) attach to HTML that is already on the page. The "client rendering" libraries (React, Preact, Solid, Lit) create it, and Vue compiles and re-renders it. Neither side gets server-side rendering or hydration here.
- **What is timed:** script time until the library has updated the DOM. Layout and paint are not included.
- **Versions:** React is 18.3.1 and Solid is 1.9.20, the newest versions that run without a build step. Svelte was not measured because it needs a compiler.
- **Sizes:** shipped sizes are of the files as published. Solid ships its ES modules unminified, so Solid's size is overstated.
- **Lit:** Lit's "clear" (596 ms) and its 30-cycle memory run come from a Chrome 143 + lit-html 3.3.3 behaviour seen here: each clear of a `repeat()` list gets about 130 ms slower for every list rendered before on the page. The time is spent inside the browser's own `Node.remove`, and it reproduces on a bare lit-html page without this harness; I did not investigate it further. Treat Lit's clear and memory numbers as this setup's, not as Lit's in general.
- **XON's single swap:** it got slower from 2.0.0 to 2.0.1 in this harness, from 3.3 ms to 5.0 ms (all 7 runs 4.7–5.4 ms at 1x; 13.9 ms at 4x). A separate probe recreated the harness's conditions (a focused, typed-in input in the swapped row and a MutationObserver) and profiled the swap. During the swap window, 2.0.1 spent about 1.9 ms in the garbage collector, against about 0.45 ms for 2.0.0. Forcing a garbage collection just before the swap brought that down to about 0.6 ms. Swaps repeated on the same page take 1.6–2.3 ms. That points to a garbage-collection pause landing in the single timed swap, rather than slower swap code, but the probe's own timings (about 4.1–4.3 ms median for both builds, with the profiler on) are too noisy to prove it.
- **XON's own budget test** (`tests/budget.json`, 15 budgets) passes on this build: 9 tests passed, 0 failed. Every measured budget is within target except two that are above target but under their limits:
  - `coreGzipBytes`: 27,646 bytes, against a 15,360-byte target and a 27,648-byte limit (2 bytes under the limit).
  - `evalEmptyMs`: 3.5 ms, against a 2 ms target and a 4 ms limit.

  The new `memory200CyclesBytes` budget measured 730,032 bytes of growth against a 1 MB target. This harness's comparable number is 743,272 bytes from start to 200 cycles. `warmNavigationMs` has no test; this harness measured 5.4 ms against its 50 ms target. The budget test's start-up and list numbers are measured differently from this harness's: warm, on a page that has already run XON, with smaller rows. They are therefore lower; see the last table.

## Machine and method

- Machine: a desktop-class x64 CPU, 8 logical cores, 15 GB RAM, Linux x64. Node v20.20.2, Playwright 1.49.1, Chrome 143.0.7499.169 (system Chrome, `channel: 'chrome'`, headless, `--no-sandbox`). Nothing else was meant to run during the runs, but the machine is shared, so outliers are possible: the tables show medians (and min–max where it matters).
- Runs: every number is the median of 7 fresh pages (a new browser context per run), at CPU throttle 1x and 4x (Chrome DevTools `Emulation.setCPUThrottlingRate`). Exceptions: repeated navigation (5 pages, each 200 navigations), memory (5 pages, one throttle: 1x), idle counters (3 pages).
- Timer: `performance.now()` in a cross-origin-isolated page (COOP + COEP headers), so the clock has 5 µs steps.
- Loading: the server sends the page head, waits until the browser has downloaded every library file (they are preloaded), and only then sends the `<script>` tags. So the script times are compile + run, not network. ES-module libraries (Preact, Solid, Lit) are loaded with an import map and `modulepreload`; the browser may compile a preloaded module before it runs it, so for them "script" may leave out some compile time.
- Each library is written in its own documented idiom, without a build step: `bench/scenarios/<library>/` (one adapter per library; `app.mjs` for the ES-module ones). Every adapter is checked for correctness in every run (the right rows in the right order, clicks reach the handler), and a run that fails a check is reported, never timed.
- "Server HTML" libraries (XON, Alpine, petite-vue, htmx) find their elements in the HTML the server sent. React, Preact, Solid and Lit get an empty root and create the elements themselves (client rendering); Vue compiles the in-page template and renders it again. That is the normal no-build use of each, and it is part of what is measured.
- Same data for every library: js-framework-benchmark style rows `{ id, label }` from a seeded generator. Row markup: `<tr data-id><td class="id">id</td><td><a class="lbl">label</a></td><td><input class="note"></td><td><a class="rm">x</a></td></tr>`, with a click handler on both links.
- Differences under about 1.5x between two libraries are within what changes from machine to machine and run to run: treat them as a tie.

### Versions

| Library | Version | Files the page loads |
|---|---:|---:|
| no library (plain DOM) | - |  |
| XON 2.0.1 | 2.0.1 | `xon/xon.min.js` |
| Alpine.js | 3.17.5 | `alpine.min.js` |
| petite-vue | 0.4.1 (npm) | `petite-vue.iife.js` |
| htmx | 2.0.11 | `htmx.min.js` |
| Vue 3 | 3.5.46 | `vue.global.prod.js` |
| React 18 | 18.3.1 | `react.production.min.js`, `react-dom.production.min.js` |
| Preact 11 + htm | 11.2.0 | `preact/preact.mjs`, `preact/hooks.mjs`, `preact/htm.mjs` |
| Solid 1.9 + solid-js/html | 1.9.20 | `solid/solid.js`, `solid/web.js`, `solid/html.js`, `solid/store.js` |
| Lit 3 | 3.3.3 | `lit/lit/index.js`, `lit/lit/directives/repeat.js`, `lit/reactive-element/reactive-element.js`, `lit/reactive-element/css-tag.js`, `lit/lit-html/lit-html.js`, `lit/lit-element/lit-element.js`, `lit/lit-html/is-server.js`, `lit/lit-html/directives/repeat.js`, `lit/lit-html/directive.js`, `lit/lit-html/directive-helpers.js` |

XON build measured: `dist/xon.min.js` of XON 2.0.1, 78159 bytes, SHA-256 `28e530fb02acc400f544f45689e8e072407c9282a6a9d34d8c3ec506952ea4b2` (unchanged from the start to the end of its run). This is the 2.0.1 build; it was copied aside with its parts folder before the run and measured from the copy (`run.js --xon`), so it could not change during the run. The other libraries were measured earlier with the same harness, browser and machine; their numbers do not depend on XON. A later XON build can differ: re-run XON before publishing numbers for another build.

React is 18.3.1 because React 19 ships no file that runs in a browser without a bundler (the last UMD build is 18.3.1). Solid is the 1.9 line (`v1-latest` on npm) because Solid 2.0 no longer ships the `solid-js/html` tagged templates that make it usable without a compiler. **Svelte 5.59.2: needs a build step (a `.svelte` file must be compiled by `svelte/compiler`) — not measured.** "no library" is plain DOM code: the floor of what the browser costs, not a competitor. Version numbers come from the libraries themselves where they report one (`xon.version`, `Vue.version`, ...), otherwise from the npm package.

## 1. Shipped bytes

What the list page downloaded (recorded by the server), in KB (1 KB = 1,024 bytes). "as loaded" is the file the page loads (the minified build where the package has one); gzip at level 9 and brotli at quality 11 of the same bytes; "readable" is the unminified build of the same code where the package ships one.

| Library | Requests | as loaded KB | gzip -9 KB | brotli -11 KB | readable build KB |
|---|---:|---:|---:|---:|---:|
| no library (plain DOM) | 0 | 0.0 | 0.0 | 0.0 | 0.0 |
| XON 2.0.1 | 1 | 76.3 | 27.0 | 24.1 | 242.9 |
| Alpine.js | 1 | 54.6 | 19.4 | 17.6 | 133.8 |
| petite-vue | 1 | 16.5 | 6.9 | 6.4 | - |
| htmx | 1 | 51.0 | 16.5 | 14.9 | 167.3 |
| Vue 3 | 1 | 170.0 | 62.0 | 55.1 | 598.2 |
| React 18 | 2 | 139.2 | 46.2 | 40.0 | - |
| Preact 11 + htm | 3 | 16.4 | 7.0 | 6.4 | - |
| Solid 1.9 + solid-js/html | 4 | 120.1 | 29.9 | 26.9 | - |
| Lit 3 | 10 | 19.6 | 9.2 | 8.1 | - |

The navigation page (after one in-site navigation):

| Library | Files | as loaded KB | gzip -9 KB | brotli -11 KB |
|---|---:|---:|---:|---:|
| XON 2.0.1 | `xon.min.js` + `parts/xon.router.min.js` + `parts/xon.request.min.js` | 94.1 | 34.1 | 30.4 |
| htmx | `htmx.min.js` | 51.0 | 16.5 | 14.9 |

## 2. Script evaluation + start on an empty page

"script" = from just before the library's `<script>` tag(s) to just after them (compile + run). "start" = from the same point until the library says it is ready on a page with nothing to do (its DOMContentLoaded work done, its scheduler flushed). Milliseconds, median <sub>min–max</sub>.

| Library | script @1x | start @1x | script @4x | start @4x |
|---|---:|---:|---:|---:|
| no library (plain DOM) | 0.52 <sub>0.43–0.61</sub> | 2.38 <sub>1.96–2.60</sub> | 0.90 <sub>0.56–1.01</sub> | 3.00 <sub>2.25–3.56</sub> |
| XON 2.0.1 | 10.9 <sub>6.99–12.5</sub> | 14.5 <sub>9.88–16.1</sub> | 12.2 <sub>10.9–14.6</sub> | 16.3 <sub>14.1–18.3</sub> |
| Alpine.js | 13.4 <sub>8.91–19.5</sub> | 14.0 <sub>9.42–20.5</sub> | 19.0 <sub>17.2–25.8</sub> | 20.2 <sub>18.0–26.6</sub> |
| petite-vue | 5.29 <sub>1.54–5.79</sub> | 10.3 <sub>2.85–11.2</sub> | 5.76 <sub>5.37–6.92</sub> | 10.9 <sub>10.7–12.9</sub> |
| htmx | 4.93 <sub>2.67–6.03</sub> | 10.1 <sub>5.43–12.0</sub> | 7.03 <sub>5.91–7.73</sub> | 13.5 <sub>12.4–14.3</sub> |
| Vue 3 | 8.00 <sub>4.60–22.4</sub> | 16.4 <sub>7.99–39.8</sub> | 19.0 <sub>18.4–22.1</sub> | 34.4 <sub>31.5–37.7</sub> |
| React 18 | 15.0 <sub>13.6–16.7</sub> | 30.0 <sub>28.7–33.0</sub> | 15.9 <sub>15.2–17.4</sub> | 31.9 <sub>30.6–33.0</sub> |
| Preact 11 + htm | 1.39 <sub>0.63–1.94</sub> | 4.32 <sub>2.05–5.92</sub> | 2.04 <sub>1.70–2.30</sub> | 5.55 <sub>5.36–7.26</sub> |
| Solid 1.9 + solid-js/html | 2.21 <sub>1.55–2.94</sub> | 4.54 <sub>3.06–5.93</sub> | 3.44 <sub>3.04–3.85</sub> | 6.92 <sub>6.25–7.75</sub> |
| Lit 3 | 9.50 <sub>4.07–10.2</sub> | 13.1 <sub>5.67–13.7</sub> | 10.0 <sub>9.38–11.5</sub> | 14.0 <sub>13.0–14.9</sub> |

## 3. Start-up with 1,000 and 10,000 interactive elements

The page has N buttons with a click handler (in the server HTML, or rendered by the library). "ready" = from before the script tags until the library says it is ready. "1st click" = a `click()` on the LAST button until the handler has run. "all work" = ready + first click + whatever the library had put off for later (XON wires elements in small time slices after it is ready; the harness forces the rest with `xon.flush()` and counts it). Milliseconds.

**N = 1,000**

| Library | ready @1x | 1st click @1x | all work @1x | ready @4x | 1st click @4x | all work @4x |
|---|---:|---:|---:|---:|---:|---:|
| no library (plain DOM) | 2.33 <sub>0.69–2.44</sub> | 0.43 | 2.77 <sub>0.81–2.88</sub> | 2.63 <sub>2.09–3.17</sub> | 0.59 | 3.06 <sub>2.75–3.92</sub> |
| XON 2.0.1 | 28.5 <sub>11.2–34.3</sub> | 5.70 | 44.9 <sub>22.7–50.6</sub> | 32.9 <sub>30.2–37.4</sub> | 10.5 | 65.4 <sub>59.6–77.3</sub> |
| Alpine.js | 60.7 <sub>28.8–76.0</sub> | 0.28 | 61.0 <sub>29.1–76.3</sub> | 125 <sub>101–158</sub> | 1.46 | 127 <sub>103–160</sub> |
| petite-vue | 33.9 <sub>12.3–35.9</sub> | 0.28 | 34.2 <sub>12.5–36.2</sub> | 41.3 <sub>39.4–49.5</sub> | 0.56 | 42.3 <sub>40.1–50.0</sub> |
| htmx | 57.0 <sub>48.6–59.9</sub> | 1.75 | 58.7 <sub>50.4–61.6</sub> | 101 <sub>98.5–133</sub> | 6.71 | 107 <sub>105–140</sub> |
| Vue 3 | 80.3 <sub>60.8–186</sub> | 0.25 | 80.5 <sub>61.1–186</sub> | 230 <sub>194–258</sub> | 0.99 | 231 <sub>196–259</sub> |
| React 18 | 44.6 <sub>37.6–54.7</sub> | 1.28 | 45.7 <sub>39.1–56.5</sub> | 58.6 <sub>56.0–72.9</sub> | 5.59 | 64.1 <sub>61.6–78.1</sub> |
| Preact 11 + htm | 35.7 <sub>14.3–37.0</sub> | 0.18 | 35.9 <sub>14.4–37.2</sub> | 38.9 <sub>38.1–50.2</sub> | 0.54 | 39.1 <sub>38.7–50.4</sub> |
| Solid 1.9 + solid-js/html | 30.8 <sub>8.56–33.3</sub> | 0.44 | 31.2 <sub>8.88–33.8</sub> | 40.7 <sub>31.6–42.7</sub> | 1.26 | 41.8 <sub>33.1–44.1</sub> |
| Lit 3 | 38.4 <sub>10.2–41.2</sub> | 0.19 | 38.6 <sub>10.4–41.4</sub> | 43.0 <sub>38.3–51.8</sub> | 0.70 | 43.5 <sub>39.0–52.4</sub> |

**N = 10,000**

| Library | ready @1x | 1st click @1x | all work @1x | ready @4x | 1st click @4x | all work @4x |
|---|---:|---:|---:|---:|---:|---:|
| no library (plain DOM) | 2.38 <sub>2.37–2.54</sub> | 0.45 | 2.85 <sub>2.80–3.16</sub> | 2.84 <sub>2.55–3.21</sub> | 0.75 | 3.60 <sub>3.10–4.36</sub> |
| XON 2.0.1 | 66.8 <sub>57.0–68.9</sub> | 2.31 | 105 <sub>94.5–109</sub> | 152 <sub>129–161</sub> | 10.3 | 307 <sub>288–346</sub> |
| Alpine.js | 194 <sub>184–227</sub> | 0.26 | 195 <sub>185–228</sub> | 705 <sub>613–970</sub> | 1.55 | 707 <sub>614–972</sub> |
| petite-vue | 79.7 <sub>76.9–86.1</sub> | 0.15 | 79.8 <sub>77.1–86.2</sub> | 203 <sub>171–263</sub> | 0.70 | 204 <sub>171–264</sub> |
| htmx | 195 <sub>169–211</sub> | 1.68 | 197 <sub>171–213</sub> | 691 <sub>626–709</sub> | 6.88 | 697 <sub>634–715</sub> |
| Vue 3 | 286 <sub>252–351</sub> | 0.38 | 286 <sub>252–352</sub> | 969 <sub>930–992</sub> | 1.05 | 971 <sub>931–993</sub> |
| React 18 | 70.6 <sub>68.0–79.2</sub> | 1.46 | 72.2 <sub>69.5–82.8</sub> | 171 <sub>141–198</sub> | 4.70 | 176 <sub>146–203</sub> |
| Preact 11 + htm | 85.0 <sub>81.4–101</sub> | 0.17 | 85.2 <sub>81.6–101</sub> | 197 <sub>179–217</sub> | 0.78 | 198 <sub>180–217</sub> |
| Solid 1.9 + solid-js/html | 56.2 <sub>53.2–59.9</sub> | 0.34 | 56.6 <sub>53.5–60.3</sub> | 99.8 <sub>91.6–126</sub> | 1.30 | 102 <sub>92.9–127</sub> |
| Lit 3 | 83.3 <sub>76.9–102</sub> | 0.14 | 83.4 <sub>77.0–102</sub> | 230 <sub>185–272</sub> | 1.07 | 231 <sub>186–273</sub> |

## 4. List operations on 1,000 rows

js-framework-benchmark style operations on a keyed list. Time = script time from the call until the library has updated the DOM (its promise / flush resolved), without layout or paint. Milliseconds.

**CPU 1x**

| Library | create 1,000 | replace all | update every 10th | swap 2 rows | remove 1 | append 1,000 | clear |
|---|---:|---:|---:|---:|---:|---:|---:|
| no library (plain DOM) | 32.2 | 19.9 | 0.67 | 0.38 | 0.11 | 10.6 | 14.3 |
| XON 2.0.1 | 28.2 | 25.3 | 8.50 | 4.96 | 3.40 | 18.2 | 16.0 |
| Alpine.js | 346 | 259 | 2.72 | 21.5 | 32.0 | 303 | 55.5 |
| petite-vue | 100 | 96.6 | 1.23 | 26.8 | 38.5 | 95.2 | 28.7 |
| htmx | 162 | 194 | 36.1 | 1.37 | 0.76 | 103 | 143 |
| Vue 3 | 32.8 | 36.4 | 10.3 | 10.4 | 9.01 | 28.2 | 22.2 |
| React 18 | 46.8 | 46.0 | 8.44 | 81.0 | 1.27 | 25.4 | 29.3 |
| Preact 11 + htm | 54.5 | 43.4 | 11.3 | 9.94 | 7.99 | 23.4 | 20.3 |
| Solid 1.9 + solid-js/html | 36.0 | 30.9 | 1.28 | 4.68 | 7.05 | 15.3 | 15.1 |
| Lit 3 | 44.5 | 66.6 | 4.01 | 2.62 | 1.11 | 22.1 | 596 |

**CPU 4x**

| Library | create 1,000 | replace all | update every 10th | swap 2 rows | remove 1 | append 1,000 | clear |
|---|---:|---:|---:|---:|---:|---:|---:|
| no library (plain DOM) | 43.3 | 78.0 | 1.93 | 0.98 | 0.47 | 43.3 | 57.8 |
| XON 2.0.1 | 83.2 | 104 | 29.5 | 13.9 | 14.3 | 77.1 | 65.1 |
| Alpine.js | 1371 | 1291 | 221 | 92.1 | 168 | 1313 | 236 |
| petite-vue | 361 | 389 | 5.07 | 104 | 156 | 426 | 114 |
| htmx | 595 | 796 | 162 | 5.42 | 2.46 | 528 | 619 |
| Vue 3 | 118 | 140 | 36.7 | 28.3 | 27.6 | 107 | 85.2 |
| React 18 | 149 | 196 | 22.7 | 335 | 4.62 | 105 | 121 |
| Preact 11 + htm | 136 | 183 | 41.9 | 36.6 | 34.6 | 93.8 | 80.9 |
| Solid 1.9 + solid-js/html | 92.3 | 117 | 5.38 | 11.8 | 21.3 | 62.3 | 61.9 |
| Lit 3 | 107 | 274 | 11.0 | 8.66 | 4.64 | 84.2 | 2748 |

DOM mutations per operation (MutationObserver on the `<tbody>`, CPU 1x, median). rows c/m/r = rows created / moved / removed; text = text writes; attr = attribute writes; other = other node inserts/removals inside rows. An update of every 10th row needs 100 text writes; a swap needs 2 moves.

| Library (rows c/m/r · text · attr · other) | create 1,000 | replace all | update every 10th | swap 2 rows | remove 1 | append 1,000 | clear |
|---|---:|---:|---:|---:|---:|---:|---:|
| no library (plain DOM) | 1000/0/0 · 0 · 0 · 0 | 1000/0/1000 · 0 · 0 · 0 | 0/0/0 · 100 · 0 · 0 | 0/2/0 · 0 · 0 · 0 | 0/0/1 · 0 · 0 · 0 | 1000/0/0 · 0 · 0 · 0 | 0/0/1999 · 0 · 0 · 0 |
| XON 2.0.1 | 1000/0/0 · 0 · 0 · 0 | 1000/0/1000 · 0 · 0 · 0 | 0/0/0 · 100 · 0 · 0 | 0/2/0 · 0 · 0 · 0 | 0/0/1 · 0 · 0 · 0 | 1000/0/0 · 0 · 0 · 0 | 0/0/1999 · 0 · 0 · 0 |
| Alpine.js | 1000/0/0 · 2000 · 1000 · 0 | 1000/0/1000 · 2000 · 1000 · 0 | 0/0/0 · 100 · 0 · 0 | 0/2/0 · 0 · 0 · 0 | 0/0/1 · 0 · 0 · 0 | 1000/0/0 · 2000 · 1000 · 0 | 0/0/1999 · 0 · 0 · 0 |
| petite-vue | 1000/0/0 · 0 · 0 · 0 | 1000/0/1000 · 0 · 0 · 0 | 0/0/0 · 100 · 0 · 0 | 0/2/0 · 0 · 0 · 0 | 0/499/1 · 0 · 0 · 0 | 1000/0/0 · 0 · 0 · 0 | 0/0/1999 · 0 · 0 · 0 |
| htmx | 1000/0/0 · 0 · 2003 · 0 | 1000/0/1000 · 0 · 2003 · 0 | 100/0/100 · 0 · 200 · 0 | 2/0/2 · 0 · 9 · 0 | 0/0/1 · 0 · 3 · 0 | 1000/0/0 · 0 · 2003 · 0 | 0/0/1999 · 0 · 3 · 0 |
| Vue 3 | 1000/0/0 · 0 · 0 · 0 | 1000/0/1000 · 0 · 0 · 0 | 0/0/0 · 100 · 0 · 0 | 0/2/0 · 0 · 0 · 0 | 0/0/1 · 0 · 0 · 0 | 1000/0/0 · 0 · 0 · 0 | 0/0/1999 · 0 · 0 · 0 |
| React 18 | 1000/0/0 · 0 · 0 · 0 | 1000/0/1000 · 0 · 0 · 0 | 0/0/0 · 100 · 0 · 0 | 0/997/0 · 0 · 0 · 0 | 0/0/1 · 0 · 0 · 0 | 1000/0/0 · 0 · 0 · 0 | 0/0/1999 · 0 · 0 · 0 |
| Preact 11 + htm | 1000/0/0 · 0 · 0 · 0 | 1000/0/1000 · 0 · 0 · 0 | 0/0/0 · 100 · 0 · 0 | 0/2/0 · 0 · 0 · 0 | 0/0/1 · 0 · 0 · 0 | 1000/0/0 · 0 · 0 · 0 | 0/0/1999 · 0 · 0 · 0 |
| Solid 1.9 + solid-js/html | 1000/0/0 · 0 · 0 · 0 | 1000/0/1000 · 0 · 0 · 0 | 0/0/0 · 100 · 0 · 0 | 0/2/0 · 0 · 0 · 0 | 0/0/1 · 0 · 0 · 0 | 1000/0/0 · 0 · 0 · 0 | 0/0/1999 · 0 · 0 · 0 |
| Lit 3 | 1000/0/0 · 0 · 0 · 0 | 1000/0/1000 · 0 · 0 · 0 | 0/0/0 · 100 · 0 · 0 | 0/2/0 · 0 · 0 · 0 | 0/0/1 · 0 · 0 · 0 | 1000/0/0 · 0 · 0 · 0 | 0/0/1999 · 0 · 0 · 0 |

Kept the row the user was typing in (focus, typed value and the same `<tr>` node) through update / swap / remove / append. Moving the focused row itself makes the browser drop focus; React and Preact keep it on swap because they move the other rows instead (React: 997 moves):

| Library | update every 10th | swap | remove | append |
|---|---:|---:|---:|---:|
| no library (plain DOM) | yes | row + value kept, focus lost | yes | yes |
| XON 2.0.1 | yes | row + value kept, focus lost | yes | yes |
| Alpine.js | yes | row + value kept, focus lost | yes | yes |
| petite-vue | yes | row + value kept, focus lost | yes | yes |
| htmx | no (focus 0, value 0, same node 0) | no (focus 0, value 0, same node 0) | yes | yes |
| Vue 3 | yes | row + value kept, focus lost | yes | yes |
| React 18 | yes | yes | yes | yes |
| Preact 11 + htm | yes | yes | yes | yes |
| Solid 1.9 + solid-js/html | yes | row + value kept, focus lost | yes | yes |
| Lit 3 | yes | row + value kept, focus lost | yes | yes |

## 5. 10,000 state writes shown by 100 bound elements

One value is shown by 100 elements; the scenario writes it 10,000 times in a loop and waits for the library to update the DOM. Each library uses its normal way of grouping many writes (its scheduler; React: one `flushSync`; Solid: `batch()`), so every library ends with one DOM update per element. htmx has no client-side state (n/a). Milliseconds.

| Library | writes @1x | writes @4x |
|---|---:|---:|
| no library (plain DOM) | 1.99 <sub>1.34–2.23</sub> | 2.69 <sub>1.70–4.29</sub> |
| XON 2.0.1 | 13.8 <sub>6.97–22.8</sub> | 26.4 <sub>23.4–43.4</sub> |
| Alpine.js | 83.3 <sub>70.5–148</sub> | 330 <sub>295–374</sub> |
| petite-vue | 46.8 <sub>41.7–54.1</sub> | 146 <sub>137–204</sub> |
| htmx | n/a | n/a |
| Vue 3 | 15.1 <sub>9.34–29.4</sub> | 38.0 <sub>34.3–50.8</sub> |
| React 18 | 7.21 <sub>6.99–11.9</sub> | 16.3 <sub>14.7–18.5</sub> |
| Preact 11 + htm | 8.68 <sub>8.15–11.4</sub> | 9.19 <sub>8.78–10.8</sub> |
| Solid 1.9 + solid-js/html | 19.0 <sub>8.77–24.9</sub> | 18.7 <sub>17.7–21.5</sub> |
| Lit 3 | 6.38 <sub>6.00–10.7</sub> | 7.18 <sub>6.42–9.06</sub> |

## 6. In-site navigation

Only XON (`data-instant` / router part) and htmx (`hx-boost`) have this built in; for the others it is n/a (a router would be another package). The fragment is a section with 20 buttons in the library's idiom; the scenario checks that a button in the new content works. "repeated" = median / p95 of 200 clicks alternating between two links (fragments not cacheable), per page. "cold" = first click on an un-visited link (cacheable answer). "warm" = click after the pointer rested on the link for 400 ms × throttle (XON asks for the page while the pointer rests; plain htmx does not, the htmx `preload` extension does). Milliseconds, local server (no network latency).

| Library | repeated median | repeated p95 | requests / nav | cold click | warm click | prefetch requests on hover |
|---|---:|---:|---:|---:|---:|---:|
| XON 2.0.1 @1x | 5.09 | 6.59 | 1.00 | 12.5 | 5.36 | 1 |
| XON 2.0.1 @4x | 14.7 | 19.0 | 1.00 | 41.0 | 10.5 | 1 |
| htmx @1x | 5.24 | 6.92 | 1.00 | 10.1 | not prefetched: 13.0 | 0 |
| htmx + preload ext @1x |  |  |  | 9.37 | 11.3 | 1 |
| htmx @4x | 18.2 | 23.3 | 1.00 | 32.9 | not prefetched: 16.2 | 0 |
| htmx + preload ext @4x |  |  |  | 35.9 | 15.0 | 1 |

Leak check over 200 navigations (1x): XON 2.0.1: heap slope 394 bytes per navigation, DOM node growth 0.00 over 180 navigations; htmx: heap slope 243 bytes per navigation, DOM node growth 0.00 over 180 navigations.

## 7. Memory

JS heap (`Runtime.getHeapUsage` after two forced garbage collections) on the list page: at start, after 2 create(1,000 rows) + clear cycles, and after 200 cycles (Lit: 30, see below). CPU 1x, median of 5 pages (Lit: 3). MB = 1,048,576 bytes.

| Library | cycles | heap at start MB | after 2 cycles MB | after all cycles MB | growth 2→all KB | bytes / cycle (2nd half) |
|---|---:|---:|---:|---:|---:|---:|
| no library (plain DOM) | 200 | 1.09 | 1.16 | 1.16 | -2.6 | 21.0 |
| XON 2.0.1 | 200 | 1.34 | 1.51 | 2.05 | 549.1 | -237 |
| Alpine.js | 200 | 1.27 | 1.82 | 2.45 | 648.4 | 233 |
| petite-vue | 200 | 1.17 | 1.63 | 2.47 | 863.1 | 116 |
| htmx | 200 | 1.18 | 1.42 | 1.46 | 44.6 | 118 |
| Vue 3 | 200 | 1.63 | 2.00 | 3.03 | 1059.9 | -498 |
| React 18 | 200 | 1.37 | 1.99 | 2.15 | 159.7 | 149 |
| Preact 11 + htm | 200 | 1.18 | 1.31 | 1.35 | 43.4 | 58.0 |
| Solid 1.9 + solid-js/html | 200 | 1.27 | 1.53 | 1.59 | 57.1 | 157 |
| Lit 3 | **30** | 1.22 | 1.37 | 1.84 | 485.4 | 16686 |

Idle cost on the 1,000-button page (listeners counted by wrapping `addEventListener`, timers by wrapping `setInterval` / `setTimeout` / `requestAnimationFrame`; the wrappers cost time, so these pages are not timed):

| Library | listeners on elements | listeners on document/window | intervals running | timer callbacks during 1 s idle, above the no-library page (19, the harness itself) |
|---|---:|---:|---:|---:|
| no library (plain DOM) | 1 | 1 | 0 | 0 |
| XON 2.0.1 | 0 | 14 | 0 | 0 |
| Alpine.js | 1000 | 2 | 0 | 0 |
| petite-vue | 1000 | 1 | 0 | 0 |
| htmx | 1001 | 4 | 0 | 1 |
| Vue 3 | 1000 | 1 | 0 | 0 |
| React 18 | 130 | 3 | 0 | 0 |
| Preact 11 + htm | 1000 | 1 | 0 | 0 |
| Solid 1.9 + solid-js/html | 0 | 2 | 0 | 0 |
| Lit 3 | 1000 | 1 | 0 | 0 |

## XON's own speed budget (`tests/budget.json`)

Two sources: (a) XON's own test, `tests/browser/budget.test.js` on the production core (`XON_BUILD=min`; it times differently from this harness, e.g. evaluation from a blob after the page has loaded), and (b) the closest number from this harness at 1x. The test fails only above "limit" (where no limit is given: target × 2).

The two kinds of number are not the same thing. The budget test's `evalEmptyMs` and `startup10kMs` evaluate a SECOND copy of the core from a blob on a page that has already loaded and started XON (so the browser may reuse compiled code, and the 10,000 elements are already on the page); they are not a cold start. The cold numbers are this harness's: section 2 and section 3 (N = 10,000). The budget test's list budgets (`create1kRowsMs`, `append1kRowsMs`, `replace1kRowsMs`, `updateEvery10thMs`) use its own small rows, warm, in one page; this harness uses the 4-cell table rows of section 4 (two links with handlers and an input per row), each operation timed once per fresh page.

| Budget | target | limit | XON test (min build) | this harness @1x | within target? |
|---|---:|---:|---:|---:|---:|
| `coreGzipBytes` | 15360 | 27648 | 27646 bytes | 27646 bytes | no (under limit) |
| `evalEmptyMs` | 2 | 4 | 3.5 ms | script 10.9 / start 14.5 ms | no (under limit) |
| `startup10kMs` | 5 | 10 | 3.4 ms | ready 66.8 / all work 105 ms | yes |
| `writes10kx100Ms` | 30 | 60 | 3.5 ms | 13.8 ms | yes |
| `create1kRowsMs` | 16 | 16 | 7.9 ms | 28.2 ms (4-cell rows) | yes |
| `updateEvery10thTextWrites` | 100 | 100 | 100 writes | 100 writes | yes |
| `updateEvery10thMoves` | 0 | 0 | 0 moves | 0.00 moves | yes |
| `swapMoves` | 2 | 2 | 2 moves | 2.00 moves | yes |
| `warmNavigationMs` | 50 | 100 | not run | warm 5.36 / repeated 5.09 ms | - |
| `idleTimers` | 0 | 0 | 0 timers | 0 intervals | yes |
| `resumeStartupWork` | 0 | 0 | 0 effects | - (not in this harness) | yes |
| `append1kRowsMs` | 16 | 16 | 11.7 ms | 18.2 ms (4-cell rows) | yes |
| `replace1kRowsMs` | 18 | 18 | 7.9 ms | 25.3 ms (4-cell rows) | yes |
| `updateEvery10thMs` | 4 | 4 | 2.6 ms | 8.50 ms (4-cell rows) | yes |
| `memory200CyclesBytes` | 1048576 | 1310720 | 730032 bytes | growth start→200 cycles 743272 bytes (medians); heap after 200 cycles 2144680 bytes | yes |

## Re-running

```text
NODE_PATH=<folder with playwright> node bench/run.js --runs 7 --throttle 1,4 --port 8281 [--xon <copy of the XON folder>/dist/xon.min.js]
node bench/bytes.js --pkgs <folder with the extracted npm tarballs> [--xondir <copy of the XON folder>]
XON_TEST_PORT=8288 XON_BUILD=min [XON_MIN=<copy>/dist/xon.min.js] node tests/browser/budget.test.js > bench/results/budget-test.txt
node bench/report.js
```

Library files are in `bench/lib/` (byte-identical to the npm tarballs of the versions above; licenses in `bench/lib/licenses/`). Last full command: `node bench/run.js --libs vanilla,xon,alpine,petite-vue,htmx,vue,react,preact,solid,lit --runs 7 --throttle 1,4 --port 8281 --no-report` (28 min). Partial re-runs merged into the results: `node bench/run.js --libs htmx --only nav --throttle 1 --runs 5 --port 8281 --no-report`, `node bench/run.js --libs xon --runs 7 --throttle 1,4 --port 8281 --no-report`, `node bench/run.js --libs xon --runs 7 --throttle 1,4 --port 8281 --xon dist/xon.min.js --no-report`, `node bench/run.js --libs xon --runs 7 --throttle 1,4 --port 8281 --xon dist/xon.min.js --no-report`, `node bench/run.js --libs xon --runs 7 --throttle 1,4 --port 8281 --xon dist/xon.min.js --no-report`.