# A safer opening for whole-fleet search

**Integrated locally on December 15, 2026. All binding local gates passed.** The hybrid saved 1.079 shots on average across the five equally weighted synthetic groups. It cleared the interior safety margin that Guard missed. The cost was about half a shot against edge-heavy boards compared with Guard. D4 and the manual opening tip stay. Only incomplete Standard Hit hunts can change. The owner subsequently [confirmed iPhone testing](#physical-iphone-checklist) and approved release. The study used no player data.

The isolated research branch `astra/conservative-hybrid` ends at `2a4f8b6`. Local branch `astra/conservative-hybrid-candidate` adds the worker and display in `05e1429` and parity checks in `a7daab0`. The production baseline was `0556e38`.

## The one frozen holdout

4,000 independent layouts per law. Δ is hybrid shots minus Standard shots on the same board. Negative saves shots. Intervals are paired over layouts, pointwise 95% and confirmatory 99%. Severe means at least 15 extra shots. Both Wilson columns are one-sided upper limits. All generated boards and fallback decisions count.

| Fleet law | Standard | Guard | Hybrid | Δ | 95% | 99% | Severe | Upper 95% / 99% |
|---|---:|---:|---:|---:|---|---|---|---|
| Uniform | 57.155 | 56.235 | 56.444 | −0.711 | [−0.928, −0.493] | [−1.000, −0.427] | 82 (2.05%) | 2.45% / 2.64% |
| Edge | 59.352 | 57.219 | 57.724 | −1.628 | [−1.847, −1.404] | [−1.920, −1.334] | 81 (2.03%) | 2.43% / 2.61% |
| Corner singleton | 58.289 | 56.577 | 56.731 | −1.558 | [−1.776, −1.340] | [−1.849, −1.266] | 62 (1.55%) | 1.91% / 2.07% |
| Interior | 55.184 | 55.714 | 55.216 | +0.032 | [−0.184, +0.246] | [−0.247, +0.315] | 73 (1.83%) | 2.21% / 2.39% |
| Small perimeter | 58.150 | 56.484 | 56.619 | −1.532 | [−1.750, −1.312] | [−1.812, −1.232] | 66 (1.65%) | 2.02% / 2.19% |

* **PASS peripheral and uniform efficacy.** All three peripheral point savings exceeded one shot and uniform exceeded half a shot. All four 99% intervals exclude zero. The uniform interval allows a benefit smaller than half a shot.
* **PASS mean safety.** Every upper endpoint is below +0.5. Interior is consistent with a small gain or a small loss. Guard on these same boards had interior Δ +0.530 [99% +0.226, +0.839].
* **PASS severe downside.** Both measured risk and the upper bound cleared 5% everywhere, even with 99% sensitivity. There were 364 severe outcomes versus Guard's 530. Hybrid finished sooner on 10,723 boards, tied on 1,239 and took longer on 8,038. The worst extra costs by law were 30, 29, 26, 26 and 24 shots. [Counts, paired SDs, quantiles and all four tail thresholds](main/summary.csv) · [Rates and full diagnostics](main/summary.json)
* **PASS systematic checks.** No hybrid warning on the fixed edge subgroup, interior trajectory or stream panel under the [rules frozen before generation](../../../docs/hybrid-confirmation.md). See uncertainty below.
* **PASS research correctness and behavioral checks.** [Independent replay](main/recheck.json) found zero violations in 3,582,281 actions over 63,000 completed games. [Separate Python tabulation](main/crosscheck.json) verified the primary results. [Numerical validation and bypasses](methods.md) include an initial shortfall in completed large reference cases and how it was resolved.
* **PASS research speed and cancellation.** All fixtures met the ordinary 100 ms worker p95 cap. The extra 48 ms is a cooperative deadline. See stress limitations below.
* **PASS production behavior, performance and product checks.** The built candidate matched frozen choices. Both browsers passed on both paths, including delayed worker messages, offline operation and waiting updates. [Integration evidence](#local-integration) follows.
* **PASS engineering target.** Balanced saving 1.079 [95% 0.982, 1.175] versus Guard 1.180 [1.070, 1.291]. Hybrid cost an extra 0.101 [−0.002, +0.207] relative to Guard. Retained 91.45% [83.28%, 100.20%], above 75%, with all 10,000 denominators positive. The earlier 1.148 saving used different boards.

## Why this policy

Five small changes competed in two development stages. [Methods, formulae and full selection record](methods.md) cover the blended scores, switching and threshold controls. The simpler finalist won. Standard supplies a certified shot first. During the first three ships, if a perimeter square leads, a supported interior choice can replace it when their estimated occupancy differs by at most six percentage points. After three confirmed sinks the regional preference ends. A separate batch must still support changing Standard. This preference explicitly accepts some immediate neutral occupancy cost. It does not infer a human habit.

| Law | Perimeter hunts in first ten, Guard → hybrid | Hybrid − Guard, 95% | Hybrid early hunt shots − Standard |
|---|---:|---:|---:|
| Uniform | 4.12 → 0.76 | +0.209 [−0.028, +0.445] | −1.350 |
| Edge | 4.02 → 0.74 | +0.505 [+0.258, +0.756] | −2.392 |
| Corner | 4.15 → 0.71 | +0.154 [−0.089, +0.399] | −1.313 |
| Interior | 4.17 → 0.73 | −0.498 [−0.719, −0.276] | −0.212 |
| Small perimeter | 4.13 → 0.68 | +0.135 [−0.106, +0.379] | −1.618 |

On interior boards the first hit averaged 4.007 shots versus 4.602 for Guard and 4.070 for Standard. The early hunt difference vs Standard had a 99.9% interval [−0.460, +0.046]. At sink seven the averages were still 40.24, 40.84 and 40.56. The improvement was visible before the endgame. With a singleton last on 97.2% of hybrid interior games, 10.20 squares remained on average after sink nine and another 5.51 shots were spent, compared with 9.97 squares and 5.29 shots for Standard. All 4,000 games in each arm and law reached each of the 10, 20 and 30 shot windows. In the small opening control on 60 interior development layouts, forcing D4 alone left Guard at +1.40 vs Standard compared to +0.48 naturally and +0.20 for the hybrid. That comparison is noisy. A D4 opener alone cannot be credited with the improvement.

Of 536,624 eligible primary decisions, 325,945 changed Standard. Of those, 63,956 chose below the sampled leader. Another 55,324 kept the same nominee, 155,295 failed confirmation and 60 failed support. 481,270 called both batches. In the six [prespecified same-evidence probes](main/diagnostics.json) per layout where reached (0 through 50 shots), changes gained/lost 555/339 hits across 2,068 changes on 8,751 Standard positions and 566/353 across 2,361 changes on 8,689 hybrid positions. All 3,667 exact results stayed intact. The raw logger also recorded every tenth position after 50. Those extra 602 Standard and 445 hybrid positions contributed two further changes, both lost hits on Standard histories. The JSON overall fields include those extra probes. Only the six byStep entries define the planned comparison. These repeated positions are dependent. [Detailed metrics](main/summary.json) separate targeting from hunts, report windows at 10/20/30 with denominators, every sink milestone, ship-length discovery, singleton ambiguity and finish costs.

## What can still go wrong

* **Edge.** On the fixed A3 and D4 both-hit group, hybrid severe risk was 5/162 versus 76/3,838 elsewhere. Excess +1.11 percentage points, conservative range [−2.07, +9.89]. Mean Δ was −0.858 versus −1.661, excess +0.802 [99.9% −1.199, +2.696]. Both groups meet the 100-board minimum. Neither warning fired, but the intervals allow meaningful harm. Guard did flag on mean excess +2.898 [+0.543, +5.108], with 9/162 vs 86/3,838 severe. Both actual hybrid and Standard open D4, so the exploratory actual-opener comparison reduces to D4 hit versus miss, 15/608 vs 66/3,392 severe, mean excess +0.186. These conditional results are unavailable to the policy.
* **Streams.** Five alternate streams on the first 60 boards per law averaged Δ −0.986 [95% −1.603, −0.381] across groups. Mean within-board shot SD ranged from 4.36 to 5.10. Interior was +1.023 [−0.347, +2.453], 99.9% [−1.257, +3.377], versus +0.783 on the same 60 default games. The paired stream difference was +0.240 [95% −1.063, +1.503]. This small panel cannot independently establish safety. [Per-stream estimates](main/diagnostics.json) retain all six streams. Only stream zero was eligible.
* **Severe games.** By sink seven the hybrid was already 9.28 shots behind on average in this selected set. A singleton was last on 363/364, also common on the reference subset (149/150). Guard shared 137 severe cases. Across five alternate streams 667/1,820 repeats stayed severe, 91 layouts escaped all five times and 24 stayed severe every time. Only 2/750 repeats were severe on the 150 selected non-severe controls. Among tractable checks of severe games, none of 50 accepted changes reduced exact immediate neutral occupancy. In 27 of 40 declines the nominee had better immediate occupancy. This selected evidence cannot rule out early mistakes, model mismatch or bad later trajectories. [Loss replays](main/losses.json) · [Best, tie and worst examples](main/replays.json)

Equal group weights are a synthetic comparison. The outcome measures a player's own shots, with 20 hits required. It gives no estimate of competitive win rate or how friends place their fleets.

## Execution record

Development used 800 + 2,000 layouts, 5,900 + 8,000 games and 333,264 + 454,271 decisions. The holdout used 20,000 fresh layouts, 60,000 primary games (3,412,371 decisions) and 3,000 stream repeats (169,910). Additional selected replays reused 45 games, adding 2,525 games and 143,010 decisions. In all, 22,800 study layouts, 79,425 game runs and 4,512,826 decisions excluding historical reproduction, timing, repeated validation and probes. [No duplicate or earlier overlapping layout](main/overlap.json) among the 20,000. No deduplication or resampling. [Manifest](main/manifest.json) · [Complete pairs](main/pairs.csv) · [Completion and board digest](main/completed.json) · [Reproduction](reproduce.md)

[Node](node.json) used ten warmups and 100 measurements per arm/fixture. Maximum fixture p95 was 1.46/3.34/3.36 ms for Standard/Guard/hybrid. Peak process RSS was 169,628 KiB in this test and up to 303,060 KiB for a simulation worker process, including runtime and harness. Main simulation used 12 processes and 1,037 seconds.

[Fresh browser workers](workers.json) ran an identical 18,528-byte comparison bundle with startup and messaging, three warmups and 30 measurements per fixture and arm. Maximum p95 was 20.0/28.6/28.4 ms in Chromium and 13.0/26.0/27.1 in WebKit. No ordinary expirations. Per browser 120 of 210 eligible hybrid calls changed Standard and 180 attempted both batches. All 25 cancellations per browser cleared without stale application. [Half-CPU stress](workers-limited.json) expired 204/210 eligible hybrid calls per browser. Slowest p95 reached 159.9/200.6 ms, with extra wall time up to 60.5/179 ms under scheduling delays. Interrupted estimates were discarded. [Timed panel](timed.json) matched all 50 ordinary games per arm. A forced 1 ms allowance changed every trajectory and expired 1,234/1,384 eligible hybrid decisions without unexplained divergence. Fixed-work gains depend on enough compute to finish.

## Local integration

[Standard](../../../src/engine/solver.ts) is unchanged. The [worker entry](../../../src/workers/solver.worker.ts) obtains that answer before applying the [frozen rule](../../../src/engine/balanced.ts) with the [production sampler](../../../src/engine/fleetSample.ts). This uses the original 8,000 initial branch attempts and at most 12 witness searches of 2,000 attempts each within 700 ms. Sampling ends at the earlier of that deadline and 48 ms beyond the initial result. The separate production module retains the verified mask and weighting logic, strips historical arms and instrumentation, and serializes rule fields in their standard order. Unit tests compare both full batches to the archived implementation. No research imports enter the app.

Players see **Balanced search** on accepted changes. The setting reads **Hit search** to avoid promising the highest immediate probability. The suggestion can be different from the darkest square. The heatmap and inspected score remain relative placement counts. Exact ties, odds, forced hits, singleton handling, target follow-ups, custom rules, Deeper and Information retain their original behavior. One response per request, no changes to the manual tip, shot count, design, storage schema, privacy, network requirements, paths or update logic.

[Production replay](parity.json) matched all 2,908 decisions on 50 development traces. Of 836 changes, 191 chose below the estimated leader. No unexpected fallback. [Built worker](product.json) and [baseline](product-baseline.json) each had 330 measured fresh calls per browser across 11 states. All decisions matched, with 120 accepted changes per candidate browser. No expired batches there. The worker grew 7,660 → 12,402 bytes, main JS 251,271 → 252,413, CSS unchanged at 9,621. Only the app shell, assets and hashed worker are cached.

| Desktop, mobile viewport | Worst fixture worker p95, old → new | Frame interval p95, old → new | Edit to frame with result p95, old → new |
|---|---:|---:|---:|
| Chromium 156 | 26.21 → 28.28 ms | 16.8 → 16.8 ms | 33.6 → 50.0 ms |
| WebKit 27.2 | 14.0 → 26.0 ms | 28.0 → 27.0 ms | 27.05 → 36.15 ms |

Each frame run alternated 60 undo/redo edits in the built app. The new suggestion sometimes took an extra frame to appear. No measured frame interval exceeded 50 ms. These timings exclude physical touch hardware and use desktop scheduling. The half-CPU stress trial above also ran during simulation, so it measures contention as well as throttling.

Clean install, strict types, lint, 89 tests and build passed. All 48 browser tests passed on each of `/sea-battle-solver/` and `/alt-solver/`. All four waiting-update runs passed, preserving the old tab until next launch and replacing the cache offline. Tests included current and migrated saves, export/reimport, stale tabs, rapid touch input, double text, keyboard focus, landscape, 320 px overflow, interrupted drafts, an accepted offline change and reordered genuine replies. [Commands and audit qualification](reproduce.md#local-candidate-verification) include one newly reported moderate dev-only advisory. Production audit was clean.

To try the local build on the candidate branch, run `npm run preview` after building and use the printed local address. For the old app with the research retained, switch a clean checkout to `astra/conservative-hybrid` and rebuild. For an in-branch rollback of both the measurement tools and the runtime change, use `git revert a7daab0 05e1429` in that order and run `npm run check`. Both commits remain in Git history. No saved-game migration is needed.

## Physical iPhone checklist

**Passed per owner report.** The owner tested candidate `cfa417e` on a physical iPhone and approved release. The original checklist follows for repeat testing. Individual steps were not reported separately.

- Open Safari and the Home Screen installation. Check safe areas, contrast, landscape, zoom and large text.
- Verify actual GamePigeon fleet, spacing, hit continuation and sink feedback. Switch to Messages during entry, suspend, then resume.
- Try quick misses, hits, undo/redo, reopen a sink and correct its segments. Confirm that selection and scores follow confirmed evidence.
- After caching, close and relaunch in airplane mode. Verify a fresh suggestion and restored history.
- Check focus, VoiceOver labels and one announcement per result. Play several games and watch responsiveness, heat and battery use.
