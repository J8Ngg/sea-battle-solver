import { bit } from './coordinates';
import type { Candidates, Placement } from './placements';

// A bounded feasibility check for densely packed boards. Cover the most constrained
// outstanding cell first. Order only identical ships that remain after all hits.
export function witness(c: Candidates, budget: number, deadline: number, cell?: number) {
  const stock = new Map<number, number>();
  for (const n of c.remaining) stock.set(n, (stock.get(n) ?? 0) + 1);
  const lens = [...stock.keys()],
    left = [...stock.values()];
  const lists = lens.map((n) => c.byLength.get(n)!);
  const needed = c.hits | (cell === undefined ? 0n : bit(cell));
  const targets = Array.from({ length: 100 }, (_, i) => bit(i))
    .filter((v) => v & needed)
    .map((v) => ({
      v,
      choices: lists.flatMap((list, i) => list.filter((p) => p.mask & v).map((p) => ({ p, i }))),
    }))
    .sort((a, b) => a.choices.length - b.choices.length);
  const chosen: Placement[] = [];
  let nodes = 0,
    cut = false;
  function limit() {
    if (++nodes > budget || ((nodes & 127) === 0 && performance.now() >= deadline)) cut = true;
    return cut;
  }
  function walk(hits: bigint, blocked: bigint, from: number): boolean {
    if (hits) {
      for (const { p, i } of targets.find((t) => t.v & hits)!.choices) {
        if (limit()) return false;
        if (!left[i] || blocked & p.mask) continue;
        left[i]--;
        chosen.push(p);
        if (walk(hits & ~p.mask, blocked | p.halo, 0)) return true;
        left[i]++;
        chosen.pop();
      }
      return false;
    }
    const i = left.findIndex((n) => n > 0);
    if (i < 0) return true;
    const list = lists[i];
    for (let j = from; j <= list.length - left[i]; j++) {
      if (limit()) return false;
      const p = list[j];
      if (blocked & p.mask) continue;
      left[i]--;
      chosen.push(p);
      if (walk(0n, blocked | p.halo, left[i] ? j + 1 : 0)) return true;
      left[i]++;
      chosen.pop();
    }
    return false;
  }
  const found = walk(needed, 0n, 0);
  return { witness: found ? chosen : null, nodes, exhaustive: !cut && !found };
}
