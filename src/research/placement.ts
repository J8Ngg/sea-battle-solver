import { DEFAULT_RULES, type Rules } from '../engine/types';
import { fleetError, sorted } from './model';

export type Placement = { cells: number[]; anchor: number; edit?: number };
export function proposal(first: number, last: number, length: number, size = 10) {
  const stride = Math.floor(first / size) === Math.floor(last / size) ? 1 : size;
  if ((stride === size && first % size !== last % size) || Math.abs(first - last) !== (length - 1) * stride)
    return [];
  return sorted(Array.from({ length }, (_, i) => Math.min(first, last) + stride * i));
}

export function direction(g: number[], size = 10) {
  return g[1] - g[0] === size ? size : 1;
}
export function validatePlacement(ships: number[][], preview: Placement, rules: Rules = DEFAULT_RULES) {
  const error = fleetError([...ships.filter((_, i) => i !== preview.edit), preview.cells], rules);
  if (error.includes('overlapping')) return 'Ships overlap. Pick an open square.';
  return error.replace(' the ship at ', ' ').replace(' Move one ship first.', ' Leave a gap.');
}
export function anchored(
  ships: number[][],
  anchor: number,
  n: number,
  edit?: number,
  axis?: number,
  rules: Rules = DEFAULT_RULES,
): Placement {
  // Only preview lines through the selected square. The player confirms every edit.
  const { size } = rules;
  const options: Placement[] = [];
  for (const stride of axis ? [axis, -axis] : [1, -1, size, -size]) {
    const end = anchor + (n - 1) * stride;
    if (end < 0 || end >= size * size) continue;
    const cells = proposal(anchor, end, n, size);
    if (!cells.length) continue;
    const candidate = { cells, anchor, edit };
    if (!validatePlacement(ships, candidate, rules)) return candidate;
    options.push(candidate);
  }
  return options[0];
}
