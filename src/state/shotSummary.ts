import { hitChance } from '../engine/format';
import type { WorkerResult } from '../engine/balanced';
import type { GameState, SolveResult } from '../engine/types';
import type { derive } from '../engine/gameState';

export function recordedShots(state: GameState): number {
  return state.misses.length + state.hits.length + state.sunk.reduce((n, ship) => n + ship.length, 0);
}

export function summarizeShots(state: GameState, board: ReturnType<typeof derive>, result?: WorkerResult) {
  if (result?.status !== 'ready' || result.recommendation === null) return;
  const target = result.recommendation;
  const score = result.scores[target];
  const probabilities = result.probabilities;
  // Mirror the engine's primary sort key, before its count and board-order tie breaks.
  // A forced hit can have zero entropy. An impossible hit can also have zero entropy.
  // Equal placement counts do not imply a tie in the two-batch decision.
  const opening='opening' in result && result.opening;
  const peers = result.balanced || opening ? [target] : board.available.filter(cell => result.scores[cell] === score &&
    (probabilities ? probabilities[cell] > 0 : score > 0));
  const singleton = probabilities && !state.hits.length && board.remaining.length === 1 && board.remaining[0] === 1;
  const information = result.strategyUsed === 'information';
  const chance = probabilities ? hitChance(probabilities[target]) : undefined;
  const forced = result.forced.includes(target);

  let detail = '';
  if (opening) {
    detail='Tested opening';
  } else if (result.balanced) {
    detail = 'Sampled legal fleets';
  } else if (!probabilities) {
    detail = peers.length > 1 ? `${peers.length} equal scores` : 'Relative placement score';
  } else if (singleton && peers.length > 1) {
    detail = `${peers.length} equally likely · 1/${peers.length} each`;
  } else if (information) {
    detail = peers.length > 1 ? `${peers.length} tied on information` : `${score.toFixed(2)} bits of information`;
  } else if (peers.length > 1) {
    detail = `${peers.length} equally likely`;
  }
  return {
    detail, chance, forced, singleton, peers,
    // Only complete enumeration supports marking other squares as feasible.
    alternatives: new Set(probabilities ? peers.filter(cell => cell !== target) : []),
  };
}

export function cellScore(result: SolveResult, cell: number): string {
  if (!result.probabilities) return `Score ${result.scores[cell]}`;
  const chance = `${hitChance(result.probabilities[cell])} hit`;
  return result.strategyUsed === 'information' ? `${chance} · ${result.scores[cell].toFixed(2)} bits` : chance;
}
