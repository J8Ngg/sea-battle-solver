import { bit, mask, neighbors } from './coordinates';
import { derive } from './gameState';
import type { GameState, Rules } from './types';

export interface Placement { id: number; cells: number[]; mask: bigint; halo: bigint }
const geometryCache = new Map<string, Placement[]>();

export function geometry(rules: Rules, length: number): Placement[] {
  const key = `${rules.size}:${rules.noTouch}:${length}`;
  const cached = geometryCache.get(key);
  if (cached) return cached;
  const result: Placement[] = [];
  const size = rules.size;
  for (let row = 0; row < size; row++) for (let col = 0; col < size; col++) {
    for (const direction of length === 1 ? [0] : [0, 1]) {
      if ((direction === 0 ? col : row) + length > size) continue;
      const cells = Array.from({ length }, (_, i) => row * size + col + i * (direction === 0 ? 1 : size));
      const occupied = mask(cells);
      const halo = rules.noTouch ? mask(cells.flatMap(c => [c, ...neighbors(c, size)])) : occupied;
      result.push({ id: result.length, cells, mask: occupied, halo });
    }
  }
  geometryCache.set(key, result);
  return result;
}

export interface Candidates {
  byLength: Map<number, Placement[]>;
  remaining: number[];
  hits: bigint;
  available: number[];
}

export function candidates(state: GameState): Candidates {
  const d = derive(state);
  const prohibited = mask([...state.misses, ...d.sunk, ...d.blocked, ...state.unavailable.map(u => u.cell)]);
  const hits = mask(state.hits);
  const byLength = new Map<number, Placement[]>();
  for (const length of new Set(d.remaining)) {
    byLength.set(length, geometry(state.rules, length).filter(p =>
      !(p.mask & prohibited) &&
      !(p.halo & hits & ~p.mask) &&
      // A Hit means the ship remains afloat. A fully hit ship needs a sink confirmation.
      (p.mask & hits) !== p.mask,
    ));
  }
  return { byLength, remaining: d.remaining, hits, available: d.available };
}

export function density(state: GameState, prepared = candidates(state)): number[] {
  const scores = Array<number>(state.rules.size ** 2).fill(0);
  for (const [length, placements] of prepared.byLength) {
    const count = prepared.remaining.filter(n => n === length).length;
    for (const p of placements) {
      const weight = prepared.hits ? (p.mask & prepared.hits ? 1 : 0) : 1;
      for (const c of p.cells) scores[c] += count * weight;
    }
  }
  const available = new Set(prepared.available);
  return scores.map((value, c) => available.has(c) ? value : 0);
}

export function occupiedAt(placement: Placement, cell: number): boolean {
  return Boolean(placement.mask & bit(cell));
}
