import { frame, sample, top, TRIALS } from './fleetSample';
import { DEFAULT_NODES, solve } from './solver';
import { matchesBoard } from './modes';
import { type GameState, type SolveOptions, type SolveResult } from './types';

/** Scores still describe placement density. Only exact results supply probabilities. */
export type WorkerResult = SolveResult & { balanced?: true; opening?: true };

function reliable(batch: ReturnType<typeof sample>): batch is NonNullable<typeof batch> {
  return !!batch && batch.accepted > 0 && Number.isFinite(batch.ess) && batch.ess >= 0.2 * TRIALS &&
    batch.maxShare > 0 && batch.maxShare <= 0.025;
}

function perimeter(cell: number, size:number) {
  return cell < size || cell >= size*(size-1) || cell % size === 0 || cell % size === size-1;
}

/** Frozen diversity rule. A changed shot has a complete witness in both batches. */
export function refineHunt(state: GameState, base: SolveResult, nodes: number, deadline: number): WorkerResult {
  const { rules, hits, sunk } = state;
  const original = base.recommendation;
  if (base.status !== 'ready' || original === null || base.certification === 'none' ||
      base.method === 'Exact' || hits.length || base.strategyRequested !== 'hit' ||
      nodes !== DEFAULT_NODES || !matchesBoard(rules) || !rules.hitContinues || performance.now() >= deadline) return base;

  const canonical = frame(state);
  const discovery = sample(canonical, '0/a', deadline);
  if (!reliable(discovery)) return base;
  const p = discovery.probabilities;
  const leader = top(p);
  if (leader < 0 || !p.every(x => Number.isFinite(x) && x >= 0 && x <= 1 + 1e-12)) return base;
  let choice = leader;
  if (sunk.length < 3) {
    if (!p.some((x, c) => x > 0 && base.scores[c] > 0 && Number.isFinite(base.scores[c]))) return base;
    if (perimeter(leader,rules.size)) {
      const interior = top(p.map((x, c) => !perimeter(c,rules.size) && base.scores[c] > 0 ? x : 0));
      if (interior >= 0 && p[leader] - p[interior] <= 0.06) choice = interior;
    }
  }
  if (choice === original || performance.now() >= deadline) return base;

  const confirmation = sample(canonical, '0/b', deadline, [choice, original]);
  if (!reliable(confirmation) || performance.now() >= deadline) return base;
  const { delta, se } = confirmation;
  if (!Number.isFinite(delta) || !Number.isFinite(se) || se < 0 || delta <= Math.max(0.01, 1.5 * se)) return base;

  return {
    ...base, balanced: true, recommendation: choice,
    explanation: 'Two separate samples of legal fleets support this shot. ' +
      (sunk.length < 3 ? 'Early in the game, a close call can favor the interior. ' : '') +
      'Square scores still show how many ship placements fit locally.',
  };
}

export function solveForWorker(state: GameState, options: SolveOptions = {}): WorkerResult {
  const start = performance.now();
  const base = solve(state, options);
  const deadline = Math.min(start + Math.min(700, options.maxMs ?? 700), performance.now() + 48);
  try {
    const result = chooseHunt(state, base, options.maxNodes ?? DEFAULT_NODES, deadline);
    return { ...result, elapsedMs: performance.now() - start };
  } catch {
    // Refinement is optional. A failure must never discard an already certified answer.
    return base;
  }
}

// The small-board opening has a complete witness and positive exact occupancy
// under the uniform fleet model. Never reuse it with edited evidence.
export function chooseHunt(state: GameState, base: SolveResult, nodes: number, deadline: number): WorkerResult {
  const { rules, hits, misses, sunk, unavailable } = state;
  if (rules.size < 10 && matchesBoard(rules) && rules.hitContinues && !hits.length &&
      !misses.length && !sunk.length && !unavailable.length && base.status==='ready' &&
      base.certification!=='none' && base.method==='Heuristic' && base.strategyRequested==='hit' &&
      nodes===DEFAULT_NODES && performance.now()<deadline) {
    return { ...base, opening:true, recommendation:2,
      explanation:'A3 is the tested opening for this board size. It fits a complete legal fleet. Shading shows local placement scores.' };
  }
  return refineHunt(state,base,nodes,deadline);
}
