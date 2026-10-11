import { describe, expect, it } from 'vitest';
import { bit, coordinate, parseCoordinate } from './coordinates';
import { applyAction, commit, connectedHits, derive, initialHistory, redo, straight, undo, validate } from './gameState';
import { candidates, geometry } from './placements';
import { search } from './search';
import { solve } from './solver';
import { newGame, type Rules } from './types';
import { bruteForce } from '../test/oracle';

const small = (fleet: number[], size = 4, noTouch = true): Rules => ({ size, fleet, noTouch, hitContinues: true });
const c = (name: string) => parseCoordinate(name);

describe('coordinates and geometry', () => {
  it('round trips every coordinate and fixes row/column convention', () => {
    expect(c('A1')).toBe(0); expect(c('H4')).toBe(73); expect(c('J10')).toBe(99);
    for (let i = 0; i < 100; i++) expect(c(coordinate(i))).toBe(i);
    for (const invalid of ['A0', 'K1', '1A', 'J11', 'A100', '']) expect(() => c(invalid)).toThrow();
  });
  it('generates singles once, valid edges, horizontal and vertical ships', () => {
    expect(geometry(small([1], 10), 1)).toHaveLength(100);
    expect(geometry(small([4], 10), 4)).toHaveLength(140);
    for (const p of geometry(small([4], 10), 4)) expect(straight(p.cells, 10)).toBe(true);
    for (const invalid of [[0,1,11], [9,10], [0,2], [100], [-1], [1,1]]) expect(straight(invalid, 10)).toBe(false);
  });
});

describe('canonical observations and deductions', () => {
  it('Scenario A: sinking H4–H7 excludes precisely its surrounding ring', () => {
    const state = applyAction(newGame(), { type: 'sink', cells: ['H4','H5','H6','H7'].map(c) });
    const expected = ['G3','G4','G5','G6','G7','G8','I3','I4','I5','I6','I7','I8','H3','H8'].map(c).sort((a,b) => a-b);
    expect([...derive(state).blocked].sort((a,b) => a-b)).toEqual(expected);
    expect(state.misses).toEqual([]);
    expect(derive(state).remaining).not.toContain(4);
  });
  it('Scenario D: undo/redo a single sink restores inventory and shared exclusions', () => {
    let h = initialHistory();
    h = commit(h, { type: 'sink', cells: [c('B3')] });
    const before = derive(h.present);
    h = commit(h, { type: 'sink', cells: [c('B5')] });
    expect(derive(h.present).blocked.has(c('B4'))).toBe(true);
    expect(derive(h.present).remaining.filter(n => n === 1)).toHaveLength(2);
    const saved = h.present;
    h = undo(h);
    expect(derive(h.present)).toEqual(before);
    expect(derive(h.present).blocked.has(c('B4'))).toBe(true);
    expect(derive(h.present).blocked.has(c('B6'))).toBe(false);
    expect(redo(h).present).toEqual(saved);
  });
  it('rejects bent, touching, overlapping, too many, and off-board sinks', () => {
    for (const cells of [[0,1,11], [100], [0,2]]) expect(() => applyAction(newGame(), { type: 'sink', cells })).toThrow();
    const state = applyAction(newGame(small([1,1], 4)), { type: 'sink', cells: [0] });
    for (const cell of [0,1,4,5]) expect(() => applyAction(state, { type: 'sink', cells: [cell] })).toThrow();
    const two = applyAction(state, { type: 'sink', cells: [3] });
    expect(() => applyAction(two, { type: 'sink', cells: [12] })).toThrow(/no remaining/);
    const miss = applyAction(newGame(), { type: 'mark', cell: 0, value: 'miss' });
    expect(() => applyAction(miss, { type: 'sink', cells: [0] })).toThrow(/already has/);
  });
  it('identifies the coordinate conflicting with a sunk ship and permits deliberate correction', () => {
    const state = applyAction(newGame(), { type: 'sink', cells: [c('B5')] });
    expect(() => applyAction(state, { type: 'mark', cell: c('C6'), value: 'hit' })).toThrow(/C6.*B5/);
    const reopened = applyAction(state, { type: 'reopen', cell: c('B5') });
    expect(derive(reopened).blocked.size).toBe(0);
    expect(reopened.hits).toEqual([c('B5')]);
  });
  it('detects diagonal hits and preserves multiple separated groups', () => {
    expect(validate({ ...newGame(), hits: [0,11] }).join()).toMatch(/diagonal/);
    const state = { ...newGame(), hits: [c('H6'), c('H7'), c('D3')] };
    expect(connectedHits(state, c('H5'))).toEqual(['H5','H6','H7'].map(c));
  });
});

describe('complete-fleet inference', () => {
  it.each([
    small([1], 3), small([1,1], 3), small([2,1], 3), small([2,2], 4),
    small([3,1], 4), small([2,1], 4, false), small([1,1,1], 4),
  ])('matches independent labeled brute force for $fleet on $size (noTouch=$noTouch)', rules => {
    const state = newGame(rules);
    const truth = bruteForce(state);
    const result = solve(state, { maxNodes: 2_000_000, maxMs: 10_000 });
    expect(result.method).toBe('Exact');
    expect(result.configurations).toBe(truth.length);
    for (const cell of derive(state).available) {
      expect(result.probabilities![cell]).toBeCloseTo(truth.filter(ships => ships.flat().includes(cell)).length / truth.length, 12);
    }
    expect(result.probabilities!.reduce((a,b) => a+b, 0)).toBeCloseTo(rules.fleet.reduce((a,b) => a+b,0), 10);
  });
  it('counts repeated single ships as combinations, not permutations', () => {
    const result = solve(newGame(small([1,1], 3, false)));
    expect(result.configurations).toBe(36);
    expect(result.probabilities!.every(p => Math.abs(p - 2/9) < 1e-12)).toBe(true);
  });
  it('Scenario F: conditional probabilities and every enumerated fleet agree with the oracle', () => {
    const state = { ...newGame(small([2,1], 4)), hits: [5], misses: [1,6], unavailable: [{ cell: 15, reason: 'test' }] };
    const truth = bruteForce(state);
    const result = solve(state, { maxNodes: 500_000 });
    expect(result.configurations).toBe(truth.length);
    expect(result.probabilities!.reduce((a,b) => a+b,0)).toBeCloseTo(2);
    const seen: string[] = [];
    const stats = search(candidates(state), { maxNodes: 500_000, deadline: Infinity }, ships => {
      expect(ships.some(p => p.cells.includes(5))).toBe(true);
      for (let i=0; i<ships.length; i++) for (let j=i+1; j<ships.length; j++) expect(ships[i].halo & ships[j].mask).toBe(0n);
      seen.push(ships.map(s => s.cells.join(',')).sort().join('|'));
    });
    expect(stats.exhaustive).toBe(true);
    expect(new Set(seen).size).toBe(seen.length);
    for (const cell of derive(state).available) expect(result.probabilities![cell]).toBeCloseTo(truth.filter(s => s.flat().includes(cell)).length/truth.length);
  });
  it('Scenario B: D3 hit with D4 and C3 misses supports D2 and E3', () => {
    const state = { ...newGame(), hits: [c('D3')], misses: ['D4','C3'].map(c) };
    const ps = [...candidates(state).byLength.values()].flat().filter(p => p.cells.includes(c('D3')));
    expect(ps.length).toBeGreaterThan(0);
    expect(ps.every(p => p.cells.includes(c('D2')) || p.cells.includes(c('E3')))).toBe(true);
    expect(solve(state).recommendation).toBeOneOf(['D2','E3'].map(c));
  });
  it('Scenario C: H6/H7 cannot bend or be split into touching ships', () => {
    const state = { ...newGame(), hits: ['H6','H7'].map(c) };
    const ps = [...candidates(state).byLength.values()].flat().filter(p => p.mask & bit(c('H6')));
    expect(ps.every(p => p.cells.includes(c('H7')) && p.cells.every(cell => Math.floor(cell/10) === 7))).toBe(true);
    expect(solve(state).recommendation).toBeOneOf(['H5','H8'].map(c));
  });
  it('handles the J2 edge regression without suggesting below the board', () => {
    const state = { ...newGame(small([2],10)), hits:[c('J2')], misses:['I2','J4'].map(c) };
    const result = solve(state);
    expect(result.probabilities![c('J1')]).toBe(.5);
    expect(result.probabilities![c('J3')]).toBe(.5);
  });
  it('Scenario E: insufficient available space is impossible, not a made-up score', () => {
    const state = { ...newGame(small([2], 3)), misses: [1,2,3,4,5,6,7,8] };
    const result = solve(state);
    expect(result.status).toBe('impossible'); expect(result.recommendation).toBeNull();
  });
  it('excludes all observed/blocked/unavailable cells from recommendations', () => {
    let state = applyAction(newGame(), { type:'sink', cells: ['H4','H5','H6','H7'].map(c) });
    state = { ...state, misses: [0,1], hits: [c('D3')], unavailable: [{cell:9,reason:'test'}] };
    const result = solve(state);
    expect(result.status).toBe('ready');
    expect(derive(state).available).toContain(result.recommendation);
    expect(result.probabilities).toBeUndefined();
    expect(result.method).toBe('Heuristic');
  });
  it('proves forced cells only with exhaustive enumeration', () => {
    const state = { ...newGame(small([2],3)), hits:[0], misses:[3] };
    expect(solve(state).forced).toEqual([1]);
    expect(solve(newGame(), {maxNodes:10}).forced).toEqual([]);
  });
  it('an exhausted search budget is not an infeasibility proof', () => {
    const result = solve(newGame(), {maxNodes:0,maxMs:0});
    expect(result.status).toBe('unresolved'); expect(result.configurations).toBeNull();
    expect(result.recommendation).toBeNull();
  });
  it('supports complete state and rejects a fully hit but unconfirmed afloat ship', () => {
    const state = newGame(small([1],3));
    expect(solve({...state,hits:[0]}).status).toBe('impossible');
    const result = solve(applyAction(state,{type:'sink',cells:[0]}));
    expect(result.status).toBe('complete'); expect(result.recommendation).toBeNull();
  });
  it('computes information entropy from observable miss/hit/specific-sink outcomes', () => {
    const state = {...newGame(small([2,1],3,false)), hits:[0]};
    const truth = bruteForce(state);
    const result = solve(state,{maxNodes:100_000,strategy:'information'});
    expect(result.strategyUsed).toBe('information');
    for (const cell of derive(state).available) {
      const outcomes = new Map<string, number>();
      for (const ships of truth) {
        const ship = ships.find(s => s.includes(cell));
        const key = !ship ? 'miss' : ship.every(c => c === cell || state.hits.includes(c)) ? `sunk:${ship.join(',')}` : 'hit';
        outcomes.set(key, (outcomes.get(key) ?? 0) + 1);
      }
      const entropy = [...outcomes.values()].reduce((sum,n) => sum - n/truth.length*Math.log2(n/truth.length),0);
      expect(result.scores[cell]).toBeCloseTo(entropy,12);
    }
  });
  it('information gain makes a meaningfully different decision from immediate hit chance', () => {
    const state = {...newGame(small([2,1],4)),misses:[5]};
    const baseline=solve(state,{maxNodes:100_000});
    const information=solve(state,{maxNodes:100_000,strategy:'information'});
    expect(baseline.recommendation).toBe(2);
    expect(information.recommendation).toBe(0);
    expect(information.probabilities![0]).toBeLessThan(baseline.probabilities![2]);
    expect(information.scores[0]).toBeGreaterThan(information.scores[2]);
  });
});
