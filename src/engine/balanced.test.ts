import { afterEach, expect, it, vi } from 'vitest';
import { decide } from '../../benchmarks/hybrid/policy';
import fixtures from '../../benchmarks/hybrid/fixtures.json';
import * as original from '../../benchmarks/neutral/sample';
import { cellScore, summarizeShots } from '../state/shotSummary';
import { validReply } from '../workers/protocol';
import { derive } from './gameState';
import { refineHunt, solveForWorker } from './balanced';
import * as sampler from './fleetSample';
import { solve } from './solver';
import { newGame, type SolveOptions } from './types';

afterEach(() => vi.restoreAllMocks());

it('matches frozen decisions and both entire estimator outputs on public fixtures', () => {
  for (const state of [newGame(), ...Object.values(fixtures)]) {
    const base = solve(state), expected = decide(state, base, 'diversity', Infinity);
    const result = refineHunt(state, base, 8000, Infinity);
    expect(result.recommendation).toBe(expected.cell);
    expect(!!result.balanced).toBe(expected.reason === 'sample');
    expect(result.scores).toBe(base.scores);
    expect(validReply({id: 1, result}, state, {})).toBe(true);
    if (!result.balanced) expect(result).toBe(base);
    if (!expected.work) continue;
    const f = sampler.frame(state);
    expect(f).toEqual(original.frame(state));
    expect(sampler.sample(f, '0/a', Infinity)).toEqual(original.sample(f, 1024, '0/a'));
    if (expected.work === 2048) {
      const pair: [number, number] = [expected.nominee!, base.recommendation!];
      expect(sampler.sample(f, '0/b', Infinity, pair)).toEqual(original.sample(f, 1024, '0/b', Infinity, pair));
    }
  }
});

it('distinguishes estimated choices from exact odds, density peers and forced shots', () => {
  const state = fixtures.manual;
  const base = solve(state);
  expect(decide(state, base, 'diversity', Infinity)).toMatchObject({leader: 92, cell: 53});
  const result = refineHunt(state, base, 8000, Infinity);
  expect(result).toMatchObject({balanced: true, recommendation: 53, forced: [], certification: 'recommendation-only'});
  expect(result.probabilities).toBeUndefined();
  const summary = summarizeShots(state, derive(state), result);
  expect(summary?.chance).toBeUndefined();
  expect(summary?.peers).toEqual([53]);
  expect(summary?.alternatives.size).toBe(0);
  expect(cellScore(result, 53)).toBe('Score ' + base.scores[53]);
});

it('keeps the frozen seed through reordered observations, rules, edits and imports', () => {
  const state = fixtures.after20;
  const {hitContinues, fleet, size, noTouch} = state.rules;
  const copy = {...state, rules: {hitContinues, noTouch, fleet, size},
    sunk: state.sunk.map(group => [...group].reverse()).reverse(), misses: [...state.misses].reverse()};
  expect(sampler.frame(copy).key).toBe(sampler.frame(state).key);
  expect(refineHunt(copy, solve(copy), 8000, Infinity)).toMatchObject({balanced: true, recommendation: 89});
  const block = {cell: 0, reason: 'one'};
  const initial = {...newGame(), unavailable: [block]};
  const edit = {...initial, unavailable: [{...block, reason: 'two'}]};
  expect(sampler.frame(initial)).toEqual(sampler.frame(edit));
});

it('leaves every bypass in the original solver, even if Information exhausts its budget', () => {
  const originalSample = vi.spyOn(sampler, 'sample');
  const state = newGame();
  const cases: [typeof state, SolveOptions][] = [
    [state, {maxNodes: 80000}], [state, {strategy: 'information'}],
    [fixtures.after2, {}], [fixtures.complete, {}], [fixtures.after40, {}],
    [{...state, misses: [0, 0]}, {}], [newGame({...state.rules, noTouch: false}), {}],
    [newGame({...state.rules, hitContinues: false}), {}],
    [newGame({...state.rules, fleet: [3, 2, 1]}), {}],
    [newGame({...state.rules, size: 9}), {}],
    [state, {maxNodes: 0, maxMs: 0}],
  ];
  for (const [s, opts] of cases) {
    const base = solve(s, opts), actual = solveForWorker(s, opts);
    expect({...actual, elapsedMs: 0}).toEqual({...base, elapsedMs: 0});
    expect(validReply({id: 1, result: actual}, s, opts)).toBe(true);
  }
  expect(originalSample).not.toHaveBeenCalled();
});

it('keeps the certificate on timeout before or during refinement, low support and internal failure', () => {
  const state = fixtures.manual, base = solve(state);
  expect(refineHunt(state, base, 8000, 0)).toBe(base);
  const thin = solve(fixtures.concentrated);
  expect(refineHunt(fixtures.concentrated, thin, 8000, Infinity)).toBe(thin);
  const timer = vi.spyOn(performance, 'now');
  for (const limit of [5, 45]) {
    let calls = 0;
    timer.mockImplementation(() => ++calls);
    expect(refineHunt(state, base, 8000, limit)).toBe(base);
    expect(calls).toBeGreaterThanOrEqual(limit);
  }
  timer.mockRestore();
  const sample = vi.spyOn(sampler, 'sample').mockImplementationOnce(() => { throw Error('failed batch'); });
  expect({...solveForWorker(state), elapsedMs: 0}).toEqual({...base, elapsedMs: 0});
  expect(sample).toHaveBeenCalledOnce();
});
