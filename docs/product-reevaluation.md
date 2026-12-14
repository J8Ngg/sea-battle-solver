# Sea Battle Solver review

13 December 2026 · Developer assessment with Playwright, without user trials or a physical phone.

## Starting point

Local main and origin/main were at `0650f61`. The earlier budget study was still local and uncommitted. Work continued on `astra/match-flow` with those files intact. The [public app](https://jonathan-garcia.dev/sea-battle-solver/) returned the same HTML, JS, CSS and solver worker bytes as the baseline production build. Vite serves the app under `/sea-battle-solver/`. Node 24.22.2 and npm 12.2.2 on Linux passed typecheck, lint, 72 tests including seven local budget tests, the build and 14 workflows each in Chromium and WebKit. The runtime audit was clean. The full npm audit flagged 12 development dependency findings.

The board already handles manual shots, connected sinks, corrections, resuming and offline play well. The main gaps are losing changes across tabs, explaining uncertainty, and reaching the controls. Keep one board, explicit selection, the worker, and the mathematical contract. Preserve a separate confirmation for sinks, which change both inventory and inferred exclusions.

## Confirmed issues in priority order

| Observation and impact | Decision and cost | Main risk and check |
| --- | --- | --- |
| After one tab saved C6 as a hit, another tab's pagehide wrote its older empty board. A rejected quick tap also left Hit enabled on a known miss. An advanced edit could discard a sink draft. | Guard browser saves against stale writes, with an explicit recovery choice. Restrict edits during quick entry and drafts. Medium, confined to session and storage. | Avoid blocking a legitimate restore or correction. Exercise two tabs, rapid actions, undo, corrupt saves and draft failure. |
| File size was capped, but an excessive sunk array reached pairwise validation. Unrecognized nested fields survived into worker and save serialization. | Bound collections by supported geometry and retain only schema fields. Small. Refresh vulnerable tooling within declared ranges if clean installation succeeds. | Verify old saves, invalid imports, clean install, audit and CI tasks. |
| B1 alone was outlined with ten possible final singleton cells including J1. The dark heatmap got lighter while the key said “Darker”. | Derive tied choices from current raw scores. Show exact alternatives on the grid, an explicit singleton fraction, and a relative scale in either theme. Medium UI work, no search overhead. | Differentiate bits, probability and heuristic scores. Test forced hits, excluded cells, rounded near ties, stale results and both themes. |
| At 390px the first board began at y=213 and result buttons at y=701. At 320px the buttons began at y=649, below a 568px screen. Solver copy appeared above the grid when a reply arrived. | Shorten the top strip, keep solver detail below play, put actions against the grid and expose tap modes. Medium layout work. | Check board movement during rapid entry, narrow-screen reach, keyboard focus, text scaling, contrast, landscape and large targets. |
| The built HTML contained only a generic title, description and empty app root. The README linked to an older host. | Put concise instructions, limitations and benchmark links in native disclosures after play, add canonical and sharing metadata. Small static maintenance cost. | Check built HTML without JS, subpath, link destinations and offline shell. No ranking prediction. |

## Usability hypotheses and choices

1. **Opening guidance** is a requested improvement supported by player experience. Give a fresh board a short inline tip and count recorded shots throughout. Existing selection already allows manual play. Another preference would add modes, persisted state and potential delays. Check that the hint disappears after a result, returns with undo and never interrupts targeting. The advice has no timing claim.
2. **Inspect a square before committing.** A player considering J1 cannot tell its chances by inspecting the old board. Use the existing selection to show the square's own exact chance or explicitly relative placement score. Low maintenance. Check that switching selection never records a result or implies a heuristic certificate.
3. **Fast catch-up.** Expose quick modes as single-tap buttons with a persistent active label. A native menu required opening and choosing each mode. Keep separate select and record actions to prevent a second tap from firing at a freshly computed square. Avoid floating controls that could cover the lower rows in landscape. Compare tap paths below. Evaluate bulk coordinate parsing only if mixed history entry still proves tedious, since typos, duplicate handling and sink grouping would require review.
4. **Completion.** Replace the bare “Done” context with shots and misses derived from confirmed observations. Small. Test custom fleets and reopening. No inferred match result or independent turns metric.

## Research checked on 13 December 2026

- [Game-Pigeon-Solvers](https://github.com/k-gerner/Game-Pigeon-Solvers/blob/master/seabattle/README.md) documents a Python terminal flow with multiple highlighted choices, optional density display and saves. Its spacing and continued-fire rule and [O'Neill's account](https://nulliq.dev/posts/battleship/) of the 10×10 fleet support the defaults. These are community accounts. The terminal tool was reviewed from its documentation, without running it on mobile.
- [Admiral](https://admiral-weld.vercel.app/) opened at 390px in mobile Chromium. Tapping A1 opened miss, wound and sink choices in Russian. Its classic inventory matches ours. It showed cell percentages, alternatives, a weighted Monte Carlo label and undo/redo. [Battleship Calculator](https://battleship-calculator.udia.workers.dev/) also opened. Tapping A1 marked M. It put editable dimensions and a different starting fleet before the grid, with a top ten and a separate sampler button. Neither had horizontal overflow. No inference accuracy comparison or code reuse.
- [WCAG target sizing](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) and [resize text](https://www.w3.org/WAI/WCAG22/Understanding/resize-text.html) motivate testing compact targets, an equivalent 44px picker and 200% text. [Google's JavaScript search guidance](https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics) informed the static help check. No authorized search analytics were supplied.

## Research deferred

- **Highest research priority** is evaluating endgame shot outcomes. [Audinot, Bonnet and Viennot](https://cir.nii.ac.jp/crid/1050292572119748352) found greedy policies can be suboptimal on small boards. A memoized policy over observable miss, afloat hit and specific sink outcomes could minimize expected remaining shots on tiny exact positions. High compute and maintenance cost. First compare to an independent small-board oracle, then test held-out paired games and worst-case latency. More enumeration alone adds no lookahead.
- **Opponent priors and opening timing** have no representative training or evaluation set here. A future study could compare neutral, matched imperfect and mismatched whole-fleet priors with a deterministic manual proxy and solver from shot one, switching at 0/5/10/15/20 recorded shots. Keep hit targeting and visible feedback constant, hide all unrevealed cells, use at least 1,000 paired held-out legal boards per population, report intervals and check for harm above one shot per game. This would measure proxies. Profiles add privacy and calibration costs. No learning from isolated outcomes.
- **Adaptive search, extra certificates and random tie breaks** lack demonstrated benefit. The local budget study found small, population-dependent gains. Extra feasibility checks could slow feedback. Preserve deterministic ordering and test user choice first. Revisit only with a preregistered paired comparison, legality checks and worker latency measurements.
- **Screenshot import, replay and local archives** add data retention and review work. No authorized screenshot corpus covers inferred dots, themes and coordinates. Keep manual entry, undo and JSON export. Require representative fixtures, local processing, explicit correction and fewer verified taps before revisiting capture.

## What shipped in the local candidate

**Verdict.** Keep this iteration for release review. It improves reach and interpretation while preserving recorded evidence, deterministic scoring, undo and the existing deployment path. The launch measurements below do not support a speed claim.

The fresh board shows this directly under Miss, Hit and Sink ship.

> **Know their habits?** Try picking your first 10–15 shots yourself, then follow suggestions. Record every result. Unsure? Use the solver from shot one.

The tip leaves after the first recorded shot and returns if Undo restores zero shots. It stays out of a sink draft. The footer explains why the number is optional. A miss, unresolved hit or confirmed sunk segment counts once. Adding a previously unrecorded segment assumes it was shot. Inferred dots and manual restrictions do not contribute. Edits change this count, so it describes recorded results rather than reconstructing chronological taps. A completed standard board has 20 occupied squares plus misses. Normal hit continuation implies misses plus one attacking turns. Only shots and misses are displayed at completion.

[Opening before](screenshots/before-opening.png) · [Opening after](screenshots/astra-opening.png) · [Targeting](screenshots/astra-mobile.png) · [Large picker](screenshots/astra-mobile-large-controls.png) · [Final singleton](screenshots/astra-singleton.png) · [Desktop](screenshots/astra-desktop.png)

### Interaction cost

Count deliberate activations in the helper, starting in Select. A menu change counts as opening and choosing. Actual native menu gestures vary. These counts exclude scrolling, switching apps and firing in GamePigeon.

| Task | Old | Candidate |
| --- | ---: | ---: |
| Normal miss or hit, including tapping the suggested coordinate | 2 | 2 |
| Sink one cell or confirm final segment with connected prior hits | 3 | 3 |
| Record a two-cell ship from scratch, including first afloat hit | 5 | 5 |
| Undo, or redo | 1 | 1 |
| Ten misses with quick entry and return to Select | 14 | 12 |
| Ten misses and tap the suggested coordinate to select it | 13 | 12 |
| Large picker already open, row + column + Miss | 3 | 3 |

At 320×568 the result buttons moved from y=649 to 482. At 390×844 they moved from 701 to 552, and the board from 213 to 132. At 375 and 430px the new buttons begin at 537 and 592 respectively. The 320px grid cells measured about 26px wide, with a 44px minimum alternative. At default text size the board stayed at the same document position for the ten-tap opening, hit and sink checks. Some controls and explanatory text still need scrolling on short phones. Wrapping at double text size takes additional vertical space.

### Evidence and limits

- The solver worker remained byte-identical. Source hashes matched the [expanded report](../benchmarks/results/expanded/README.md) for its listed sources. Its 10,000 games included 625,378 decisions with zero reported illegal suggestions or consistency errors. Uniform mean shots were 57.10 for fleet hit scoring and 57.22 for density. The paired difference of −0.11 had a 95% bootstrap interval of [−0.31, +0.09]. Parity did better on the synthetic edge population. No strategic change warranted a new tournament.
- The separate local budget report covered 8,000 games and 470,775 decisions. For immediate hit scoring, Deeper minus Standard was −0.072 shots [−0.202, +0.054] on uniform boards and −0.304 [−0.468, −0.140] on edge-biased boards. Information gain gave −0.131 [−0.265, +0.006] and −0.278 [−0.459, −0.095] respectively. These are pointwise paired 95% intervals. Keep Standard at 8,000 nodes with a 700 ms allowance and Deeper optional at 80,000 and 2,500 ms. Timing is cooperative. Neither experiment measures player intuition or competitive wins.
- On Linux, i7-13700F, Chromium 156.0.8078.4, 390×844 touch emulation, compare local production previews in one browser, alternating order with a fresh context per load. Discard one warmup per version, then use 20 per version. First contentful paint median was 70 → 30 ms. Static help can paint before the board. The first animation frame observing a recommended cell had a median of 95.2 → 105.7 ms and nearest-rank p95 of 130.3 → 122.8 ms. No layout shift was reported through 150 ms after that frame in either sample. Small unthrottled loopback samples cannot predict iOS latency. Gzipped JS was 77.43 → 78.84 kB, CSS 2.54 → 3.02 kB, HTML 0.43 → 2.17 kB.
- A clean export of the staged app passed `npm ci`, `npm run check` (72 tests), `npm run test:e2e` (21 scenarios per engine) and `npm run test:update` in Chromium and WebKit. With seven earlier budget tests also present, 79 passed locally. The WebKit launcher used temporary Ubuntu compatibility libraries on this host. A separate `/alternate-path/` build passed six entry, offline and static HTML checks plus both update runs. These tests exercise waiting updates, retention in old tabs, next-launch activation, cache cleanup and a fresh offline worker. The project build retains its default base.
- The compatible tooling lock refresh yielded zero full and runtime npm audit findings. npm 12 blocked the optional esbuild install script on clean install. Type checks, builds and tsx still ran. No runtime packages, analytics or permissions were added.
- Axe-core 4.14.1 run outside the project reported no violations in six Chromium checks across fresh, selected and settings screens in light and dark. Keyboard focus, touch, font scaling to 200%, a landscape viewport and 1200px desktop were checked separately. Safe-area padding is present on all four edges. The emulators cannot establish physical notch clearance or VoiceOver behavior.
- The built HTML contains working disclosures without JS, canonical and sharing tags, a benchmark link and the privacy boundary. The live icon and pinned benchmark link returned HTTP 200. The old GitHub Pages address redirects to the canonical URL. The live response exposed no robots exclusion and [robots.txt](https://jonathan-garcia.dev/robots.txt) allows crawling. The parent [sitemap](https://jonathan-garcia.dev/sitemap.xml) lacked the solver URL. Its owner could add the canonical address and request indexing after release. No parent site or Search Console changes were made.

### Release checklist

1. On physical iPhone Safari and an HTTPS Home Screen install, check notch and home indicator clearance in both orientations, enlarged text, VoiceOver coordinate and tie announcements, and the large picker.
2. Compare fleet inventory, spacing, sink feedback and hit continuation with a current match. Switch repeatedly to Messages, suspend, reopen, correct a sink, export and restore. Confirm offline launch after caching, then close all clients to activate a waiting update.
3. After explicit publication approval, push `astra/match-flow` for review with `git push -u origin astra/match-flow`. Merge to `main` only when ready to publish. The existing Pages workflow tests and deploys pushes to main. Manual dispatch can also publish. Confirm the canonical URL, installed cache and a saved game after release. No external action was taken.
