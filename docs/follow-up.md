# Follow-up implementation report

October 11, 2026. This improves the existing application; no framework replacement, backend, account, new dependency, algorithm tuning, remote repository, push, or deployment.

## Implemented improvements and bugs

- Optional large row/column controls preserve the monochrome board and rapid-entry workflow. Selection is shown before recording, can be corrected by either axis, and supports sink-draft edits. No per-shot confirmation dialog was added.
- Information gain explicitly reports budget fallback. Relative density scores never become percentages. Exact heatmaps and recommendation-only feasibility certificates are distinguished.
- Strategy, budget, heatmap and appearance persist separately from game history. Stored values/version are validated; invalid preferences do not erase observations.
- **Confirmed bug fixed:** batched quick-entry handlers could overwrite earlier shots because each closed over the same history. A failing three-shot regression reproduced it before the change. A pure session reducer now serializes shots, history navigation, selection, sink editing and validation against the latest state. Batched Undo is also tested.
- Game save flushes on page-hide/hidden transitions supplement normal state-change saves. Existing worker cancellation/request gating is preserved, with new option-change regression coverage. Diagnostics now separate solver calculation from worker round trip.
- Expanded paired benchmarks include sample standard deviations, 5,000-resample confidence intervals, per-game computation, rotating policy execution order, source/board hashes, fail-fast diagnostics, JSON/CSV and Markdown exports. The original 30-board results remain untouched.

## Mobile measurements

Chromium CSS-pixel measurements on the production page; picker minimum dimensions also asserted in both browser engines:

| Viewport width | Original/current board cell | Large button | Horizontal overflow |
|---|---:|---:|---|
| 320 px | 25.69×25.69 | 56×44 | None |
| 375 px | 31.19×31.19 | 67×44 | None |
| 390 px | 32.69×32.69 | 70×44 | None |

The optional controls trade vertical space for accuracy. They do not enlarge the board itself. After recording a shot, selection clears and both axes must be chosen again; quick-entry mode remains the faster path for multiple observations. [Screenshot](screenshots/mobile-large-controls.png).

## Files changed

Existing files:

- `src/App.tsx`, `src/styles.css`: controls, feedback, preferences, reducer integration, lifecycle saving and diagnostics.
- `src/engine/solver.ts`, `src/engine/types.ts`: metadata and explanatory copy only; no search/ranking changes.
- `src/state/useSolver.ts`: observable startup-inclusive round-trip timing.
- `benchmarks/run.ts`, `package.json`: expanded reporting and reproducible commands.
- `src/App.test.tsx`, `src/state/useSolver.test.tsx`, `e2e/app.spec.ts`: regressions and browser coverage.
- `.github/workflows/deploy.yml`: add update-lifecycle checks before publishing; full benchmark stays outside routine CI.
- `scripts/screenshots.mjs`, `README.md`, `docs/solver.md`, `docs/verification.md`, existing demonstration screenshots: current usage and measured results.

New files:

- `src/components/CoordinatePicker.tsx`.
- `src/state/gameSession.ts` and `gameSession.test.ts`.
- `src/persistence/preferences.ts` and `preferences.test.ts`.
- `src/engine/solverStatus.test.ts`.
- `benchmarks/statistics.ts`, `src/test/statistics.test.ts`.
- `scripts/verify-update.mjs`, `scripts/measure-workers.mjs`.
- `benchmarks/results/expanded/{README.md,results.json,summary.json,summary.csv}`.
- `docs/follow-up.md`, `docs/performance.{md,json}`, `docs/screenshots/mobile-large-controls.png`.

Comparison with the pre-change snapshot confirms no changes to complete-fleet search, placement geometry, engine game-state logic, simulation, randomness, save schema, worker protocol, or production service-worker code. No dependency or lockfile changes.

## Verification and findings

Types, ESLint, 65 tests across 10 files, and production build pass. All 28 E2E scenarios pass across Chromium/WebKit. Update-lifecycle checks pass in both engines, including offline fresh workers and preserved observations/preferences. See [verification record](verification.md) for exact scope and host dependencies.

The full experiment actually ran: **1,000 paired boards per population, 2,000 boards, 10,000 complete games, 625,378 decisions**, no illegal recommendations, consistency failures or deeper retries. Deterministic fresh seed 482917; no tuning. On uniform boards, fleet-hit vs density was −0.11 shots [−0.31, +0.09]; on edge-biased boards −0.53 [−0.74, −0.31]. Information gain was similar. No advanced policy establishes a one-shot advantage, and parity had the lowest edge-biased mean. [Full results](../benchmarks/results/expanded/README.md).

Node fleet-decision p95 was about 1.4 ms. Fresh browser worker round-trip p95 ranged from 14.00 to 27.53 ms across tested positions/budgets; 600 measured samples, five warm-ups per scenario. Environment: Linux, i7-13700F, Node 24.21.0, Chromium 156/WebKit 27.2, 390 px emulation. This is desktop hardware, not iPhone timing. Startup/JIT costs mean Node decision timing and browser timing are not interchangeable. [Detailed measurements and raw data](performance.md).

## Deliberately unimplemented and limitations

- No superficial Turn Efficiency mode: with 20 occupied squares and hit-continuation, total shots = 20 + misses and own turns = misses + 1. A distinct strategy requires new validated objectives/opponent information.
- No posterior sampler, lookahead, opponent modeling, screenshot recognition or Messages synchronization. No extra human-placement population without evidence for its prior.
- The early-game heuristic remains locally scored; only its recommendation is globally certified. Hard positions can exhaust cooperative limits and return unresolved.
- Browser emulation and synthetic page lifecycle events do not prove behavior under physical iOS suspension, storage eviction, Home Screen updates or actual Messages switching. Local storage is not a backup, and simultaneous tabs do not merge games.
- No GitHub Actions execution or public deployment was performed. The Pages build and subpath are locally testable; publication still requires the user's repository/push authorization.

## Manual iPhone checklist

1. For UI testing on the same trusted Wi-Fi, run `npm run dev -- --host 0.0.0.0` from the project and open `http://COMPUTER-LAN-IP:5173/sea-battle-solver/` in Safari. Stop the server afterward. Ordinary LAN HTTP does **not** enable production offline/PWA testing.
2. At portrait width, open Large controls; select H4, change to H5, and confirm only H5 is recorded when you choose Miss. Undo it. Try quick-entry mode and return to normal editing.
3. Record H6 as a still-afloat hit, then select H7 and confirm a two-cell sink. Check the surrounding excluded squares; Undo/Redo, Reopen ship, and clear/correct a cell. Try singleton sinks and a deliberately invalid bent draft.
4. Change all four preferences. Record another result, switch to Messages, then back to Safari; also lock/unlock the phone. Verify the correct game and controls, then reload and test Undo. Repeat with deeper search enabled; the board should remain editable while work runs.
5. For offline/install testing, use an authorized HTTPS production deployment (for example the prepared GitHub Pages workflow). Load online, wait for the solver, close/reopen once, then turn on airplane mode and reload. Record a new shot and confirm a fresh recommendation appears. Export a backup before testing destructive browser-storage actions.
6. Add to Home Screen and repeat the save/restore/offline checks in standalone mode. Browser and standalone storage behavior should be checked on your actual iOS version; do not assume they share a live session.
7. After a future authorized deployment, leave a game open while the new build downloads. Confirm it is not replaced mid-game. Close all tabs/windows for this app and reopen online; confirm game/history/preferences survive. Then repeat offline launch.
8. Check light/dark appearance, zoom/larger text, landscape, accidental double-taps, and actual GamePigeon fleet/turn rules. No physical iPhone verification has been performed here.

For local desktop production preview: `npm run build && npm run preview`, then open `http://127.0.0.1:4173/sea-battle-solver/`. The Sites skill's local-only workflow was followed; no registration, source synchronization or publication was performed, and owned QA servers are stopped at handoff.
