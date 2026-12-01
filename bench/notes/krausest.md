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
