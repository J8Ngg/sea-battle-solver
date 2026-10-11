import type { GameState, SolveOptions, SolveResult } from '../engine/types';

export interface SolveRequest { id: number; state: GameState; options: SolveOptions }
export interface SolveResponse { id: number; result?: SolveResult; error?: string }

/** Also gate by state identity in the hook so an old result cannot appear during render. */
export class RequestGate {
  private current = 0;
  next(): number { return ++this.current; }
  accepts(id: number): boolean { return id === this.current; }
  invalidate(): void { this.current++; }
}
