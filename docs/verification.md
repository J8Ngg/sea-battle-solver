# Verification record

See the [December 2026 review](product-reevaluation.md#evidence-and-limits) for the current release candidate. The original October results below remain historical.

Local implementation checked October 11, 2026. Node v24.21.0, npm 12.0.2, Linux, Intel Core i7-13700F.

| Command / check | Observed result |
|---|---|
| `npm install` | Completed; 240 packages audited at initial setup, zero reported vulnerabilities. |
| `npm ci && npm run check` | Clean lockfile reinstall, then all types, lint, tests, and production build passed. |
| `npm run typecheck` | Passed with strict TypeScript and unused-variable checks. |
| `npm run lint` | Passed ESLint and React hook dependency rules. |
| `npm test` | Follow-up: 65 tests passed in 10 files; initial implementation had 44 in 6 files. |
| `npm run build` | Successful production bundle with `/sea-battle-solver/` base and a separate solver worker. |
| `npm run test:e2e` | Follow-up: all 28 scenarios passed, 14 Chromium and 14 WebKit; isolated WebKit libraries described below. |
| `npm run test:update` | Chromium and WebKit passed waiting-update, old-tab preservation, next-launch activation, obsolete-cache cleanup, offline fresh-worker execution, and retained game/preferences. |
| `npm run benchmark:full` | 10,000 complete games on 2,000 shared boards; 625,378 decisions; 0 illegal recommendations, 0 consistency failures, 0 deeper-budget retries. |
| `npm run measure:workers -- http://127.0.0.1:4175/sea-battle-solver/` | 600 measured fresh-worker samples across both browsers, three positions and two budgets, after 5 warm-ups per row. Raw data and environment retained. |
| `npm run screenshots -- http://127.0.0.1:4175/sea-battle-solver/` | Captured 390 px mobile, 320 px large-picker, and 1200 px desktop demonstration pages. |
| Alternate base path | Follow-up: built with `VITE_BASE_PATH=/alternate-path/`; entry/restore and offline shell/worker tests passed in both engines (4 scenarios), as did both update-lifecycle checks. Restored the default build afterward. |

Initial checks caught and corrected a TypeScript hook return type, test selectors that included aria-hidden symbols, and a real offline cache issue caused by `Vary: Origin`. The final offline test reloads the production shell with the network disabled and executes a newly created solver worker. The test does not merely use already-loaded JavaScript.

The follow-up first reproduced a genuine batched-event history overwrite with a failing regression; the pure reducer fixes it. Test-development failures also caught exact-label selectors that included select-option text (now role-based), an input test that omitted reselecting a row after a completed shot, and an update assertion comparing JSON property order instead of decoded data. Final passing suites use the corrected assertions. No production solver mathematics were changed.

The update test serves the real production build with two fixture revisions of the shell marker and service-worker cache identity. It tests update lifecycle/cache separation, not arbitrary future schema migrations or physical iOS installation. The GitHub Actions workflow includes it; the expensive full benchmark and measurement runs remain separate from CI.

## Test coverage

- All coordinate round trips, edges, straight contiguous geometry, singleton orientation counts.
- Bent/out-of-bounds/overlapping/touching/diagonal ships and excess inventory rejected.
- Explicit H4–H7 halo, B5 singleton undo and shared-halo preservation.
- D3/C3/D4 target case, H6/H7 orientation, J2 bottom-edge symmetry.
- Independent array-based exhaustive oracle: repeated-length counting and exact cell marginals for multiple small fleets and rule flags.
- Conditional hit coverage, inventory/mask invariants, forced hits, no false certainty from rounding, and infeasible states.
- Exact information-gain feedback partitions and a position where that strategy selects a different shot from hit ranking.
- A tiny budget returns unresolved rather than fabricating probabilities or declaring infeasibility.
- Complete 10×10 seeded simulations for all five agents, with no duplicate/forbidden shots and turn-end accounting.
- Corrupt/unknown saves preserved for recovery; v0 migration, invalid schema rejection, storage failure, history round trips.
- A response arriving from a terminated worker cannot replace a newer calculation.
- UI entry, sink confirmation, precise conflict messaging, restore and corruption recovery.
- Browser end-to-end: connected sink, reopening/correction, undo/redo, refresh, last-ship completion, contradiction correction, 320 px viewport, keyboard navigation, theme change, rapid entry/cancellation, and offline restart.
- Batched quick entry and repeated Undo; reducer validation failures preserve an editable sink draft; reopen/clear/undo recomputes exclusions.
- Row/column selection correction and sink workflow at 320/375/390 px; all picker targets at least 44×44 px, no horizontal overflow, quick-entry path retained.
- All four preferences survive reload/New game/Undo; invalid/outdated values default safely without discarding game data.
- Requested-vs-used strategy metadata; exact vs heuristic heatmap scope; no fabricated probabilities/certificates on incomplete or contradictory positions.
- Preference/budget changes invalidate old worker replies/errors; simulated page-hide and browser-tab return preserve editable observations.
- Sample standard deviation, quantile interpolation, deterministic bootstrap, paired seed matching and invalid-pair rejection.

## Browser host compatibility

Playwright 1.64.0 downloaded Chromium 156 and WebKit 27.2. This host is not a supported Playwright Ubuntu image. Chromium ran directly. WebKit initially could not launch because the host lacked Ubuntu's `libicu74`, `libxml2.so.2`, and `libjpeg.so.8` ABI versions.

For local verification only, the official Ubuntu Noble packages were downloaded, checked against SHA256 values in Ubuntu's package index, and extracted under `/tmp/sea-battle-webkit.50qeOt/runtime`; no system package installation or existing website change was made. Their shared libraries were provided through `LD_PRELOAD` for the WebKit test command because the bundled launcher overwrites `LD_LIBRARY_PATH`. The follow-up reused those libraries for all 14 WebKit E2E scenarios, update verification, and worker measurements. The temporary directory is not part of the project or deployment.

On a supported Linux host, `npx playwright install --with-deps chromium webkit` supplies the normal dependencies. The GitHub Actions workflow uses that approach on Ubuntu. For Chromium-only local checks on this host, run `npm run test:e2e -- --project=chromium-mobile`.

Browser tests emulate an iPhone 13 viewport/user-agent/touch environment, additionally testing 320 and 375 px widths. They are **not physical iPhone tests**. Actual Messages/Safari switching, iOS storage eviction, Home Screen install/update behavior, real-device latency, and the current GamePigeon rules remain [manual verification items](follow-up.md#manual-iphone-checklist). No GitHub Actions run or public deployment is claimed.

## Recorded performance limits

See [expanded benchmark results](../benchmarks/results/expanded/README.md) and its raw JSON for counts, confidence intervals, timing percentiles, and process memory. Exact small-board validation checked 480 marginals across 32 states with zero absolute error. The expanded run's 10,000-board generator diagnostic had maximum marginal error 0.0064 against exhaustive truth (initial run: 0.0072). Source and board-set SHA256 values were independently rechecked after the run; no expanded board seed overlaps the initial evaluation seeds. These do not establish optimal play or infer an opponent's strategy.

The [browser performance report](performance.md) separates worker calculation from startup/message round trip. All 600 measured workers allowed a main-thread timer to run; this is not a frame-rate or real-device responsiveness guarantee. No CPU throttling or actual iPhone was used.
