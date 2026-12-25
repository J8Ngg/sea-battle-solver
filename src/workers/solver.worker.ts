import { solveForWorker } from '../engine/balanced';
import type { SolveRequest, SolveResponse } from './protocol';

self.onmessage = (event: MessageEvent<SolveRequest>) => {
  if (!Number.isSafeInteger(event.data?.id) || !event.data.state?.rules || !event.data.options) return;
  const { id, state, options } = event.data;
  try { self.postMessage({ id, size:state.rules.size, result: solveForWorker(state, options) } satisfies SolveResponse); }
  catch (error) { self.postMessage({ id, size:state.rules.size, error: error instanceof Error ? error.message : 'Solver failed.' } satisfies SolveResponse); }
};
