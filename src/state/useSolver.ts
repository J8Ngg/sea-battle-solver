import { useEffect, useRef, useState } from 'react';
import type { WorkerResult } from '../engine/balanced';
import type { GameState, SolveOptions } from '../engine/types';
import { RequestGate, validReply, type SolveResponse } from '../workers/protocol';

export function useSolver(state: GameState, options: SolveOptions): { result?: WorkerResult; error?: string; roundTripMs?:number; pending: boolean } {
  const key = JSON.stringify([state, options]);
  const gate = useRef(new RequestGate());
  const [reply, setReply] = useState<{ key: string; result?: WorkerResult; error?: string; roundTripMs?:number }>();
  useEffect(() => {
    const id = gate.current.next();
    const started=performance.now();
    let worker: Worker | undefined;
    try {
      worker = new Worker(new URL('../workers/solver.worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }: MessageEvent<SolveResponse>) => {
        if (data?.id !== id || !gate.current.accepts(id) || !validReply(data, state, options)) return;
        const { result, error } = data;
        gate.current.invalidate();
        setReply({ key, result, error, roundTripMs: performance.now() - started });
      };
      worker.onerror = () => {
        if (gate.current.accepts(id)) setReply({ key, error: 'The solver worker could not load. Export your board before reloading to retry.' });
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
