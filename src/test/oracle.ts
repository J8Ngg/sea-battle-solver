import type { GameState } from '../engine/types';

/** Intentionally independent: arrays, labeled recursion, geometric checks and
 * final set deduplication. No production placement/mask/search helpers. */
export function bruteForce(state: GameState): number[][][] {
  const n = state.rules.size;
  const remaining = [...state.rules.fleet];
  state.sunk.forEach(s => remaining.splice(remaining.indexOf(s.length), 1));
  const blocked = new Set([...state.misses, ...state.unavailable.map(u => u.cell)]);
  function compatible(a: number[], b: number[]) {
    return !a.some(c => b.some(d => c === d || (state.rules.noTouch && Math.abs(Math.floor(c / n) - Math.floor(d / n)) <= 1 && Math.abs(c % n - d % n) <= 1)));
  }
  const options = remaining.map(length => {
    const ps: number[][] = [];
    for (let start = 0; start < n * n; start++) for (const vertical of length === 1 ? [false] : [false, true]) {
      const row = Math.floor(start / n), col = start % n;
      if ((vertical ? row : col) + length > n) continue;
      const cells = Array.from({ length }, (_, i) => start + i * (vertical ? n : 1));
      if (cells.some(c => blocked.has(c)) || cells.every(c => state.hits.includes(c)) || state.sunk.some(s => !compatible(cells, s))) continue;
      ps.push(cells);
    }
    return ps;
  });
  const found = new Map<string, number[][]>();
  function visit(ships: number[][]) {
    if (ships.length === remaining.length) {
      if (state.hits.every(c => ships.flat().includes(c))) {
        const sorted = [...ships].sort((a,b) => a[0]-b[0] || a.length-b.length || (a[1] ?? 0)-(b[1] ?? 0));
        found.set(JSON.stringify(sorted), sorted);
      }
      return;
    }
    for (const p of options[ships.length]) if (ships.every(s => compatible(p, s))) visit([...ships, p]);
  }
  visit([]);
  return [...found.values()];
}
