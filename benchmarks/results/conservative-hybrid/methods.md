# Conservative hybrid study methods

Read the [development rules](../../../docs/hybrid-development.md) and [confirmation rules](../../../docs/hybrid-confirmation.md) as frozen. December 14, 2026. Source branch `astra/conservative-hybrid` starts from `ed61617` on the neutral branch. Main and origin/main were both `0556e38f85274934fb9f138a3330e8f991e1f888` at inspection. Its engine, worker and other runtime code were identical to the research baseline. The budget files and other local edits on the endgame checkout were left alone.

## Replication and mathematical model

The [source check](archive.json) matched all 23 files in the previous main manifest. Replaying Standard, historical neutral and Guard on the first 15 previous main boards and delayed Guard on the first 15 pilot boards gave identical actions, feedback and policy reasons for 3,434 steps across 60 games. The older pilot's complete delayed comparison reproduced −0.240 shots. The 10,000 previous paired rows reproduced Guard's five deltas of −1.0395, −1.9285, −1.107, +.302 and −1.9685. Prior uniform, edge and interior severe counts were 52, 72 and 49. This background informed the question. It was excluded from the fresh efficacy estimates.

The current rule set uses 20 cells in straight ships of lengths 4, 3, 3, 2, 2, 2, 1, 1, 1, 1 on the 10×10 board with no contact even diagonally. A hit continues the turn. This follows the existing simulator. Independent physical-device validation of GamePigeon rules remains outside this experiment. Empty fleet, inconsistent evidence and insufficient search retain separate statuses. Public evidence includes confirmed groups, misses, afloat hits and validated manual restrictions. A sink consumes the specific ship and blocks its halo for free. A fully hit but unreported remaining ship cannot explain afloat hits. Final singleton ties preserve 1/N occupancy and (N+1)/2 expected remaining shots. Other singletons can constrain each other.

The [previous derivation and technical sources](../../../docs/neutral-sampling-math.md) apply unchanged. Each compatible original fleet has one remaining unlabeled completion after removing fixed sinks. For the discovery and confirmation trials, choose in descending length order among k_j compatible placements at stage j. Proposal path mass is q = product(1/k_j). Weight completed paths by product(k_j), dead ends by zero. Each legal completion has product(m_l!) orders, where m_l is the number of remaining length-l ships. The multiplicity cancels in normalized occupancy sum(w I_c)/sum(w). A singleton has one orientation. Every compatible ordering survives each mask update. No sample survives an edit. The self-normalized estimator has finite-sample bias. ESS and path acceptance alone do not certify its accuracy.

The separate hidden-board generator proposes independent labeled placements and rejects the entire tuple on a conflict. Weight 1 for uniform. Edge and interior use factors of 1.5 per occupied cell in their respective region. Corner uses 5 per literal-corner singleton. Small perimeter uses 2.5 once per ship of length one or two touching the perimeter. This induces the specified product of weights on legal fleets because label multiplicity is constant. The generator and the sampler have distinct pseudorandom domains. Only the simulator observes these placements or the law. The two policies with sampling share deterministic public-state streams on matched evidence.

The exact opening sweep and independent 64,000 accepted rejection draws were rerun, matching [all 15 reference orbits](../neutral-sampling/opening.json) byte for byte. The exact count is 1,855,545,978,831,780. Immediate model occupancy is 25.642% for A3, 24.737% for F1 and 17.820% for D4. These explain a neutral opening preference, without proving a game-length ordering. Canonical mapping sorts entire public evidence including each sink. Only maps attaining that same canonical evidence are pooled. Weighted orbit indicators average within a trial. Mapping back an occupied image gives a complete witness. Ordered tie breaks can choose different members of an equivalent set.

## Frozen hybrid

The only additional decision is a comparison to the strongest supported interior candidate during early hunt. No dependence on move chronology, region hit rate, hidden policy or layout identity. The switch cannot reinterpret a sequence of targeting shots as opening searches. The UI may receive manually entered games without a complete history.

```text
b = certified Standard Hit result
if unsupported, exact, not ready, targeting or out of time: return b
d = 1,024 canonical neutral trials with public stream 0/a
if weak or invalid: return b
c = first row-major maximum of d
if confirmed sinks < 3 and c is on the perimeter:
    j = best interior square with positive discovery mass and placement score
    if j exists and d[c] − d[j] ≤ 0.06: c = j
if c is already Standard's action: return b
q = 1,024 independent confirmation trials on 0/b
g = weighted mean of I(c) − I(b.action) on those trials
if weak, invalid, expired, g ≤ 0.01 or g ≤ 1.5 SE: return b
return the independently supported balanced search choice c
```

Perimeter means row A or J or column 1 or 10. Both batches require ESS ≥204.8 and largest normalized mass ≤.025. Estimate SE by sqrt(sum(w² (X−g)²))/sum(w) on paired indicators X. This heuristic check reduces reuse of the discovery winner's optimistic estimate. It gives no confidence guarantee over repeated decisions. The .06 bound applies only to discovery nomination. It is neither a bound on true neutral regret nor a promise of better play. A positive completed sample certifies the changed action. Unsupported, degenerate or out-of-time results preserve the existing certification. No sampled zero proves exclusion and no sampled one proves a forced hit.

A hunt has zero unresolved hits. Early, middle and late hunts have 0–2, 3–6 and 7–9 confirmed sinks, respectively. A targeting shot is any action with at least one outstanding hit. The number of hunt shots on the perimeter in a window excludes targeting, including a follow-up sink shot. In [full metrics](main/summary.json), fields beginning with discoverLength and sinkLength average the one-based indices across all ships of each length within a game. AtRisk counts games reaching that many shots via the mean of a 0/1 field times its denominator. Window summaries condition on reaching the window. finalN and finalShots condition on a singleton being last, with N measured just after the ninth sink. Exact halos are free. All other completed-game metrics count one observation per layout and arm.

## Development results

| Policy | Mean Δ, screen | Worst law Δ | Severe / 800 | Interior perimeter hunts in first ten | Mean Δ, second block |
|---|---:|---:|---:|---:|---:|
| Standard | 0 | 0 | 0 | 0.00 | 0 |
| Previous Guard | −0.700 | +0.069 | 28 | 4.18 | −1.240 |
| Half rank blend | −0.903 | +0.775 | 14 | 0.27 | — |
| Rising sample rank | −1.200 | −0.238 | 9 | 0.60 | −0.857 |
| Interior within .06 | −0.919 | −0.219 | 16 | 0.71 | −1.241 |
| Wait for first sink | −0.709 | +0.525 | 12 | 1.16 | — |
| Early .09 threshold | −0.648 | −0.150 | 8 | 0.51 | — |

[Screen](screen/summary.json) used 160 paired layouts per law and 300 additional D4-first Guard games. [Finalists](finalists/summary.json) used an independent 400 per law. The rank blend and ramp used mean ranks for ties on positive-support cells, with 0.5 on singleton sets. Their scores are dimensionless, never probabilities. The fixed blend and first-sink control lost ground on interior. The strong threshold had a weak second peripheral effect and a smaller balanced gain. Ramp won the first block but failed to retain two one-shot peripheral benefits in block two. Both finalists were admissible under the exploratory criteria. Diversity won the locked pooled ranking 1.130 to 0.955, with a simpler decision rule and larger recovery in interior early hunt cost. The ramp had lower pooled worst-group severe risk, 1.79% vs 3.57%. The choice was made before generating the confirmatory set.

Across the two blocks, diversity reduced interior perimeter hunt count by 3.39 in the first ten shots and early hunt cost by 1.45 vs Guard. Pooled Δ on interior was +.027. Block two alone was +.125 [−.550, +.813] vs Standard. The narrower estimates after selection are exploratory. The development filter used for this choice was never substituted for release criteria.

## Numerical evidence

[Path and outcome inspection](paths.json) and [validation](validation.json) found exact agreement on 600 distinct reachable 3×3 through 5×5 states across eight rule sets. There were 282 with afloat hits, 115 with manual exclusions, 117 with forced cells, 31,005 surviving fleet occurrences and 6,226 legal marginals. All 78,528 sampled leaves inspected were compatible. Maximum path-mass discrepancy across 31,220 labeled paths was 4.45×10⁻¹⁶ or smaller. The 13,218 outcome branches agreed, with entropy discrepancies at most 2.23×10⁻¹⁶. Unit cases add contradictions, concentrated and empty support, nonfinite inputs, no-touch, one legal action, alternate settings, corrections and hidden-layout independence.

The original larger-board check on 150 fresh development traces deliberately aborted because only 82 beyond-Standard hunts completed at the 500,000-attempt reference cap, below the archived diagnostic minimum of 100. This was a reference coverage shortfall. The first 150 counts are retained in validation.json. Using 240 existing screen traces without changing game outcomes or candidate parameters yielded 76 middle and 57 late complete counts beyond Standard. Further completed references covered 240 Standard-exact hunts and 213 targeting states. The 164 capped middle and 23 capped target states did not supply exact values. These selected cases measure tractable inference, with no generalization to every history.

| Pooled discovery, 1,024 paths | MAE | RMSE | p95 / max absolute error | Rank correlation | Exact best | Mean immediate regret | Mean confirmation error |
|---|---:|---:|---:|---:|---:|---:|---:|
| Small | .01004 | .01316 | .02637 / .05875 | .937 | 93.8% | .00085 | +.00228 |
| Middle | .00980 | .01249 | .02469 / .05753 | .915 | 61.8% | .00460 | −.00051 |
| Late | .00865 | .01092 | .02169 / .04150 | .832 | 41.7% | .00579 | −.00053 |
| Opening | .00527 | .00674 | .01349 / .02889 | .976 | 68.0% | .00192 | +.00073 |

Discovery metrics average over four streams per nonempty state and 128 opening streams. Spearman correlation excludes constant vectors. The [conditional frontier reference](reference.json) independently counted 104 histories and agreed on all 48 overlapping DFS counts and maps. It checked mass, exclusions, positive support, rotated or reflected score maps and 416 Guard decisions against the frozen original. Maximum mapped discrepancy was zero. In 17 early hunts times four streams, mean immediate regret was .1261 for Standard, .0064 for Guard, .0290 for ramp and .0226 for diversity. Of 66 accepted diversity changes, 24 selected below the sampled leader and none had lower true occupancy than Standard on these examples. This explicitly measures the tradeoff between regional coverage and immediate neutral probability.

## Interpretation of confirmatory statistics

The main estimand is complete-game shots on the same layout. All 20 hits are required, so the difference equals the difference in misses or attacking turns. A complete game uses one more attacking turn than misses. No head-to-head opponent process is modeled. The full table and JSON report inclusive ≥5/10/15/20 relative losses and counts of fewer/equal/more shots. Intervals resample whole layout rows 10,000 times per law, using type-7 interpolation. Primary 99% intervals control five comparisons by Bonferroni under the bootstrap approximation. Pointwise 95% intervals and subgroup/trajectory warnings are separately identified. The balanced gain and retention ratio resample within each law and preserve within-layout covariance. The fixed production-intended stream is 0. The first 60 layouts per law have five additional paired streams for both policies. Only their layout means enter alternate-stream intervals. No game in the adverse subset adds a new independent observation.

The fixed A3/D4 subgroup uses both counterfactual occupancies only in analysis after play. The actual hybrid and Standard open at the same cell, so their actual both-hit subset is simply D4 occupied. Warning intervals apply the prespecified conservative thresholds. Subgroups are conditional associations. They cannot assign causality to an action. The [preregistration](../../../docs/hybrid-confirmation.md) fixes the statistical decision, including the stream and early trajectory checks.
