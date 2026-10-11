# Browser worker measurements

Measured 2026-10-11T12:02:01.414Z on 13th Gen Intel(R) Core(TM) i7-13700F, linux, Node v24.21.0. Real Chromium/WebKit on desktop hardware with a 390 px iPhone viewport; **not physical iPhone performance**. No CPU throttling. Production module worker; 5 warm-ups then 50 new workers per row. Asset caches warm. Strategy: information gain. Budgets match the UI, including 700/2500 ms cooperative caps. Solver timing excludes worker startup; round trip includes startup, messaging, and result delivery, but not React paint.

| Browser | Position | Branch budget | Solver p50 / p95 ms | Round trip p50 / p95 ms | Main-thread heartbeat observed |
|---|---|---:|---:|---:|---:|
| chromium 156.0.8078.4 | opening | 8000 | 10.65 / 15.41 | 18.10 / 26.93 | 50/50 |
| chromium 156.0.8078.4 | opening | 80000 | 14.15 / 20.04 | 18.30 / 25.46 | 50/50 |
| chromium 156.0.8078.4 | targeting | 8000 | 8.95 / 14.62 | 18.10 / 27.53 | 50/50 |
| chromium 156.0.8078.4 | targeting | 80000 | 10.70 / 16.09 | 14.80 / 20.63 | 50/50 |
| chromium 156.0.8078.4 | exact | 8000 | 2.95 / 3.61 | 15.00 / 18.30 | 50/50 |
| chromium 156.0.8078.4 | exact | 80000 | 3.10 / 3.80 | 13.75 / 19.81 | 50/50 |
| webkit 27.2 | opening | 8000 | 8.00 / 11.55 | 10.00 / 14.00 | 50/50 |
| webkit 27.2 | opening | 80000 | 20.00 / 23.55 | 23.00 / 25.55 | 50/50 |
| webkit 27.2 | targeting | 8000 | 7.00 / 12.10 | 10.00 / 16.00 | 50/50 |
| webkit 27.2 | targeting | 80000 | 13.00 / 15.55 | 15.00 / 18.00 | 50/50 |
| webkit 27.2 | exact | 8000 | 5.00 / 8.55 | 11.00 / 15.55 | 50/50 |
| webkit 27.2 | exact | 80000 | 5.00 / 7.55 | 13.00 / 16.55 | 50/50 |

A main-thread timer ran during each sampled worker; this checks thread separation, not frame rate or touch latency. Rapid input and cancellation are separately covered by browser/regression tests. These three deterministic positions are not a worst-case performance bound. Reproduce with a production preview running: `npm run measure:workers -- http://127.0.0.1:4175/sea-battle-solver/`. WebKit needs supported system dependencies; see verification notes. [Raw timings](performance.json).
