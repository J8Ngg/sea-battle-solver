import { solve } from '../engine/solver';
import type { SolveRequest, SolveResponse } from './protocol';

self.onmessage = (event: MessageEvent<SolveRequest>) => {
  const { id, state, options } = event.data;
  try { self.postMessage({ id, result: solve(state, options) } satisfies SolveResponse); }
  catch (error) { self.postMessage({ id, error: error instanceof Error ? error.message : 'Solver failed.' } satisfies SolveResponse); }
};
