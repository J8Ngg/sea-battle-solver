import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { newGame } from '../engine/types';
import { solve } from '../engine/solver';
import { useSolver } from './useSolver';
import type { SolveResponse } from '../workers/protocol';

class FakeWorker {
  static instances: FakeWorker[] = [];
  onmessage?: (event: MessageEvent<SolveResponse>) => void;
  terminate = vi.fn();
  postMessage = vi.fn();
  constructor() { FakeWorker.instances.push(this); }
}
afterEach(() => { vi.unstubAllGlobals(); FakeWorker.instances=[]; });

it('Scenario H: terminates obsolete workers and discards late responses during a new calculation', async () => {
  vi.stubGlobal('Worker', FakeWorker);
  const first = newGame({size:3,fleet:[1],noTouch:true,hitContinues:true});
  const { result, rerender } = renderHook(({state})=>useSolver(state,{}),{initialProps:{state:first}});
  const old = FakeWorker.instances[0];
  const oldId = old.postMessage.mock.calls[0][0].id;
  const second = {...first,misses:[0]};
  rerender({state:second});
  expect(result.current.pending).toBe(true); expect(result.current.result).toBeUndefined();
  expect(old.terminate).toHaveBeenCalledOnce();
  act(()=>old.onmessage?.({data:{id:oldId,result:solve(first)}} as MessageEvent<SolveResponse>));
  expect(result.current.pending).toBe(true);
  const current = FakeWorker.instances[1];
  act(()=>current.onmessage?.({data:{id:current.postMessage.mock.calls[0][0].id,result:solve(second)}} as MessageEvent<SolveResponse>));
  await waitFor(()=>expect(result.current.pending).toBe(false));
  expect(result.current.result?.recommendation).not.toBe(0);
});
it('invalidates both results and errors when the strategy or budget changes',()=>{
  vi.stubGlobal('Worker',FakeWorker);
  const state=newGame();
  const {result,rerender}=renderHook(({maxNodes})=>useSolver(state,{strategy:'information',maxNodes}),{initialProps:{maxNodes:8000}});
  const old=FakeWorker.instances[0];
  rerender({maxNodes:80000});
  act(()=>old.onmessage?.({data:{id:old.postMessage.mock.calls[0][0].id,error:'Old worker failure'}} as MessageEvent<SolveResponse>));
  expect(result.current.pending).toBe(true);expect(result.current.error).toBeUndefined();
  expect(old.terminate).toHaveBeenCalledOnce();
});

it('ignores malformed envelopes and accepts at most one result for the active board', () => {
  vi.stubGlobal('Worker', FakeWorker);
  const state = {...newGame(), misses: [0]};
  const { result } = renderHook(() => useSolver(state, {}));
  const worker = FakeWorker.instances[0], id = worker.postMessage.mock.calls[0][0].id;
  const base = solve(state);
  const send = (data: unknown) => act(() => worker.onmessage?.({data} as MessageEvent<SolveResponse>));
  for (const data of [null, {}, {id}, {id, result: {}}, {id, result: {...base, recommendation: 0}},
    {id, result: {...base, certification: 'none'}}, {id, result: {...base, scores: []}},
    {id, result: {...base, balanced: true, probabilities: [1]}}, {id, result: base, error: 'bad'}]) {
    send(data);
    expect(result.current.pending).toBe(true);
  }
  send({id, result: base});
  send({id, result: {...base, balanced: true, recommendation: 7}});
  expect(result.current.result).toEqual(base);
});
