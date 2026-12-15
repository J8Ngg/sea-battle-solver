# Reproduce the neutral study

Work from the root of the local branch `astra/neutral-fleet-sampling` in `/home/jonathan/.codex/worktrees/neutral/sea-battle-solver`. All experiment paths below are relative to this checkout. The original, read-only inputs for historical audit and overlap checks are separate. The core pilot and main simulator need neither other worktree. Historical raw files and the new 362 MiB of main checkpoints are excluded from Git. Compact outcomes, all 10,000 paired layout hashes, representative traces and per-arm metrics are committed.

| Revision | Role |
|---|---|
| `0556e38` | Current app baseline, matching local and remote main at inspection |
| `17979a4` | Development run, original pilot source signature |
| `792431d` | Locked confirmatory design, seed blocks, runner, policy, reference checks and worker fixtures |
| `8386e9c` | Conditional references, worker transport, reproduction and statistical tools |
| `8bf6545` | Main outputs, prior neutral-only extraction and post-run diagnostics |

The pilot commit records an intermediate TypeScript annotation and lint issue in the test harness. Both were resolved before the freeze without changing decisions. In the current tree the pilot uses the same layouts and policies with the newer manifest and stricter resume checks. The main manifest hashes the frozen files directly. See [analysis hashes](analysis.sha256) for additional tools. Timestamps, RSS and elapsed times vary. The board hash uses ordered JSON triples of seed, population and ship arrays. For main it must be `a1d811b85c465926c750f24cd667faf248c5bd3db3d386342d86503939dc4e2f`.

## Core commands

Node 24.22.2, npm 12.2.2, Linux x86-64, Intel i7-13700F, 12 simulation processes. No new runtime or development dependencies. Use new output names. In the shell examples below, the checkouts named by the two variables must contain their original research data.

```sh
npm ci
previous=/home/jonathan/.codex/worktrees/adaptive/sea-battle-solver
earlier=/home/jonathan/sea-battle-solver
results=benchmarks/results/neutral-sampling
scratch=$(mktemp -d)
sha256sum -c "$results/analysis.sha256"

g++ -O3 -std=c++17 benchmarks/neutral/opening.cpp -o "$scratch/opening"
g++ -O3 -std=c++17 benchmarks/neutral/conditional.cpp -o "$scratch/conditional"
"$scratch/opening" > "$scratch/opening.json"
cmp "$scratch/opening.json" "$results/opening.json"
node --import tsx benchmarks/neutral/audit.ts "$previous" > "$scratch/audit.json"
node --import tsx benchmarks/neutral/prior-stats.ts "$previous" historical-new

npm run benchmark:neutral -- --stage pilot --seed 2110000001 --workers 12 --out local-pilot
npm run benchmark:neutral:report -- local-pilot
node --import tsx benchmarks/neutral/controls.ts local-pilot
node --import tsx benchmarks/neutral/recheck.ts local-pilot
npm run benchmark:neutral:validate -- local-pilot validation-new "$previous"
node --import tsx benchmarks/neutral/paths.ts paths-new
node --import tsx benchmarks/neutral/early.ts "$scratch/conditional" local-pilot early-new

npm run benchmark:neutral -- --stage main --seed 2910000001 --workers 12 --out local-main
npm run benchmark:neutral:report -- local-main
node --import tsx benchmarks/neutral/recheck.ts local-main
node --import tsx benchmarks/neutral/overlap.ts "$earlier" "$previous" local-pilot local-main overlap-new
node --import tsx benchmarks/neutral/phase.ts local-main
node --import tsx benchmarks/neutral/losses.ts "$scratch/conditional" local-main
node --import tsx benchmarks/neutral/resume.ts local-main local-repeat
cmp "$results/main/pairs.csv" "$results/local-main/pairs.csv"
```

The two C++ programs use GCC's 128-bit integer support. The opening rejection RNG uses the standard library's uniform integer distribution. An alternative C++ library can yield different rejection traces with identical exact counts. A new simulation writes one atomic JSON checkpoint per layout after completing all arms. Filenames use `5 * index + populationIndex`. The runner requires a new output directory or the identical interrupted command with `--resume` appended. Preserve any failure records and investigate the failure before further runs. A genuine policy error invalidates the confirmatory run. No timing observation is used for retuning. [Resume test](resume.json) copied a completed run except the last 12 layouts, rejected changed seeds and regenerated all 1,923 actions identically excluding elapsed times. Local copies require extra space.

The [validation file](validation.json) includes the original replay comparison, reference coverage, orbit winners and errors by method and budget. The conditional extension and exact outcome/path checks are supplemental analyses after the freeze, with no change to the candidate. The main confirmation uses 2,000 boards per group and 10,000 resamples. The [extra-stream and common-state file](main/diagnostics.json) includes both trajectories. The [loss replay file](main/losses.json) includes all severe cases plus non-severe controls selected every twentieth index. Empty alternate arrays mean a non-severe control. The four post-run repeats reuse available panel games, so they do not create new independent boards. The [phase file](main/phase.json) gives mean shot counts through seven and nine sinks, last-ship cost and early perimeter usage. For each pair of profiles the first describes all and the second the severe subset. Diagnostic subgroups without observations have no effect estimate.

## Runtime checks

Use the project's Playwright Chromium and WebKit installations with compatible shared libraries. The host required private unpacked copies of libicu74, libxml2 and libjpeg-turbo8 from Ubuntu Noble. No host libraries were changed. [Package digests](browser-libraries.txt) record the verified packages. On this machine, while the temporary files exist, the following prefix can be used for the browser commands.

```sh
export LD_PRELOAD="/tmp/sbs-neutral.jXm74J/runtime/usr/lib/x86_64-linux-gnu/libicudata.so.74:/tmp/sbs-neutral.jXm74J/runtime/usr/lib/x86_64-linux-gnu/libicuuc.so.74:/tmp/sbs-neutral.jXm74J/runtime/usr/lib/x86_64-linux-gnu/libicui18n.so.74:/tmp/sbs-neutral.jXm74J/runtime/usr/lib/x86_64-linux-gnu/libxml2.so.2:/tmp/sbs-neutral.jXm74J/runtime/usr/lib/x86_64-linux-gnu/libjpeg.so.8"
```

On a standard supported Playwright installation omit the prefix. Run the isolated Node and ordinary browser measurements away from CPU-heavy work. The last command uses a user systemd scope and was run during the main simulation. The runner serves its probe only on loopback. The browser timing output is a fresh file with creation protection.

```sh
npm run check
npm audit
npm audit --omit=dev
npm run test:e2e
npm run test:update
VITE_BASE_PATH=/alt-solver/ npm run build
VITE_BASE_PATH=/alt-solver/ npm run test:e2e
VITE_BASE_PATH=/alt-solver/ npm run test:update
npm run build
sha256sum -c benchmarks/results/neutral-sampling/build.sha256
node --import tsx benchmarks/neutral/timing.ts node-new
npm run benchmark:neutral:workers -- workers-new
systemd-run --user --scope --quiet -p CPUQuota=50% -p CPUQuotaPeriodSec=20ms npm run benchmark:neutral:workers -- workers-limited-new
```

The exported LD_PRELOAD setting is specific to this host. Unset it when finished. Timing percentiles in the Node and browser artifacts are median, p95, p99 and maximum. The full-game benchmark uses deterministic work limits only. Time and cancellation behavior are checked independently in the browser. For physical testing use the checklist in the [report](report.md).
