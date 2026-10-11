import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { cpus, platform } from 'node:os';
import { fileURLToPath } from 'node:url';
import { generateFleet, simulate, type Policy, type Population, type SimulationResult } from '../src/engine/simulation';
import { DEFAULT_RULES, newGame } from '../src/engine/types';
import { solve, DEFAULT_NODES } from '../src/engine/solver';
import { bruteForce } from '../src/test/oracle';
import { interval, mean, pairedDifferences, quantile, standardDeviation } from './statistics';

function argument(name: string, fallback: number): number {
  const index=process.argv.indexOf(name);
  const value=index<0 ? fallback : Number(process.argv[index+1]);
  if (!Number.isInteger(value) || value<1) throw new Error(`${name} must be a positive integer.`);
  return value;
}
const games=argument('--games',30), seed=argument('--seed',20261011), nodes=argument('--nodes',DEFAULT_NODES);
const policies: Policy[]=['random','parity','density','fleet-hit','fleet-information'];
const populations: Population[]=['uniform','edge-biased'];
const outIndex=process.argv.indexOf('--out');
const label=outIndex<0 ? 'latest' : process.argv[outIndex+1];
if(!/^[a-zA-Z0-9_-]{1,60}$/.test(label??'')) throw new Error('--out must be a simple run name (letters, digits, underscore, dash).');
const output=fileURLToPath(new URL(`./results/${label}/`,import.meta.url));
mkdirSync(output,{recursive:true});
// Freeze metadata before evaluation. No policy tuning or algorithm changes occur in this run.
const sourceFiles=['src/engine/solver.ts','src/engine/search.ts','src/engine/placements.ts','src/engine/gameState.ts','src/engine/simulation.ts','src/engine/random.ts','src/engine/types.ts','benchmarks/run.ts','benchmarks/statistics.ts'];
const sourceHashes=Object.fromEntries(sourceFiles.map(path=>[path,createHash('sha256').update(readFileSync(new URL(`../${path}`,import.meta.url))).digest('hex')]));
const boards: {population:Population;seed:number;ships:number[][];attempts:number}[]=[];
const runs: {population:Population;seed:number;policy:Policy;result:SimulationResult}[]=[];
const started=performance.now();
for (const [populationIndex,population] of populations.entries()) {
  for (let i=0;i<games;i++) {
    const boardSeed=(seed+populationIndex*1000003+i*7919)>>>0;
    const board=generateFleet(DEFAULT_RULES,boardSeed,population);
    boards.push({population,seed:boardSeed,...board});
    const order=[...policies.slice(i%policies.length),...policies.slice(0,i%policies.length)];
    for (const policy of order) {
      try { runs.push({population,seed:boardSeed,policy,result:simulate(DEFAULT_RULES,board.ships,policy,boardSeed^0x51EA,nodes)}); }
      catch(error) {
        writeFileSync(`${output}failure.json`,JSON.stringify({complete:false,population,seed:boardSeed,policy,board,completedGames:runs.length,error:String(error)},null,2));
        throw error;
      }
    }
    if ((i+1)%(games>=100 ? 50 : 5)===0 || i===games-1) console.log(`${population}: ${i+1}/${games} paired boards complete`);
  }
}

// Validate all production marginals against independent exhaustive truth.
const smallRules={size:4,fleet:[2,1],noTouch:true,hitContinues:true};
let maxExactError=0, comparisons=0;
for (let i=0;i<32;i++) {
  const state=newGame(smallRules);
  if (i%2) state.misses=[i%16];
  if (i>=16) state.hits=[(i+3)%16];
  const truth=bruteForce(state), result=solve(state,{maxNodes:1000000,maxMs:Infinity});
  if (result.method !== 'Exact' || result.configurations !== truth.length) throw new Error('Exact small-board enumeration mismatch.');
  for (let cell=0;cell<16;cell++) if (!state.hits.includes(cell) && !state.misses.includes(cell)) {
    const expected=truth.filter(ships=>ships.flat().includes(cell)).length/truth.length;
    maxExactError=Math.max(maxExactError,Math.abs(result.probabilities![cell]-expected)); comparisons++;
  }
}

// Empirical board-generator bias check, separate from inference (no posterior sampler).
const generatorRules={size:3,fleet:[1,1],noTouch:true,hitContinues:true};
const generatorTruth=bruteForce(newGame(generatorRules));
const generatorSamples=10000, counts=Array(9).fill(0) as number[];
for (let i=0;i<generatorSamples;i++) for (const c of generateFleet(generatorRules,seed+i*37).ships.flat()) counts[c]++;
const generatorMaxMarginalError=Math.max(...counts.map((count,c)=>Math.abs(count/generatorSamples-generatorTruth.filter(s=>s.flat().includes(c)).length/generatorTruth.length)));

const summaries=populations.flatMap(population=>policies.map((policy,index)=>{
  const selected=runs.filter(r=>r.population===population && r.policy===policy);
  const decisions=selected.flatMap(r=>r.result.decisionMs);
  const shots=selected.map(r=>r.result.shots), misses=selected.map(r=>r.result.misses);
  const paired=pairedDifferences(selected.map(r=>({seed:r.seed,shots:r.result.shots})),runs.filter(r=>r.population===population && r.policy==='density').map(r=>({seed:r.seed,shots:r.result.shots})));
  const gameCompute=selected.map(r=>r.result.decisionMs.reduce((a,b)=>a+b,0));
  return {
    population,policy,games:selected.length,shotsMean:mean(shots),shotsMedian:quantile(shots,.5),shots95CI:interval(shots,seed+index),
    shotsSD:standardDeviation(shots),missesSD:standardDeviation(misses),
    missesMean:mean(misses),missesMedian:quantile(misses,.5),
    ownTurnsMean:mean(selected.map(r=>r.result.ownTurns)),ownTurnsMedian:quantile(selected.map(r=>r.result.ownTurns),.5),
    opponentOpportunitiesMean:mean(selected.map(r=>r.result.opponentOpportunities)),opponentOpportunitiesMedian:quantile(selected.map(r=>r.result.opponentOpportunities),.5),
    decisionP50Ms:quantile(decisions,.5),decisionP90Ms:quantile(decisions,.9),decisionP95Ms:quantile(decisions,.95),decisions:decisions.length,
    decisionMeanMs:mean(decisions),gameComputeMeanMs:mean(gameCompute),gameComputeMedianMs:quantile(gameCompute,.5),totalComputeMs:gameCompute.reduce((a,b)=>a+b,0),
    deltaShotsVsDensity:mean(paired),delta95CI:interval(paired,seed+100+index),
    pairedDifferenceSD:standardDeviation(paired),
    illegal:selected.reduce((s,r)=>s+r.result.illegal,0),consistencyFailures:selected.reduce((s,r)=>s+r.result.consistencyFailures,0),
    deeperBudgetRetries:selected.reduce((s,r)=>s+r.result.retries,0),
    exactDecisions:selected.reduce((s,r)=>s+(r.result.methods.Exact??0),0),
  };
}));
const report={
  schemaVersion:2,complete:true,createdAt:new Date().toISOString(),sourceHashes,
  config:{gamesPerPopulation:games,seed,nodes,policies,populations,rules:DEFAULT_RULES,bootstrapResamples:5000,practicalImprovementThresholdShots:1,tieBreak:'row-major for density/fleet; seeded for random/parity',policyOrder:'rotates by board index',timeBudget:'unlimited, fixed node budgets; retry unresolved once at 10× nodes'},
  environment:{node:process.version,platform:platform(),cpu:cpus()[0]?.model,peakProcessRssMiB:process.resourceUsage().maxRSS/1024},
  elapsedSeconds:(performance.now()-started)/1000,
  validation:{smallBoardStates:32,marginalComparisons:comparisons,maxExactError,posteriorApproximation:'Not implemented; heuristic density scores are not probabilities.',generatorSamples,generatorMaxMarginalError},
  boardSetSHA256:createHash('sha256').update(JSON.stringify(boards)).digest('hex'),summaries,boards,runs,
};
const f=(n:number)=>n.toFixed(2);
let markdown=`# Measured benchmark results\n\nGenerated by \`npm run benchmark -- --games ${games} --seed ${seed} --nodes ${nodes} --out ${label}\`.\n\n${games} paired boards per population; ${boards.length} hidden boards, ${runs.length} complete policy games. Each policy uses identical boards. No training or tuning. Fixed node budgets (browser additionally applies a time budget); one 10× retry on unresolved positions. Policy execution order rotates across boards.\n\nNode ${process.version}, ${report.environment.cpu}, ${platform()}. Process peak RSS through aggregation ${f(report.environment.peakProcessRssMiB)} MiB (whole harness including all agents and stored timing arrays, before JSON export; not mobile or per-agent memory). Runtime through aggregation ${f(report.elapsedSeconds)} s.\n\n`;
for (const population of populations) {
  markdown+=`## ${population}\n\n| Policy | Shots mean / median | Shots SD | Mean misses | Decision p50 / p90 / p95 ms | Paired shots Δ vs density [95% CI] |\n|---|---:|---:|---:|---:|---:|\n`;
  for (const s of summaries.filter(s=>s.population===population)) markdown+=`| ${s.policy} | ${f(s.shotsMean)} / ${f(s.shotsMedian)} | ${f(s.shotsSD)} | ${f(s.missesMean)} | ${[s.decisionP50Ms,s.decisionP90Ms,s.decisionP95Ms].map(f).join(' / ')} | ${f(s.deltaShotsVsDensity)} [${s.delta95CI.map(f).join(', ')}] |\n`;
  for(const s of summaries.filter(s=>s.population===population && s.policy.startsWith('fleet-'))) {
    markdown+=`\n${s.policy}: ${s.delta95CI[1]<0 ? 'A statistically detectable reduction in shots on this population' : 'No statistically established improvement over placement density'}; ${s.delta95CI[1]<-1 ? 'the interval also supports an improvement greater than the predeclared one-shot practical threshold' : 'the interval does not establish an improvement of at least the predeclared one-shot practical threshold'}. Mean compute per completed game: ${f(s.gameComputeMeanMs)} ms.\n`;
  }
  markdown+='\n';
}
markdown+=`All ${summaries.reduce((a,s)=>a+s.decisions,0)} decisions: ${summaries.reduce((a,s)=>a+s.illegal,0)} illegal recommendations, ${summaries.reduce((a,s)=>a+s.consistencyFailures,0)} consistency failures; ${summaries.reduce((a,s)=>a+s.deeperBudgetRetries,0)} deeper-budget retries. A failure aborts the harness instead of disappearing from these results. Fleet policies completed ${summaries.reduce((a,s)=>a+s.exactDecisions,0)} decisions with exhaustive probabilities.\n\nUnder the modeled hit-continues rule, opponent opportunities equal misses and own attacking turns equal misses + 1. The final winning hit gives no further opponent opportunity. These are single-board games, so no win-rate claim is made.\n\n95% intervals use 5,000 seeded bootstrap resamples of boards. Paired deltas resample within-board differences; negative means fewer shots than density. These are pointwise intervals without multiple-comparison correction; they do not establish global superiority. The one-shot practical threshold was specified before evaluation and is a reporting convention, not a universal usefulness criterion. No policy was tuned during this evaluation.\n\nUniform boards use independent named placements with whole-fleet rejection and constant multiplicity-factorial preimages. Edge-biased boards use per-placement weight 1 + 2 × boundary cells before whole-fleet rejection (a deliberately different prior). See [solver notes](../../../docs/solver.md). No additional human-behavior population is assumed without supporting evidence.\n\nExact validation: ${comparisons} cell marginals across 32 small-board states; maximum absolute error ${maxExactError}. No estimated posterior probabilities are implemented, so sampler inference error is not applicable. A separate ${generatorSamples}-board generator check on 3×3 with two singleton ships had maximum marginal error ${generatorMaxMarginalError.toFixed(4)} against exhaustive uniform truth; this finite-sample diagnostic supports, but does not replace, the distribution proof.\n\nFull boards, seeds, per-game shots, timings, method counts, source hashes, and configuration are retained in [results.json](results.json). Compact metrics: [summary.json](summary.json) and [summary.csv](summary.csv). Board-set SHA256: \`${report.boardSetSHA256}\`.\n`;
writeFileSync(`${output}results.json`,JSON.stringify(report,null,2)+'\n');
const {boards: _boards,runs: _runs,...compact}=report;
void _boards; void _runs;
writeFileSync(`${output}summary.json`,JSON.stringify(compact,null,2)+'\n');
const csvKeys=['population','policy','games','shotsMean','shotsMedian','shotsSD','missesMean','decisionMeanMs','decisionP50Ms','decisionP90Ms','decisionP95Ms','gameComputeMeanMs','deltaShotsVsDensity'] as const;
writeFileSync(`${output}summary.csv`,[`${csvKeys.join(',')},delta95Low,delta95High`,...summaries.map(s=>[...csvKeys.map(key=>s[key]),...s.delta95CI].join(','))].join('\n')+'\n');
writeFileSync(`${output}README.md`,markdown);
console.log(markdown);
