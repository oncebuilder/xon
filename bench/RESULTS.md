# XON 2.1.1 benchmark: results

Measured on 2026-12-01 by `bench/run.js` (Playwright driving Chrome 143.0.7499.169, headless). Every number on this page was measured by the harness in this folder; nothing is copied from elsewhere. Raw runs: `bench/results/<library>.json`.

## Summary

**What holds across measurements.** Three kinds of measurement are on this page. Sections 1–7 are this harness's **script time** in Chrome 143: from the action until the library has changed the DOM, without layout or paint. Section 8 is **total time including paint** in Chrome, Firefox and WebKit (Safari's engine). Section 9 is a **local run of js-framework-benchmark's own runner** (not its published table). What all three agree on:
- **Lists:** XON 2.1.1 is the fastest library or tied with the fastest at list work, in script time and in total time, in all three browsers. In the local js-framework-benchmark run it is **2nd of 8** by total time (weighted geometric mean 1.06), after vanillajs (1.00) and just ahead of Solid (1.08). By script time alone it is 3rd, close behind Solid (1.88 against 1.80).
- **Start-up of a page with 10,000 server-rendered elements:** XON's default core is fastest in script time in Chrome, 3.1x faster than Solid. Until the page is painted it is also fastest in Chrome, Firefox and WebKit, 2.1–7.0x faster than petite-vue.
- **How big the leads are depends on what is timed.** In script time the list leads are 1.5–1.9x. Once paint is included, every list row is within 1.4x of the fastest other library: create 1,000 rows is 1.19x faster than Solid in Chrome, 1.38x in Firefox, and 1.11x faster than Lit in WebKit. Read "N× faster" on this page as script time unless it says total.

Three ways to load XON 2.1.1 are measured, next to XON 2.0.1 for reference:
- **XON 2.1.1** (default): `xon.min.js`, the whole core in one file.
- **XON 2.1.1 boot, engine idle**: `xon.boot.min.js`, with the engine arriving in idle time.
- **XON 2.1.1 boot, engine on use**: the same boot file with `data-engine="use"`, so the engine loads only when something needs it.

Sections 1–7 come from **one session** on 2026-12-01: every library, Next.js, every XON build, and XON 2.0.1 just before the rest, all with the same harness, machine and Chrome 143. CPU 1x unless a throttle is named. "Tie" means within 1.5x. "Fastest other" leaves out the plain-DOM page, which is the floor, not a competitor.

**Script time, Chrome 143** (layout and paint not included; total time is in section 8):

| Scenario | XON 2.1.1 | XON 2.1.1 boot (idle / on use) | XON 2.0.1 | Fastest other library | XON vs that (script time) |
|---|---:|---:|---:|---|---|
| Download, list page (gzip) | 30.0 KB | 5.6 KB boot file; 36.1 KB with the engine | 27.0 KB | petite-vue 6.9 KB (Preact 7.0, Lit 9.2, htmx 16.5, Alpine 19.4) | **behind** (4.3x petite-vue); ties Solid 29.9; ahead of React 46.2, Vue 62.0, Next.js 132.8 |
| Empty page, eval + start @1x | 15.8 ms | 5.81 / 5.89 ms | 14.1 ms | Preact 5.15 ms (Solid 6.46) | default **behind** 3.1x; boot **tied** with the fastest (Preact 1.13x faster) |
| Empty page, eval + start @4x | 16.9 ms | 6.92 / 6.84 ms | 15.2 ms | Preact 6.00 ms | default **behind** 2.8x; boot **tied** with the fastest |
| 1,000 elements, ready @1x | 15.5 ms | 6.06 / 5.97 ms ¹ | 29.9 ms | Solid 30.7 ms | **fastest**, 2.0x |
| 1,000 elements, 1st click @1x | 0.28 ms | 0.19 / **28.9** ms | 5.96 ms | Lit 0.17 ms | default **behind** 1.6x (both under 0.3 ms); boot-idle **tied**; boot on use **behind** (cold engine) |
| 1,000 elements, all work @1x | 19.4 ms | 8.20 (+32.7 engine wait) / 37.0 ms | 46.9 ms | Solid 31.1 ms | **fastest**, 1.6x |
| 10,000 elements, ready @1x | 18.6 ms | 7.50 / 7.54 ms ¹ | 68.3 ms | Solid 56.9 ms | **fastest**, 3.1x |
| 10,000 elements, 1st click @1x | 0.21 ms | 0.08 / **23.1** ms | 2.39 ms | petite-vue 0.14 ms (Lit 0.15) | default **tied**; boot-idle **fastest**; boot on use **behind** |
| 10,000 elements, all work @1x | 28.3 ms | 12.4 (+22.5 engine wait) / 36.0 ms | 108 ms | Solid 57.2 ms | **fastest**, 2.0x |
| 10,000 elements, all work @4x | 39.8 ms | 28.2 (+59.1 engine wait) / 95.9 ms | 318 ms | Solid 97.6 ms | **fastest**, 2.5x |
| List: create 1,000 | 18.5 ms | 18.2 / 16.8 ms | 27.9 ms | Vue 30.1 ms | **fastest**, 1.6x |
| List: replace all 1,000 | 17.9 ms | 17.1 / 17.5 ms | 24.8 ms | Solid 30.3 ms | **fastest**, 1.7x |
| List: update every 10th | 1.28 ms | 1.19 / 1.27 ms | 8.11 ms | petite-vue 1.25 ms (Solid 1.70) | **tied** |
| List: swap 2 rows | 1.03 ms | 1.21 / 1.03 ms | 5.22 ms | htmx 1.36 ms (Lit 2.40) | **fastest** (tie band, 1.3x) |
| List: remove 1 | 0.64 ms | 0.56 / 0.54 ms | 3.42 ms | htmx 0.68 ms (Lit 1.11) | **tied** |
| List: append 1,000 | 9.66 ms | 9.55 / 10.1 ms | 18.0 ms | Solid 14.8 ms | **fastest**, 1.5x |
| List: clear | 14.5 ms | 14.4 / 14.6 ms | 16.1 ms | Solid 14.8 ms | **tied** |
| 10,000 writes → 100 bindings @1x | 3.79 ms | 6.33 / 5.96 ms | 14.1 ms | Lit 7.19 ms (React 7.96) | **fastest**, 1.9x; boot **tied** |
| 10,000 writes → 100 bindings @4x | 6.07 ms | 11.9 / 12.7 ms | 23.4 ms | Lit 6.76 ms (Preact 9.35) | default **tied** (1.1x ahead); boot **behind** Lit 1.8x |
| Navigation, repeated @1x | 5.00 ms | 4.88 / 4.92 ms | 5.13 ms | htmx 5.28 ms | **tied** |
| Navigation, warm (pointer rested) @1x | 4.68 ms | 4.75 / 4.67 ms | 5.58 ms | htmx + preload ext 11.6 ms | **fastest**, 2.5x |
| Navigation, cold click @1x | 10.7 ms | 10.4 / 9.65 ms | 12.1 ms | htmx 9.88 ms | **tied** |
| JS heap after 200 create+clear cycles | 1.59 MB | 1.63 / 1.63 MB | 2.05 MB | Preact 1.35 MB (htmx 1.46, Solid 1.59) | **tied** (Preact 1.18x lower) |
| Heap growth, cycle 2 → 200 | 42.6 KB | 37.8 / 37.4 KB | 549 KB | Preact 43.4 KB (htmx 44.7) | **tied lowest** |

¹ Boot "ready" means the boot file is running and the page's calls are queued; the engine is not there yet. With the engine idle, it arrives 22–33 ms later at 1x (28–59 ms at 4x). That is wall-clock time, mostly the browser's idle wait plus the fetch, not blocking work. With the engine on use, the first click pays for fetching and starting the engine.

At CPU 4x the list picture holds (script time):
- **Create:** 48.8 ms, 1.8x faster than Solid (89.8 ms).
- **Swap:** 3.17 ms, 1.7x faster than htmx (5.32 ms).
- **Append:** 38.9 ms, 1.6x faster than Solid (62.9 ms).
- **Replace:** 68.1 ms, against Solid's 112 ms.
- **Ties:** update every 10th (3.47 against Solid's 4.51 ms), remove (2.12 against htmx's 2.37 ms) and clear (58.0 against 59.8 ms).
- **Start-up, 10,000 elements:** ready in 19.3 ms (Solid 96.2 ms). The first click takes 0.43 ms, behind petite-vue (0.16 ms); both are under half a millisecond.

**2.1.1 against 2.0.1** (same session, 1x, script time):
- **Lists:** update every 10th takes 6.3x less script time (8.11 → 1.28 ms), swap 5.1x less (5.22 → 1.03 ms) and remove 5.3x less (3.42 → 0.64 ms). Create takes 1.5x less, append 1.9x and replace 1.4x. With paint included, a user sees far less of this: updating every 10th row takes about 36 ms to paint in Chrome for every library (section 8).
- **Start-up, 10,000 elements:** ready 3.7x sooner (68.3 → 18.6 ms), all work 3.8x less (108 → 28.3 ms).
- **First click** on the last of 1,000 elements: 5.96 → 0.28 ms.
- **Writes:** 3.7x less script time (14.1 → 3.79 ms).
- **Memory:** heap growth over 200 list cycles fell from 549 KB to 43 KB.
- **Worse:** the core grew by 3.0 KB gzip (27.0 → 30.0 KB). Empty-page start is unchanged within noise (14.1 → 15.8 ms at 1x, 15.2 → 16.9 ms at 4x).

**Where XON 2.1.1 is behind.**
- **Download size:** the default core is the third-largest download of the nine libraries, after Vue and React; Next.js ships 132.8 KB. It is 30.0 KB gzip, or 37.3 KB with the router and request parts, about 4.3x petite-vue or Preact and 1.8x htmx. The boot file is only 5.6 KB, but a page that uses state or lists then also fetches the 30.5 KB engine (36.1 KB in total). In the local js-framework-benchmark run, XON is 7th of 8 on size and first paint (section 9).
- **Empty-page start of the default core:** 15.8 ms in script time, against 5.2 ms for Preact and 6.5 ms for Solid (3.1x behind). With paint it is behind in Firefox (2.2x) and WebKit (1.19x), and tied in Chrome this session (section 8). The boot build is tied with the fastest (5.8 ms). Start-up numbers of a few milliseconds drift between sessions by up to 3x, for every library.
- **Memory:** in this harness XON is tied (1.59 MB against Preact's 1.35 MB after 200 cycles). In the local js-framework-benchmark run it is **5th of 8** by memory: vanillajs, Solid, Preact and Lit use less (section 9).
- **First click on the last of 1,000 elements:** 0.28 ms against Lit's 0.17 ms (1.6x), and 0.82 against 0.49 ms with paint in Chrome. All are under 1 ms.
- **With paint, in other browsers:** WebKit's "10,000 writes" row is behind Lit 3.7x (27.6 against 7.5 ms; a tie in script time; a noisy row). Firefox's "update every 10th" is 1.11x behind Solid. The boot build's first click at 10,000 elements in WebKit is 11.2 ms, against 7.5–10.5 ms for the others (section 8).
- **Boot build, engine on use, first click:** 23–29 ms at 1x and 31–65 ms at 4x, against 0.1–1.7 ms at 1x for every other library. That click fetches, compiles and starts the engine; it is the price of the 5.6 KB start. Use the idle engine (the boot default) when the first interaction must be instant.
- **Boot build, 10,000 writes at 4x:** 12–13 ms, against 6.1 ms for the default core and 6.8 ms for Lit. The boot build's hand-over layer costs something on hot write paths.

**Next.js 16 (measured in the same session).** Measured with the same harness, machine and Chrome as everything else. Next.js 16.4.6 uses the App Router, built with `next build` for production (Turbopack, the default) with `output: 'export'` and no other settings. Its React is 19.3.0-canary, the copy Next bundles. The source is in `bench/scenarios/nextjs/app-src/`. Its `'use client'` components mirror `scenarios/react/adapter.js`: the same markup, data and operations, with every write wrapped in `flushSync`. The exported `out/` is served by `scenarios/nextjs/serve-next.js` with the same held-tail loading as the other libraries, so "start" is compile + run + hydration, not network. Raw runs: `results/nextjs.json`. Against XON 2.1.1 (default core) and the React 18 row, CPU 1x unless noted:
- **Download:** 132.8 KB gzip of JS in 7 requests on the list page (113.8 KB brotli). That is 4.4x XON (30.0 KB) and 2.9x React 18 (46.2 KB). The HTML itself is small gzipped: 1.7 KB for the list page. The 10,000-button page is 280 KB raw but 2.9 KB gzipped.
- **Empty page:** 85.7 ms to hydrated at 1x (269 ms at 4x), against 15.8 / 16.9 ms for XON and 29.4 / 31.4 ms for React 18. A separate probe with Long Animation Frames (2.1.0 session) showed this is one main-thread task of about 80 ms that runs Next's chunks and hydrates. It is not idle waiting.
- **10,000 server-rendered buttons:** hydrated in 152 ms at 1x and 562 ms at 4x, against 18.6 / 19.3 ms for XON and 73.1 / 143 ms for React 18, which renders on the client. The first click after hydration takes 0.52 ms (XON 0.21 ms).
- **Lists:** about the same as React 18. Create takes 40.5 ms of script time, against 18.5 ms for XON. A swap takes 80.0 ms, with React's 997 row moves, against 1.03 ms for XON. Next keeps focus on swap, as React does.
- **10,000 writes:** 12.5 ms at 1x and 45.1 ms at 4x, against 3.79 / 6.07 ms for XON and 7.96 / 16.6 ms for React 18.
- **Navigation (`next/link`):**
  - Repeated: 1.81 ms, against 5.00 ms for XON. This is not the same work. After the first visit, Next serves both pages from its client router cache (about 0.01 requests per navigation). XON and htmx fetch a `no-store` fragment on every click.
  - Warm click: 6.64 ms, against 4.68 ms for XON (³).
  - Cold click: 16.6 ms, against 10.7 ms for XON.
  - With `prefetch={false}`, the first visit of a page takes 13.8–14.3 ms and 1 request; later visits come from the cache at 4.76 ms.
- **Memory:**
  - List page: the heap at start is already 2.41 MB. After 200 create+clear cycles it is 2.96 MB, against 1.59 MB for XON and 2.15 MB for React 18. It does not grow from cycle 2 to 200 (−36 KB).
  - Navigation: the heap grows by about 2.6 KB per navigation over 200 navigations, against 199 bytes for XON. This was not investigated. Next's router cache and history state are likely candidates.

**Next.js caveats.**
- **Hydration, not client rendering:** Next.js is the only row whose pages arrive as server-rendered HTML that React hydrates. Here that HTML was rendered at build time (static export). "Ready" is the layout effect of a component rendered last in the hydrated tree.
- **Static export, not a Node server:** server-side rendering per request (`next start`, server components fetched per request) would add server time, which is not measured here.
- **React versions:** Next uses React 19 (canary, bundled), while the "React 18" row is React 18.3.1 UMD. Differences between the two rows mix the React version with Next's runtime: its router and decoding of the RSC payload.
- **² Script time:** "script" is n/a for Next.js. Its `<script async>` tags stay async, as Next emits them, and run after the harness's s1 mark. "Start" covers everything up to the hydration commit.
- **³ Prefetch at page load:** Next prefetches every `<Link>` in the viewport when the page loads, with 3 requests per link: a HEAD of the page, the route tree and the page segment. So the 400 ms hover adds nothing, and the "warm" click is a click on a link prefetched at load. The "cold" click comes right after "ready", while that prefetch is still in flight.
- **⁴ Router cache:** after the first visit, Next's client router cache serves each page (5 minutes by default for static pages). That is about 2–3 requests in 200 navigations.
- **Attribute writes on update:** "update every 10th" makes 200 attribute writes. A MutationObserver shows that React 19 sets and removes the `name` attribute of the unchanged `<input>` in each re-rendered row. React 18 does not.
- **Listeners:** 162 on document/window. React attaches its delegated listeners to the root, which for Next is the whole document.
- **Insert scenario:** n/a, as for React. React cannot adopt HTML that other code inserted.
- **One machine:** a different machine may give different numbers.

**Caveats.**
- **One machine:** sections 1–7 use one browser, desktop Chrome 143 headless, on Linux x64 with 8 cores. Mobile CPUs are slower: see the 4x columns. Another machine will give other numbers, and may order libraries differently within the tie band. Section 8 adds Firefox 132 and WebKit 18.2 on the same machine.
- **Local server:** there is no network latency. On a real network, the boot build's "engine on use" first click and every navigation also pay a round trip.
- **Different start-up work:** the "server HTML" libraries (XON, Alpine, petite-vue, htmx) attach to HTML that is already on the page; the browser may have laid it out before the timed window. The "client rendering" libraries (React, Preact, Solid, Lit) create it, and Vue compiles and re-renders it. Apart from the Next.js row, neither side gets server-side rendering or hydration here.
- **What is timed:** sections 1–7 time script until the library has updated the DOM. Layout and paint are not included; they are in section 8.
- **"Faster than plain DOM":** XON's create, replace and append beat this page's "no library" page. That page builds rows from an HTML string (`innerHTML`), while XON clones a parsed `<template>`. So the plain-DOM page here is a reference, not a hard floor. js-framework-benchmark's own vanillajs, which clones a template, is faster than XON on every row (section 9).
- **Start-up drift:** single-digit start-up numbers (the empty page, the boot build) changed by up to 3x between browser sessions with the same build and harness, for several libraries. Do not read start-up differences under about 3x as a ranking.
- **Boot timing:** see note ¹. For the idle engine, the harness waits for the engine before it clicks, so that first click is a click with the engine present; the engine wait is reported separately.
- **Versions:** React is 18.3.1 and Solid is 1.9.20, the newest versions that run without a build step. Svelte was not measured because it needs a compiler.
- **Sizes:** shipped sizes are of the files as published. Solid ships its ES modules unminified, so Solid's size is overstated.
- **Lit:** Lit's "clear" (599 ms) and its 30-cycle memory run come from a Chrome 143 + lit-html 3.3.3 behaviour seen here: each clear of a `repeat()` list gets about 130 ms slower for every list rendered before on the page. The time is spent inside the browser's own `Node.remove`, and it reproduces on a bare lit-html page without this harness. Treat Lit's clear and memory numbers as this setup's, not as Lit's in general.
- **Idle timers:** this session's floor of timer callbacks on the plain-DOM page was 18. Every library, XON 2.0.1 included, shows +1 above it. That is harness jitter, not a timer; no library runs an interval.
- **XON's own budget tests:** `tests/browser/budget.test.js` (min build) passes 9/9, and `tests/browser/boot.test.js` (`XON_BUILD=boot`) passes 23/23. These budgets are above target but under their limits:
  - `coreGzipBytes`: 30,692 bytes against a 30,720-byte limit (28 bytes of headroom).
  - `evalEmptyMs`: 3.7 ms against a 4 ms limit.
  - `bootGzipBytes`: 5,753 bytes against 6,144.
  - `engineGzipBytes`: 31,187 bytes against 31,232.
  - `bootEvalEmptyMs`: 1.1 ms against 1.5.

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
| XON 2.1.1 | 2.1.1 | `xon/xon.min.js` |
| XON 2.1.1 boot (engine idle) | 2.1.1 | `xon/xon.boot.min.js`, `xon/parts/xon.engine.min.js` |
| XON 2.1.1 boot (engine on use) | 2.1.1 | `xon/xon.boot.min.js`, `xon/parts/xon.engine.min.js` |
| Alpine.js | 3.17.5 | `alpine.min.js` |
| petite-vue | 0.4.1 (npm) | `petite-vue.iife.js` |
| htmx | 2.0.11 | `htmx.min.js` |
| Vue 3 | 3.5.46 | `vue.global.prod.js` |
| React 18 | 18.3.1 | `react.production.min.js`, `react-dom.production.min.js` |
| Preact 11 + htm | 11.2.0 | `preact/preact.mjs`, `preact/hooks.mjs`, `preact/htm.mjs` |
| Solid 1.9 + solid-js/html | 1.9.20 | `solid/solid.js`, `solid/web.js`, `solid/html.js`, `solid/store.js` |
| Lit 3 | 3.3.3 | `lit/lit/index.js`, `lit/lit/directives/repeat.js`, `lit/reactive-element/reactive-element.js`, `lit/reactive-element/css-tag.js`, `lit/lit-html/lit-html.js`, `lit/lit-element/lit-element.js`, `lit/lit-html/is-server.js`, `lit/lit-html/directives/repeat.js`, `lit/lit-html/directive.js`, `lit/lit-html/directive-helpers.js` |
| XON 2.0.1 (reference) | 2.0.1 | `xon/xon.min.js` |
| Next.js 16.4.6 (static export) | 16.4.6 (React 19.3.0-canary, bundled by Next) | 7 chunks from `_next/static/chunks/` (see `results/bytes.json`) |

XON builds measured: `dist/xon.min.js` of XON 2.1.1, 84047 bytes, SHA-256 `a3b5c7cec8ec58ab4fb001b0bd66df68d74b7fb74e314304a1de6943a3ece751` (unchanged from the start to the end of its run); the boot build `dist/xon.boot.min.js` 13675 bytes, SHA-256 `e1142f773dde2e91dc3a11a2ef84185df2be81defcf45aece51eec6a607f1c26`, with its engine `dist/parts/xon.engine.min.js` SHA-256 `463b4773ae192551d9609aff665c48300372b11f52576565044ee9fc5b206124`; and the reference `dist/xon.min.js` of XON 2.0.1, 78159 bytes, SHA-256 `28e530fb02acc400f544f45689e8e072407c9282a6a9d34d8c3ec506952ea4b2`. Each build was copied aside with its parts folder before the run and measured from the copy (`run.js --xon`), so it could not change during the run. XON 2.0.1 was run as `xon` from its own copy just before the full run and stored as `results/xon-prev.json`; the 2.1.1 builds and every other library, Next.js included, come from one full run on the same machine and Chrome (see "Re-running").

React is 18.3.1 because React 19 ships no file that runs in a browser without a bundler (the last UMD build is 18.3.1). Solid is the 1.9 line (`v1-latest` on npm) because Solid 2.0 no longer ships the `solid-js/html` tagged templates that make it usable without a compiler. **Svelte 5.59.2: needs a build step (a `.svelte` file must be compiled by `svelte/compiler`) — not measured.** "no library" is plain DOM code: the floor of what the browser costs, not a competitor. Version numbers come from the libraries themselves where they report one (`xon.version`, `Vue.version`, ...), otherwise from the npm package.

## 1. Shipped bytes

What the list page downloaded (recorded by the server), in KB (1 KB = 1,024 bytes). "as loaded" is the file the page loads (the minified build where the package has one); gzip at level 9 and brotli at quality 11 of the same bytes; "readable" is the unminified build of the same code where the package ships one.

| Library | Requests | as loaded KB | gzip -9 KB | brotli -11 KB | readable build KB |
|---|---:|---:|---:|---:|---:|
| no library (plain DOM) | 0 | 0.0 | 0.0 | 0.0 | 0.0 |
| XON 2.1.1 | 1 | 82.1 | 30.0 | 26.7 | 272.5 |
| XON 2.1.1 boot (engine idle) | 2 | 96.7 | 36.1 | 32.1 | - |
| XON 2.1.1 boot (engine on use) | 2 | 96.7 | 36.1 | 32.1 | - |
| Alpine.js | 1 | 54.6 | 19.4 | 17.6 | 133.8 |
| petite-vue | 1 | 16.5 | 6.9 | 6.4 | - |
| htmx | 1 | 51.0 | 16.5 | 14.9 | 167.3 |
| Vue 3 | 1 | 170.0 | 62.0 | 55.1 | 598.2 |
| React 18 | 2 | 139.2 | 46.2 | 40.0 | - |
| Preact 11 + htm | 3 | 16.4 | 7.0 | 6.4 | - |
| Solid 1.9 + solid-js/html | 4 | 120.1 | 29.9 | 26.9 | - |
| Lit 3 | 10 | 19.6 | 9.2 | 8.1 | - |
| XON 2.0.1 (reference) | 1 | 76.3 | 27.0 | 24.1 | 242.9 |
| Next.js 16.4.6 (static export) | 7 | 448.6 | 132.8 | 113.8 | - |

The navigation page (after one in-site navigation):

| Library | Files | as loaded KB | gzip -9 KB | brotli -11 KB |
|---|---:|---:|---:|---:|
| XON 2.1.1 | `xon.min.js` + `parts/xon.router.min.js` + `parts/xon.request.min.js` | 100.4 | 37.3 | 33.3 |
| XON 2.1.1 boot (engine idle) | `xon.boot.min.js` + `parts/xon.engine.min.js` + `parts/xon.router.min.js` + `parts/xon.request.min.js` | 115.0 | 43.4 | 38.7 |
| XON 2.1.1 boot (engine on use) | `xon.boot.min.js` + `parts/xon.engine.min.js` + `parts/xon.router.min.js` + `parts/xon.request.min.js` | 115.0 | 43.4 | 38.7 |
| htmx | `htmx.min.js` | 51.0 | 16.5 | 14.9 |
| XON 2.0.1 (reference) | `xon.min.js` + `parts/xon.router.min.js` + `parts/xon.request.min.js` | 94.1 | 34.1 | 30.4 |
| Next.js 16.4.6 (static export) | 8 chunks from `_next/static/chunks/` (the router is in the main bundle; one more chunk for the nav layout) | 456.3 | 136.0 | 116.6 |

## 2. Script evaluation + start on an empty page

"script" = from just before the library's `<script>` tag(s) to just after them (compile + run). "start" = from the same point until the library says it is ready on a page with nothing to do (its DOMContentLoaded work done, its scheduler flushed). Milliseconds, median <sub>min–max</sub>.

| Library | script @1x | start @1x | script @4x | start @4x |
|---|---:|---:|---:|---:|
| no library (plain DOM) | 0.51 <sub>0.43–0.58</sub> | 2.35 <sub>2.27–2.71</sub> | 0.59 <sub>0.24–1.02</sub> | 2.50 <sub>2.04–3.92</sub> |
| XON 2.1.1 | 11.4 <sub>11.1–12.0</sub> | 15.8 <sub>15.4–17.7</sub> | 11.7 <sub>10.6–13.6</sub> | 16.9 <sub>14.9–18.5</sub> |
| XON 2.1.1 boot (engine idle) | 4.38 <sub>4.29–4.66</sub> | 5.81 <sub>5.78–6.14</sub> | 5.25 <sub>4.66–6.06</sub> | 6.92 <sub>5.89–8.02</sub> |
| XON 2.1.1 boot (engine on use) | 4.44 <sub>3.49–4.88</sub> | 5.89 <sub>4.67–6.46</sub> | 5.34 <sub>4.92–6.39</sub> | 6.84 <sub>6.09–8.50</sub> |
| Alpine.js | 16.3 <sub>15.7–16.6</sub> | 17.0 <sub>16.4–17.4</sub> | 18.2 <sub>16.0–20.0</sub> | 18.4 <sub>16.9–21.2</sub> |
| petite-vue | 5.21 <sub>4.39–5.44</sub> | 10.0 <sub>9.20–10.3</sub> | 5.64 <sub>5.25–7.20</sub> | 11.1 <sub>10.3–12.4</sub> |
| htmx | 5.38 <sub>3.33–5.72</sub> | 11.0 <sub>7.12–11.3</sub> | 6.11 <sub>5.90–7.25</sub> | 12.7 <sub>11.7–13.7</sub> |
| Vue 3 | 18.1 <sub>17.8–18.3</sub> | 30.5 <sub>30.0–31.8</sub> | 19.1 <sub>18.2–24.6</sub> | 32.4 <sub>30.7–39.2</sub> |
| React 18 | 14.6 <sub>9.14–18.6</sub> | 29.4 <sub>20.2–34.3</sub> | 15.6 <sub>14.8–19.0</sub> | 31.4 <sub>29.8–38.0</sub> |
| Preact 11 + htm | 1.64 <sub>1.07–1.77</sub> | 5.15 <sub>2.86–5.45</sub> | 1.74 <sub>1.38–2.00</sub> | 6.00 <sub>4.95–7.00</sub> |
| Solid 1.9 + solid-js/html | 3.02 <sub>2.60–3.28</sub> | 6.46 <sub>5.08–7.59</sub> | 3.39 <sub>2.88–3.88</sub> | 6.98 <sub>6.15–7.29</sub> |
| Lit 3 | 9.38 <sub>9.28–9.59</sub> | 13.0 <sub>12.7–13.2</sub> | 10.5 <sub>9.49–13.2</sub> | 14.1 <sub>12.8–16.8</sub> |
| XON 2.0.1 (reference) | 10.7 <sub>5.98–11.9</sub> | 14.1 <sub>8.63–15.6</sub> | 11.1 <sub>10.7–11.8</sub> | 15.2 <sub>14.0–15.6</sub> |
| Next.js 16.4.6 (static export) | n/a ² | 85.7 <sub>84.2–87.0</sub> | n/a ² | 269 <sub>261–304</sub> |

## 3. Start-up with 1,000 and 10,000 interactive elements

The page has N buttons with a click handler (in the server HTML, or rendered by the library). "ready" = from before the script tags until the library says it is ready. "1st click" = a `click()` on the LAST button until the handler has run. "all work" = ready + first click + whatever the library had put off for later (XON wires elements in small time slices after it is ready; the harness forces the rest with `xon.flush()` and counts it). Milliseconds.

**N = 1,000**

| Library | ready @1x | 1st click @1x | all work @1x | ready @4x | 1st click @4x | all work @4x |
|---|---:|---:|---:|---:|---:|---:|
| no library (plain DOM) | 2.38 <sub>2.25–2.58</sub> | 0.44 | 2.79 <sub>2.67–3.02</sub> | 2.92 <sub>2.34–6.60</sub> | 0.48 | 3.50 <sub>2.74–7.05</sub> |
| XON 2.1.1 | 15.5 <sub>8.89–16.5</sub> | 0.28 | 19.4 <sub>11.4–20.2</sub> | 16.7 <sub>16.4–20.0</sub> | 0.10 | 20.6 <sub>20.3–24.9</sub> |
| XON 2.1.1 boot (engine idle) | 6.06 <sub>5.97–6.13</sub> | 0.19 | 8.20 <sub>7.72–9.20</sub> | 7.04 <sub>5.99–7.59</sub> | 0.09 | 11.0 <sub>9.35–13.1</sub> |
| XON 2.1.1 boot (engine on use) | 5.97 <sub>5.89–6.27</sub> | 28.9 | 37.0 <sub>33.7–43.7</sub> | 7.25 <sub>6.71–9.46</sub> | 31.3 | 42.5 <sub>39.7–49.1</sub> |
| Alpine.js | 62.7 <sub>58.5–65.2</sub> | 0.27 | 62.9 <sub>58.8–65.5</sub> | 102 <sub>98.9–121</sub> | 1.17 | 103 <sub>100.0–121</sub> |
| petite-vue | 35.4 <sub>33.3–38.2</sub> | 0.28 | 35.7 <sub>33.5–38.5</sub> | 39.2 <sub>36.9–43.3</sub> | 0.69 | 40.2 <sub>37.8–43.4</sub> |
| htmx | 56.0 <sub>51.5–68.6</sub> | 1.71 | 57.7 <sub>53.2–70.6</sub> | 97.4 <sub>94.0–98.4</sub> | 6.68 | 104 <sub>100.0–106</sub> |
| Vue 3 | 84.1 <sub>83.5–89.6</sub> | 0.28 | 84.4 <sub>83.8–90.0</sub> | 188 <sub>182–232</sub> | 1.24 | 190 <sub>184–233</sub> |
| React 18 | 44.1 <sub>43.4–52.9</sub> | 1.22 | 45.2 <sub>44.6–54.0</sub> | 59.8 <sub>58.2–75.4</sub> | 5.60 | 65.1 <sub>63.4–80.6</sub> |
| Preact 11 + htm | 35.3 <sub>15.4–39.7</sub> | 0.20 | 35.5 <sub>15.7–39.9</sub> | 38.2 <sub>36.6–45.4</sub> | 0.76 | 38.8 <sub>37.3–46.2</sub> |
| Solid 1.9 + solid-js/html | 30.7 <sub>30.4–34.3</sub> | 0.43 | 31.1 <sub>30.8–34.7</sub> | 32.4 <sub>30.9–35.5</sub> | 1.17 | 33.5 <sub>32.1–37.4</sub> |
| Lit 3 | 37.3 <sub>28.2–61.0</sub> | 0.17 | 37.5 <sub>28.3–61.4</sub> | 40.8 <sub>38.5–48.1</sub> | 0.47 | 41.1 <sub>38.6–48.5</sub> |
| XON 2.0.1 (reference) | 29.9 <sub>28.0–32.9</sub> | 5.96 | 46.9 <sub>42.8–48.8</sub> | 34.2 <sub>30.5–44.9</sub> | 10.4 | 74.5 <sub>59.5–86.7</sub> |
| Next.js 16.4.6 (static export) | 107 <sub>97.2–109</sub> | 0.63 | 108 <sub>97.8–110</sub> | 310 <sub>305–346</sub> | 2.44 | 313 <sub>307–349</sub> |

**N = 10,000**

| Library | ready @1x | 1st click @1x | all work @1x | ready @4x | 1st click @4x | all work @4x |
|---|---:|---:|---:|---:|---:|---:|
| no library (plain DOM) | 2.44 <sub>2.27–2.79</sub> | 0.46 | 2.91 <sub>2.77–3.22</sub> | 2.80 <sub>2.39–3.21</sub> | 0.76 | 3.54 <sub>3.08–3.62</sub> |
| XON 2.1.1 | 18.6 <sub>17.8–21.2</sub> | 0.20 | 28.3 <sub>26.8–32.0</sub> | 19.3 <sub>18.2–21.2</sub> | 0.43 | 39.8 <sub>38.5–57.5</sub> |
| XON 2.1.1 boot (engine idle) | 7.50 <sub>7.29–7.57</sub> | 0.07 | 12.4 <sub>12.0–12.8</sub> | 8.27 <sub>7.95–9.18</sub> | 0.18 | 28.2 <sub>27.3–45.4</sub> |
| XON 2.1.1 boot (engine on use) | 7.54 <sub>7.39–7.88</sub> | 23.1 | 36.0 <sub>27.8–37.7</sub> | 9.20 <sub>7.69–11.9</sub> | 65.4 | 95.9 <sub>86.0–115</sub> |
| Alpine.js | 188 <sub>181–193</sub> | 0.25 | 189 <sub>181–193</sub> | 618 <sub>569–701</sub> | 1.09 | 619 <sub>570–703</sub> |
| petite-vue | 79.1 <sub>74.9–84.8</sub> | 0.14 | 79.3 <sub>75.0–84.9</sub> | 189 <sub>175–229</sub> | 0.15 | 190 <sub>175–229</sub> |
| htmx | 193 <sub>167–198</sub> | 1.67 | 195 <sub>169–199</sub> | 679 <sub>648–831</sub> | 7.02 | 687 <sub>655–838</sub> |
| Vue 3 | 275 <sub>269–282</sub> | 0.34 | 275 <sub>269–282</sub> | 944 <sub>909–1037</sub> | 0.99 | 944 <sub>911–1038</sub> |
| React 18 | 73.1 <sub>69.4–76.2</sub> | 1.57 | 74.6 <sub>70.3–77.8</sub> | 143 <sub>142–204</sub> | 5.36 | 148 <sub>147–210</sub> |
| Preact 11 + htm | 84.9 <sub>55.6–97.0</sub> | 0.17 | 85.1 <sub>55.8–97.1</sub> | 202 <sub>180–246</sub> | 0.50 | 203 <sub>180–246</sub> |
| Solid 1.9 + solid-js/html | 56.9 <sub>56.0–58.7</sub> | 0.31 | 57.2 <sub>56.3–59.0</sub> | 96.2 <sub>89.7–124</sub> | 1.40 | 97.6 <sub>94.8–126</sub> |
| Lit 3 | 80.7 <sub>64.3–85.5</sub> | 0.14 | 80.8 <sub>64.5–85.6</sub> | 185 <sub>178–265</sub> | 0.60 | 185 <sub>179–266</sub> |
| XON 2.0.1 (reference) | 68.3 <sub>41.1–71.7</sub> | 2.39 | 108 <sub>83.3–110</sub> | 162 <sub>149–215</sub> | 10.3 | 318 <sub>301–383</sub> |
| Next.js 16.4.6 (static export) | 152 <sub>138–157</sub> | 0.52 | 152 <sub>139–157</sub> | 562 <sub>483–567</sub> | 2.12 | 565 <sub>485–569</sub> |

**XON 2.1.1 boot build: when the engine arrives.** "ready" above is the boot file running with the page's calls queued. For the idle engine, the harness waits for the engine before the first click ("engine wait", wall-clock from ready until the engine ran and started); for the engine on use, nothing loads until the click, so "1st click" includes fetching, running and starting the engine and the queued click. Milliseconds, median <sub>min–max</sub>.

| Page | engine wait, idle @1x | 1st click, on use @1x | engine wait, idle @4x | 1st click, on use @4x |
|---|---:|---:|---:|---:|
| 1,000 buttons | 32.7 <sub>25.7–35.0</sub> | 28.9 <sub>26.3–35.5</sub> | 27.9 <sub>27.3–30.8</sub> | 31.3 <sub>29.1–36.5</sub> |
| 10,000 buttons | 22.5 <sub>15.4–24.4</sub> | 23.1 <sub>15.8–25.4</sub> | 59.1 <sub>54.1–66.8</sub> | 65.4 <sub>58.9–77.4</sub> |

On the start-up pages the boot build with the engine on use downloads only the boot file until the first click; the list, writes and navigation pages need the engine at once, so section 1 counts boot + engine for both boot rows.

## 4. List operations on 1,000 rows

js-framework-benchmark style operations on a keyed list. Time = script time from the call until the library has updated the DOM (its promise / flush resolved), without layout or paint. Milliseconds.

**CPU 1x**

| Library | create 1,000 | replace all | update every 10th | swap 2 rows | remove 1 | append 1,000 | clear |
|---|---:|---:|---:|---:|---:|---:|---:|
| no library (plain DOM) | 30.8 | 19.7 | 0.61 | 0.34 | 0.12 | 10.9 | 14.8 |
| XON 2.1.1 | 18.5 | 17.9 | 1.28 | 1.03 | 0.64 | 9.66 | 14.5 |
| XON 2.1.1 boot (engine idle) | 18.2 | 17.1 | 1.19 | 1.21 | 0.56 | 9.55 | 14.4 |
| XON 2.1.1 boot (engine on use) | 16.8 | 17.5 | 1.27 | 1.03 | 0.54 | 10.1 | 14.6 |
| Alpine.js | 262 | 224 | 1.99 | 17.0 | 28.5 | 255 | 46.4 |
| petite-vue | 103 | 97.1 | 1.25 | 25.8 | 38.1 | 96.3 | 28.8 |
| htmx | 158 | 185 | 35.1 | 1.36 | 0.68 | 103 | 138 |
| Vue 3 | 30.1 | 34.4 | 9.95 | 9.11 | 8.15 | 26.2 | 21.6 |
| React 18 | 45.1 | 46.3 | 6.99 | 78.5 | 1.26 | 24.5 | 29.2 |
| Preact 11 + htm | 54.2 | 44.4 | 12.6 | 12.6 | 7.84 | 22.7 | 20.0 |
| Solid 1.9 + solid-js/html | 38.8 | 30.3 | 1.70 | 4.54 | 6.70 | 14.8 | 14.8 |
| Lit 3 | 42.6 | 65.4 | 3.41 | 2.40 | 1.11 | 20.7 | 599 |
| XON 2.0.1 (reference) | 27.9 | 24.8 | 8.11 | 5.22 | 3.42 | 18.0 | 16.1 |
| Next.js 16.4.6 (static export) | 40.5 | 47.0 | 8.03 | 80.0 | 1.62 | 27.3 | 29.8 |

**CPU 4x**

| Library | create 1,000 | replace all | update every 10th | swap 2 rows | remove 1 | append 1,000 | clear |
|---|---:|---:|---:|---:|---:|---:|---:|
| no library (plain DOM) | 41.5 | 71.8 | 1.77 | 0.98 | 0.72 | 42.4 | 59.5 |
| XON 2.1.1 | 48.8 | 68.1 | 3.47 | 3.17 | 2.12 | 38.9 | 58.0 |
| XON 2.1.1 boot (engine idle) | 52.6 | 67.0 | 3.27 | 2.90 | 2.09 | 37.9 | 56.3 |
| XON 2.1.1 boot (engine on use) | 50.7 | 69.0 | 3.10 | 2.80 | 2.20 | 38.2 | 58.3 |
| Alpine.js | 1062 | 950 | 158 | 65.5 | 111 | 983 | 181 |
| petite-vue | 349 | 390 | 5.14 | 108 | 157 | 429 | 111 |
| htmx | 632 | 790 | 160 | 5.32 | 2.37 | 463 | 597 |
| Vue 3 | 131 | 139 | 38.7 | 30.4 | 27.1 | 109 | 84.3 |
| React 18 | 156 | 188 | 24.3 | 329 | 4.40 | 106 | 115 |
| Preact 11 + htm | 148 | 169 | 38.5 | 42.6 | 30.2 | 98.6 | 78.3 |
| Solid 1.9 + solid-js/html | 89.8 | 112 | 4.51 | 11.1 | 22.2 | 62.9 | 59.8 |
| Lit 3 | 101 | 276 | 10.6 | 7.76 | 3.92 | 84.6 | 2776 |
| XON 2.0.1 (reference) | 77.4 | 99.0 | 27.7 | 13.6 | 14.3 | 74.1 | 62.6 |
| Next.js 16.4.6 (static export) | 170 | 193 | 24.4 | 331 | 6.30 | 108 | 112 |

DOM mutations per operation (MutationObserver on the `<tbody>`, CPU 1x, median). rows c/m/r = rows created / moved / removed; text = text writes; attr = attribute writes; other = other node inserts/removals inside rows. An update of every 10th row needs 100 text writes; a swap needs 2 moves.

| Library (rows c/m/r · text · attr · other) | create 1,000 | replace all | update every 10th | swap 2 rows | remove 1 | append 1,000 | clear |
|---|---:|---:|---:|---:|---:|---:|---:|
| no library (plain DOM) | 1000/0/0 · 0 · 0 · 0 | 1000/0/1000 · 0 · 0 · 0 | 0/0/0 · 100 · 0 · 0 | 0/2/0 · 0 · 0 · 0 | 0/0/1 · 0 · 0 · 0 | 1000/0/0 · 0 · 0 · 0 | 0/0/1999 · 0 · 0 · 0 |
| XON 2.1.1 | 1000/0/0 · 0 · 0 · 0 | 1000/0/1000 · 0 · 0 · 0 | 0/0/0 · 100 · 0 · 0 | 0/2/0 · 0 · 0 · 0 | 0/0/1 · 0 · 0 · 0 | 1000/0/0 · 0 · 0 · 0 | 0/0/1999 · 0 · 0 · 0 |
| XON 2.1.1 boot (engine idle) | 1000/0/0 · 0 · 0 · 0 | 1000/0/1000 · 0 · 0 · 0 | 0/0/0 · 100 · 0 · 0 | 0/2/0 · 0 · 0 · 0 | 0/0/1 · 0 · 0 · 0 | 1000/0/0 · 0 · 0 · 0 | 0/0/1999 · 0 · 0 · 0 |
| XON 2.1.1 boot (engine on use) | 1000/0/0 · 0 · 0 · 0 | 1000/0/1000 · 0 · 0 · 0 | 0/0/0 · 100 · 0 · 0 | 0/2/0 · 0 · 0 · 0 | 0/0/1 · 0 · 0 · 0 | 1000/0/0 · 0 · 0 · 0 | 0/0/1999 · 0 · 0 · 0 |
| Alpine.js | 1000/0/0 · 2000 · 1000 · 0 | 1000/0/1000 · 2000 · 1000 · 0 | 0/0/0 · 100 · 0 · 0 | 0/2/0 · 0 · 0 · 0 | 0/0/1 · 0 · 0 · 0 | 1000/0/0 · 2000 · 1000 · 0 | 0/0/1999 · 0 · 0 · 0 |
| petite-vue | 1000/0/0 · 0 · 0 · 0 | 1000/0/1000 · 0 · 0 · 0 | 0/0/0 · 100 · 0 · 0 | 0/2/0 · 0 · 0 · 0 | 0/499/1 · 0 · 0 · 0 | 1000/0/0 · 0 · 0 · 0 | 0/0/1999 · 0 · 0 · 0 |
| htmx | 1000/0/0 · 0 · 2003 · 0 | 1000/0/1000 · 0 · 2003 · 0 | 100/0/100 · 0 · 200 · 0 | 2/0/2 · 0 · 9 · 0 | 0/0/1 · 0 · 3 · 0 | 1000/0/0 · 0 · 2003 · 0 | 0/0/1999 · 0 · 3 · 0 |
| Vue 3 | 1000/0/0 · 0 · 0 · 0 | 1000/0/1000 · 0 · 0 · 0 | 0/0/0 · 100 · 0 · 0 | 0/2/0 · 0 · 0 · 0 | 0/0/1 · 0 · 0 · 0 | 1000/0/0 · 0 · 0 · 0 | 0/0/1999 · 0 · 0 · 0 |
| React 18 | 1000/0/0 · 0 · 0 · 0 | 1000/0/1000 · 0 · 0 · 0 | 0/0/0 · 100 · 0 · 0 | 0/997/0 · 0 · 0 · 0 | 0/0/1 · 0 · 0 · 0 | 1000/0/0 · 0 · 0 · 0 | 0/0/1999 · 0 · 0 · 0 |
| Preact 11 + htm | 1000/0/0 · 0 · 0 · 0 | 1000/0/1000 · 0 · 0 · 0 | 0/0/0 · 100 · 0 · 0 | 0/2/0 · 0 · 0 · 0 | 0/0/1 · 0 · 0 · 0 | 1000/0/0 · 0 · 0 · 0 | 0/0/1999 · 0 · 0 · 0 |
| Solid 1.9 + solid-js/html | 1000/0/0 · 0 · 0 · 0 | 1000/0/1000 · 0 · 0 · 0 | 0/0/0 · 100 · 0 · 0 | 0/2/0 · 0 · 0 · 0 | 0/0/1 · 0 · 0 · 0 | 1000/0/0 · 0 · 0 · 0 | 0/0/1999 · 0 · 0 · 0 |
| Lit 3 | 1000/0/0 · 0 · 0 · 0 | 1000/0/1000 · 0 · 0 · 0 | 0/0/0 · 100 · 0 · 0 | 0/2/0 · 0 · 0 · 0 | 0/0/1 · 0 · 0 · 0 | 1000/0/0 · 0 · 0 · 0 | 0/0/1999 · 0 · 0 · 0 |
| XON 2.0.1 (reference) | 1000/0/0 · 0 · 0 · 0 | 1000/0/1000 · 0 · 0 · 0 | 0/0/0 · 100 · 0 · 0 | 0/2/0 · 0 · 0 · 0 | 0/0/1 · 0 · 0 · 0 | 1000/0/0 · 0 · 0 · 0 | 0/0/1999 · 0 · 0 · 0 |
| Next.js 16.4.6 (static export) | 1000/0/0 · 0 · 0 · 0 | 1000/0/1000 · 0 · 0 · 0 | 0/0/0 · 100 · 200 · 0 | 0/997/0 · 0 · 0 · 0 | 0/0/1 · 0 · 0 · 0 | 1000/0/0 · 0 · 0 · 0 | 0/0/1999 · 0 · 0 · 0 |

Kept the row the user was typing in (focus, typed value and the same `<tr>` node) through update / swap / remove / append. Moving the focused row itself makes the browser drop focus; React and Preact keep it on swap because they move the other rows instead (React: 997 moves):

| Library | update every 10th | swap | remove | append |
|---|---:|---:|---:|---:|
| no library (plain DOM) | yes | row + value kept, focus lost | yes | yes |
| XON 2.1.1 | yes | row + value kept, focus lost | yes | yes |
| XON 2.1.1 boot (engine idle) | yes | row + value kept, focus lost | yes | yes |
| XON 2.1.1 boot (engine on use) | yes | row + value kept, focus lost | yes | yes |
| Alpine.js | yes | row + value kept, focus lost | yes | yes |
| petite-vue | yes | row + value kept, focus lost | yes | yes |
| htmx | no (focus 0, value 0, same node 0) | no (focus 0, value 0, same node 0) | yes | yes |
| Vue 3 | yes | row + value kept, focus lost | yes | yes |
| React 18 | yes | yes | yes | yes |
| Preact 11 + htm | yes | yes | yes | yes |
| Solid 1.9 + solid-js/html | yes | row + value kept, focus lost | yes | yes |
| Lit 3 | yes | row + value kept, focus lost | yes | yes |
| XON 2.0.1 (reference) | yes | row + value kept, focus lost | yes | yes |
| Next.js 16.4.6 (static export) | yes | yes | yes | yes |

## 5. 10,000 state writes shown by 100 bound elements

One value is shown by 100 elements; the scenario writes it 10,000 times in a loop and waits for the library to update the DOM. Each library uses its normal way of grouping many writes (its scheduler; React: one `flushSync`; Solid: `batch()`), so every library ends with one DOM update per element. htmx has no client-side state (n/a). Milliseconds.

| Library | writes @1x | writes @4x |
|---|---:|---:|
| no library (plain DOM) | 1.99 <sub>1.94–3.11</sub> | 2.50 <sub>1.78–4.18</sub> |
| XON 2.1.1 | 3.79 <sub>3.30–4.13</sub> | 6.07 <sub>5.42–8.88</sub> |
| XON 2.1.1 boot (engine idle) | 6.33 <sub>4.88–6.96</sub> | 11.9 <sub>11.3–12.5</sub> |
| XON 2.1.1 boot (engine on use) | 5.96 <sub>4.42–7.44</sub> | 12.7 <sub>11.7–16.6</sub> |
| Alpine.js | 72.3 <sub>69.3–74.9</sub> | 288 <sub>276–354</sub> |
| petite-vue | 47.8 <sub>47.1–61.4</sub> | 141 <sub>132–167</sub> |
| htmx | n/a | n/a |
| Vue 3 | 10.6 <sub>10.1–12.4</sub> | 37.9 <sub>35.4–42.3</sub> |
| React 18 | 7.96 <sub>7.55–9.72</sub> | 16.6 <sub>15.6–20.3</sub> |
| Preact 11 + htm | 8.42 <sub>8.13–12.2</sub> | 9.35 <sub>8.83–10.9</sub> |
| Solid 1.9 + solid-js/html | 17.5 <sub>13.4–19.7</sub> | 19.4 <sub>17.9–21.1</sub> |
| Lit 3 | 7.19 <sub>3.28–11.8</sub> | 6.76 <sub>5.50–8.66</sub> |
| XON 2.0.1 (reference) | 14.1 <sub>12.7–15.1</sub> | 23.4 <sub>22.3–37.1</sub> |
| Next.js 16.4.6 (static export) | 12.5 <sub>11.5–15.7</sub> | 45.1 <sub>43.6–48.9</sub> |

## 6. In-site navigation

Only XON (`data-instant` / router part) and htmx (`hx-boost`) have this built in; for the others it is n/a (a router would be another package). Next.js has it through `next/link` (client-side navigation between two exported pages; the layout with `<nav>` and `<main>` stays); see notes ³ ⁴ in the summary. The fragment is a section with 20 buttons in the library's idiom; the scenario checks that a button in the new content works. "repeated" = median / p95 of 200 clicks alternating between two links (fragments not cacheable), per page. "cold" = first click on an un-visited link (cacheable answer). "warm" = click after the pointer rested on the link for 400 ms × throttle (XON asks for the page while the pointer rests; plain htmx does not, the htmx `preload` extension does). Milliseconds, local server (no network latency).

| Library | repeated median | repeated p95 | requests / nav | cold click | warm click | prefetch requests on hover |
|---|---:|---:|---:|---:|---:|---:|
| XON 2.1.1 @1x | 5.00 | 6.35 | 1.00 | 10.7 | 4.68 | 1 |
| XON 2.1.1 @4x | 13.2 | 15.2 | 1.00 | 34.9 | 8.59 | 1 |
| XON 2.1.1 boot (engine idle) @1x | 4.88 | 6.17 | 1.00 | 10.4 | 4.75 | 1 |
| XON 2.1.1 boot (engine idle) @4x | 13.2 | 15.4 | 1.00 | 34.1 | 9.02 | 1 |
| XON 2.1.1 boot (engine on use) @1x | 4.92 | 6.16 | 1.00 | 9.65 | 4.67 | 1 |
| XON 2.1.1 boot (engine on use) @4x | 13.2 | 15.2 | 1.00 | 33.5 | 7.85 | 1 |
| htmx @1x | 5.28 | 6.63 | 1.00 | 9.88 | not prefetched: 12.7 | 0 |
| htmx + preload ext @1x |  |  |  | 9.86 | 11.6 | 1 |
| htmx @4x | 18.2 | 23.4 | 1.00 | 32.1 | not prefetched: 15.9 | 0 |
| htmx + preload ext @4x |  |  |  | 32.1 | 15.2 | 1 |
| XON 2.0.1 (reference) @1x | 5.13 | 6.78 | 1.00 | 12.1 | 5.58 | 1 |
| XON 2.0.1 (reference) @4x | 14.4 | 18.2 | 1.00 | 43.4 | 10.0 | 1 |
| Next.js 16.4.6 (static export) @1x | 1.81 | 3.06 | 0.01 ⁴ | 16.6 | 6.64 (prefetched at page load) ³ | 0 |
| Next.js 16.4.6 (static export) @4x | 12.6 | 16.4 | 0.01 ⁴ | 66.0 | 13.2 (prefetched at page load) ³ | 0 |
| Next.js 16.4.6, `prefetch={false}` @1x | 4.76 | 6.35 | 0.01 ⁴ | 13.8 | not prefetched: 14.3 | 0 |
| Next.js 16.4.6, `prefetch={false}` @4x | 19.3 | 24.0 | 0.01 ⁴ | 53.4 | not prefetched: 21.8 | 0 |

Leak check over 200 navigations (1x): XON 2.1.1: heap slope 199 bytes per navigation, DOM node growth 0.00 over 180 navigations; XON 2.1.1 boot (engine idle): heap slope 203 bytes per navigation, DOM node growth 0.00 over 180 navigations; XON 2.1.1 boot (engine on use): heap slope 201 bytes per navigation, DOM node growth 0.00 over 180 navigations; htmx: heap slope 233 bytes per navigation, DOM node growth 0.00 over 180 navigations; XON 2.0.1 (reference): heap slope 394 bytes per navigation, DOM node growth 0.00 over 180 navigations; Next.js 16.4.6 (static export): heap slope 2572 bytes per navigation, DOM node growth 0.00 over 180 navigations.

## 7. Memory

JS heap (`Runtime.getHeapUsage` after two forced garbage collections) on the list page: at start, after 2 create(1,000 rows) + clear cycles, and after 200 cycles (Lit: 30, see below). CPU 1x, median of 5 pages (Lit: 3). MB = 1,048,576 bytes.

| Library | cycles | heap at start MB | after 2 cycles MB | after all cycles MB | growth 2→all KB | bytes / cycle (2nd half) |
|---|---:|---:|---:|---:|---:|---:|
| no library (plain DOM) | 200 | 1.09 | 1.16 | 1.16 | -2.6 | 21.0 |
| XON 2.1.1 | 200 | 1.41 | 1.54 | 1.59 | 42.6 | -209 |
| XON 2.1.1 boot (engine idle) | 200 | 1.45 | 1.59 | 1.63 | 37.8 | -257 |
| XON 2.1.1 boot (engine on use) | 200 | 1.45 | 1.59 | 1.63 | 37.4 | -261 |
| Alpine.js | 200 | 1.27 | 1.82 | 2.20 | 386.5 | 245 |
| petite-vue | 200 | 1.17 | 1.63 | 2.47 | 863.0 | 116 |
| htmx | 200 | 1.18 | 1.42 | 1.46 | 44.7 | 119 |
| Vue 3 | 200 | 1.63 | 2.00 | 4.03 | 2083.1 | -499 |
| React 18 | 200 | 1.37 | 1.99 | 2.15 | 161.2 | 145 |
| Preact 11 + htm | 200 | 1.18 | 1.31 | 1.35 | 43.4 | 59.0 |
| Solid 1.9 + solid-js/html | 200 | 1.27 | 1.53 | 1.59 | 57.0 | 158 |
| Lit 3 | **30** | 1.22 | 1.37 | 1.84 | 485.4 | 16686 |
| XON 2.0.1 (reference) | 200 | 1.34 | 1.51 | 2.05 | 549.1 | -237 |
| Next.js 16.4.6 (static export) | 200 | 2.41 | 2.99 | 2.96 | -36.2 | 233 |

Idle cost on the 1,000-button page (listeners counted by wrapping `addEventListener`, timers by wrapping `setInterval` / `setTimeout` / `requestAnimationFrame`; the wrappers cost time, so these pages are not timed):

| Library | listeners on elements | listeners on document/window | intervals running | timer callbacks during 1 s idle, above the no-library page (18, the harness itself) |
|---|---:|---:|---:|---:|
| no library (plain DOM) | 1 | 1 | 0 | 0 |
| XON 2.1.1 | 1 | 14 | 0 | 1 |
| XON 2.1.1 boot (engine idle) | 2 | 21 | 0 | 1 |
| XON 2.1.1 boot (engine on use) | 2 | 21 | 0 | 1 |
| Alpine.js | 1000 | 2 | 0 | 1 |
| petite-vue | 1000 | 1 | 0 | 1 |
| htmx | 1001 | 4 | 0 | 2 |
| Vue 3 | 1000 | 1 | 0 | 1 |
| React 18 | 130 | 3 | 0 | 1 |
| Preact 11 + htm | 1000 | 1 | 0 | 1 |
| Solid 1.9 + solid-js/html | 0 | 2 | 0 | 1 |
| Lit 3 | 1000 | 1 | 0 | 1 |
| XON 2.0.1 (reference) | 0 | 14 | 0 | 1 |
| Next.js 16.4.6 (static export) | 2 | 162 | 0 | 1 |

## 8. Total time (including paint): Chrome, Firefox and WebKit

Every other section of this page times **script only**: from the action until the library has changed the DOM. This section adds what a person waits for: until the browser has **drawn the next frame**. It was measured on 2026-12-01 with a copy of this harness extended for total time (`fullbench/bench`, not shipped with XON). The work folder of this measurement is `perf211/`, made with `harness-run.sh` and `tools/table.js`.
- **Machine:** the same machine as above. CPU 1x, median of 7 fresh pages.
- **Browsers:** Playwright 1.49.1. **Chrome 143** is the system Chrome, headless. **Firefox 132** and **WebKit 18.2** (the engine of Safari) are Playwright's builds, headless. All three draw in software (no GPU).
- **How "total" is timed:** a list action and a write start inside a `requestAnimationFrame` callback, and total ends at a `MessageChannel` message posted at the same moment, which runs after that frame's style, layout and paint. Start-up totals ("→ painted") end at the first frame drawn after "ready". They can not be lined up with a frame, so they include up to one frame of waiting (16.7 ms).
- **Libraries:** XON 2.1.1, XON 2.1.0 in the same session (both default and boot builds), plain DOM, petite-vue, Solid, Lit and Preact. Other libraries were not part of this run; their 2.1.0-era total-time numbers are not repeated here.
- **Cells:** "script / **total**" in ms. The last column compares XON 2.1.1 (default core) with the fastest of petite-vue, Solid, Lit and Preact by **total**. That column calls under 1.1x a tie, which is stricter than the 1.5x tie rule of sections 1–7.
- **Not the same work at start-up:** XON and petite-vue attach to HTML that the server sent, and the browser may lay it out before the timed window starts. Solid, Lit and Preact create their elements inside the window and pay for laying them out. So "ready → painted" favours the server-HTML libraries.
- **Boot-build fix in 2.1.1:** in WebKit and Firefox, the first click after the idle engine arrived paid for a restyle and repaint of the whole page. The boot file now turns its veil off with a class instead of removing its style sheet. In WebKit the engine's search of the page now runs in slices. At 10,000 elements, the boot build's click → painted was 28.4 ms in WebKit and 47.9 ms in Firefox. It is now 11.2 ms and 0.26 ms. The boot (idle) columns below already include this fix.

**Total time, Chrome 143.0.7499.169 (CPU 1x)**

| Scenario (ms, median of 7; script / **total**) | plain DOM | XON 2.1.1 | XON 2.1.1 boot (idle) | XON 2.1.0 | XON 2.1.0 boot (idle) | petite-vue | Solid | Lit | Preact | XON 2.1.1 total vs fastest other |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| List: create 1,000 | 32.8 / **119** | 18.4 / **97.8** | 17.1 / **95.8** | 16.5 / **95.5** | 15.5 / **94.1** | 99.2 / **180** | 33.9 / **116** | 44.3 / **122** | 53.7 / **137** | fastest (Solid 116, 1.19x) |
| List: replace 1,000 | 17.4 / **95.2** | 15.7 / **90.2** | 15.9 / **92.9** | 15.5 / **89.1** | 15.8 / **91.6** | 96.1 / **167** | 27.0 / **101** | 63.9 / **142** | 42.1 / **119** | fastest (Solid 101, 1.12x) |
| List: update every 10th | 0.46 / **35.9** | 0.79 / **35.8** | 0.78 / **36.0** | 0.86 / **35.8** | 0.91 / **35.9** | 1.33 / **41.0** | 1.02 / **37.2** | 1.60 / **37.7** | 11.3 / **45.8** | tied fastest (Solid 37.2, 1.04x) |
| List: swap 2 rows | 0.30 / **8.77** | 0.76 / **9.81** | 0.73 / **9.88** | 0.75 / **9.26** | 0.74 / **9.20** | 25.6 / **34.5** | 10.0 / **19.0** | 2.06 / **11.2** | 16.9 / **28.0** | fastest (Lit 11.2, 1.14x) |
| List: remove 1 | 0.15 / **20.4** | 0.57 / **20.5** | 0.59 / **21.1** | 0.57 / **20.5** | 0.57 / **20.5** | 38.0 / **86.4** | 2.17 / **22.0** | 1.25 / **21.8** | 5.59 / **25.1** | tied fastest (Lit 21.8, 1.06x) |
| List: append 1,000 | 8.99 / **96.6** | 9.30 / **95.0** | 9.34 / **98.5** | 9.02 / **94.2** | 9.07 / **95.3** | 93.8 / **205** | 14.5 / **86.6** | 18.5 / **107** | 31.2 / **105** | tied (Solid 86.6, 1.10x) |
| List: clear 1,000 | 13.3 / **14.9** | 13.2 / **13.6** | 13.2 / **15.8** | 12.5 / **16.7** | 12.6 / **13.9** | 29.4 / **29.8** | 13.6 / **13.9** | 599 / **600** | 19.5 / **20.3** | tied fastest (Solid 13.9, 1.02x) |
| 10,000 writes → 100 bindings | 2.88 / **7.16** | 4.28 / **7.38** | 5.94 / **8.27** | 4.61 / **7.25** | 9.63 / **12.2** | 45.9 / **47.5** | 16.4 / **18.2** | 8.18 / **11.9** | 10.4 / **13.9** | fastest (Lit 11.9, 1.61x) |
| Empty page: start / start → painted | 2.18 / **9.99** | 7.75 / **11.9** | 4.93 / **12.1** | 13.6 / **22.5** | 5.44 / **10.4** | 10.3 / **13.3** | 6.54 / **12.6** | 12.9 / **16.1** | 5.38 / **15.1** | tied fastest (Solid 12.6, 1.06x) |
| 1,000 elements: ready / ready → painted | 2.38 / **9.11** | 16.5 / **26.5** | 6.13 / **17.8** | 16.4 / **28.0** | 5.49 / **14.5** | 35.0 / **38.5** | 30.8 / **58.4** | 35.7 / **59.8** | 36.0 / **63.0** | fastest (petite-vue 38.5, 1.45x) |
| 1,000 elements: 1st click / click → painted | 0.68 / **0.96** | 0.41 / **0.82** | 0.23 / **0.36** | 0.38 / **0.57** | 0.23 / **1.80** | 0.29 / **0.49** | 0.69 / **2.97** | 0.30 / **2.84** | 0.30 / **2.66** | behind (petite-vue 0.49, 1.66x) |
| 10,000 elements: ready / ready → painted | 2.45 / **35.6** | 18.2 / **43.6** | 7.50 / **43.1** | 18.8 / **62.2** | 5.58 / **39.0** | 80.1 / **92.5** | 57.7 / **195** | 78.7 / **215** | 87.4 / **244** | fastest (petite-vue 92.5, 2.12x) |
| 10,000 elements: 1st click / click → painted | 0.24 / **17.8** | 0.20 / **17.8** | 0.27 / **0.47** | 0.27 / **17.9** | 0.20 / **2.42** | 0.29 / **18.3** | 0.40 / **18.4** | 0.27 / **18.9** | 0.31 / **18.2** | tied fastest (Preact 18.2, 1.03x) |

**Total time, Firefox 132.0 (CPU 1x)**

| Scenario (ms, median of 7; script / **total**) | plain DOM | XON 2.1.1 | XON 2.1.1 boot (idle) | XON 2.1.0 | XON 2.1.0 boot (idle) | petite-vue | Solid | Lit | Preact | XON 2.1.1 total vs fastest other |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| List: create 1,000 | 26.8 / **117** | 18.7 / **100** | 17.7 / **97.6** | 20.7 / **104** | 21.1 / **104** | 169 / **252** | 54.6 / **139** | 61.2 / **146** | 79.0 / **167** | fastest (Solid 139, 1.38x) |
| List: replace 1,000 | 33.4 / **109** | 40.3 / **117** | 40.3 / **118** | 39.7 / **116** | 40.6 / **119** | 161 / **236** | 55.6 / **132** | 70.1 / **146** | 81.1 / **158** | fastest (Solid 132, 1.13x) |
| List: update every 10th | 0.58 / **14.1** | 1.76 / **15.5** | 1.50 / **14.5** | 1.92 / **14.7** | 1.60 / **15.3** | 2.58 / **14.6** | 2.06 / **14.0** | 1.92 / **15.3** | 14.7 / **27.0** | behind (Solid 14.0, 1.11x) |
| List: swap 2 rows | 1.54 / **10.3** | 2.36 / **9.94** | 2.44 / **9.30** | 2.00 / **8.86** | 2.38 / **10.1** | 47.6 / **54.5** | 5.24 / **12.8** | 2.86 / **10.2** | 12.6 / **19.5** | tied fastest (Lit 10.2, 1.02x) |
| List: remove 1 | 0.18 / **8.14** | 1.04 / **7.84** | 0.82 / **7.50** | 0.90 / **7.22** | 0.74 / **7.94** | 84.5 / **124** | 2.66 / **9.40** | 1.22 / **8.04** | 11.4 / **17.8** | tied fastest (Lit 8.04, 1.03x) |
| List: append 1,000 | 9.06 / **95.4** | 16.3 / **101** | 15.1 / **100** | 13.6 / **102** | 15.2 / **104** | 174 / **258** | 29.7 / **111** | 40.7 / **125** | 59.5 / **142** | tied fastest (Solid 111, 1.10x) |
| List: clear 1,000 | 46.6 / **47.0** | 48.6 / **49.1** | 49.0 / **49.5** | 48.7 / **49.2** | 48.2 / **48.7** | 57.3 / **57.7** | 48.2 / **48.7** | 97.6 / **98.2** | 53.5 / **54.0** | tied (Solid 48.7, 1.01x) |
| 10,000 writes → 100 bindings | 2.20 / **7.38** | 4.08 / **6.22** | 7.20 / **9.70** | 5.46 / **7.90** | 8.18 / **9.36** | 83.6 / **85.4** | 14.1 / **16.8** | 3.82 / **6.20** | 6.84 / **9.26** | tied (Lit 6.20, 1.00x) |
| Empty page: start / start → painted | 0.76 / **14.8** | 28.7 / **35.7** | 8.80 / **21.6** | 28.7 / **38.5** | 8.10 / **20.2** | 4.90 / **24.0** | 3.86 / **17.0** | 8.14 / **20.3** | 0.88 / **16.3** | behind (Preact 16.3, 2.19x) |
| 1,000 elements: ready / ready → painted | 0.42 / **11.5** | 17.1 / **24.0** | 3.84 / **15.0** | 15.4 / **26.2** | 3.50 / **19.1** | 30.5 / **51.5** | 42.9 / **52.8** | 62.7 / **67.5** | 66.4 / **71.5** | fastest (petite-vue 51.5, 2.15x) |
| 1,000 elements: 1st click / click → painted | 0.26 / **0.32** | 0.24 / **0.28** | 0.20 / **0.26** | 0.28 / **0.32** | 0.16 / **6.42** | 0.44 / **0.52** | 0.28 / **0.36** | 0.24 / **0.32** | 0.28 / **0.32** | fastest (Lit 0.32, 1.14x) |
| 10,000 elements: ready / ready → painted | 0.62 / **12.9** | 13.2 / **22.8** | 5.14 / **29.2** | 19.4 / **52.7** | 4.94 / **58.9** | 137 / **159** | 161 / **175** | 242 / **267** | 228 / **248** | fastest (petite-vue 159, 6.97x) |
| 10,000 elements: 1st click / click → painted | 0.40 / **0.44** | 0.28 / **0.34** | 0.18 / **0.26** | 0.28 / **17.5** | 0.18 / **47.9** | 0.36 / **0.40** | 0.30 / **2.22** | 0.26 / **0.84** | 0.28 / **2.06** | fastest (petite-vue 0.40, 1.18x) |

**Total time, WebKit 18.2 (CPU 1x)**

| Scenario (ms, median of 7; script / **total**) | plain DOM | XON 2.1.1 | XON 2.1.1 boot (idle) | XON 2.1.0 | XON 2.1.0 boot (idle) | petite-vue | Solid | Lit | Preact | XON 2.1.1 total vs fastest other |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| List: create 1,000 | 12.4 / **162** | 16.2 / **156** | 13.6 / **157** | 16.6 / **155** | 12.8 / **157** | 109 / **257** | 27.4 / **181** | 26.6 / **172** | 43.0 / **197** | fastest (Lit 172, 1.11x) |
| List: replace 1,000 | 24.0 / **126** | 23.7 / **127** | 23.1 / **127** | 23.5 / **129** | 23.2 / **126** | 97.0 / **202** | 35.6 / **144** | 44.7 / **150** | 58.8 / **167** | fastest (Solid 144, 1.13x) |
| List: update every 10th | 0.66 / **50.7** | 1.88 / **49.0** | 2.18 / **51.5** | 1.94 / **49.4** | 2.06 / **51.1** | 2.02 / **51.4** | 1.96 / **50.7** | 2.10 / **51.6** | 13.9 / **63.0** | tied fastest (Solid 50.7, 1.04x) |
| List: swap 2 rows | 0.52 / **8.06** | 1.14 / **6.74** | 1.16 / **6.48** | 1.14 / **7.28** | 1.24 / **6.70** | 29.2 / **45.8** | 3.10 / **8.28** | 1.30 / **7.62** | 11.9 / **21.8** | fastest (Lit 7.62, 1.13x) |
| List: remove 1 | 0.46 / **12.2** | 0.90 / **12.0** | 0.90 / **14.4** | 0.94 / **13.7** | 1.00 / **12.9** | 42.8 / **108** | 2.26 / **17.3** | 1.02 / **12.0** | 10.5 / **24.8** | tied fastest (Lit 12.0, 1.00x) |
| List: append 1,000 | 10.2 / **144** | 8.74 / **143** | 8.62 / **142** | 8.88 / **143** | 8.54 / **143** | 106 / **250** | 16.4 / **151** | 22.6 / **166** | 36.1 / **173** | tied fastest (Solid 151, 1.06x) |
| List: clear 1,000 | 31.1 / **32.3** | 32.4 / **33.3** | 31.4 / **33.3** | 31.4 / **33.1** | 31.2 / **36.9** | 42.6 / **43.6** | 31.1 / **32.2** | 101 / **112** | 37.5 / **38.5** | tied (Solid 32.2, 1.03x) |
| 10,000 writes → 100 bindings | 2.82 / **49.5** | 3.30 / **27.6** | 5.44 / **12.4** | 4.34 / **27.7** | 6.22 / **12.5** | 147 / **162** | 11.7 / **16.6** | 3.04 / **7.48** | 4.12 / **9.48** | behind (Lit 7.48, 3.69x) |
| Empty page: start / start → painted | 1.12 / **25.2** | 9.04 / **33.4** | 2.84 / **27.0** | 8.84 / **32.9** | 2.74 / **25.9** | 4.72 / **28.0** | 56.0 / **81.6** | 65.4 / **89.7** | 49.8 / **79.9** | behind (petite-vue 28.0, 1.19x) |
| 1,000 elements: ready / ready → painted | 1.60 / **18.4** | 10.6 / **29.0** | 3.60 / **25.7** | 10.3 / **19.2** | 3.36 / **62.8** | 16.7 / **33.2** | 67.0 / **123** | 77.5 / **123** | 65.3 / **121** | fastest (petite-vue 33.2, 1.14x) |
| 1,000 elements: 1st click / click → painted | 0.50 / **0.98** | 0.44 / **0.88** | 0.34 / **2.62** | 0.48 / **0.88** | 0.36 / **0.92** | 0.44 / **0.96** | 0.68 / **1.20** | 0.56 / **1.04** | 0.52 / **1.08** | tied fastest (petite-vue 0.96, 1.09x) |
| 10,000 elements: ready / ready → painted | 1.36 / **33.5** | 9.34 / **38.2** | 3.40 / **39.4** | 9.80 / **40.6** | 2.94 / **263** | 64.2 / **85.8** | 84.2 / **380** | 112 / **401** | 112 / **419** | fastest (petite-vue 85.8, 2.25x) |
| 10,000 elements: 1st click / click → painted | 0.48 / **7.44** | 0.44 / **7.64** | 0.30 / **11.2** | 0.48 / **8.38** | 0.36 / **8.42** | 0.48 / **10.5** | 0.72 / **7.80** | 0.46 / **7.46** | 0.44 / **7.56** | tied (Lit 7.46, 1.02x) |

**What holds across the three browsers (total time):**
- **Lists:** XON 2.1.1 is fastest or tied (within 1.1x) on every list row in Chrome and WebKit. In Firefox it is fastest or tied on every row except update every 10th (Solid 14.0 against 15.5 ms, 1.11x). Once paint is included, the leads are small: create 1,000 is 1.19x faster than Solid in Chrome, 1.38x in Firefox and 1.11x faster than Lit in WebKit. That compares with 1.8x in script time.
- **Start-up with 10,000 elements (ready → painted):** XON's default core is fastest in all three browsers: 2.1x faster than petite-vue in Chrome, 7.0x in Firefox and 2.2x in WebKit. Solid, Lit and Preact are 4-10x slower, but see the note on server HTML above.
- **First click on the last of 10,000 elements (click → painted):** XON's default core is tied with the others in Chrome (about 18 ms for every library there, this page's pending style work) and in WebKit. It is fastest in Firefox, where 2.1.0 was last (17.5 ms).

**Where XON is behind with paint included:**
- **WebKit, 10,000 writes → 100 bindings:** 27.6 ms against Lit 7.5 and Preact 9.5 (3.7x). In script time it is a tie (3.3 against 3.0 ms). The boot build shows 12.4 ms. This row is noisy in WebKit: plain DOM gives 49.5 ms.
- **Empty page, default core:** behind in Firefox (35.7 against Preact 16.3 ms, 2.2x) and in WebKit (33.4 against petite-vue 28.0, 1.19x). In Chrome it is tied this session (11.9 against Solid 12.6 ms). The boot build is 12.1 ms in Chrome, 21.6 in Firefox and 27.0 in WebKit.
- **1,000 elements, first click:** in Chrome 0.82 ms against petite-vue's 0.49 ms (1.7x; under 1 ms either way).
- **The boot build in WebKit, 10,000 elements, first click:** 11.2 ms against 7.5-10.5 ms for the others. It is the one row where the boot build is still behind after the fix.
- **Firefox, update every 10th:** 1.11x behind Solid, a tie by the 1.5x rule of the rest of this page.

## 9. js-framework-benchmark (local run)

**This is not the official published js-framework-benchmark table, and XON is not part of it.** It is a **local run of krausest's own runner** on the machine above. It used [js-framework-benchmark](https://github.com/krausest/js-framework-benchmark) at commit `0f4e78932bf8`, its keyed suite, and its own `npm run bench` and `results` tools. It ran on 2026-12-01 (05:02–05:51 GMT), with the 8 implementations below in one session.
- **Browser:** Chrome 143.0.7499.169 (`--chromeBinary /usr/bin/google-chrome`).
- **Display:** a private virtual X display (`xvfb-run`), so **paint is done in software, without a GPU**. Software paint adds about 80–90 ms to every framework's create of 1,000 rows. That pulls the "total" factors towards 1.0. Published krausest results use a GPU desktop and show larger spreads.
- **Port:** 8296 (`PORT=8296`); the default 8080 was taken.
- **XON:** the build of this release before its boot-build fix. That fix does not change the default core's behaviour. XON's implementation is `frameworks/keyed/xon/` (not part of the upstream repository): plain words, `data-each` with `data-each-key`, and the selected row as `data-class-danger="{$id} == …"`.
- **Other frameworks:** each framework's own folder at that commit, built with its `npm ci && npm run build-prod`.
- **Noise:** two sessions of the same unchanged frameworks differed by up to about 25%. Read differences under 10–15% as ties.
- **Weighting:** factors are relative to the fastest per row, and krausest's weighted geometric mean summarises them.

**Total time (script + paint), weighted geometric mean: XON 2nd of 8, after vanillajs**

| CPU, total ms, median (factor) | vanillajs | xon-v2.1.1 | solid-v1.9.3 | vue-v3.5.39 | lit-v3.2.0 | react-hooks-v19.2.0 | preact-hooks-v11.0.0 | alpine-v3.14.7 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 01_run1k | 95.3 ±4.1 (1.00) | 98.7 ±7.0 (1.04) | 96.7 ±1.9 (1.01) | 115.0 ±5.7 (1.21) | 110.9 ±5.6 (1.16) | 120.0 ±6.0 (1.26) | 122.7 ±3.5 (1.29) | 298.1 ±13.4 (3.13) |
| 02_replace1k | 99.6 ±3.9 (1.00) | 103.0 ±4.2 (1.03) | 107.8 ±5.2 (1.08) | 124.2 ±2.7 (1.25) | 120.1 ±5.6 (1.21) | 131.2 ±3.4 (1.32) | 137.5 ±6.0 (1.38) | 336.3 ±14.9 (3.38) |
| 03_update10th1k_x16 | 48.0 ±2.3 (1.00) | 51.8 ±2.7 (1.08) | 50.8 ±3.7 (1.06) | 55.6 ±2.8 (1.16) | 56.2 ±2.7 (1.17) | 64.1 ±3.7 (1.34) | 90.7 ±4.6 (1.89) | 66.9 ±6.4 (1.39) |
| 04_select1k | 11.1 ±0.5 (1.00) | 12.3 ±0.8 (1.11) | 14.0 ±8.3 (1.26) | 14.9 ±0.8 (1.34) | 21.9 ±1.7 (1.97) | 21.9 ±2.3 (1.97) | 56.9 ±9.6 (5.13) | 138.9 ±9.8 (12.51) |
| 05_swap1k | 58.5 ±2.8 (1.00) | 63.0 ±3.7 (1.08) | 61.8 ±3.5 (1.06) | 63.5 ±2.7 (1.09) | 76.3 ±4.6 (1.30) | 450.2 ±13.5 (7.70) | 108.8 ±5.2 (1.86) | 110.1 ±7.0 (1.88) |
| 06_remove-one-1k | 47.8 ±3.2 (1.00) | 51.8 ±2.2 (1.08) | 49.0 ±1.5 (1.03) | 57.3 ±1.9 (1.20) | 52.9 ±2.7 (1.11) | 54.6 ±2.9 (1.14) | 72.5 ±5.0 (1.52) | 80.8 ±6.4 (1.69) |
| 07_create10k | 988.7 ±37.1 (1.00) | 999.2 ±20.5 (1.01) | 1011.5 ±69.9 (1.02) | 1117.2 ±28.6 (1.13) | 1102.7 ±53.5 (1.12) | 1388.8 ±107.7 (1.40) | 1162.7 ±22.7 (1.18) | 2742.4 ±300.3 (2.77) |
| 08_create1k-after1k_x2 | 108.3 ±3.2 (1.00) | 114.4 ±5.0 (1.06) | 114.0 ±1.3 (1.05) | 124.6 ±8.1 (1.15) | 132.6 ±4.3 (1.22) | 132.3 ±7.9 (1.22) | 153.5 ±5.8 (1.42) | 318.6 ±10.2 (2.94) |
| 09_clear1k_x8 | 32.6 ±2.0 (1.00) | 35.1 ±2.0 (1.08) | 45.0 ±2.9 (1.38) | 47.1 ±3.0 (1.44) | 47.7 ±3.1 (1.46) | 72.3 ±12.3 (2.22) | 46.4 ±6.8 (1.42) | 216.1 ±11.8 (6.63) |
| **weighted geometric mean** | **1.00** | **1.06** | **1.08** | **1.21** | **1.23** | **1.46** | **1.52** | **2.89** |

Ranking (total): 1. vanillajs 1.00, 2. xon-v2.1.1 1.06, 3. solid-v1.9.3 1.08, 4. vue-v3.5.39 1.21, 5. lit-v3.2.0 1.23, 6. react-hooks-v19.2.0 1.46, 7. preact-hooks-v11.0.0 1.52, 8. alpine-v3.14.7 2.89

**Script time only, weighted geometric mean: XON 3rd of 8 (vanillajs 1.00, Solid 1.80, XON 1.88)**

| CPU, script ms, median (factor) | vanillajs | solid-v1.9.3 | xon-v2.1.1 | lit-v3.2.0 | vue-v3.5.39 | react-hooks-v19.2.0 | preact-hooks-v11.0.0 | alpine-v3.14.7 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 01_run1k | 6.8 ±0.7 (1.00) | 11.1 ±0.8 (1.63) | 12.2 ±1.5 (1.79) | 20.4 ±1.8 (3.00) | 23.7 ±2.3 (3.49) | 27.1 ±2.2 (3.99) | 28.5 ±1.9 (4.19) | 207.9 ±11.6 (30.57) |
| 02_replace1k | 13.0 ±1.3 (1.00) | 19.4 ±1.7 (1.49) | 17.5 ±1.1 (1.35) | 29.0 ±1.8 (2.23) | 32.8 ±2.1 (2.52) | 40.6 ±2.0 (3.12) | 45.4 ±4.8 (3.49) | 254.9 ±11.5 (19.61) |
| 03_update10th1k_x16 | 1.3 ±0.3 (1.00) | 2.9 ±0.4 (2.23) | 3.9 ±0.6 (3.00) | 6.9 ±1.4 (5.31) | 7.4 ±0.9 (5.69) | 14.0 ±1.9 (10.77) | 42.0 ±3.4 (32.31) | 15.3 ±1.2 (11.77) |
| 04_select1k | 1.0 ±0.3 (1.00) | 3.1 ±8.3 (3.10) | 1.5 ±0.6 (1.50) | 10.2 ±1.6 (10.20) | 4.2 ±0.6 (4.20) | 10.5 ±1.9 (10.50) | 44.8 ±9.6 (44.80) | 121.9 ±8.9 (121.90) |
| 05_swap1k | 0.8 ±0.3 (1.00) | 4.2 ±0.9 (5.25) | 2.9 ±0.6 (3.62) | 5.5 ±0.7 (6.88) | 4.2 ±0.6 (5.25) | 59.6 ±2.1 (74.50) | 51.4 ±4.2 (64.25) | 38.2 ±3.8 (47.75) |
| 06_remove-one-1k | 0.8 ±0.2 (1.00) | 1.6 ±0.2 (2.00) | 2.4 ±0.3 (3.00) | 3.6 ±0.7 (4.50) | 9.5 ±0.8 (11.88) | 4.8 ±0.5 (6.00) | 24.2 ±3.3 (30.25) | 24.8 ±2.3 (31.00) |
| 07_create10k | 83.3 ±3.5 (1.00) | 115.9 ±4.8 (1.39) | 132.3 ±6.5 (1.59) | 193.8 ±15.1 (2.33) | 223.8 ±15.2 (2.69) | 476.8 ±27.7 (5.72) | 271.2 ±8.9 (3.26) | 1769.6 ±237.1 (21.24) |
| 08_create1k-after1k_x2 | 6.7 ±0.6 (1.00) | 11.6 ±0.2 (1.73) | 12.5 ±2.2 (1.87) | 21.6 ±1.5 (3.22) | 21.5 ±2.3 (3.21) | 27.7 ±2.1 (4.13) | 45.0 ±3.7 (6.72) | 222.1 ±8.3 (33.15) |
| 09_clear1k_x8 | 27.8 ±1.7 (1.00) | 39.7 ±2.7 (1.43) | 30.0 ±1.8 (1.08) | 42.2 ±2.8 (1.52) | 42.3 ±3.1 (1.52) | 66.5 ±11.2 (2.39) | 41.0 ±6.1 (1.47) | 210.8 ±11.9 (7.58) |
| **weighted geometric mean** | **1.00** | **1.80** | **1.88** | **3.24** | **3.74** | **5.35** | **7.81** | **22.88** |

Ranking (script): 1. vanillajs 1.00, 2. solid-v1.9.3 1.80, 3. xon-v2.1.1 1.88, 4. lit-v3.2.0 3.24, 5. vue-v3.5.39 3.74, 6. react-hooks-v19.2.0 5.35, 7. preact-hooks-v11.0.0 7.81, 8. alpine-v3.14.7 22.88

**Memory (MB): XON 5th of 8 (4th of the 7 frameworks other than vanillajs)**

| Memory MB, median (factor) | vanillajs | solid-v1.9.3 | preact-hooks-v11.0.0 | lit-v3.2.0 | xon-v2.1.1 | vue-v3.5.39 | react-hooks-v19.2.0 | alpine-v3.14.7 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 21_ready-memory | 0.5 (1.00) | 0.6 (1.24) | 0.6 (1.28) | 0.7 (1.48) | 1.0 (2.15) | 0.9 (1.84) | 1.2 (2.50) | 0.8 (1.66) |
| 22_run-memory | 2.0 (1.00) | 2.9 (1.42) | 3.4 (1.71) | 3.0 (1.47) | 2.9 (1.43) | 4.1 (2.03) | 4.6 (2.28) | 16.8 (8.32) |
| 25_run-clear-memory | 0.6 (1.00) | 0.7 (1.25) | 0.8 (1.30) | 0.9 (1.44) | 1.3 (2.16) | 1.2 (1.95) | 2.0 (3.30) | 1.5 (2.50) |
| **geometric mean** | **1.00** | **1.30** | **1.41** | **1.46** | **1.88** | **1.94** | **2.66** | **3.25** |

Ranking: 1. vanillajs 1.00, 2. solid-v1.9.3 1.30, 3. preact-hooks-v11.0.0 1.41, 4. lit-v3.2.0 1.46, 5. xon-v2.1.1 1.88, 6. vue-v3.5.39 1.94, 7. react-hooks-v19.2.0 2.66, 8. alpine-v3.14.7 3.25

**Size and first paint: XON 7th of 8 (the whole core, `xon.min.js`, is counted)**

| Size kB / first paint ms (factor) | vanillajs | solid-v1.9.3 | preact-hooks-v11.0.0 | lit-v3.2.0 | alpine-v3.14.7 | vue-v3.5.39 | xon-v2.1.1 | react-hooks-v19.2.0 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 41_size-uncompressed | 11.3 (1.00) | 11.5 (1.02) | 14.8 (1.31) | 22.1 (1.96) | 47.3 (4.19) | 64.3 (5.69) | 86.7 (7.67) | 190.3 (16.84) |
| 42_size-compressed | 2.5 (1.00) | 4.5 (1.80) | 5.9 (2.36) | 7.3 (2.92) | 14.7 (5.88) | 23.3 (9.32) | 28.1 (11.24) | 51.4 (20.56) |
| 43_first-paint | 323.4 (1.05) | 343.1 (1.12) | 310.6 (1.01) | 310.2 (1.01) | 326.4 (1.06) | 306.6 (1.00) | 326.7 (1.07) | 462.0 (1.51) |
| **geometric mean** | **1.02** | **1.27** | **1.46** | **1.79** | **2.97** | **3.76** | **4.51** | **8.05** |

Ranking: 1. vanillajs 1.02, 2. solid-v1.9.3 1.27, 3. preact-hooks-v11.0.0 1.46, 4. lit-v3.2.0 1.79, 5. alpine-v3.14.7 2.97, 6. vue-v3.5.39 3.76, 7. xon-v2.1.1 4.51, 8. react-hooks-v19.2.0 8.05

**Reading it:**
- **CPU, total time (with software paint):** XON is 2nd of 8 with a weighted geometric mean of 1.06. vanillajs is 1.00, Solid 1.08 and Vue 1.21.
- **CPU, script time:** XON is 3rd of 8 at 1.88, very close to Solid (1.80). krausest's own vanillajs is faster than XON on every row. It builds rows by cloning a template; this page's "plain DOM" builds them with `innerHTML`.
- **Memory:** XON is 5th of 8. Solid, Preact and Lit use less, and so does vanillajs.
- **Size:** XON is 7th of 8. krausest counts the whole core (28.1 kB compressed), against 4.5 kB for Solid and 5.9 kB for Preact.

## XON's own speed budget (`tests/budget.json`)

Two sources: (a) XON's own test, `tests/browser/budget.test.js` on the production core (`XON_BUILD=min`; it times differently from this harness, e.g. evaluation from a blob after the page has loaded), and (b) the closest number from this harness at 1x. The test fails only above "limit" (where no limit is given: target × 2).

The two kinds of number are not the same thing. The budget test's `evalEmptyMs` and `startup10kMs` evaluate a SECOND copy of the core from a blob on a page that has already loaded and started XON (so the browser may reuse compiled code, and the 10,000 elements are already on the page); they are not a cold start. The cold numbers are this harness's: section 2 and section 3 (N = 10,000). The budget test's list budgets (`create1kRowsMs`, `append1kRowsMs`, `replace1kRowsMs`, `updateEvery10thMs`) use its own small rows, warm, in one page; this harness uses the 4-cell table rows of section 4 (two links with handlers and an input per row), each operation timed once per fresh page.

| Budget | target | limit | XON test (min build) | this harness @1x | within target? |
|---|---:|---:|---:|---:|---:|
| `coreGzipBytes` | 15360 | 30720 | 30692 bytes | 30692 bytes | no (under limit) |
| `evalEmptyMs` | 2 | 4 | 3.7 ms | script 11.4 / start 15.8 ms | no (under limit) |
| `startup10kMs` | 5 | 10 | 3.8 ms | ready 18.6 / all work 28.3 ms | yes |
| `writes10kx100Ms` | 3 | 6 | 0.7 ms | 3.79 ms | yes |
| `create1kRowsMs` | 4 | 8 | 3.6 ms | 18.5 ms (4-cell rows) | yes |
| `updateEvery10thTextWrites` | 100 | 100 | 100 writes | 100 writes | yes |
| `updateEvery10thMoves` | 0 | 0 | 0 moves | 0.00 moves | yes |
| `swapMoves` | 2 | 2 | 2 moves | 2.00 moves | yes |
| `warmNavigationMs` | 50 | 100 | not run | warm 4.68 / repeated 5.00 ms | - |
| `idleTimers` | 0 | 0 | 0 timers | 0 intervals | yes |
| `resumeStartupWork` | 0 | 0 | 0 effects | - (not in this harness) | yes |
| `append1kRowsMs` | 4 | 8 | 3.5 ms | 9.66 ms (4-cell rows) | yes |
| `replace1kRowsMs` | 5 | 10 | 3.4 ms | 17.9 ms (4-cell rows) | yes |
| `updateEvery10thMs` | 0.6 | 1.5 | 0.5 ms | 1.28 ms (4-cell rows) | yes |
| `memory200CyclesBytes` | 262144 | 524288 | 178292 bytes | growth start→200 cycles 187500 bytes (medians); heap after 200 cycles 1662988 bytes | yes |
| `swap1kMs` | 0.5 | 1.5 | 0.2 ms | - | yes |
| `remove1kMs` | 0.5 | 1.5 | 0.3 ms | - | yes |
| `firstClick10kMs` | 0.5 | 1.5 | 0.2 ms | - | yes |
| `bootGzipBytes` | 4096 | 6144 | 5753 bytes | - | no (under limit) |
| `engineGzipBytes` | 30720 | 31232 | 31187 bytes | - | no (under limit) |
| `bootEvalEmptyMs` | 0.5 | 1.5 | 1.1 ms | - | no (under limit) |
| `bootFirstClickIdleMs` | 0.5 | 1.5 | 0.3 ms | - | yes |
| `bootFirstClickColdMs` | 40 | 120 | 18 ms | - | yes |

## Re-running

```text
NODE_PATH=<folder with playwright> node bench/run.js --runs 7 --throttle 1,4 --port 8281 [--xon <copy of the XON folder>/dist/xon.min.js]
node bench/bytes.js --pkgs <folder with the extracted npm tarballs> [--xondir <copy of the XON folder>]
XON_TEST_PORT=8288 XON_BUILD=min [XON_MIN=<copy>/dist/xon.min.js] node tests/browser/budget.test.js > bench/results/budget-test.txt
node bench/report.js
```

Library files are in `bench/lib/` (byte-identical to the npm tarballs of the versions above; licenses in `bench/lib/licenses/`). Last full command: `node bench/run.js --libs vanilla,xon,xon-boot,xon-boot-cold,alpine,petite-vue,htmx,vue,react,preact,solid,lit,nextjs --runs 7 --throttle 1,4 --port 8485 --xon dist/xon.min.js --no-report` (32 min). Partial re-runs merged into the results: `node bench/run.js --libs xon --runs 7 --throttle 1,4 --port 8485 --xon <2.0.1 copy>/dist/xon.min.js --no-report`, `node bench/run.js --libs nextjs-noprefetch --only nav,warm,download --runs 7 --throttle 1,4 --port 8485 --xon dist/xon.min.js --no-report`.

Bytes: `node bench/bytes.js --pkgs <tarballs> --xondir <copy>` once per build (the XON 2.0.1 entries of `results/bytes.json` are from its own copy). Budget: `budget-test.txt` holds the min-build budget test and the budget lines of `XON_BUILD=boot node tests/browser/boot.test.js`. Sections 8 and 9 are hand-written from other measurements (`notes/total-time.md`, `notes/krausest.md`); everything else is written by `bench/report.js` from `results/`.

Next.js (needs Node and npm only to rebuild; the built `out/` is in the folder): `cd bench/scenarios/nextjs/app-src && npm ci && npx next build && rm -rf ../out && cp -r out ../out`, then `node bench/run.js --libs nextjs --runs 7 --throttle 1,4 --no-report` (part of the full run above), `node bench/run.js --libs nextjs-noprefetch --only nav,warm,download --runs 7 --throttle 1,4 --no-report` (its nav/warm configs are merged into `results/nextjs.json` as `*-noprefetch`), and `node bench/scenarios/nextjs/bytes-next.js` (adds the `nextjs:*` entries to `results/bytes.json`). The Next.js notes in the summary are hand-written.