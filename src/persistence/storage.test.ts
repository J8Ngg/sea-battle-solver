import { expect, it } from 'vitest';
import { commit, initialHistory, undo } from '../engine/gameState';
import { decodeSave, encodeSave, RECOVERY_KEY, restore, SAVE_KEY } from './storage';

it('round trips observations, undo and redo history', () => {
  const h = undo(commit(commit(initialHistory(), {type:'mark',cell:0,value:'miss'}),{type:'sink',cells:[15]}));
  expect(decodeSave(encodeSave(h))).toEqual(h);
  expect(encodeSave(decodeSave(encodeSave(h)))).toBe(encodeSave(h));
});
it('migrates the documented v0 state-only schema', () => {
  const h = initialHistory();
  expect(decodeSave(JSON.stringify({version:0,state:h.present}))).toEqual(h);
});
it.each(['{', '{}', '{"version":42}', '{"version":1,"history":{"present":null}}'])('preserves corrupt or future save for recovery: %s', raw => {
  localStorage.clear(); localStorage.setItem(SAVE_KEY, raw);
  const result = restore(localStorage);
  expect(result.warning).toBeTruthy(); expect(result.recovery).toBe(raw);
  expect(localStorage.getItem(RECOVERY_KEY)).toBe(raw);
  expect(localStorage.getItem(SAVE_KEY)).toBe(raw);
});
it('rejects malformed fleet, out of bounds, and overlapping observations', () => {
  for (const mutate of [
    (h: ReturnType<typeof initialHistory>) => { h.present.rules.size = 100; },
    (h: ReturnType<typeof initialHistory>) => { h.present.hits = [101]; },
    (h: ReturnType<typeof initialHistory>) => { h.present.misses=[1]; h.present.hits=[1]; },
  ]) { const h=initialHistory(); mutate(h); expect(() => decodeSave(encodeSave(h))).toThrow(); }
});
it('handles unavailable browser storage', () => {
  const result = restore({getItem:()=>{throw new Error('Denied');},setItem:()=>{throw new Error('Denied');}});
  expect(result.warning).toMatch(/Denied/);
});
it('rejects an oversized combined undo/redo history before restoration', () => {
  const h=initialHistory();
  h.past=Array.from({length:100},()=>h.present);
  h.future=Array.from({length:100},()=>h.present);
  expect(()=>decodeSave(encodeSave(h))).toThrow(/history/);
});

it('bounds untrusted lists before comparing sunk ships and strips unknown nested properties', () => {
  const h = initialHistory();
  const state = {...h.present, sunk:Array(2000).fill([1])};
  expect(() => decodeSave(JSON.stringify({version:0,state}))).toThrow();
  const extra = {...h.present, metadata:{unknown:true}, rules:{...h.present.rules,nested:[{}]}};
  expect(decodeSave(JSON.stringify({version:0,state:extra}))).toEqual(h);
  const history = {past:[extra],present:extra,future:[extra]};
  expect(decodeSave(encodeSave(history))).toEqual({past:[h.present],present:h.present,future:[h.present]});
});
