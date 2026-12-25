import { derive } from '../engine/gameState';
import type { WorkerResult } from '../engine/balanced';
import type { GameState, SolveOptions } from '../engine/types';

export interface SolveRequest { id: number; state: GameState; options: SolveOptions }
export interface SolveResponse { id: number; size?:number; result?: WorkerResult; error?: string }

/** Only one worker owns a request. Check its envelope before a reply can reach the board. */
export function validReply({ result, error, size }: SolveResponse, state: GameState, options: SolveOptions): boolean {
  if (size!==undefined && size!==state.rules.size) return false;
  if (!result) return typeof error === 'string' && error.length > 0;
  const { recommendation: cell, status, certification, method, scores, forced, probabilities } = result;
  if (error !== undefined || result.strategyRequested !== (options.strategy ?? 'hit') ||
      !Array.isArray(forced) || !Array.isArray(scores) || scores.length !== state.rules.size ** 2 ||
      !scores.every(Number.isFinite) || typeof result.explanation !== 'string') return false;
  if(result.opening && (state.rules.size===10 || cell!==2 || result.balanced || method!=='Heuristic' ||
      derive(state).available.length!==scores.length || result.strategyRequested!=='hit' || (options.maxNodes??8000)!==8000))return false;
  if (status !== 'ready') {
    return ['complete', 'impossible', 'unresolved'].includes(status) && cell === null && !result.balanced;
  }
  if (cell === null || !derive(state).available.includes(cell)) return false;
  if (method === 'Exact') {
    return !result.balanced && certification === 'all-scored-cells' && Array.isArray(probabilities) &&
      probabilities.length === scores.length && probabilities[cell] > 0 &&
      probabilities.every(x => x >= 0 && x <= 1 && Number.isFinite(x));
  }
  return method === 'Heuristic' && certification === 'recommendation-only' && !probabilities &&
    !forced.length && (!result.balanced || (result.balanced === true && !state.hits.length &&
      result.strategyRequested === 'hit' && (options.maxNodes ?? 8000) === 8000));
}

/** Also gate by state identity in the hook so an old result cannot appear during render. */
export class RequestGate {
  private current = 0;
  next(): number { return ++this.current; }
  accepts(id: number): boolean { return id === this.current; }
  invalidate(): void { this.current++; }
}
