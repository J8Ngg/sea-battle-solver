import { expect, it } from 'vitest';
import { boards, rulesFor, sizes } from './modes';
import { newGame } from './types';
import { derive, initialHistory, validate } from './gameState';
import { geometry, candidates } from './placements';
import { coordinate, parseCoordinate } from './coordinates';
import { solve } from './solver';
import { chooseHunt, solveForWorker } from './balanced';
import { frame, sample } from './fleetSample';
import { witness } from './witness';
import { validReply } from '../workers/protocol';
import { startMatch } from '../state/match';
import { decodeSave, encodeSave, restore, saveKey } from '../persistence/storage';
import { count, versionFor } from '../research/model';
import { project } from '../research/contribution';

const fleets = {
  8: [
    [4, 12, 20],
    [16, 17, 18],
    [33, 34, 35, 36],
    [61, 62, 63],
    [6, 14],
    [39, 47],
    [57, 58],
  ],
  9: [
    [2, 3, 4, 5],
    [31, 32, 33, 34],
    [68, 69, 70, 71],
    [9, 18, 27],
    [20, 29, 38],
    [50, 51, 52],
    [55, 56, 57],
    [72, 73, 74],
  ],
};
for (const n of sizes) {
  const b = boards[n],
    rules = rulesFor(n);
  it(n + ' geometry, coordinates and residue theorem for every inventory length', () => {
    expect([b.occupied, b.ships, b.minimum]).toEqual(
      n === 8 ? [19, 7, 2] : n === 9 ? [27, 8, 3] : [20, 10, 1],
    );
    expect(Object.isFrozen(b.fleet)).toBe(true);
    for (let i = 0; i < b.cells; i++) expect(parseCoordinate(coordinate(i, n), n)).toBe(i);
    expect(() => coordinate(b.cells, n)).toThrow();
    for (const len of new Set(rules.fleet)) {
      const lines = geometry(rules, len);
      expect(lines).toHaveLength(n * (n - len + 1) * (len === 1 ? 1 : 2));
      for (const line of lines)
        for (let k = 1; k <= len; k++)
          expect(new Set(line.cells.map((i) => (Math.floor(i / n) + (i % n)) % k)).size).toBe(k);
    }
    const s = { ...newGame(rules), sunk: [[0, 1, 2, 3]] };
    expect([...derive(s).blocked].sort((a, b) => a - b)).toEqual([4, n, n + 1, n + 2, n + 3, n + 4]);
    expect(count(s)).toBe(4);
    expect(validate({ ...s, hits: [n + 4] })).not.toEqual([]);
    expect(solve({ ...s, hits: [n + 4] }).status).toBe('impossible');
    const result = solveForWorker(newGame(rules));
    expect(result.recommendation).toBe(n === 10 ? 33 : 2);
    expect(validReply({ size: n, id: 1, result }, newGame(rules), {})).toBe(true);
    expect(validReply({ size: n - 1, id: 1, result }, newGame(rules), {})).toBe(false);
  });
  if (n === 10) continue;
  const ships = fleets[n],
    s = { ...newGame(rules), sunk: ships.slice(0, -2) };
  it(n + ' two identical residual ships agree with independent pair listing and sampling', () => {
    // No shared masks, candidate builder or sampler in the reference enumeration.
    const near = (a: number, c: number) =>
      Math.abs((a % n) - (c % n)) <= 1 && Math.abs(Math.floor(a / n) - Math.floor(c / n)) <= 1;
    const lists: number[][] = [];
    for (let row = 0; row < n; row++)
      for (let col = 0; col < n; col++)
        for (const step of [1, n]) {
          if ((step === 1 ? col : row) + b.minimum > n) continue;
          const g = Array.from({ length: b.minimum }, (_, j) => row * n + col + j * step);
          if (!g.some((a) => s.sunk.flat().some((c) => near(a, c)))) lists.push(g);
        }
    const mass = Array<number>(n * n).fill(0);
    let total = 0;
    for (const [i, g] of lists.entries())
      for (const h of lists.slice(i + 1)) {
        if (g.some((a) => h.some((c) => near(a, c)))) continue;
        for (const a of [...g, ...h]) mass[a]++;
        total++;
      }
    expect(total).toBeGreaterThan(1);
    const exact = solve(s, { maxNodes: 80000 });
    expect(exact.configurations).toBe(total);
    expect(exact.probabilities).toEqual(mass.map((m) => m / total));
    for (const seed of ['0/a', '0/b'] as const) {
      const est = sample(frame(s), seed, Infinity)!;
      expect(est.probabilities.reduce((a, b) => a + b)).toBeCloseTo(2 * b.minimum, 8);
      expect(Math.max(...mass.map((m, c) => Math.abs(est.probabilities[c] - m / total)))).toBeLessThan(0.065);
      expect(est.probabilities.every((p, c) => !p || mass[c] > 0)).toBe(true);
    }
    expect(solveForWorker(s, { strategy: 'information', maxNodes: 80000 }).method).toBe('Exact');
    for (const flip of [false, true])
      for (let k = 0; k < 4; k++) {
        const map = (c: number) => {
          let row = Math.floor(c / n),
            col = flip ? n - 1 - (c % n) : c % n;
          for (let j = 0; j < k; j++) [row, col] = [col, n - 1 - row];
          return row * n + col;
        };
        const other = { ...s, sunk: s.sunk.map((g) => g.map(map)) };
        expect(frame(other).key).toBe(frame(s).key);
        const r = solve(other);
        expect(mass.map((_, c) => r.probabilities![map(c)])).toEqual(exact.probabilities);
      }
  });
  it(n + ' no contradiction on cutoff and targeting stays unrestricted', () => {
    const empty = newGame(rules);
    expect(solve(empty, { maxMs: 0, maxNodes: 0 }).status).toEqual('unresolved');
    const base = solve(empty);
    expect(chooseHunt(empty, base, 8000, -1)).toBe(base);
    expect(witness(candidates(empty), 0, Infinity).exhaustive).toBe(false);
    const ship = ships.at(-1)!;
    const nearEnd = {
      ...s,
      sunk: ships.slice(0, -1),
      hits: ship.slice(1),
      misses: derive(s).available.filter((c) => !ships.flat().includes(c)),
    };
    expect(solveForWorker(nearEnd).recommendation).toBe(ship[0]);
    expect(solve({ ...s, sunk: ships }).status).toEqual('complete');
    expect(solve({ ...empty, misses: Array.from({ length: n * n }, (_, j) => j) }).status).toEqual(
      'impossible',
    );
    expect(solveForWorker({ ...empty, misses: [2] }).opening).toBeUndefined();
  });
  it(n + ' validates every versioned frame and selected sections, isolates corrupted saves', () => {
    const h = startMatch(initialHistory(s)).history;
    const f = h.frames![0];
    f.side.ships = ships;
    f.outcome = 'abandoned';
    expect(decodeSave(encodeSave(initialHistory(s)), n).present).toEqual(s);
    const raw = encodeSave(h);
    expect(decodeSave(raw, n)).toEqual(h);
    expect(() => decodeSave(raw)).toThrow();
    expect(() => decodeSave(raw, n === 8 ? 9 : 8)).toThrow();
    const data = JSON.parse(raw);
    data.history.future.push(newGame());
    data.frames.push(f);
    expect(() => decodeSave(JSON.stringify(data), n)).toThrow();
    expect(() => decodeSave(JSON.stringify({ ...data, version: 2, mode: undefined }))).toThrow();
    localStorage.clear();
    localStorage.setItem(saveKey(n), raw);
    localStorage.setItem(saveKey(10), 'future');
    expect(restore(localStorage, n).history).toEqual(h);
    expect(restore(localStorage).recovery).toBe('future');
    expect(localStorage.getItem(saveKey(n))).toBe(raw);
    const p = project(s, f, { offense: true, defense: true, metrics: false }, 'hit', 8000, true)!;
    expect(p).toMatchObject({ ...versionFor(n), offense: { complete: false }, defense: { complete: true } });
    expect(p.metrics).toBeUndefined();
    f.side.opponent = n * n + 1;
    f.side.precision = 'exact';
    expect(() => decodeSave(encodeSave(h), n)).toThrow();
  });
}
it('certifies two tight 9×9 pilot positions using bounded rescue', () => {
  for (const [misses, hits] of [
    [
      [38, 61, 28, 39, 11, 57, 35, 48, 25, 19, 8, 0, 12],
      [5, 52, 6, 53],
    ],
    [
      [19, 17, 23, 0, 32, 36, 27, 8, 43, 10, 20, 30, 65, 7],
      [74, 25, 51],
    ],
  ]) {
    const s = { ...newGame(rulesFor(9)), hits, misses };
    const r = solveForWorker(s);
    expect(r.status).toBe('ready');
    expect(derive(s).available).toContain(r.recommendation);
    expect(r.probabilities).toBeUndefined();
  }
});
