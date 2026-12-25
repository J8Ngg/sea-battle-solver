import { matchesBoard } from './modes';
import { witness as denseWitness } from './witness';
import { bit, coordinate } from './coordinates';
import { derive, validate } from './gameState';
import { candidates, density } from './placements';
import { search } from './search';
import type { GameState, SolveOptions, SolveResult } from './types';

export const DEFAULT_NODES = 8_000;

export function solve(state: GameState, options: SolveOptions = {}): SolveResult {
  const started = performance.now();
  const maxNodes = options.maxNodes ?? DEFAULT_NODES;
  const deadline = started + (options.maxMs ?? 700);
  const strategy = options.strategy ?? 'hit';
  const size = state.rules.size ** 2;
  const result: SolveResult = {
    status: 'unresolved', method: 'Heuristic', recommendation: null, scores: Array(size).fill(0),
    forced: [], configurations: null, nodes: 0, elapsedMs: 0, explanation: '', strategyUsed: 'hit',
    strategyRequested: strategy, fallbackReason: null, certification: 'none',
  };
  const finish = () => ({ ...result, elapsedMs: performance.now() - started });
  const errors = validate(state);
  if (errors.length) { result.status = 'impossible'; result.explanation = errors.join(' '); return finish(); }
  const d = derive(state);
  if (!d.remaining.length && !state.hits.length) {
    result.status = 'complete'; result.method = 'Exact'; result.configurations = 1;
    result.explanation = 'Every ship is sunk. Game complete.'; return finish();
  }
  const prepared = candidates(state);
  const counts = Array<number>(size).fill(0);
  const sinkOutcomes = Array.from({ length: size }, () => new Map<string, number>());
  const enumeration = search(prepared, { maxNodes, deadline }, ships => {
    for (const p of ships) {
      for (const c of p.cells) counts[c]++;
      const unknown = p.cells.filter(c => !(bit(c) & prepared.hits));
      if (unknown.length === 1) {
        const outcomes = sinkOutcomes[unknown[0]];
        const key = p.cells.join(',');
        outcomes.set(key, (outcomes.get(key) ?? 0) + 1);
      }
    }
  });
  result.nodes = enumeration.nodes;
  if (enumeration.exhaustive) {
    result.method = 'Exact'; result.configurations = enumeration.configurations;
    if (!enumeration.configurations) {
      result.status = 'impossible';
      result.explanation = `No legal complete fleet fits this evidence${state.hits.length ? ` (hits: ${state.hits.map(c => coordinate(c, state.rules.size)).join(', ')})` : ''}. Check recent misses, hits, manual blocks, and sink lengths; a fully hit ship needs a sink confirmation.`;
      return finish();
    }
    const total = enumeration.configurations;
    result.probabilities = counts.map((n, c) => d.available.includes(c) ? n / total : 0);
    result.scores = [...result.probabilities];
    result.forced = d.available.filter(c => counts[c] === total);
    result.strategyUsed = strategy;
    if (strategy === 'information') {
      result.scores = counts.map((n, c) => {
        if (!d.available.includes(c)) return 0;
        const sinks = [...sinkOutcomes[c].values()];
        const outcomes = [total - n, n - sinks.reduce((a, b) => a + b, 0), ...sinks];
        return outcomes.reduce((entropy, count) => count ? entropy - (count / total) * Math.log2(count / total) : entropy, 0);
      });
    }
    const ranked = [...d.available].filter(c => counts[c] > 0).sort((a, b) => result.scores[b] - result.scores[a] || counts[b] - counts[a] || a - b);
    result.recommendation = ranked[0] ?? null;
    result.status = result.recommendation === null ? 'unresolved' : 'ready';
    result.certification = result.status === 'ready' ? 'all-scored-cells' : 'none';
    result.explanation = strategy === 'information'
      ? 'This shot gives the most expected information from miss, hit, or a confirmed full-ship sink. It does not minimize total shots.'
      : 'This cell appears in the largest share of all legal remaining fleets, under a uniform prior.';
    return finish();
  }

  // Density is immediate and symmetric. Certify the proposed shot against a
  // complete fleet before showing it. A witness proves feasibility, not likelihood.
  result.scores = density(state, prepared);
  const ranked = [...d.available].sort((a, b) => result.scores[b] - result.scores[a] || a - b);
  const dense = state.rules.size < 10 && matchesBoard(state.rules);
  let witness = enumeration.witness;
  let provenImpossible = 0;
  for (const c of ranked.slice(0, 12)) {
    if (witness?.some(p => Boolean(p.mask & bit(c)))) { result.recommendation = c; break; }
    if (performance.now() >= deadline) break;
    const certificate = dense ? denseWitness(prepared, Math.max(2000, maxNodes), deadline, c) : search(prepared, { maxNodes: Math.max(400, Math.floor(maxNodes / 4)), deadline }, undefined, c, true);
    result.nodes += certificate.nodes;
    if (certificate.witness) { witness = certificate.witness; result.recommendation = c; break; }
    if (certificate.exhaustive) { result.scores[c] = 0; provenImpossible++; }
  }
  if (dense && !witness && performance.now()<deadline && maxNodes>0) {
    const check=denseWitness(prepared,Math.max(2_000_000,maxNodes),deadline);
    result.nodes+=check.nodes;
    if(check.exhaustive){ result.status='impossible'; result.explanation='No legal fleet fits these observations.'; return finish(); }
    witness=check.witness;
  }
  if (result.recommendation === null && witness) {
    result.recommendation = ranked.find(c => witness!.some(p => Boolean(p.mask & bit(c)))) ?? null;
  }
  if (result.recommendation !== null) {
    result.status = 'ready';
    result.fallbackReason = 'search-budget';
    result.certification = 'recommendation-only';
    result.explanation = `${state.hits.length ? 'Prioritizes possible continuations of unresolved hits.' : 'Ranks compatible ship placements using the remaining inventory.'} Exact counting reached the search budget. This is a relative score, not a hit probability.`;
  } else {
    result.explanation = `Search budget reached before a legal recommendation could be certified. This is not proof of a contradiction. Try a larger budget or check the evidence.${provenImpossible ? ` Ruled out ${provenImpossible} candidate shots.` : ''}`;
  }
  return finish();
}
