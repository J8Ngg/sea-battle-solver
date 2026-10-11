import { useEffect, useRef, useState } from 'react';
import type { GameState, SolveOptions, SolveResult } from '../engine/types';
import { RequestGate, type SolveResponse } from '../workers/protocol';

export function useSolver(state: GameState, options: SolveOptions): { result?: SolveResult; error?: string; roundTripMs?:number; pending: boolean } {
  const key = JSON.stringify([state, options]);
  const gate = useRef(new RequestGate());
  const [reply, setReply] = useState<{ key: string; result?: SolveResult; error?: string; roundTripMs?:number }>();
  useEffect(() => {
    const id = gate.current.next();
    const started=performance.now();
    let worker: Worker | undefined;
    try {
      worker = new Worker(new URL('../workers/solver.worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }: MessageEvent<SolveResponse>) => {
        if (gate.current.accepts(data.id)) setReply({ key, result: data.result, error: data.error,roundTripMs:performance.now()-started });
      };
      worker.onerror = () => {
        if (gate.current.accepts(id)) setReply({ key, error: 'The solver worker could not load. Reload the app to retry. Your observations are saved.' });
      };
      worker.postMessage({ id, state, options });
    } catch {
      setReply({ key, error: 'This browser could not start the solver worker. Try a current Safari, Firefox, or Chrome.' });
    }
    const currentGate = gate.current;
    return () => { currentGate.invalidate(); worker?.terminate(); };
    // The serialized key represents every state and option field.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return reply?.key === key ? { ...reply, pending: false } : { pending: true };
}
