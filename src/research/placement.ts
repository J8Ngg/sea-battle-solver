import { fleetError, sorted } from './model';

export type Placement = { cells: number[]; anchor: number; edit?: number };
export function proposal(first: number, last: number, length: number) {
  const stride = Math.floor(first / 10) === Math.floor(last / 10) ? 1 : 10;
  if ((stride === 10 && first % 10 !== last % 10) || Math.abs(first - last) !== (length - 1) * stride)
    return [];
  return sorted(Array.from({ length }, (_, i) => Math.min(first, last) + stride * i));
}

export function direction(g: number[]) {
  return g[1] - g[0] === 10 ? 10 : 1;
}
export function validatePlacement(ships: number[][], preview: Placement) {
  const error = fleetError([...ships.filter((_, i) => i !== preview.edit), preview.cells]);
  if (error.includes('overlapping')) return 'Ships overlap. Pick an open square.';
  return error.replace(' the ship at ', ' ').replace(' Move one ship first.', ' Leave a gap.');
}
export function anchored(
  ships: number[][],
  anchor: number,
  n: number,
  edit?: number,
  axis?: number,
): Placement {
  // Only preview lines through the selected square. The player confirms every edit.
  const options: Placement[] = [];
  for (const stride of axis ? [axis, -axis] : [1, -1, 10, -10]) {
    const end = anchor + (n - 1) * stride;
    if (end < 0 || end > 99) continue;
    const cells = proposal(anchor, end, n);
    if (!cells.length) continue;
    const candidate = { cells, anchor, edit };
    if (!validatePlacement(ships, candidate)) return candidate;
    options.push(candidate);
  }
  return options[0];
}
