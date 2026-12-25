# Sea Battle Solver

GamePigeon solver because I got tired of losing!

A little second screen for Sea Battle. Tell it where you missed, hit, or sank a ship, and it helps pick your next shot. Less guessing, fewer "wait, did I already try that one?" moments.

**[Open the solver](https://jonathan-garcia.dev/sea-battle-solver/)**

![Sea Battle Solver](docs/screenshots/astra-desktop.png)

## How to use it

Pick **8×8**, **9×9** or **10×10** above the board. Each size remembers its own match, fleet, history and search settings in this browser. New visitors start on 10×10. Switch to the matching size before importing a save.

Keep this open next to your GamePigeon match. Fire a shot in the game, then record the result here. **H4** means row H, column 4.

Playing 10×10 and know where your friend likes to stash the little boats? Try picking your first 10–15 shots yourself, then follow the suggestions. That's a rule of thumb. You can use the solver from shot one or pick your own square anytime. Record every result from the start.

- **Miss / Hit** record what actually happened. A hit means the ship is still afloat.
- Select the final hit, tap **Sink ship**, check that every segment is included, and confirm the sink. The surrounding no-touch squares get crossed out automatically.
- Bad tap? Use **Undo**, **Redo**, **Clear cell** or **Reopen ship**.
- **Large controls** lets you pick the row and column separately. Catching up? Tap **Quick miss** or **Quick hit** to enter a whole batch. Return to **Select** for sinks or corrections.
- Each distinct miss, hit or confirmed ship segment counts as a shot. One turn can cover several shots. Dots around a sink and manual exclusions don't count.

Want to keep score? Scroll below the shot count and tap **Set up my fleet** while you can still see your ships. Tap a starting square, check the preview, then confirm. You can also rotate the ship or tap the other end. Tap a placed ship to fix it. **Back to game** takes you straight to your next shot.

Tap **+1** for each shot your friend takes, including the extras after a hit. **End match** lets you save the result. You can skip all of this and play as usual. Your own fleet never changes the solver’s suggestions.

Your game and preferences save in your browser. No account required. When research is open, players aged 16 or older can choose what to share from Match summary. The app sends a match only when you consent and submit. Save the private receipt to withdraw from Research receipts. After a successful online load, the app can work offline too. Export important games if you want a backup.

This doesn't read your opponent's board or connect to Messages. You still enter the results yourself.

## Why it's useful

It keeps track of the **whole remaining fleet**. Ships must fit in straight lines, respect the no-touch rule, explain your hits, and avoid your misses and confirmed sinks.

When a position is small enough, it checks every legal remaining fleet and gives exact hit probabilities under a uniform-fleet assumption. When counting runs out of budget, it ranks placements and checks that the suggestion fits a complete legal fleet. **Balanced search** can refine a Standard Hit suggestion using samples of legal fleets. Before the third sink it can favor an interior square in a close call. The heatmap still shows placement scores.

Tap a square in **Select** to see its score. The outlined square is the suggestion. Circles show other exact choices tied on the current objective. Information Gain can tie even when the hit chances differ. Heuristic scores give no odds, and other squares with the same score might be impossible.

If there's one single-cell boat left and ten equally likely spots, B1 and J1 both get 10%. B1 just comes first in board order. Pick J1 if you know your friend.

[Opening tip](docs/screenshots/astra-opening.png) · [Last boat in dark mode](docs/screenshots/astra-singleton.png)

## Smaller boards

The 8×8 board has seven ships (4, 3, 3, 3, 2, 2, 2). The 9×9 board has eight (4, 4, 4, 3, 3, 3, 3, 3). Standard Hit starts at A3 on both, then uses the same guarded Balanced search as 10×10, which still opens at D4.

On 1,150 fresh synthetic layouts per size, this combination saved an average of 0.91 shots on 8×8 and 0.58 on 9×9 versus placement scoring with the same exact endgame. We gave equal weight to uniform, edge, corner, interior and small-ship perimeter models. Individual games can go the other way. These tests tell us how the strategies clear simulated fleets. We haven't measured how GamePigeon generates smaller boards.

## Does it actually help on 10×10?

The [original benchmark](https://github.com/J8Ngg/sea-battle-solver/tree/0650f61/benchmarks/results/expanded) ran **10,000 simulated games**. All five strategies played the same 1,000 boards per placement style. Lower numbers are better.

| Strategy | Uniform mean shots | Edge-biased mean shots |
|---|---:|---:|
| Random legal guessing | 75.67 | 76.90 |
| Parity + targeting | 57.86 | 59.64 |
| Placement density | 57.22 | 61.65 |
| Solver hit scoring | 57.10 | 61.13 |
| Solver information gain | 57.09 | 61.13 |

The original solver took about **18.6 fewer shots than random legal guessing** on uniform boards—roughly 25% fewer. Across all **625,378 decisions**, there were **zero illegal recommendations or consistency failures**.

The comparison didn't establish an advantage over ordinary placement density on uniform boards. On edge-biased boards, it saved about half a shot versus density, while parity had the lowest average. Whole-fleet checking is a useful safeguard. These games measure shot counts. Real match win rates are unknown.

The hit-scoring solver's paired difference versus density was **−0.11 shots [−0.31, +0.09]** on uniform boards and **−0.53 [−0.74, −0.31]** on edge-biased boards (95% bootstrap intervals). Same boards, deterministic seeds, no tuning on this evaluation set.

[Full benchmark write-up](benchmarks/results/expanded/README.md) · [JSON summary](benchmarks/results/expanded/summary.json) · [CSV](benchmarks/results/expanded/summary.csv) · [Raw games](benchmarks/results/expanded/results.json)

Reproduce the same paired comparison with Node 24 and `npm ci`, then run `npm run benchmark -- --games 1000 --seed 482917 --out reproduction`. This writes a separate report and leaves the published results alone. The [hybrid study](benchmarks/results/conservative-hybrid/report.md) compares the new search with that original Standard Hit fallback on fresh layouts.

## A few more nerdy details

- React + TypeScript + Vite. The solver runs in a worker so it doesn't take over the UI thread.
- 89 unit and integration tests, 48 Chromium and WebKit browser checks per base path, plus offline update tests. [Review and verification](docs/product-reevaluation.md)
- Independent exhaustive small-board validation matched 480 cell marginals exactly in the expanded benchmark.
- Earlier desktop-browser worker round-trip p95 was about **14–28 ms** across measured positions and budgets. Phone performance can differ. [Measurement details](docs/performance.md)
- The default fleet is 4, 3, 3, 2, 2, 2, 1, 1, 1, 1. Ships can't touch, including diagonally. The model follows community GamePigeon references. Check the fleet in your game before using the suggestions.

[How the solver works](docs/solver.md) · [Phone screenshot](docs/screenshots/astra-mobile.png) · [Large controls](docs/screenshots/astra-mobile-large-controls.png)

MIT licensed. Unaffiliated with GamePigeon. Just tired of losing.
