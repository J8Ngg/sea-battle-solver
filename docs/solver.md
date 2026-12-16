# Solver design and mathematical contract

## State and observations

`GameState` contains only rules and explicit observations: misses, unresolved hits, confirmed sunk ships, and unavailable cells with reasons. Derived inventory, sunk halos, available cells, and recommendations are recomputed. Undo/redo stores immutable snapshots, capped at 150 past states. A sink is one transaction: validate a straight contiguous shape, consume one remaining ship of its length, and remove its unresolved hits. A correction never silently deletes another observation.

An unresolved **hit means still afloat**, not merely "occupied but sink status unknown." Every candidate remaining ship must contain at least one not-yet-hit cell. This models observable hit vs sink feedback, including ruling out length-1 ships as explanations for an unsunk hit. Users entering historical games must explicitly confirm every sunk ship. This additional condition is included in both the production solver and independent oracle.

Immediate validation covers coordinates, duplicates, straight sunk shapes, inventory, touching distinct known ships, and diagonal unresolved hits. More complex infeasibility is decided by full search, if the budget permits it. Structural errors reject the transaction with a message. Globally inconsistent but structurally valid observations remain editable and undoable, with no recommendation while inconsistency is proven.

## Placement geometry

Each straight placement has a cell list, arbitrary-width JavaScript `bigint` occupied mask, and a mask covering itself plus its no-touch neighbors. JavaScript BigInts are not restricted to 64 bits; a single 100-bit value covers the board. Cache keys are board size, no-touch setting, and ship length. Singletons have only one orientation.

Candidate placements exclude misses, manually unavailable cells, fixed sunk segments/halos, and forbidden contact with unresolved hits outside the placement. Under no-touch rules this forces adjacent hits into the same straight ship without greedily merging separated groups. Hits separated by water may be assigned jointly or separately, according to globally legal configurations and remaining inventory.

## Complete fleet enumeration

Ships are assigned in descending length order. For repeated lengths, placement IDs must strictly increase, independent of the traversal order. A completed assignment therefore corresponds to exactly one unlabeled fleet. Masks ensure each new placement avoids previously occupied cells and their halos. Every observed unresolved hit must be covered at completion. Every length from the remaining inventory is assigned exactly once.

Pruning computes whether any compatible placement of the remaining lengths can cover every uncovered required cell. This is a necessary condition only. It may keep infeasible branches but never removes a feasible one. Candidate order prioritizes required cells to find witnesses quickly; it does not alter exact counts when enumeration finishes. Search branch limits count candidate visits, including rejected candidates, to bound scanning as well as recursion.

The full-fleet search has these distinct outcomes:

1. Exhaustive, positive count: exact posterior calculation is allowed.
2. Exhaustive, zero count: the position is proven inconsistent.
3. Incomplete: no counting or posterior inference is justified from the explored subset. A discovered complete assignment is only an existence witness.

The search uses bounded recursion and cached geometry, but does not implement memoization or an unbounded transposition table. Maximum supported fleet depth is 20. The benchmark records the cost of this deliberately simple, auditable design.

## Prior and exact marginals

The declared prior is uniform over **unlabeled complete legal fleets** for the configured rules. Once fixed sinks and shot feedback are conditioned on, each consistent unlabeled remaining arrangement has equal weight. Fixed sinks do not create varying identity multiplicities among remaining arrangements.

For an available cell c, exact `P(hit(c) | evidence)` is the number of enumerated complete arrangements occupying c divided by the total enumerated arrangements. Miss, hit, sunk, unavailable and derived blocked cells are never recommended. The probability array exposes values only for available shots, so its sum is the total remaining ship cells minus already observed unresolved hits. Known occupied cells are intentionally zero in this shot-selection array; it is not an occupancy map of already-observed cells.

Only a count equal to the exhaustive total proves a forced hit. A witness, local placement count, or incomplete search cannot prove it. UI rounding never converts a non-certain value to 100%.

## Heuristic fallback and certification

On budget exhaustion, the default score is the number of locally compatible placements covering a cell, multiplied by remaining inventory of that placement's length. In target mode only placements covering at least one unresolved hit contribute. This intentionally prioritizes potential extensions. It is not a posterior distribution and its scale is arbitrary.

Rank available cells by score, breaking ties in row-major order. If the best-ranked cell occurs in an already found complete arrangement, it is certified feasible. Otherwise run a bounded existence search with that cell additionally required to be occupied. Up to 12 ranked candidates can be tried, each with `max(400, floor(initialBudget/4))` branches, sharing the elapsed-time deadline. An exhaustive unsuccessful certification can zero that particular cell's heuristic score. If certification runs out, an existing witness can still provide a lower-ranked available shot. If no witness exists within budget, return `unresolved`, not a made-up recommendation.

The resulting heuristic heatmap contains locally compatible scores, not globally supported marginals for every cell; **only the recommended shot is necessarily certified**. Search does not normalize or count partial configurations to make estimates. This avoids the highly biased "first N DFS leaves are random samples" error. The original placement ranking remains the certified fallback.

### Balanced search

For Standard Hit on the default rules only, the worker can refine an incomplete, certified hunt. It uses up to two independent batches of 1,024 complete-fleet proposals. A separate stream from the same public evidence checks the proposed improvement over the original shot. Before three confirmed sinks, an interior nominee within six percentage points of a perimeter leader may be preferred. Sampling has at most 48 ms of cooperative time within Standard’s existing 700 ms allowance. A weak, late or invalid batch leaves the certified choice in place.

The worker marks an accepted change with `balanced: true`. The placement heatmap and selected score retain their original meaning. A balanced recommendation can differ from the highest placement score or estimated occupancy. No sampled percentage, certainty or alternative marker follows from this comparison. Exact shots, unresolved-hit targeting, Deeper, Information and custom rules bypass it. [Policy, validation and study limits](../benchmarks/results/conservative-hybrid/report.md)

## Strategies and observed outcomes

Hit search maximizes exact model occupancy when enumeration finishes. Incomplete positions follow the rules above. Information gain is available only when all configurations have been counted. For each candidate shot, partition configurations into:

- miss;
- hit with the struck ship still afloat;
- sunk, keyed by the entire specific ship's cell set.

The sink partition uses a full-ship confirmation because that is the explicit UI observation. Different possible sunk ships with the same final cell are distinct feedback only when the player supplies their segments. No unseen identity or unhit segment is inferred. The expected entropy reduction from deterministic feedback equals the entropy of these outcome probabilities: `-sum(p * log2(p))`. The displayed hit probability includes both hit and sunk outcomes. Information gain score is measured in bits. Complete information ties use hit probability and then row-major order.

On a 4×4 no-touch board with remaining lengths [2,1] and a miss at B2, the exact immediate-hit policy chooses A3, while information gain chooses A1 despite its slightly lower hit probability. A regression checks this difference and independently recomputes outcome partitions. This objective is not a claim of minimum expected shots, turns, or maximum win probability.

If hits continue the turn and misses end it, one-step continuation is exactly immediate hit chance. In a successful isolated run, misses equal opponent opportunities, and own attacking turns equal misses + 1. The winning hit does not yield an additional opponent opportunity. With alternating shots, opportunities instead equal total shots − 1. Both rules are simulator-tested. An opponent-aware winning probability would require an explicit opponent model and game-progress observations; neither is assumed here.

## Uniform board generation: why rejection is justified here

Benchmark boards use independent uniform placements for temporarily named ships, followed by **whole-fleet rejection** on any overlap/contact. This differs from sequentially retrying only a colliding ship, which is generally biased.

Let a length L have `N_L` possible geometric placements, and let its fleet multiplicity be `m_L`. A specific complete labeled tuple has proposal probability `product_L N_L^(-m_L)`, which is constant for every tuple. Conditioning on the tuple being legal preserves equal probability among legal labeled tuples. Each unlabeled legal fleet has exactly `product_L m_L!` labeled preimages: ships have distinct, nonoverlapping placements, and only equal-length labels may be permuted. That multiplicity is constant. Forgetting the names therefore gives a uniform distribution over unlabeled legal fleets.

The implementation can reject an invalid prefix early without drawing its remaining suffix: summing the independent probabilities of all suffixes is 1. It starts a new entire fleet after rejection; it never retains the previous valid prefix. As with ordinary seeded simulation, the distribution argument assumes independent ideal random draws; Mulberry32 provides a reproducible finite pseudorandom stream, not physical randomness.

The edge-biased population instead selects each named placement with weight `1 + 2 * numberOfBoundaryCells`, then rejects entire illegal fleets. The accepted board mass is proportional to the product of those weights. Equal-length labels still have constant multiplicity, but this is deliberately nonuniform. Solver inference continues to use the declared uniform prior, allowing a distribution-shift stress test.

10,000 generated small-board samples are compared with exhaustive occupancy marginals in the benchmark. That empirical diagnostic complements the argument; it is not the proof. Neither generator is used as an inference sampler.

## Benchmark fairness and limits

The hidden board stays in `simulate`; the policy receives a cloned public `GameState`. A shot is chosen before simulator feedback is looked up. Full sink cells are disclosed only when every segment has actually been fired at. All agents share no-touch deductions after confirmed sinks. Random/parity agents may waste shots on cells that more elaborate inference could rule out, but may not repeat shots or use observed/sunk/derived-forbidden cells. Production fleet recommendations have the stronger existence-certificate requirement.

Random, parity with hit targeting and singleton fallback, independent density, fleet-hit, and fleet-information run on identical boards. Fleet and density use identical local candidate/density logic, so the comparison isolates global certification/exact enumeration. Seeded random/parity ties are reproducible. Dense/fleet ties are row-major. No hidden tuning or external solver code is used. The benchmark aborts on illegal moves, infeasible valid games, or incomplete simulations instead of silently omitting failures.

The expanded run uses 1,000 boards per population and 5,000 seeded percentile bootstrap resamples (the preserved initial report used 30 boards and 2,000 resamples). Pairing is checked by seed, not assumed from row order. Sample standard deviation uses n−1. Paired intervals are pointwise, without multiple-comparison correction. A one-shot practical improvement threshold is recorded before evaluation; it is a reporting convention, not a universal usefulness criterion. Policies are not tuned against these boards. Source hashes, seeds, raw boards and per-game outcomes are exported alongside compact JSON/CSV and Markdown.

There is no opponent policy or head-to-head protocol, so a win rate is not defined. Timing measures Node decision calls (including cloning and public-state derivation), not browser rendering, worker startup, or Safari performance. Process peak RSS through aggregation includes harness overhead and stored output, before JSON export. Node budgets reproduce decisions; elapsed-time caps are disabled in the harness to avoid machine-speed-dependent choices. Separate [browser measurements](performance.md) include fresh worker startup and delivery, on desktop hardware only.

## Workers, persistence, and updates

Each observation starts a fresh worker. Cleanup terminates the previous worker rather than waiting for synchronous DFS to process an in-band cancellation message. Request IDs reject late replies. The render hook additionally compares serialized state/options, immediately hiding results computed for previous inputs before the next effect runs. Worker failures are visible and never prevent editing observations.

Only JSON game/history data is persisted, never BigInt masks or computed scores. Schema versions are checked before restoration, and malformed history is rejected. Local storage uses a namespaced key; offline asset caches are independently versioned and scoped to the service-worker path. A new service worker does not force itself onto an existing tab. Static cached responses ignore `Vary` headers because module fetches can include Origin headers absent during precache; only this app's known same-origin assets are cached.

UI transactions now use a pure session reducer. Batched quick entries, undo/redo, selection and sink drafts operate on the latest queued history rather than a render's closed-over history. Validation failures preserve the current history and editable draft. This does not change the engine's snapshot/validation contract. Preferences have a separate versioned key and validated values, independent of game history. Game persistence runs after state changes and again on page-hide/hidden transitions.

Solver result metadata explicitly distinguishes the requested strategy, search-budget fallback, and certificate scope. The UI hides old shading as well as old recommendations while a new request is pending. The worker sends a single final answer and the UI rejects duplicate replies.

## Interpreting a suggestion

The display derives its summary from a ready worker response and the same board as the grid. During a sink draft it hides suggestions until the shape is confirmed or canceled. Peer comparisons use the engine's unrounded primary score. Exact hit ties use equal counts divided by the same total. Information ties use equality of the computed entropy, so tiny floating-point differences can separate theoretically equal entropies. The secondary ordering favors more hits and then row-major order. A cell with zero feasible hits never receives an alternative marker, even when all scores are zero bits.

For one remaining length-one boat with no afloat hits, each legal open square defines exactly one completion. The uniform model gives each 1/N. With several boats, exclusion neighborhoods can leave different numbers of completions. Heuristic ties count equal positive placement scores without marking alternatives as feasible. A balanced choice has no displayed peers because equal local density does not imply equal two-batch decisions. The selected cell shows its own score. Heatmap intensity maps positive scores from 6% to 32% ink against the paper color, relative to the current maximum. A zero score receives no tint. While targeting a hit, a zero heuristic score can still be occupied.

The v0 import and v1 history formats and preference keys are unchanged. Only recognized fields are restored. A file import inserts its current board as an undoable edit. A normal page restore retains past and future. Storage writes compare the previously read serialized value with the latest browser copy. A detected conflict pauses writing and offers export, reload or an explicit overwrite. This protects against a stale tab hiding later. Browser storage does not provide an atomic merge for precisely simultaneous writes. Prefer editing in one tab.

## References reviewed

- [Game-Pigeon-Solvers, Sea Battle README](https://github.com/k-gerner/Game-Pigeon-Solvers/blob/master/seabattle/README.md): community GamePigeon turn/spacing description and example density approach; no source copied.
- [Patrick O'Neill, Battleship](https://nulliq.dev/posts/battleship/): first-person fleet/spacing description and heuristic ideas. Its heuristic terminology is not treated as calibrated probability here.
- [Current comparison of Admiral and Battleship Calculator](product-reevaluation.md#research-checked-on-13-december-2026) includes mobile browser checks.
- [Vite static deployment](https://vite.dev/guide/static-deploy) and [GitHub custom Pages workflows](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages): deployment preparation only; no deployment has been performed.
