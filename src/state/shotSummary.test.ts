import { expect, it } from 'vitest';
import { commit, derive, initialHistory, redo, undo } from '../engine/gameState';
import { solve } from '../engine/solver';
import { newGame } from '../engine/types';
import { cellScore, recordedShots, summarizeShots } from './shotSummary';

const small = (fleet: number[]) => newGame({size:3, fleet, noTouch:true, hitContinues:true});

it('counts distinct recorded results through sinks, restrictions, corrections and history', () => {
  let h = commit(initialHistory(), {type:'mark',cell:0,value:'miss'});
  h = commit(h, {type:'mark',cell:14,value:'unavailable'});
  h = commit(h, {type:'mark',cell:75,value:'hit'});
  expect(recordedShots(h.present)).toBe(2);
  h = commit(h, {type:'sink',cells:[75,76,77]});
  expect(derive(h.present).blocked.size).toBeGreaterThan(0);
  expect(recordedShots(h.present)).toBe(4);
  expect(recordedShots(undo(h).present)).toBe(2);
  expect(recordedShots(redo(undo(h)).present)).toBe(4);
  h = commit(h, {type:'reopen',cell:76});
  expect(recordedShots(h.present)).toBe(4);
  h = commit(h, {type:'mark',cell:75,value:'clear'});
  expect(recordedShots(h.present)).toBe(3);
});

it('limits 1/N to a single remaining singleton, excluding halos and manual restrictions', () => {
  const state = small([1,1]);
  const multiple = summarizeShots(state, derive(state), solve(state));
  expect(multiple?.singleton).toBe(false);
  expect(multiple?.detail).not.toContain('1/');
  state.sunk = [[0]];
  state.unavailable = [{cell:8,reason:'manual'}];
  const summary = summarizeShots(state, derive(state), solve(state));
  expect(summary?.detail).toBe('4 equally likely · 1/4 each');
  expect(summary?.peers).toEqual([2,5,6,7]);
  expect(summary?.chance).toBe('25%');
});

it('matches an information tie with unequal hit odds without relabeling the odds', () => {
  const state = {...small([2]), misses:[1,2,3]};
  const result = solve(state, {strategy:'information'});
  const summary = summarizeShots(state, derive(state), result);
  expect(summary?.detail).toBe('4 tied on information');
  expect(summary?.alternatives).toEqual(new Set([4,5,8]));
  expect(result.recommendation).toBe(7);
  expect(cellScore(result,7)).toBe('60% hit · 0.97 bits');
  expect(cellScore(result,4)).toBe('40% hit · 0.97 bits');
});

it('keeps forced targets with zero bits and excludes impossible squares with zero bits', () => {
  const state = {...small([2]), misses:[2,3,4,5,6,7]};
  const result = solve(state, {strategy:'information'});
  const summary = summarizeShots(state, derive(state), result);
  expect(summary?.forced).toBe(true);
  expect(summary?.peers).toEqual([0,1]);
  expect(summary?.alternatives.has(8)).toBe(false);
  expect(summary?.chance).toBe('100%');
});

it('does not infer ties from rounded percentages', () => {
  const state = newGame({size:4,fleet:[2,1],noTouch:true,hitContinues:true});
  const result = solve(state);
  // Both round to 20%, but A1 occurs in 36 fleets and A2 in 37.
  expect(result.configurations).toBe(184);
  expect(cellScore(result,0)).toBe(cellScore(result,1));
  const summary = summarizeShots(state, derive(state), result);
  expect(summary?.peers).toContain(1);
  expect(summary?.peers).not.toContain(0);
});

it('never certifies tied heuristic peers or offers a target without a current result', () => {
  const state = newGame();
  const result = solve(state);
  const summary = summarizeShots(state, derive(state), result);
  expect(summary?.detail).toMatch(/equal scores/);
  expect(summary?.chance).toBeUndefined();
  expect(summary?.alternatives.size).toBe(0);
  expect(summarizeShots(state, derive(state))).toBeUndefined();
  for (const status of ['impossible','complete','unresolved'] as const) {
    expect(summarizeShots(state, derive(state), {...result,status})).toBeUndefined();
  }
});
