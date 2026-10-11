import { bit } from './coordinates';
import type { Candidates, Placement } from './placements';

export interface SearchBudget { maxNodes: number; deadline: number }
export interface SearchResult { exhaustive: boolean; configurations: number; nodes: number; witness: Placement[] | null }

/** Enumerate unlabeled fleets. Equal-length placements have increasing geometry IDs.
 * A stopped search is NEVER evidence of infeasibility or a posterior sample. */
export function search(
  prepared: Candidates,
  budget: SearchBudget,
  visit?: (ships: readonly Placement[]) => void,
  requiredCell?: number,
  stopAtFirst = false,
): SearchResult {
  const { remaining, byLength } = prepared;
  const required = prepared.hits | (requiredCell === undefined ? 0n : bit(requiredCell));
  const lists = new Map([...byLength].map(([length, ps]) => [length,
    [...ps].sort((a, b) => Number(Boolean(b.mask & required)) - Number(Boolean(a.mask & required)) || a.id - b.id),
  ]));
  let nodes = 0, configurations = 0, stopped = false;
  let witness: Placement[] | null = null;
  const chosen: Placement[] = [];

  function dfs(depth: number, forbidden: bigint, covered: bigint): void {
    if (stopped) return;
    if (depth === remaining.length) {
      if ((covered & required) === required) {
        configurations++;
        witness ??= [...chosen];
        visit?.(chosen);
        if (stopAtFirst) stopped = true;
      }
      return;
    }
    const length = remaining[depth];
    const minId = depth && remaining[depth - 1] === length ? chosen[depth - 1].id : -1;
    const uncovered = required & ~covered;
    if (uncovered) {
      let possible = 0n;
      for (const otherLength of new Set(remaining.slice(depth))) {
        for (const p of lists.get(otherLength)!) {
          if (!(p.mask & forbidden) && (otherLength !== length || p.id > minId)) possible |= p.mask;
        }
      }
      if ((uncovered & possible) !== uncovered) return;
    }
    for (const p of lists.get(length) ?? []) {
      if (++nodes > budget.maxNodes || ((nodes & 255) === 0 && performance.now() >= budget.deadline)) { stopped = true; return; }
      if (p.id <= minId || (p.mask & forbidden)) continue;
      chosen.push(p);
      dfs(depth + 1, forbidden | p.halo, covered | p.mask);
      chosen.pop();
      if (stopped) return;
    }
  }
  dfs(0, 0n, 0n);
  return { exhaustive: !stopped, configurations, nodes, witness };
}
