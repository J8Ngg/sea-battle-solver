# Sea Battle Solver

GamePigeon solver because I got tired of losing!

A little second screen for Sea Battle. Tell it where you missed, hit, or sank a ship, and it helps pick your next shot. Less guessing, fewer "wait, did I already try that one?" moments.

**[Open the solver](https://J8Ngg.github.io/sea-battle-solver/)**

![Sea Battle Solver](docs/screenshots/desktop.png)

## How to use it

Keep this open next to your GamePigeon match. Fire a shot in the game, then record the result here. Rows are letters, columns are numbers: **H4 = row H, column 4**.

- **Miss / Hit:** record what actually happened. A hit means the ship is still afloat.
- **Sink ship:** select the final hit, check that every segment is included, and confirm the sink. The surrounding no-touch squares get crossed out automatically.
- **Oops:** Undo/Redo, Clear cell, or Reopen ship. Bad taps happen.
- **Tiny phone squares:** turn on Large controls to pick the row and column separately. Quick miss / Quick hit is there if you want to enter a bunch of results quickly.

Your game and preferences save in your browser. No account, backend, or uploaded board data. After a successful online load, the production app can work offline too. Export important games if you want a backup—browser storage isn't forever.

This doesn't read your opponent's board or connect to Messages. You still enter the results yourself.

## Why it's useful

It keeps track of the **whole remaining fleet**, not just whichever square looks promising. Ships must fit in straight lines, respect the no-touch rule, explain your hits, and avoid your misses and confirmed sinks.

When a position is small enough, it checks every legal remaining fleet and gives exact hit probabilities under a uniform-fleet assumption. When that's too much work, it says so and uses a placement heuristic. Even then, the recommended square must be supported by at least one complete legal fleet.

That means "this shot is possible," not "this shot is guaranteed." Heuristic shading is a relative score, not a sneaky percentage. Information Gain also clearly says when it falls back to that heuristic.

The useful bits: sensible suggestions, automatic exclusions, easy corrections, and not making you do all the bookkeeping in your head. No magic "always win" claim.

## Does it actually help?

I ran **10,000 simulated games**: 1,000 shared boards from each of two placement styles, with all five strategies playing every board. Lower numbers are better.

| Strategy | Uniform boards: average shots | Edge-biased boards: average shots |
|---|---:|---:|
| Random legal guessing | 75.67 | 76.90 |
| Parity + targeting | 57.86 | 59.64 |
| Placement density | 57.22 | 61.65 |
| This solver: hit scoring | 57.10 | 61.13 |
| This solver: information gain | 57.09 | 61.13 |

The default solver took about **18.6 fewer shots than random legal guessing** on uniform boards—roughly 25% fewer. Across all **625,378 decisions**, there were **zero illegal recommendations or consistency failures**.

The honest catch: it didn't establish an advantage over ordinary placement density on uniform boards. On edge-biased boards, it saved about half a shot versus density, while parity had the lowest average. So the whole-fleet checking is a useful safeguard, not proof that this beats every simpler strategy. These are simulations, not a measured GamePigeon win rate.

For the numbers people: the hit-scoring solver's paired difference versus density was **−0.11 shots [−0.31, +0.09]** on uniform boards and **−0.53 [−0.74, −0.31]** on edge-biased boards (95% bootstrap intervals). Same boards, deterministic seeds, no tuning on this evaluation set.

[Full benchmark write-up](benchmarks/results/expanded/README.md) · [JSON summary](benchmarks/results/expanded/summary.json) · [CSV](benchmarks/results/expanded/summary.csv) · [Raw games](benchmarks/results/expanded/results.json)

## A few more nerdy details

- React + TypeScript + Vite. The solver runs in a worker so it doesn't take over the UI thread.
- 65 unit/integration tests and 28 Chromium/WebKit browser checks, plus offline/update checks.
- Independent exhaustive small-board validation matched 480 cell marginals exactly in the expanded benchmark.
- Desktop-browser worker round-trip p95 was about **14–28 ms** across the measured positions and budgets. **Not an iPhone performance claim.** [Measurement details](docs/performance.md)
- The default fleet is 4, 3, 3, 2, 2, 2, 1, 1, 1, 1. Ships can't touch, including diagonally. The model follows community GamePigeon references; current iOS behavior still deserves a hands-on check.

[How the solver works](docs/solver.md) · [Phone screenshot](docs/screenshots/mobile.png) · [Large controls](docs/screenshots/mobile-large-controls.png)

MIT licensed. Unaffiliated with GamePigeon. Just tired of losing.
