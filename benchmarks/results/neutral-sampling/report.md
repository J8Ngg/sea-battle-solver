# Does whole-fleet sampling improve Sea Battle Solver?

**Decision on December 14, 2026 — keep Standard unchanged.** The guarded sampler saved about one shot on a uniform synthetic board and nearly two on edge and small-perimeter boards. Interior-heavy boards took 0.302 more shots on average. The prespecified upper confidence limit there was +0.732, above the allowed +0.5. The data remain compatible with little or no average harm, but do not establish the required safety margin. A mode that players have to select would have the same unresolved risk. Neither a simpler opening nor extra enumeration earned a release claim in development.

No production imports, article, setting, storage change, deployment or push. The mobile app still recommends D4 on an empty Standard board. The manual opening advice remains intact. All changes are on `astra/neutral-fleet-sampling`, based on `0556e38f85274934fb9f138a3330e8f991e1f888`. See the [frozen protocol](../../../docs/neutral-sampling-design.md), [derivation and technical sources](../../../docs/neutral-sampling-math.md) and [reproduction guide](reproduce.md).

## Confirmatory result

All 10,000 layouts completed on the first run in 498.33 seconds with 12 processes. The three main arms played 30,000 games. Another 1,600 games repeated streams on a fixed panel. Together they produced **1,793,972 decisions**. [Layout audit](overlap.json) found 10,000 distinct boards and no duplicates among 12,282 distinct prior or development layouts. The [manifest](main/manifest.json), [completion record](main/completed.json), [paired outcomes](main/pairs.csv), [compact table](main/summary.csv) and [full metrics](main/summary.json) retain seeds, denominators, hashes, bootstrap intervals, timing and tail statistics. The independent [trace audit](main/recheck.json) verified every game and 6,212 additional Standard-trajectory probes. No retries, unresolved games, illegal choices or inconsistent transitions.

There are 2,000 paired boards per row. Δ is guarded shots minus Standard. Negative saves shots. The two-sided 99% intervals give Bonferroni protection across the five primary means. The 95% intervals are pointwise. Both use 10,000 seeded resamples of paired boards, with type-7 interpolation. Each complete game contains 20 hits, so a shot saved is one fewer miss and one fewer attacking turn under hit continuation. The populations are mathematical stress tests. Their frequencies among human players are unknown.

| Layout law | Standard | Old policy replayed | Guard | Δ [95%] | Δ [99%] |
|---|---:|---:|---:|---:|---:|
| Uniform | 57.309 | 56.214 | 56.270 | −1.040 [−1.393, −0.691] | [−1.487, −0.575] |
| Edge | 59.144 | 56.894 | 57.216 | −1.929 [−2.311, −1.553] | [−2.427, −1.433] |
| Corner singleton | 57.800 | 56.177 | 56.693 | −1.107 [−1.448, −0.781] | [−1.550, −0.679] |
| Interior | 55.315 | 55.626 | 55.617 | +0.302 [−0.024, +0.633] | [−0.114, +0.732] |
| Small perimeter | 58.547 | 56.198 | 56.579 | −1.969 [−2.320, −1.622] | [−2.439, −1.512] |

The balanced synthetic mean went from 57.623 to 56.475. Guard took fewer shots on 52.88%, the same on 5.39% and more on 41.73%. That 1.148-shot average saving cannot be translated into a win rate. The old policy averaged 56.222 and thus saved 0.253 more shots than guard, at the cost of 324 severe losses against 265. Guard did worse on this tail specifically on edge layouts, 72 vs 62. Guard retained about 82% of the old policy's equal-weight mean savings. These contrasts compare policies as a whole. The separate pilot isolates confirmation.

| Layout law | Guard losses ≥15 | Rate | Upper 95% | Upper 99% | Δ p95 / p99 | Worst Δ | Replay seed |
|---|---:|---:|---:|---:|---:|---:|---:|
| Uniform | 52 | 2.60% | 3.25% | 3.56% | 12 / 18 | +26 | 2912486567 |
| Edge | 72 | 3.60% | 4.35% | 4.70% | 12 / 19.01 | +27 | 2945440377 |
| Corner singleton | 49 | 2.45% | 3.09% | 3.39% | 11 / 17 | +24 | 2981419245 |
| Interior | 49 | 2.45% | 3.09% | 3.39% | 12 / 17.01 | +25 | 3011838975 |
| Small perimeter | 43 | 2.15% | 2.75% | 3.04% | 11 / 18 | +26 | 3033951674 |

The upper limits are one-sided Wilson bounds. All thresholds at +5, +10, +15 and +20, their two-sided intervals, SDs, variances, percentiles, maxima and policy-specific phase and runtime metrics are in [summary.json](main/summary.json). [Replay fixtures](main/replays.json) contain a best, tie and worst pair per comparison and population. Read the cell and returned feedback from the empty board onward. Each grouped sink replaces its prior unresolved hits. The hidden layout is for checking the replay only. The other columns show the Standard action at that same state, reason, estimated gap, SE and ESS when applicable.

### Gate record

| Requirement | Assessment |
|---|---|
| ≥1 shot saved on two peripheral populations and intervals below zero | Pass on all three |
| ≥0.5 saved on uniform and interval below zero | Pass |
| Every upper mean bound ≤+0.5 | **Fail** on interior, even using pointwise 95% |
| Every severe rate and one-sided 95% upper bound ≤5% | Pass, including the stricter 99% sensitivity |
| No unexplained systematic downside concentration | **Unresolved**. An exploratory edge subgroup and strong trajectory effects warrant caution |
| Correctness and neutral-model honesty | Pass in tested domain. Exact results and certified fallbacks preserved. No posterior claim about humans |
| Ordinary worker latency and stress fallback | Pass on the tested desktop browsers. Frequent stress fallback limits availability |
| Product regression | Pass for the unchanged production build on both paths. Physical phone behavior remains unmeasured |

## What the old sampler was doing

Local history confirms the application baseline and the adaptive branch's pilot `573368b`, freeze `1fe6773` and report `7118ec1`. The prior study's 40,000 games on 5,000 layouts and 2,253,333 decisions are historical only. The [source hash audit and replay](audit.json) verified the old files and all 2,749 choices from the original Standard and matched policies on the first 25 boards. The stripped neutral comparator repeated the same test against those traces.

The old proposal was locally uniform among surviving placements, longest first. Complete fleets did **not** have uniform proposal mass. Multiplying by each surviving list size corrects the path probability in the ideal uniform-rank model. The number of permutations of equal-length remaining ships is constant given the evidence. Dead ends contribute zero. The normalized finite-sample ratio can still be biased. No backtracking, retained particles or selective reuse. The [derivation](../../../docs/neutral-sampling-math.md) covers discrete ranks, group symmetry, support and uncertainty.

The [old neutral arm alone](historical.json) made 280,110 decisions. It sampled 134,620 times, with mean acceptance 99.985%, mean ESS 699.4 and minimum 165.4. It repeated 67,566 already-complete hunts and left 77,924 targeting decisions unchanged. No extra exact coverage. Its recorded additional p95 was 1.61 ms, total p95 6.69 ms in the old Node harness. There were no time fallbacks in this arm. These are separate from historical adaptive-policy timing.

| Layout | Old study Δ | Same algorithm, fresh Δ [95%] | Fresh ≥15 / 2,000 | Fresh worst |
|---|---:|---:|---:|---:|
| Uniform | −0.972 | −1.095 [−1.469, −0.712] | 78 | +27 |
| Edge | −3.187 | −2.251 [−2.641, −1.860] | 62 | +29 |
| Corner singleton | −2.467 | −1.623 [−2.011, −1.254] | 53 | +22 |
| Interior | +0.145 | +0.311 [−0.048, +0.662] | 72 | +32 |
| Small perimeter | −2.400 | −2.350 [−2.734, −1.965] | 59 | +25 |

The historical uniform tail was 53/1,000. The same policy's lower fresh rate of 78/2,000 illustrates why a cross-study change cannot be attributed entirely to the guard. On the *same* new uniform layouts, guard reduced it to 52/2,000. The two studies have independent board blocks and different layout PRNGs with the same intended probability laws.

## F1, symmetry and the pilot

The [integer frontier count](opening.json) found **1,855,545,978,831,780** legal unlabeled fleets. The 15 orbit counts, expanded by multiplicity, sum to exactly 20 occupied squares per fleet. An independent rejection check took 247,992,478 tuple attempts for 64,000 accepted boards across 32 streams. We computed the orbit fraction per accepted board, with 64,000 equal-weight draws rather than treating rotated cells as additional draws. Every estimate was within 1.37 empirical standard errors of the count. The JSON lists counts, estimates and SEs for every orbit.

| Representative | Number of equivalent cells | Exact opening hit probability |
|---|---:|---:|
| A3, including C1 and H10 | 8 | 25.642% |
| A4 | 8 | 25.167% |
| A5, including F1 | 8 | 24.737% |
| A1, literal corners | 4 | 23.631% |
| E5, central four | 4 | 18.254% |
| D4 | 4 | 17.820% |

F1 has a real 6.92 percentage-point advantage over D4 for the first neutral shot. The old default draw overestimated F1 at 29.44%. In 128 replicated 1,024-path estimates the old rule selected F1's orbit 21 times and A3's 61. Pooling equivalent evidence selected those orbits 12 and 87 times respectively. At 4,096 pooled attempts A3's orbit won 106/128. The historical fixed stream and geometry order explain the *specific* F1 choice. The guarded default selects A3 by pooled ranking and deterministic tie break, without hardcoding it. None of these immediate probabilities establishes the best full-game opener.

The [development pilot](pilot/summary.json) rotated all nine arms on the same 375 new layouts, 75 per law, for 3,375 games and 191,275 decisions. Mean effects below weight the five synthetic groups equally. [Opening controls and stratified paired intervals](pilot/controls.json) and [per-group CSV](pilot/summary.csv) are descriptive.

| Policy | Mean shots | Δ vs Standard | Losses ≥15 / 375 |
|---|---:|---:|---:|
| Standard D4 | 57.272 | 0 | 0 |
| Standard with F1 | 57.037 | −0.235 | 4 |
| Standard with A3 | 57.059 | −0.213 | 4 |
| Deeper | 57.139 | −0.133 | 1 |
| Historical F1 | 55.803 | −1.469 | 19 |
| Historical forced D4 | 56.000 | −1.272 | 11 |
| Pooled discovery with support screen | 56.227 | −1.045 | 17 |
| Guard with independent confirmation | 56.499 | −0.773 | 12 |
| Guard only after three sinks | 57.032 | −0.240 | 3 |

The F1-only effect had a 95% interval of [−0.789, +0.312]. Forcing D4 still left historical sampling ahead of Standard by 1.272 shots [0.472, 2.085 saved]. Holding F1 fixed, sampling after the opener saved 1.235 shots [0.341, 2.112]. The first shot alone is an inadequate explanation. Deeper increased exact decisions from about 27% to 33% but gave no persuasive game benefit. The guard sacrificed 0.272 shots on average versus its unconfirmed counterpart [−0.443, +1.008] while reducing the observed severe count by five. This small comparison is too imprecise to assign the entire tail improvement to confirmation. No arm was chosen using holdout results.

## Where the gains and losses arise

Guard always starts with the certified Standard Hit answer, using exactly the same initial 8,000 placement attempts and existing witness limits. It skips exact, non-ready, targeting, nonstandard rules, Deeper and Information Gain states. For an eligible hunt, it evaluates 1,024 sequential paths in a canonical orientation and pools only valid symmetries of the whole evidence. A different winner must beat Standard on a separate 1,024-path paired comparison by more than both one percentage point and 1.5 estimated standard errors. Each batch needs ESS at least 204.8 and largest weight at most 2.5% of mass. No Bayesian credibility or simultaneous confidence claim attaches to this screen.

Of 564,745 primary guard decisions, 153,688 retained exact results and 141,861 were nonexact targeting bypasses. Of 269,196 remaining hunts, 173,801 changed, 77,030 failed the gap test, 12,431 agreed immediately and 5,934 failed support. Total work was 538,533,888 path attempts. Exact coverage differs across complete games because the trajectories differ. The matched-coverage control is literally Standard, with no additional exact search. Every sampled override needs a positive weighted complete fleet. The estimator never sets a blocked cell or forced flag.

[Common-state measurements](main/diagnostics.json) compare both choices using identical public evidence after 0, 10, 20, 30, 40 and 50 shots where available on the first 200 layouts per population. A gain means only the proposed shot hit, a loss means only the baseline shot hit. The same opening state recurs on different boards. These probes neither add independent layouts nor estimate the whole-game effect.

| Trajectory | States | Changes | Gains | Losses | Net hits |
|---|---:|---:|---:|---:|---:|
| Standard | 6,212 | 2,423 | 591 | 354 | +237 |
| Guard | 6,098 | 2,432 | 526 | 344 | +182 |
| Combined early hunts | 3,618 | 3,195 | 746 | 444 | +302 |
| Combined middle hunts | 2,794 | 1,624 | 365 | 243 | +122 |
| Combined late hunts | 2,998 | 36 | 6 | 11 | −5 |
| Targeting | 2,900 | 0 | 0 | 0 | 0 |

All 3,142 exact probes agreed. Interior-specific net hits were +16 on Standard histories and −3 on guard histories. The [phase breakdown](main/phase.json) shows the mechanism. On uniform boards, guard used the perimeter for 5.79 of its first ten shots versus 0.07 for Standard. On edge boards the first hit moved from 5.47 to 3.42 shots. On interior boards guard still used 5.29 perimeter shots versus 0.08 and delayed the first hit from 4.10 to 4.70. It spent about 1.12 extra shots in early hunt there and recovered part of that later. This is a model mismatch that persists even when the neutral marginal itself is estimated accurately.

### Noise versus difficult layouts

The preselected panel repeated five streams on each of 40 boards per law. All five guard streams opened at A3. The historical openers were F1, J3, F1, H1 and A4. For guard the within-board SD of shots averaged 4.15–4.96 depending on population. The table averages the four alternate deltas per board before bootstrapping 40 boards. The small panel yields wide descriptive intervals.

| Layout | Alternate mean Δ [95%] | Range of five stream means |
|---|---:|---:|
| Uniform | −0.66 [−2.79, +1.48] | −1.35 to −0.05 |
| Edge | −2.94 [−5.11, −0.65] | −4.80 to −1.68 |
| Corner singleton | −0.84 [−2.51, +0.89] | −2.00 to +0.08 |
| Interior | +0.58 [−1.22, +2.35] | −0.35 to +2.45 |
| Small perimeter | −1.83 [−3.34, −0.19] | −3.93 to −0.28 |

[Post-run exploratory diagnosis](main/losses.json) replayed every severe guard loss under four alternate streams, reusing panel runs where present. Of 265 layouts, 74 had no severe repeat and 25 were severe on all four. Overall 404 of 1,060 alternate replays were severe. These are selected cases, so neither that rate nor regression toward the mean measures population risk. The worst edge board went 36 shots for Standard and 63 for guard. Alternate excesses were +20, +29, +22 and 0. On the worst uniform board (+26), all four alternates still lost at least 18 shots.

On those 265 severe games, an independent conditional count after at least five sinks found only **5 of 1,386** guard overrides worse than the baseline cell under the neutral posterior. No such game had two of those wrong overrides. Among the 490 non-severe games at every twentieth index, 8 of 2,311 comparable overrides were worse. This check deliberately omits earlier moves and actions that the guard declined. It cannot establish that the objective of maximizing immediate neutral hit probability minimizes shots to finish. Severe-game override mean ESS was 660–722 across groups versus 660–704 overall. Low support alone is unconvincing as a general explanation.

Severe outcomes combine unusually short Standard games (group means 43.5–45.9) with long guard games (61.1–63.4). By the seventh sink guard was already about 9–13 shots behind in those games. A final singleton was left in 98–100% of them under guard, compared with 71–79% under Standard. Both solvers use the same exact singleton rule on identical evidence. Divergent earlier guesses change the remaining ambiguity.

One **unresolved exploratory signal** is the 11 severe outcomes among 94 edge layouts where both openers hit, versus 61 among the other 1,906. In those 11 cases guard had fewer misses in its first ten shots but reached seven sinks after 42.6 shots versus 29.5. There are many small subgroups, and this one was found after inspection. It is a warning, without confirmatory status or a justification for changing the policy. All guard openings have one orbit, so the main data alone cannot identify its causal role.

## Numerical validation

* The [small-board audit](validation.json) used 600 distinct reachable 3×3–5×5 states across eight rule sets, 282 with afloat hits, 115 with manual restrictions and 117 with forced cells. Independent legal sets agreed for 31,005 compatible fleets in total. All 6,226 available-cell marginals agreed exactly. The [path audit](paths.json) checked 13,218 observable branches and 31,220 complete labeled hunt paths. Maximum deviations were 2.23×10⁻¹⁶ bits for entropy and 4.45×10⁻¹⁶ for multiplicity-weighted path mass. All 78,528 inspected small-board sample leaves were compatible.
* The pre-holdout larger reference attempted 150 middle hunts, 40 late hunts beyond Standard, 150 already-exact hunts and 149 targeting states. DFS finished 62, 40, 150 and 133 respectively at 500,000 initial attempts. Capped states were excluded from exact error claims. Targeting and exact states bypass the live candidate. Hypothetical noisy rankings there are diagnostics only. The four-stream hunt comparison below shows *discovery* errors over available unknown cells and mean immediate loss vs the exact best action. Spearman correlations exclude constant vectors.
* A supplemental [conditional frontier calculation](early.json) on development trajectories after the freeze reached 13 early hunts with at most two sinks and 40 middle hunts at four or more sinks. It matched all counts and maps on 40 further overlapping DFS cases. Across eight streams, 1,024-path MAE was 0.01265 early and 0.01080 middle. Exact-best discovery was 45/104 and 197/320. Mean regret was 0.00829 and 0.00563. Of 94 and 220 accepted changes, zero and one were weaker than Standard. These selected reachable examples help cover large posteriors. They cannot calibrate all early histories.
* Across nonempty transforms of 32 larger development states, maximum mapped error between orientations was zero with canonical pooling and 0.06047 with the old rule. Across all reported estimation cells the largest total occupancy discrepancy was 1.11×10⁻¹³ or less. Symmetry, targeting bypass, corrections, low support, contradictory input, exact singleton ties and budget cases also have [unit tests](../../../src/test/neutral.test.ts).

| 1,024-path pooled discovery | States | MAE | RMSE | p95 / max absolute error | Exact best | Mean / p95 regret |
|---|---:|---:|---:|---:|---:|---:|
| Small hunts | 96 | .01004 | .01316 | .02637 / .05875 | 93.8% | .00085 / .00483 |
| Middle beyond Standard | 62 | .00970 | .01234 | .02480 / .05299 | 64.5% | .00374 / .02054 |
| Late beyond Standard | 40 | .00848 | .01069 | .02079 / .04288 | 40.0% | .00480 / .01522 |
| Already exact, diagnostic only | 150 | .00882 | .01127 | .02222 / .05809 | 65.3% | .00381 / .01879 |

On the two beyond-budget strata, unconfirmed changes were weaker 33/198 and 35/126 times, falling to 2/104 and 2/17 among accepted overrides. The discovery gap was optimistic by .01137 and .01593 on average, compared with confirmation errors of +.00074 and −.00170. About 94% and 97% of fixed-pair errors fell within two estimated SEs. These repeated measurements are correlated. They provide a calibration check, not a formal guarantee. Mean Spearman correlations were .922 and .842. Across four streams the mean number of distinct selected cells fell from 2.23 to 1.71 and from 2.83 to 1.30 after gating.

On the opening, averages across 128 pooled streams were ESS 467, largest share 1.14%, 1,024 unique fleets and zero duplicate paths. For the 62 middle and 40 late states these were ESS 969/1,008, largest share .17%/.13%, 1,004/874 distinct fleets and 5.5/54.6 duplicate paths. All these batches averaged essentially 100% acceptance. A deliberately restricted 74-miss fixture instead gave ESS 16.0 and a single path with 23.7% of the mass. Guard retained Standard. The JSON breaks out budget, phase, exact status and posterior count strata. The early conditional MAE fell from .0252 at 256 to .0127 at 1,024 and .0062 at 4,096. Higher precision costs more and does not address interior misspecification.

## Engineering and product limits

[Isolated Node timings](node.json) used ten warmups and 100 measured calls per case and arm. Opening p95 was 1.22 ms Standard and 3.16 ms guard. A discovery pass alone at 256/1,024/4,096 attempts cost 0.29/0.92/3.46 ms p95 on the opening. The 12-process full-game run averaged 156.0 vs 206.8 ms of policy computation per game. It used fixed work with time checks disabled for reproducibility. No primary guard refinement exceeded 48 ms there. Peak observed RSS was 263.2 MiB for a simulation process and 135.2 MiB for the separate Node timing process, including runtime and data. Neither measures a phone worker's heap.

The [browser benchmark](workers.json) started a new module worker for every request on an iPhone 13 viewport, including startup, messages and termination. Both arms used the same 17,592-byte experimental bundle for comparability. The shipped worker remains 7,660 bytes. Guard sent the valid baseline before refinement. Three warmups and 30 measured trials per arm, fixture and engine gave 960 measured calls per condition. The empty, manual and after20 examples used the full 2,048 paths. Exact, targeting and complete cases did zero sampling. The concentrated fixture retained Standard. All ordinary measured calls agreed with the reference and none expired.

| p95 round trip, ms | Chromium 156 | WebKit 27.2 |
|---|---:|---:|
| Opening Standard / guard | 11.01 / 29.32 | 13.00 / 28.00 |
| Manual Standard / guard | 11.77 / 31.85 | 10.55 / 28.10 |
| Slowest guard case | 31.85 | 28.10 |
| Slowest guard case under quota | 154.40 | 206.60 |

[Quota stress](workers-limited.json) ran at 50% of one CPU with a 20 ms period during the main simulation. Of 120 potentially sampled guard calls per engine, 113 Chromium and 116 WebKit calls expired safely. Cooperative polling can overshoot when descheduled. Maximum observed extra time reached 61.6 and 80 ms. These measurements include contention and cannot isolate the effect of the quota. No stale acceptance, invalid cell or frozen request occurred. Both ordinary and constrained runs terminated 25 jobs per engine, then obtained a fresh exact result. Injected deadline expiry returned D4. The probe also rejected 2,224 synthetic missing, malformed or stale envelopes per browser run. These tests exercise message and cancellation handling. They do not measure render frame times or production adoption of a two-stage response.

Baseline 72 tests rose to 78 with six research tests. TypeScript, ESLint, builds, both npm audits (zero findings), 44 Chromium/WebKit cases and both waiting-update lifecycle checks passed. Browser and lifecycle checks passed on both `/sea-battle-solver/` and `/alt-solver/`. The [baseline digest comparison](build.sha256) matched default HTML, JS, CSS and worker. The sole build difference was the generated service worker cache timestamp. No dependency or lockfile change. The tests cover corrections, undo, redo, fresh game, preferences, import and export, rapid input, stale cross-tab writes and offline launch. No new user-facing behavior or data collection.

**Physical phone checks remain outstanding.** Before any future integration, test real Safari and Home Screen launches, rapid manual shots and corrections, Messages switching, suspend/restore, airplane-mode worker startup, undo and refresh, VoiceOver, zoom and focus, repeated games for warmth and battery use. Desktop emulation cannot resolve these.

**Highest-value remaining question.** Can a conservative change to early perimeter preference retain the demonstrated gains while establishing the interior safety margin on independent layouts? This study leaves that question open. It supplies no evidence for a handoff threshold, personalized opponent model or public experimental setting.
