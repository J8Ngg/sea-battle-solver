export interface Rules {
  size: number;
  fleet: number[];
  noTouch: boolean;
  hitContinues: boolean;
}

export interface GameState {
  rules: Rules;
  misses: number[];
  hits: number[];
  sunk: number[][];
  unavailable: { cell: number; reason: string }[];
}

export const DEFAULT_RULES: Rules = {
  size: 10, fleet: [4, 3, 3, 2, 2, 2, 1, 1, 1, 1], noTouch: true, hitContinues: true,
};

export const newGame = (rules: Rules = DEFAULT_RULES): GameState => ({
  rules: { ...rules, fleet: [...rules.fleet] }, misses: [], hits: [], sunk: [], unavailable: [],
});

export type Strategy = 'hit' | 'information';
export interface SolveOptions {
  maxNodes?: number;
  maxMs?: number;
  strategy?: Strategy;
}

export interface SolveResult {
  status: 'ready' | 'impossible' | 'unresolved' | 'complete';
  method: 'Exact' | 'Heuristic';
  recommendation: number | null;
  scores: number[];
  probabilities?: number[];
  forced: number[];
  configurations: number | null;
  nodes: number;
  elapsedMs: number;
  explanation: string;
  strategyUsed: Strategy;
  strategyRequested: Strategy;
  fallbackReason: 'search-budget' | null;
  certification: 'all-scored-cells' | 'recommendation-only' | 'none';
}
