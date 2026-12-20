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
export function dragLine(ships: number[][], first: number, last: number, n: number): Placement | string {
  const edit = ships.findIndex((g) => g.includes(first));
  const dx = (last % 10) - (first % 10),
    dy = Math.floor(last / 10) - Math.floor(first / 10);
  if (edit >= 0) {
    // Preserve the grabbed segment, including when dragging a ship by the middle.
    const old = ships[edit];
    const cells = old.map((c) => c + last - first);
    if (old.some((c) => (c % 10) + dx < 0 || (c % 10) + dx > 9) || cells.some((c) => c < 0 || c >= 100))
      return 'Keep the entire ship on the board.';
    return { cells, edit, anchor: cells[0] };
  }
  if (!n) return 'Drag a placed ship to move it.';
  if (n === 1) return { cells: [last], anchor: last };
  if (Math.abs(dx) === Math.abs(dy)) return 'Drag straight across or down.';
  const step = Math.abs(dx) > Math.abs(dy) ? Math.sign(dx) : 10 * Math.sign(dy);
  const cells = proposal(first, first + step * (n - 1), n);
  if (!cells.length || cells[0] < 0 || cells.at(-1)! > 99) return 'Keep the entire ship on the board.';
  return { cells, anchor: first };
}
