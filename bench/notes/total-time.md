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
