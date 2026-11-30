# XON 2.1.0 benchmark: results

Measured on 2026-11-30 by `bench/run.js` (Playwright driving Chrome 143.0.7499.169, headless). Every number on this page was measured by the harness in this folder; nothing is copied from elsewhere. Raw runs: `bench/results/<library>.json`.

## Summary

Three ways to load XON 2.1.0 are measured, next to XON 2.0.1 for reference:
- **XON 2.1** (default): `xon.min.js`, the whole core in one file.
- **XON 2.1 boot, engine idle**: `xon.boot.min.js`, with the engine arriving in idle time.
- **XON 2.1 boot, engine on use**: the same boot file with `data-engine="use"`, so the engine loads only when something needs it.

Every library and every XON build was measured in **one session** (2026-11-30) with the same harness, machine and Chrome; XON 2.0.1 was measured from a copy of its build just before the rest. CPU 1x unless a throttle is named. "Tie" = within 1.5x. "Fastest other" excludes the plain-DOM page (the floor, not a competitor).

| Scenario | XON 2.1 | XON 2.1 boot (idle / on use) | XON 2.0.1 | Fastest other library | XON vs that |
|---|---:|---:|---:|---|---|
| Download, list page (gzip) | 30.0 KB | 5.4 KB boot file; 35.7 KB with the engine | 27.0 KB | petite-vue 6.9 KB (Preact 7.0, Lit 9.2, htmx 16.5, Alpine 19.4) | **behind** (4.3x petite-vue); ties Solid 29.9; ahead of React 46.2, Vue 62.0 |
| Empty page, eval + start @1x | 15.8 ms | 2.83 / 4.39 ms | 13.1 ms | Preact 3.79 ms (Solid 6.17) | default **behind** 4.2x; boot **fastest** (tie band, 1.34x) |
| Empty page, eval + start @4x | 16.7 ms | 6.35 / 6.48 ms | 16.1 ms | Preact 6.70 ms | default **behind** 2.5x; boot **tied fastest** |
| 1,000 elements, ready @1x | 15.4 ms | 5.83 / 5.56 ms ¹ | 17.9 ms | Solid 30.9 ms | **fastest**, 2.0x |
| 1,000 elements, 1st click @1x | 0.29 ms | 0.22 / **35.8** ms | 5.60 ms | Lit 0.19 ms | default and boot-idle **tied**; boot on use **behind** (cold engine) |
| 1,000 elements, all work @1x | 21.5 ms | 9.55 (+33.4 engine wait) / 46.1 ms | 41.0 ms | Solid 31.3 ms | **fastest** (tie band, 1.46x) |
| 10,000 elements, ready @1x | 21.3 ms | 5.53 / 5.64 ms ¹ | 67.1 ms | Solid 58.5 ms | **fastest**, 2.7x |
| 10,000 elements, 1st click @1x | 0.22 ms | 0.09 / **25.0** ms | 2.42 ms | Lit 0.14 ms | default **tied**; boot-idle **fastest** (1.6x); boot on use **behind** |
| 10,000 elements, all work @1x | 37.6 ms | 15.3 (+22.5 engine wait) / 40.4 ms | 107 ms | Solid 58.8 ms | **fastest**, 1.56x |
| 10,000 elements, all work @4x | 62.6 ms | 52.4 (+61.0 engine wait) / 109 ms | 325 ms | Solid 100 ms | **fastest**, 1.6x |
| List: create 1,000 | 16.9 ms | 15.1 / 15.8 ms | 28.7 ms | Vue 32.1 ms | **fastest**, 1.9x (boot 2.1x) |
| List: replace all 1,000 | 19.3 ms | 18.6 / 18.2 ms | 25.9 ms | Solid 30.1 ms | **fastest**, 1.56x |
| List: update every 10th | 1.35 ms | 1.38 / 1.29 ms | 8.05 ms | petite-vue 1.29 ms (Solid 1.61) | **tied** |
| List: swap 2 rows | 1.08 ms | 1.24 / 1.13 ms | 4.84 ms | htmx 1.54 ms (Lit 2.76) | **fastest** (tie band, 1.4x) |
| List: remove 1 | 0.54 ms | 0.54 / 0.64 ms | 3.42 ms | htmx 0.69 ms (React 1.08) | **fastest** (tie band, 1.3x) |
| List: append 1,000 | 10.0 ms | 10.1 / 10.0 ms | 19.1 ms | Solid 15.0 ms | **fastest**, 1.5x |
| List: clear | 14.2 ms | 14.2 / 14.3 ms | 15.9 ms | Solid 14.8 ms | **tied** (fastest by 4%) |
| 10,000 writes → 100 bindings @1x | 4.54 ms | 7.43 / 6.74 ms | 12.1 ms | React 7.24 ms (Lit 7.46) | **fastest**, 1.6x; boot **tied** |
| 10,000 writes → 100 bindings @4x | 7.87 ms | 14.1 / 14.9 ms | 26.0 ms | Lit 6.63 ms (Preact 10.4) | default **tied** (Lit 1.19x faster); boot **behind** Lit 2.1x |
| Navigation, repeated @1x | 5.09 ms | 5.13 / 5.08 ms | 5.41 ms | htmx 5.38 ms | **tied** |
| Navigation, warm (pointer rested) @1x | 5.13 ms | 4.87 / 4.85 ms | 6.33 ms | htmx + preload ext 12.1 ms | **fastest**, 2.4x |
| Navigation, cold click @1x | 9.74 ms | 10.5 / 9.82 ms | 12.1 ms | htmx 10.3 ms | **tied** |
| JS heap after 200 create+clear cycles | 1.58 MB | 1.62 / 1.62 MB | 2.05 MB | Preact 1.35 MB (htmx 1.46, Solid 1.59) | **tied** (Preact 1.17x lower) |
| Heap growth, cycle 2 → 200 | 42.8 KB | 38.3 / 38.0 KB | 549 KB | Preact 43.5 KB (htmx 44.3) | **tied lowest** |

¹ Boot "ready" = the boot file is running and the page's calls are queued; the engine is not there yet. With the engine idle it arrives 22–34 ms later at 1x (29–61 ms at 4x). This is wall-clock time, mostly the browser's idle wait plus the fetch, not blocking work. With the engine on use, the first click pays for fetching and starting the engine.

At CPU 4x the list picture holds or widens:
- **Create:** 47.4 ms, 2.0x faster than Solid (95.3 ms).
- **Swap:** 2.85 ms, 1.9x faster than htmx.
- **Append:** 39.5 ms, 1.6x faster than Solid.
- **Replace:** 86.1 ms (boot 70.6 ms), against Solid's 117 ms.
- **Ties:** update every 10th (3.40 against Solid's 4.56 ms), remove (2.17 against htmx's 2.67 ms) and clear (59.3 against 60.7 ms).
- **Start-up, 10,000 elements:** ready in 19.4 ms (Solid 93.9 ms); the first click takes 0.46 ms (Lit 0.56 ms).

**2.1 against 2.0.1** (same session, 1x):
- **Lists:** update every 10th is 6x faster (8.05 → 1.35 ms), swap 4.5x (4.84 → 1.08 ms) and remove 6.4x (3.42 → 0.54 ms). Create is 1.7x faster, append 1.9x and replace 1.3x.
- **Start-up, 10,000 elements:** ready 3.1x sooner (67.1 → 21.3 ms) and all work 2.8x less (107 → 37.6 ms).
- **First click:** on the last of 1,000 elements it went from 5.60 to 0.29 ms. This was 2.0's worst row.
- **Writes:** 2.7x faster (12.1 → 4.54 ms).
- **Memory:** heap growth over 200 list cycles fell from 549 KB to 43 KB.
- **Worse:** the core grew by 3.0 KB gzip (27.0 → 30.0 KB). Empty-page start is unchanged within noise (13.1 → 15.8 ms at 1x, 16.1 → 16.7 ms at 4x).

**Where XON 2.1 loses.**
- **Download size:** the default core is the fourth-largest download measured. It is 30.0 KB gzip, or 37.0 KB with the router and request parts. That is about 4.3x petite-vue or Preact, and 1.8x htmx. The boot file is only 5.4 KB, but a page that uses state or lists then also fetches the 30.2 KB engine (35.7 KB in total).
- **Empty-page start of the default core:** 15.8 ms, against 3.8 ms for Preact and 6.2 ms for Solid. The boot build closes this gap (2.8 ms).
- **Boot build, engine on use, first click:** 25–36 ms at 1x and 32–64 ms at 4x, against 0.1–1.6 ms for every other library. That click fetches, compiles and starts the engine; it is the price of the 5.4 KB start. Use the idle engine (the boot default) when the first interaction must be instant.
- **Boot build, 10,000 writes at 4x:** 14–15 ms, against 7.9 ms for the default core and 6.6 ms for Lit. The boot build's hand-over layer costs something on hot write paths.

**Caveats.**
- **One machine, one browser:** desktop Chrome 143, headless, on Linux x64 with 8 cores. Mobile CPUs are slower: see the 4x columns. Another machine will give other numbers, and may order libraries differently within the tie band.
- **Local server:** there is no network latency. On a real network, the boot build's "engine on use" first click and every navigation also pay a round trip.
- **Different start-up work:** the "server HTML" libraries (XON, Alpine, petite-vue, htmx) attach to HTML that is already on the page. The "client rendering" libraries (React, Preact, Solid, Lit) create it, and Vue compiles and re-renders it. Neither side gets server-side rendering or hydration here.
- **What is timed:** script time until the library has updated the DOM. Layout and paint are not included.
- **Faster than plain DOM:** XON's create, replace and append beat the "no library" page. That page builds rows from an HTML string (`innerHTML`), while XON clones a parsed `<template>`, so the plain-DOM page is a reference here, not a hard floor.
- **Boot timing:** see note ¹. For the idle engine, the harness waits for the engine before it clicks, so that first click is a click with the engine present; the engine wait is reported separately.
- **Versions:** React is 18.3.1 and Solid is 1.9.20, the newest versions that run without a build step. Svelte was not measured because it needs a compiler.
- **Sizes:** shipped sizes are of the files as published. Solid ships its ES modules unminified, so Solid's size is overstated.
- **Lit:** Lit's "clear" (599 ms) and its 30-cycle memory run come from a Chrome 143 + lit-html 3.3.3 behaviour seen here: each clear of a `repeat()` list gets about 130 ms slower for every list rendered before on the page. The time is spent inside the browser's own `Node.remove`, and it reproduces on a bare lit-html page without this harness. Treat Lit's clear and memory numbers as this setup's, not as Lit's in general.
- **Why everything was re-run:** the harness gained an optional `A.times()` hook (used only by the boot adapters) after the other libraries were last measured. Solid was re-run on three scenarios to check. Start-up and list operations matched within 10%, but empty-page eval differed by up to 49% (start 4.5 → 5.0–6.8 ms, noise at a few milliseconds). So every library was re-run in this session rather than mixing sessions. Some other-library numbers moved by more than 10% from the previous page: Alpine create went from 346 to 269 ms, and Vue's empty-page start from 16.4 to 31.7 ms (range 8–43 ms). Read small differences, especially in sections 2 and 3, as noise.
- **Idle timers:** this session's floor of timer callbacks on the plain-DOM page was 18. Every library, XON 2.0.1 included, shows +1 above it. That is harness jitter, not a timer; no library runs an interval.
- **XON's own budget tests:** `tests/browser/budget.test.js` (min build) passes 9/9, and `tests/browser/boot.test.js` (`XON_BUILD=boot`) passes 22/22. These budgets are above target but under their limits:
  - `coreGzipBytes`: 30,700 bytes against a 30,720-byte limit (20 bytes of headroom).
  - `evalEmptyMs`: 3.8 ms against a 4 ms limit.
  - `bootGzipBytes`: 5,573 bytes against 6,144.
  - `engineGzipBytes`: 30,975 bytes against 31,232.
  - `bootEvalEmptyMs`: 0.7 ms against 1.5.

**Next.js 16 (added after the main run).** Measured on 2026-11-30, about four hours after the main session, on the same machine and Chrome with the same harness; no other library was re-run. Next.js 16.4.6 with the App Router: a production `next build` (Turbopack, the default) with `output: 'export'` and no other settings. React is 19.3.0-canary, the copy that Next bundles. The source is in `bench/scenarios/nextjs/app-src/`. Its `'use client'` components mirror `scenarios/react/adapter.js`: the same markup, data and operations, with every write wrapped in `flushSync`. The exported `out/` is served by `scenarios/nextjs/serve-next.js` with the same held-tail loading as the other libraries, so "start" is compile + run + hydration, not network. Raw runs: `results/nextjs.json`. At CPU 1x, against XON 2.1 (default core) and the React 18 row:
- **Download:** 132.8 KB gzip of JS in 7 requests on the list page (113.8 KB brotli). That is 4.4x XON 2.1 (30.0 KB) and 2.9x React 18 (46.2 KB). The HTML itself is small gzipped: 1.7 KB for the list page. The 10,000-button page is 280 KB raw but 2.9 KB gzip.
- **Empty page:** 86.0 ms to hydrated at 1x (276 ms at 4x), against 15.8 / 16.7 ms for XON 2.1 and 29.0 / 31.3 ms for React 18. A separate probe with Long Animation Frames showed this is one main-thread task of about 80 ms: running Next's chunks and hydrating. It is not idle waiting.
- **10,000 server-rendered buttons:** hydrated in 155 ms at 1x and 512 ms at 4x, against 21.3 / 19.4 ms for XON 2.1 and 71.3 / 172 ms for React 18, which renders on the client. The first click after hydration takes 0.52 ms (XON 0.22 ms).
- **Lists:** about the same as React 18. Create takes 43.9 ms, against 16.9 ms for XON. A swap takes 80.1 ms, with React's 997 row moves, against 1.08 ms for XON. Next keeps focus on swap, as React does.
- **10,000 writes:** 12.8 ms at 1x and 48.1 ms at 4x, against 4.54 / 7.87 ms for XON and 7.24 / 16.9 ms for React 18.
- **Navigation (`next/link`):**
  - Repeated: 1.94 ms, against 5.09 ms for XON. This is not the same work. After the first visit, Next serves both pages from its client router cache (about 0.01 requests per navigation). XON and htmx fetch a `no-store` fragment on every click.
  - Warm click: 6.66 ms, against 5.13 ms for XON (³).
  - Cold click: 16.5 ms, against 9.74 ms for XON.
  - With `prefetch={false}`, the first visit of a page takes 14.4–17.2 ms and 1 request; later visits come from the cache at 4.61 ms.
- **Memory:**
  - List page: the heap at start is already 2.41 MB. After 200 create+clear cycles it is 2.96 MB, against 1.58 MB for XON 2.1 and 2.15 MB for React 18. It does not grow from cycle 2 to 200 (−37 KB).
  - Navigation: the heap grows by about 2.6 KB per navigation over 200 navigations, against 198 bytes for XON. I did not investigate this. Next's router cache and history state are likely candidates.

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
| XON 2.1.0 | 2.1.0 | `xon/xon.min.js` |
| XON 2.1.0 boot (engine idle) | 2.1.0 | `xon/xon.boot.min.js`, `xon/parts/xon.engine.min.js` |
| XON 2.1.0 boot (engine on use) | 2.1.0 | `xon/xon.boot.min.js`, `xon/parts/xon.engine.min.js` |
| Alpine.js | 3.17.5 | `alpine.min.js` |
| petite-vue | 0.4.1 (npm) | `petite-vue.iife.js` |
| htmx | 2.0.11 | `htmx.min.js` |
| Vue 3 | 3.5.46 | `vue.global.prod.js` |
| React 18 | 18.3.1 | `react.production.min.js`, `react-dom.production.min.js` |
| Preact 11 + htm | 11.2.0 | `preact/preact.mjs`, `preact/hooks.mjs`, `preact/htm.mjs` |
| Solid 1.9 + solid-js/html | 1.9.20 | `solid/solid.js`, `solid/web.js`, `solid/html.js`, `solid/store.js` |
| Lit 3 | 3.3.3 | `lit/lit/index.js`, `lit/lit/directives/repeat.js`, `lit/reactive-element/reactive-element.js`, `lit/reactive-element/css-tag.js`, `lit/lit-html/lit-html.js`, `lit/lit-element/lit-element.js`, `lit/lit-html/is-server.js`, `lit/lit-html/directives/repeat.js`, `lit/lit-html/directive-helpers.js`, `lit/lit-html/directive.js` |
| XON 2.0.1 (reference) | 2.0.1 | `xon/xon.min.js` |
| Next.js 16.4.6 (static export) | 16.4.6 (React 19.3.0-canary, bundled by Next) | 7 chunks from `_next/static/chunks/` (see `results/bytes.json`) |

XON builds measured: `dist/xon.min.js` of XON 2.1.0, 85119 bytes, SHA-256 `7b26e68008f9d31642efcab39046ed54b1f147a32db2147f4f20033e03187e82` (unchanged from the start to the end of its run); the boot build `dist/xon.boot.min.js` 13167 bytes, SHA-256 `944fbc90a61055f318e3b5107dabff631f36e76a153059d63c4695bff4c36306`, with its engine `dist/parts/xon.engine.min.js` SHA-256 `b723b3db092cc87231f665ff83089de6e8b8b5222551d049de3e38c8802254fe`; and the reference `dist/xon.min.js` of XON 2.0.1, 78159 bytes, SHA-256 `28e530fb02acc400f544f45689e8e072407c9282a6a9d34d8c3ec506952ea4b2`. Each build was copied aside with its parts folder before the run and measured from the copy (`run.js --xon`), so it could not change during the run. XON 2.0.1 was run as `xon` from its own copy just before the full run and stored as `results/xon-prev.json`; the 2.1 builds and every other library come from one full run (`node bench/run.js --port 8291 --xon <copy>/dist/xon.min.js`, 30 min) on the same machine and Chrome.

React is 18.3.1 because React 19 ships no file that runs in a browser without a bundler (the last UMD build is 18.3.1). Solid is the 1.9 line (`v1-latest` on npm) because Solid 2.0 no longer ships the `solid-js/html` tagged templates that make it usable without a compiler. **Svelte 5.59.2: needs a build step (a `.svelte` file must be compiled by `svelte/compiler`) — not measured.** "no library" is plain DOM code: the floor of what the browser costs, not a competitor. Version numbers come from the libraries themselves where they report one (`xon.version`, `Vue.version`, ...), otherwise from the npm package.

## 1. Shipped bytes

What the list page downloaded (recorded by the server), in KB (1 KB = 1,024 bytes). "as loaded" is the file the page loads (the minified build where the package has one); gzip at level 9 and brotli at quality 11 of the same bytes; "readable" is the unminified build of the same code where the package ships one.

| Library | Requests | as loaded KB | gzip -9 KB | brotli -11 KB | readable build KB |
|---|---:|---:|---:|---:|---:|
| no library (plain DOM) | 0 | 0.0 | 0.0 | 0.0 | 0.0 |
| XON 2.1.0 | 1 | 83.1 | 30.0 | 26.7 | 270.3 |
| XON 2.1.0 boot (engine idle) | 2 | 96.6 | 35.7 | 31.8 | - |
| XON 2.1.0 boot (engine on use) | 2 | 96.6 | 35.7 | 31.8 | - |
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
| XON 2.1.0 | `xon.min.js` + `parts/xon.router.min.js` + `parts/xon.request.min.js` | 100.8 | 37.0 | 33.1 |
| XON 2.1.0 boot (engine idle) | `xon.boot.min.js` + `parts/xon.engine.min.js` + `parts/xon.router.min.js` + `parts/xon.request.min.js` | 114.3 | 42.7 | 38.1 |
| XON 2.1.0 boot (engine on use) | `xon.boot.min.js` + `parts/xon.engine.min.js` + `parts/xon.router.min.js` + `parts/xon.request.min.js` | 114.3 | 42.7 | 38.1 |
| htmx | `htmx.min.js` | 51.0 | 16.5 | 14.9 |
| XON 2.0.1 (reference) | `xon.min.js` + `parts/xon.router.min.js` + `parts/xon.request.min.js` | 94.1 | 34.1 | 30.4 |
| Next.js 16.4.6 (static export) | 8 chunks from `_next/static/chunks/` (the router is in the main bundle; one more chunk for the nav layout) | 456.3 | 136.0 | 116.6 |

## 2. Script evaluation + start on an empty page

"script" = from just before the library's `<script>` tag(s) to just after them (compile + run). "start" = from the same point until the library says it is ready on a page with nothing to do (its DOMContentLoaded work done, its scheduler flushed). Milliseconds, median <sub>min–max</sub>.

| Library | script @1x | start @1x | script @4x | start @4x |
|---|---:|---:|---:|---:|
| no library (plain DOM) | 0.34 <sub>0.20–0.60</sub> | 1.76 <sub>0.82–2.54</sub> | 0.14 <sub>0.14–0.59</sub> | 2.56 <sub>2.15–2.82</sub> |
| XON 2.1.0 | 11.3 <sub>7.84–11.9</sub> | 15.8 <sub>10.9–16.4</sub> | 12.4 <sub>11.2–15.3</sub> | 16.7 <sub>16.3–20.0</sub> |
| XON 2.1.0 boot (engine idle) | 2.19 <sub>1.35–5.18</sub> | 2.83 <sub>1.65–6.42</sub> | 5.18 <sub>4.51–5.89</sub> | 6.35 <sub>5.58–7.76</sub> |
| XON 2.1.0 boot (engine on use) | 3.33 <sub>1.77–5.89</sub> | 4.39 <sub>2.28–7.57</sub> | 5.30 <sub>4.29–5.59</sub> | 6.48 <sub>5.25–7.28</sub> |
| Alpine.js | 16.1 <sub>6.17–18.0</sub> | 17.0 <sub>6.45–18.8</sub> | 17.0 <sub>16.5–20.7</sub> | 18.3 <sub>17.6–22.6</sub> |
| petite-vue | 5.22 <sub>3.17–5.42</sub> | 10.2 <sub>6.53–10.5</sub> | 5.92 <sub>5.52–6.84</sub> | 11.2 <sub>10.4–13.2</sub> |
| htmx | 5.25 <sub>3.48–5.43</sub> | 10.8 <sub>7.91–11.2</sub> | 7.07 <sub>6.17–11.0</sub> | 12.6 <sub>11.8–17.0</sub> |
| Vue 3 | 18.5 <sub>4.83–23.5</sub> | 31.7 <sub>8.18–42.6</sub> | 19.6 <sub>18.6–21.7</sub> | 33.0 <sub>32.4–36.8</sub> |
| React 18 | 14.0 <sub>4.49–14.8</sub> | 29.0 <sub>9.02–30.0</sub> | 15.7 <sub>15.2–18.0</sub> | 31.3 <sub>29.4–35.3</sub> |
| Preact 11 + htm | 1.29 <sub>0.44–1.56</sub> | 3.79 <sub>1.71–5.22</sub> | 1.79 <sub>1.58–2.61</sub> | 6.70 <sub>5.37–7.73</sub> |
| Solid 1.9 + solid-js/html | 2.90 <sub>0.81–3.17</sub> | 6.17 <sub>2.06–6.80</sub> | 3.71 <sub>3.08–4.41</sub> | 6.99 <sub>6.28–8.41</sub> |
| Lit 3 | 9.44 <sub>5.96–10.3</sub> | 12.9 <sub>8.04–13.9</sub> | 10.2 <sub>9.78–11.2</sub> | 13.9 <sub>13.1–14.8</sub> |
| XON 2.0.1 (reference) | 9.04 <sub>3.75–14.3</sub> | 13.1 <sub>4.95–18.0</sub> | 12.1 <sub>10.9–12.7</sub> | 16.1 <sub>14.9–17.3</sub> |
| Next.js 16.4.6 (static export) | n/a ² | 86.0 <sub>84.2–97.7</sub> | n/a ² | 276 <sub>271–292</sub> |

## 3. Start-up with 1,000 and 10,000 interactive elements

The page has N buttons with a click handler (in the server HTML, or rendered by the library). "ready" = from before the script tags until the library says it is ready. "1st click" = a `click()` on the LAST button until the handler has run. "all work" = ready + first click + whatever the library had put off for later (XON wires elements in small time slices after it is ready; the harness forces the rest with `xon.flush()` and counts it). Milliseconds.

**N = 1,000**

| Library | ready @1x | 1st click @1x | all work @1x | ready @4x | 1st click @4x | all work @4x |
|---|---:|---:|---:|---:|---:|---:|
| no library (plain DOM) | 2.35 <sub>0.76–2.50</sub> | 0.46 | 2.81 <sub>0.88–2.96</sub> | 2.73 <sub>2.06–4.11</sub> | 0.67 | 3.58 <sub>2.18–5.19</sub> |
| XON 2.1.0 | 15.4 <sub>5.15–16.5</sub> | 0.29 | 21.5 <sub>7.00–22.0</sub> | 18.5 <sub>16.4–19.7</sub> | 0.53 | 24.2 <sub>21.9–29.9</sub> |
| XON 2.1.0 boot (engine idle) | 5.83 <sub>5.57–6.61</sub> | 0.22 | 9.55 <sub>8.13–11.4</sub> | 6.66 <sub>5.68–9.96</sub> | 0.08 | 12.2 <sub>11.5–15.8</sub> |
| XON 2.1.0 boot (engine on use) | 5.56 <sub>2.05–5.99</sub> | 35.8 | 46.1 <sub>17.4–46.8</sub> | 7.11 <sub>5.71–7.49</sub> | 31.7 | 44.2 <sub>40.9–50.4</sub> |
| Alpine.js | 64.7 <sub>60.0–66.4</sub> | 0.28 | 64.9 <sub>60.3–66.6</sub> | 106 <sub>102–126</sub> | 1.10 | 107 <sub>104–127</sub> |
| petite-vue | 36.5 <sub>34.7–38.2</sub> | 0.28 | 36.7 <sub>35.0–38.5</sub> | 41.1 <sub>38.6–51.8</sub> | 0.56 | 42.0 <sub>39.0–52.6</sub> |
| htmx | 58.8 <sub>53.8–130</sub> | 1.75 | 60.4 <sub>55.5–132</sub> | 101 <sub>98.3–110</sub> | 6.97 | 108 <sub>106–117</sub> |
| Vue 3 | 78.5 <sub>52.6–148</sub> | 0.30 | 78.7 <sub>52.9–149</sub> | 192 <sub>183–219</sub> | 1.32 | 193 <sub>184–220</sub> |
| React 18 | 48.3 <sub>15.4–54.3</sub> | 1.43 | 49.8 <sub>16.8–55.4</sub> | 60.5 <sub>58.3–75.7</sub> | 5.68 | 66.5 <sub>62.7–80.7</sub> |
| Preact 11 + htm | 37.4 <sub>36.1–39.7</sub> | 0.20 | 37.7 <sub>36.3–40.0</sub> | 39.6 <sub>37.3–50.1</sub> | 0.79 | 40.1 <sub>38.4–50.9</sub> |
| Solid 1.9 + solid-js/html | 30.9 <sub>30.7–33.9</sub> | 0.42 | 31.3 <sub>31.1–34.7</sub> | 37.7 <sub>31.2–40.8</sub> | 1.51 | 39.2 <sub>32.2–42.6</sub> |
| Lit 3 | 39.3 <sub>33.1–40.7</sub> | 0.18 | 39.4 <sub>33.3–41.2</sub> | 43.8 <sub>38.8–51.7</sub> | 0.16 | 44.2 <sub>38.9–51.8</sub> |
| XON 2.0.1 (reference) | 17.9 <sub>12.2–31.3</sub> | 5.60 | 41.0 <sub>25.6–51.5</sub> | 39.2 <sub>31.2–43.7</sub> | 10.5 | 72.9 <sub>64.8–76.0</sub> |
| Next.js 16.4.6 (static export) | 105 <sub>80.8–111</sub> | 0.55 | 106 <sub>81.4–112</sub> | 316 <sub>310–399</sub> | 2.52 | 319 <sub>313–402</sub> |

**N = 10,000**

| Library | ready @1x | 1st click @1x | all work @1x | ready @4x | 1st click @4x | all work @4x |
|---|---:|---:|---:|---:|---:|---:|
| no library (plain DOM) | 2.51 <sub>2.31–2.64</sub> | 0.46 | 2.97 <sub>2.73–3.08</sub> | 2.76 <sub>2.40–4.06</sub> | 0.70 | 3.68 <sub>2.69–4.57</sub> |
| XON 2.1.0 | 21.3 <sub>10.1–25.4</sub> | 0.22 | 37.6 <sub>31.8–42.2</sub> | 19.4 <sub>18.4–38.1</sub> | 0.46 | 62.6 <sub>56.5–77.3</sub> |
| XON 2.1.0 boot (engine idle) | 5.53 <sub>5.47–5.68</sub> | 0.09 | 15.3 <sub>14.8–15.7</sub> | 5.99 <sub>5.71–12.9</sub> | 0.20 | 52.4 <sub>42.7–79.5</sub> |
| XON 2.1.0 boot (engine on use) | 5.64 <sub>5.40–5.83</sub> | 25.0 | 40.4 <sub>37.7–41.1</sub> | 6.63 <sub>5.52–7.74</sub> | 63.9 | 109 <sub>102–159</sub> |
| Alpine.js | 182 <sub>175–189</sub> | 0.26 | 182 <sub>175–189</sub> | 632 <sub>582–700</sub> | 1.31 | 633 <sub>583–701</sub> |
| petite-vue | 78.7 <sub>76.0–88.6</sub> | 0.15 | 78.8 <sub>76.1–88.8</sub> | 202 <sub>176–209</sub> | 0.80 | 203 <sub>177–209</sub> |
| htmx | 194 <sub>184–197</sub> | 1.56 | 196 <sub>186–199</sub> | 697 <sub>661–783</sub> | 7.36 | 704 <sub>669–791</sub> |
| Vue 3 | 271 <sub>263–289</sub> | 0.34 | 271 <sub>264–290</sub> | 955 <sub>920–1046</sub> | 0.82 | 955 <sub>921–1047</sub> |
| React 18 | 71.3 <sub>37.7–74.6</sub> | 1.53 | 73.2 <sub>39.3–78.3</sub> | 172 <sub>153–199</sub> | 4.40 | 179 <sub>159–203</sub> |
| Preact 11 + htm | 86.2 <sub>66.2–107</sub> | 0.17 | 86.4 <sub>66.4–107</sub> | 204 <sub>182–236</sub> | 0.69 | 204 <sub>183–237</sub> |
| Solid 1.9 + solid-js/html | 58.5 <sub>52.9–61.4</sub> | 0.33 | 58.8 <sub>54.5–61.7</sub> | 93.9 <sub>90.9–129</sub> | 1.42 | 100 <sub>92.0–132</sub> |
| Lit 3 | 82.3 <sub>78.2–91.3</sub> | 0.14 | 82.4 <sub>78.3–91.4</sub> | 194 <sub>183–209</sub> | 0.56 | 195 <sub>184–210</sub> |
| XON 2.0.1 (reference) | 67.1 <sub>63.7–73.1</sub> | 2.42 | 107 <sub>104–118</sub> | 157 <sub>139–175</sub> | 10.6 | 325 <sub>296–331</sub> |
| Next.js 16.4.6 (static export) | 155 <sub>152–158</sub> | 0.52 | 156 <sub>152–158</sub> | 512 <sub>502–570</sub> | 2.19 | 514 <sub>504–572</sub> |

**XON 2.1 boot build: when the engine arrives.** "ready" above is the boot file running with the page's calls queued. For the idle engine, the harness waits for the engine before the first click ("engine wait", wall-clock from ready until the engine ran and started); for the engine on use, nothing loads until the click, so "1st click" includes fetching, running and starting the engine and the queued click. Milliseconds, median <sub>min–max</sub>.

| Page | engine wait, idle @1x | 1st click, on use @1x | engine wait, idle @4x | 1st click, on use @4x |
|---|---:|---:|---:|---:|
| 1,000 buttons | 33.4 <sub>31.2–35.1</sub> | 35.8 <sub>13.6–37.3</sub> | 28.6 <sub>27.4–30.0</sub> | 31.7 <sub>28.8–36.1</sub> |
| 10,000 buttons | 22.5 <sub>18.6–24.2</sub> | 25.0 <sub>22.7–25.7</sub> | 61.0 <sub>51.6–79.8</sub> | 63.9 <sub>58.1–78.0</sub> |

On the start-up pages the boot build with the engine on use downloads only the boot file (5.4 KB gzip) until the first click; the list, writes and navigation pages need the engine at once, so section 1 counts boot + engine for both boot rows.

## 4. List operations on 1,000 rows

js-framework-benchmark style operations on a keyed list. Time = script time from the call until the library has updated the DOM (its promise / flush resolved), without layout or paint. Milliseconds.

**CPU 1x**

| Library | create 1,000 | replace all | update every 10th | swap 2 rows | remove 1 | append 1,000 | clear |
|---|---:|---:|---:|---:|---:|---:|---:|
| no library (plain DOM) | 29.0 | 20.1 | 0.65 | 0.38 | 0.12 | 11.2 | 14.7 |
| XON 2.1.0 | 16.9 | 19.3 | 1.35 | 1.08 | 0.54 | 10.0 | 14.2 |
| XON 2.1.0 boot (engine idle) | 15.1 | 18.6 | 1.38 | 1.24 | 0.54 | 10.1 | 14.2 |
| XON 2.1.0 boot (engine on use) | 15.8 | 18.2 | 1.29 | 1.13 | 0.64 | 10.0 | 14.3 |
| Alpine.js | 269 | 233 | 36.4 | 16.7 | 26.7 | 263 | 46.5 |
| petite-vue | 104 | 100 | 1.29 | 26.2 | 38.1 | 97.4 | 29.1 |
| htmx | 158 | 186 | 35.6 | 1.54 | 0.69 | 103 | 138 |
| Vue 3 | 32.1 | 34.0 | 10.2 | 9.49 | 7.00 | 26.1 | 20.9 |
| React 18 | 44.3 | 46.2 | 6.81 | 79.8 | 1.08 | 25.1 | 28.6 |
| Preact 11 + htm | 56.5 | 43.8 | 11.5 | 9.39 | 8.30 | 23.5 | 20.1 |
| Solid 1.9 + solid-js/html | 37.3 | 30.1 | 1.61 | 4.00 | 6.62 | 15.0 | 14.8 |
| Lit 3 | 43.9 | 66.3 | 3.66 | 2.76 | 1.12 | 20.9 | 599 |
| XON 2.0.1 (reference) | 28.7 | 25.9 | 8.05 | 4.84 | 3.42 | 19.1 | 15.9 |
| Next.js 16.4.6 (static export) | 43.9 | 47.6 | 8.29 | 80.1 | 1.82 | 26.6 | 28.4 |

**CPU 4x**

| Library | create 1,000 | replace all | update every 10th | swap 2 rows | remove 1 | append 1,000 | clear |
|---|---:|---:|---:|---:|---:|---:|---:|
| no library (plain DOM) | 44.9 | 76.0 | 1.79 | 1.06 | 0.72 | 43.0 | 59.0 |
| XON 2.1.0 | 47.4 | 86.1 | 3.40 | 2.85 | 2.17 | 39.5 | 59.3 |
| XON 2.1.0 boot (engine idle) | 47.6 | 70.6 | 3.49 | 2.98 | 2.39 | 38.2 | 58.2 |
| XON 2.1.0 boot (engine on use) | 45.9 | 83.4 | 3.39 | 3.06 | 1.99 | 38.8 | 57.9 |
| Alpine.js | 1126 | 973 | 10.6 | 69.3 | 119 | 996 | 182 |
| petite-vue | 378 | 403 | 5.11 | 109 | 161 | 429 | 113 |
| htmx | 604 | 833 | 160 | 5.41 | 2.67 | 471 | 586 |
| Vue 3 | 128 | 140 | 35.9 | 29.5 | 27.3 | 122 | 85.3 |
| React 18 | 159 | 191 | 23.1 | 338 | 5.10 | 107 | 118 |
| Preact 11 + htm | 147 | 175 | 37.2 | 38.8 | 32.1 | 103 | 78.3 |
| Solid 1.9 + solid-js/html | 95.3 | 117 | 4.56 | 11.0 | 20.9 | 62.8 | 60.7 |
| Lit 3 | 108 | 284 | 10.8 | 8.10 | 4.46 | 90.5 | 2763 |
| XON 2.0.1 (reference) | 82.8 | 101 | 28.4 | 14.2 | 15.1 | 91.3 | 66.3 |
| Next.js 16.4.6 (static export) | 173 | 196 | 26.4 | 363 | 6.25 | 111 | 120 |

DOM mutations per operation (MutationObserver on the `<tbody>`, CPU 1x, median). rows c/m/r = rows created / moved / removed; text = text writes; attr = attribute writes; other = other node inserts/removals inside rows. An update of every 10th row needs 100 text writes; a swap needs 2 moves.

| Library (rows c/m/r · text · attr · other) | create 1,000 | replace all | update every 10th | swap 2 rows | remove 1 | append 1,000 | clear |
|---|---:|---:|---:|---:|---:|---:|---:|
| no library (plain DOM) | 1000/0/0 · 0 · 0 · 0 | 1000/0/1000 · 0 · 0 · 0 | 0/0/0 · 100 · 0 · 0 | 0/2/0 · 0 · 0 · 0 | 0/0/1 · 0 · 0 · 0 | 1000/0/0 · 0 · 0 · 0 | 0/0/1999 · 0 · 0 · 0 |
| XON 2.1.0 | 1000/0/0 · 0 · 0 · 0 | 1000/0/1000 · 0 · 0 · 0 | 0/0/0 · 100 · 0 · 0 | 0/2/0 · 0 · 0 · 0 | 0/0/1 · 0 · 0 · 0 | 1000/0/0 · 0 · 0 · 0 | 0/0/1999 · 0 · 0 · 0 |
| XON 2.1.0 boot (engine idle) | 1000/0/0 · 0 · 0 · 0 | 1000/0/1000 · 0 · 0 · 0 | 0/0/0 · 100 · 0 · 0 | 0/2/0 · 0 · 0 · 0 | 0/0/1 · 0 · 0 · 0 | 1000/0/0 · 0 · 0 · 0 | 0/0/1999 · 0 · 0 · 0 |
| XON 2.1.0 boot (engine on use) | 1000/0/0 · 0 · 0 · 0 | 1000/0/1000 · 0 · 0 · 0 | 0/0/0 · 100 · 0 · 0 | 0/2/0 · 0 · 0 · 0 | 0/0/1 · 0 · 0 · 0 | 1000/0/0 · 0 · 0 · 0 | 0/0/1999 · 0 · 0 · 0 |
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
| XON 2.1.0 | yes | row + value kept, focus lost | yes | yes |
| XON 2.1.0 boot (engine idle) | yes | row + value kept, focus lost | yes | yes |
| XON 2.1.0 boot (engine on use) | yes | row + value kept, focus lost | yes | yes |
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
| no library (plain DOM) | 2.16 <sub>1.71–5.93</sub> | 2.68 <sub>1.83–4.08</sub> |
| XON 2.1.0 | 4.54 <sub>4.10–5.13</sub> | 7.87 <sub>7.01–12.2</sub> |
| XON 2.1.0 boot (engine idle) | 7.43 <sub>4.21–8.99</sub> | 14.1 <sub>12.9–20.5</sub> |
| XON 2.1.0 boot (engine on use) | 6.74 <sub>6.21–8.24</sub> | 14.9 <sub>13.2–17.3</sub> |
| Alpine.js | 73.9 <sub>72.4–88.1</sub> | 302 <sub>288–344</sub> |
| petite-vue | 49.0 <sub>44.2–50.8</sub> | 145 <sub>136–214</sub> |
| htmx | n/a | n/a |
| Vue 3 | 11.6 <sub>10.1–13.1</sub> | 35.9 <sub>34.7–48.4</sub> |
| React 18 | 7.24 <sub>4.99–12.9</sub> | 16.9 <sub>15.1–33.7</sub> |
| Preact 11 + htm | 8.38 <sub>7.28–9.44</sub> | 10.4 <sub>8.42–12.6</sub> |
| Solid 1.9 + solid-js/html | 15.6 <sub>13.4–17.7</sub> | 18.6 <sub>17.9–21.3</sub> |
| Lit 3 | 7.46 <sub>6.11–10.7</sub> | 6.63 <sub>5.37–7.17</sub> |
| XON 2.0.1 (reference) | 12.1 <sub>8.19–21.6</sub> | 26.0 <sub>24.9–35.0</sub> |
| Next.js 16.4.6 (static export) | 12.8 <sub>11.7–15.2</sub> | 48.1 <sub>43.8–74.5</sub> |

## 6. In-site navigation

Only XON (`data-instant` / router part) and htmx (`hx-boost`) have this built in; for the others it is n/a (a router would be another package). Next.js has it through `next/link` (client-side navigation between two exported pages; the layout with `<nav>` and `<main>` stays); see notes ³ ⁴ in the summary. The fragment is a section with 20 buttons in the library's idiom; the scenario checks that a button in the new content works. "repeated" = median / p95 of 200 clicks alternating between two links (fragments not cacheable), per page. "cold" = first click on an un-visited link (cacheable answer). "warm" = click after the pointer rested on the link for 400 ms × throttle (XON asks for the page while the pointer rests; plain htmx does not, the htmx `preload` extension does). Milliseconds, local server (no network latency).

| Library | repeated median | repeated p95 | requests / nav | cold click | warm click | prefetch requests on hover |
|---|---:|---:|---:|---:|---:|---:|
| XON 2.1.0 @1x | 5.09 | 6.57 | 1.00 | 9.74 | 5.13 | 1 |
| XON 2.1.0 @4x | 14.4 | 18.0 | 1.00 | 33.7 | 8.48 | 1 |
| XON 2.1.0 boot (engine idle) @1x | 5.13 | 6.35 | 1.00 | 10.5 | 4.87 | 1 |
| XON 2.1.0 boot (engine idle) @4x | 13.0 | 15.5 | 1.00 | 34.1 | 8.84 | 1 |
| XON 2.1.0 boot (engine on use) @1x | 5.08 | 6.31 | 1.00 | 9.82 | 4.85 | 1 |
| XON 2.1.0 boot (engine on use) @4x | 13.2 | 15.5 | 1.00 | 33.5 | 8.29 | 1 |
| htmx @1x | 5.38 | 7.00 | 1.00 | 10.3 | not prefetched: 13.1 | 0 |
| htmx + preload ext @1x |  |  |  | 10.8 | 12.1 | 1 |
| htmx @4x | 18.1 | 23.4 | 1.00 | 33.0 | not prefetched: 15.8 | 0 |
| htmx + preload ext @4x |  |  |  | 32.0 | 15.7 | 1 |
| XON 2.0.1 (reference) @1x | 5.41 | 7.00 | 1.00 | 12.1 | 6.33 | 1 |
| XON 2.0.1 (reference) @4x | 14.7 | 18.4 | 1.00 | 42.6 | 9.99 | 1 |
| Next.js 16.4.6 (static export) @1x | 1.94 | 3.44 | 0.01 ⁴ | 16.5 | 6.66 (prefetched at page load) ³ | 0 |
| Next.js 16.4.6 (static export) @4x | 12.7 | 16.4 | 0.01 ⁴ | 67.1 | 14.6 (prefetched at page load) ³ | 0 |
| Next.js 16.4.6, `prefetch={false}` @1x | 4.61 | 6.15 | 0.015 ⁴ | 14.4 | not prefetched: 17.2 | 0 |
| Next.js 16.4.6, `prefetch={false}` @4x | 19.1 | 24.3 | 0.015 ⁴ | 52.7 | not prefetched: 22.2 | 0 |

Leak check over 200 navigations (1x): XON 2.1.0: heap slope 198 bytes per navigation, DOM node growth 0.00 over 180 navigations; XON 2.1.0 boot (engine idle): heap slope 198 bytes per navigation, DOM node growth 0.00 over 180 navigations; XON 2.1.0 boot (engine on use): heap slope 198 bytes per navigation, DOM node growth 0.00 over 180 navigations; htmx: heap slope 234 bytes per navigation, DOM node growth 0.00 over 180 navigations; XON 2.0.1 (reference): heap slope 394 bytes per navigation, DOM node growth 0.00 over 180 navigations; Next.js 16.4.6 (static export): heap slope 2,568 bytes per navigation (`prefetch={false}`: 3,033), DOM node growth 0.00 over 180 navigations.

## 7. Memory

JS heap (`Runtime.getHeapUsage` after two forced garbage collections) on the list page: at start, after 2 create(1,000 rows) + clear cycles, and after 200 cycles (Lit: 30, see below). CPU 1x, median of 5 pages (Lit: 3). MB = 1,048,576 bytes.

| Library | cycles | heap at start MB | after 2 cycles MB | after all cycles MB | growth 2→all KB | bytes / cycle (2nd half) |
|---|---:|---:|---:|---:|---:|---:|
| no library (plain DOM) | 200 | 1.09 | 1.16 | 1.16 | -2.6 | 21.0 |
| XON 2.1.0 | 200 | 1.40 | 1.54 | 1.58 | 42.8 | -221 |
| XON 2.1.0 boot (engine idle) | 200 | 1.44 | 1.58 | 1.62 | 38.3 | -265 |
| XON 2.1.0 boot (engine on use) | 200 | 1.44 | 1.58 | 1.62 | 38.0 | -269 |
| Alpine.js | 200 | 1.27 | 1.82 | 2.20 | 386.2 | 248 |
| petite-vue | 200 | 1.17 | 1.63 | 2.97 | 1374.9 | 116 |
| htmx | 200 | 1.18 | 1.42 | 1.46 | 44.3 | 118 |
| Vue 3 | 200 | 1.63 | 2.00 | 3.03 | 1059.2 | -500 |
| React 18 | 200 | 1.37 | 1.99 | 2.15 | 159.8 | 145 |
| Preact 11 + htm | 200 | 1.18 | 1.31 | 1.35 | 43.5 | 55.0 |
| Solid 1.9 + solid-js/html | 200 | 1.27 | 1.53 | 1.59 | 57.1 | 157 |
| Lit 3 | **30** | 1.22 | 1.37 | 1.84 | 485.4 | 16686 |
| XON 2.0.1 (reference) | 200 | 1.34 | 1.51 | 2.05 | 549.2 | -236 |
| Next.js 16.4.6 (static export) | 200 | 2.41 | 2.99 | 2.96 | -36.8 | 238 |

Idle cost on the 1,000-button page (listeners counted by wrapping `addEventListener`, timers by wrapping `setInterval` / `setTimeout` / `requestAnimationFrame`; the wrappers cost time, so these pages are not timed):

| Library | listeners on elements | listeners on document/window | intervals running | timer callbacks during 1 s idle, above the no-library page (18, the harness itself) |
|---|---:|---:|---:|---:|
| no library (plain DOM) | 1 | 1 | 0 | 0 |
| XON 2.1.0 | 1 | 14 | 0 | 1 |
| XON 2.1.0 boot (engine idle) | 2 | 21 | 0 | 1 |
| XON 2.1.0 boot (engine on use) | 2 | 21 | 0 | 1 |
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

## XON's own speed budget (`tests/budget.json`)

Two sources: (a) XON's own test, `tests/browser/budget.test.js` on the production core (`XON_BUILD=min`; it times differently from this harness, e.g. evaluation from a blob after the page has loaded), and (b) the closest number from this harness at 1x. The test fails only above "limit" (where no limit is given: target × 2).

The two kinds of number are not the same thing. The budget test's `evalEmptyMs` and `startup10kMs` evaluate a SECOND copy of the core from a blob on a page that has already loaded and started XON (so the browser may reuse compiled code, and the 10,000 elements are already on the page); they are not a cold start. The cold numbers are this harness's: section 2 and section 3 (N = 10,000). The budget test's list budgets (`create1kRowsMs`, `append1kRowsMs`, `replace1kRowsMs`, `updateEvery10thMs`) use its own small rows, warm, in one page; this harness uses the 4-cell table rows of section 4 (two links with handlers and an input per row), each operation timed once per fresh page.

| Budget | target | limit | XON test (min build) | this harness @1x | within target? |
|---|---:|---:|---:|---:|---:|
| `coreGzipBytes` | 15360 | 30720 | 30700 bytes | 30700 bytes | no (under limit) |
| `evalEmptyMs` | 2 | 4 | 3.8 ms | script 11.3 / start 15.8 ms | no (under limit) |
| `startup10kMs` | 5 | 10 | 3.9 ms | ready 21.3 / all work 37.6 ms | yes |
| `writes10kx100Ms` | 3 | 6 | 1 ms | 4.54 ms | yes |
| `create1kRowsMs` | 4 | 8 | 3.1 ms | 16.9 ms (4-cell rows) | yes |
| `updateEvery10thTextWrites` | 100 | 100 | 100 writes | 100 writes | yes |
| `updateEvery10thMoves` | 0 | 0 | 0 moves | 0.00 moves | yes |
| `swapMoves` | 2 | 2 | 2 moves | 2.00 moves | yes |
| `warmNavigationMs` | 50 | 100 | not run | warm 5.13 / repeated 5.09 ms | - |
| `idleTimers` | 0 | 0 | 0 timers | 0 intervals | yes |
| `resumeStartupWork` | 0 | 0 | 0 effects | - (not in this harness) | yes |
| `append1kRowsMs` | 4 | 8 | 3.6 ms | 10.0 ms (4-cell rows) | yes |
| `replace1kRowsMs` | 5 | 10 | 3.6 ms | 19.3 ms (4-cell rows) | yes |
| `updateEvery10thMs` | 0.6 | 1.5 | 0.4 ms | 1.35 ms (4-cell rows) | yes |
| `memory200CyclesBytes` | 262144 | 524288 | 174044 bytes | growth start→200 cycles 190220 bytes (medians); heap after 200 cycles 1654872 bytes | yes |
| `swap1kMs` | 0.5 | 1.5 | 0.4 ms | - | yes |
| `remove1kMs` | 0.5 | 1.5 | 0.3 ms | - | yes |
| `firstClick10kMs` | 0.5 | 1.5 | 0.2 ms | - | yes |
| `bootGzipBytes` | 4096 | 6144 | 5573 bytes | - | no (under limit) |
| `engineGzipBytes` | 30720 | 31232 | 30975 bytes | - | no (under limit) |
| `bootEvalEmptyMs` | 0.5 | 1.5 | 0.7 ms | - | no (under limit) |
| `bootFirstClickIdleMs` | 0.5 | 1.5 | 0.2 ms | - | yes |
| `bootFirstClickColdMs` | 40 | 120 | 34.1 ms | - | yes |

## Re-running

```text
NODE_PATH=<folder with playwright> node bench/run.js --runs 7 --throttle 1,4 --port 8281 [--xon <copy of the XON folder>/dist/xon.min.js]
node bench/bytes.js --pkgs <folder with the extracted npm tarballs> [--xondir <copy of the XON folder>]
XON_TEST_PORT=8288 XON_BUILD=min [XON_MIN=<copy>/dist/xon.min.js] node tests/browser/budget.test.js > bench/results/budget-test.txt
node bench/report.js
```

Library files are in `bench/lib/` (byte-identical to the npm tarballs of the versions above; licenses in `bench/lib/licenses/`). Last full command: `node bench/run.js --port 8291 --xon dist/xon.min.js --no-report` (30 min), preceded by `node bench/run.js --libs xon --runs 7 --throttle 1,4 --port 8291 --xon <2.0.1 copy>/dist/xon.min.js --no-report` (saved as `results/xon-prev.json`). Bytes: `node bench/bytes.js --pkgs <tarballs> --xondir <copy>` once per build. Budget: `budget-test.txt` holds the min-build budget test and the budget lines of `XON_BUILD=boot node tests/browser/boot.test.js`.

Next.js (needs Node and npm only to rebuild; the built `out/` is in the folder): `cd bench/scenarios/nextjs/app-src && npm ci && npx next build && rm -rf ../out && cp -r out ../out`, then `node bench/run.js --libs nextjs --runs 7 --throttle 1,4 --no-report`, `node bench/run.js --libs nextjs-noprefetch --only nav,warm,download --runs 7 --throttle 1,4 --no-report` (its nav/warm configs were merged into `results/nextjs.json` as `*-noprefetch`), and `node bench/scenarios/nextjs/bytes-next.js` (adds the `nextjs:*` entries to `results/bytes.json`). `bench/report.js` lists Next.js in every table; the Next.js notes above are hand-written.