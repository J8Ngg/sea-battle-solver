# Reproducing the conservative hybrid experiment

Run from the solver root on local branch `astra/conservative-hybrid`. Baseline `0556e38`, prior research `ed61617`, development lock `151bb57`, simulator `99e8493`, validation `f94940e`, confirmation lock `a0b39bc`, analysis `54be315`. All simulator input digests, hardware, kernel, seed, population order, arms and work limits are in each stage's manifest. Compare board digests in completed.json and decision data separately from fluctuating time/RSS. Source hashes in [main](main/manifest.json) are also checked by crosscheck.py.

Linux x86-64, i7-13700F, Node 24.22.2, npm 12.2.2, lockfile install, Python 3.14.10, g++ 16.2.0 with C++17. Existing Playwright browsers and shared libraries are needed. This host used local extractions of [the previous pinned runtime libraries](../neutral-sampling/browser-libraries.txt) after checking SHA-256. Preload libicudata.so.74, libicuuc.so.74, libicui18n.so.74, libxml2.so.2 and libjpeg.so.8 from that directory for browser commands here. No system library replacements. npm reported an ignored esbuild install script. Both builds and browser tests ran.

The archive uses layout/<law>/<seed>, hunt/0/a and hunt/0/b plus canonical evidence, and hybrid/resample/<law>/main for the primary contrasts. Alternate streams replace 0 with 1–5. The analysis helper now uses the manifest stage for development resampling even if the folder is renamed. Original folder names already matched the stage. This leaves the archived data, gates, simulation hashes and policies untouched.

Use unused output names for every repetition. These commands replay the fixed design, never a new selection or independent confirmation. The original, adaptive and neutral paths below provide historical board files and ignored raw checkpoints. These inputs were present locally. A checkout containing just the tracked files lacks the older full traces for archive, adaptive replay and overlap checks.

```sh
npm ci
npm run check
npm audit --omit=dev
npm audit
npm run test:e2e
npm run test:update
original="$HOME/sea-battle-solver"
adaptive="$HOME/.codex/worktrees/adaptive/sea-battle-solver"
neutral="$HOME/.codex/worktrees/neutral/sea-battle-solver"
scratch=$(mktemp -d)
node --import tsx benchmarks/hybrid/archive.ts "$neutral"
g++ -O3 -std=c++17 benchmarks/neutral/opening.cpp -o "$scratch/opening"
"$scratch/opening" > "$scratch/opening.json"
cmp "$scratch/opening.json" benchmarks/results/neutral-sampling/opening.json
g++ -O3 -std=c++17 benchmarks/neutral/conditional.cpp -o "$scratch/conditional"

npm run benchmark:hybrid -- --stage screen --workers 12 --out local-screen
node --import tsx benchmarks/hybrid/recheck.ts local-screen
node --import tsx benchmarks/hybrid/development.ts local-screen
node --import tsx benchmarks/hybrid/resume.ts local-screen local-repeat-new
node --import tsx benchmarks/neutral/paths.ts ../conservative-hybrid/paths-new
node --import tsx benchmarks/hybrid/validate.ts local-screen validation-new "$adaptive"
node --import tsx benchmarks/hybrid/reference.ts "$scratch/conditional" local-screen reference-new
npm run benchmark:hybrid -- --stage finalists --workers 12 --out local-finalists --arms ramp,diversity
node --import tsx benchmarks/hybrid/recheck.ts local-finalists
node --import tsx benchmarks/hybrid/development.ts local-finalists local-screen

npm run benchmark:hybrid -- --stage main --workers 12 --out local-main --arms diversity
node --import tsx benchmarks/hybrid/recheck.ts local-main
NODE_OPTIONS=--max-old-space-size=4500 npm run benchmark:hybrid:report -- local-main
python3 benchmarks/hybrid/crosscheck.py local-main
node --import tsx benchmarks/hybrid/overlap.ts "$original" "$adaptive" "$neutral" local-screen local-finalists local-main
node --import tsx benchmarks/hybrid/losses.ts "$scratch/conditional" local-main

node --import tsx benchmarks/hybrid/timed.ts local-screen timed-new
node --import tsx benchmarks/hybrid/timing.ts node-new
npm run benchmark:hybrid:workers -- workers-new
systemd-run --user --scope --quiet -p CPUQuota=50% -p CPUQuotaPeriodSec=20ms npm run benchmark:hybrid:workers -- workers-limited-new
```

Stage outputs under `benchmarks/results/conservative-hybrid/{screen,finalists,main}` include manifest, completion digest, pairs, audit and summaries. [Screen resume check](screen/resume.json) rejected a configuration mismatch and regenerated 4,714 decisions on 12 withheld layouts with identical non-timing traces. If interrupted, repeat the simulator command with just `--resume` appended in the identical environment and output folder. Main finished without resume. Ignored `<stage>/checkpoints/<index>.json` holds every trace including action, confirmation, feedback, seeds and hidden boards for audit. Also ignored are local-* repeats, temporary per-law tails*.local.json and failure-*.json. Use the committed summary files for review. Do not overwrite archived outputs or mix development and confirmation. The one numerical coverage failure is documented in [methods](methods.md) and [validation](validation.json).
