export function coordinate(cell: number, size = 10): string {
  if (!Number.isInteger(cell) || cell < 0 || cell >= size * size) throw new Error('Cell is outside the board.');
  return `${String.fromCharCode(65 + Math.floor(cell / size))}${cell % size + 1}`;
}

export function parseCoordinate(value: string, size = 10): number {
  const match = /^([A-Z])(\d{1,2})$/.exec(value.trim().toUpperCase());
  if (!match) throw new Error(`Invalid coordinate: ${value}`);
  const row = match[1].charCodeAt(0) - 65;
  const col = Number(match[2]) - 1;
  if (row >= size || col < 0 || col >= size) throw new Error(`Coordinate outside board: ${value}`);
  return row * size + col;
}

export const bit = (cell: number): bigint => 1n << BigInt(cell);
export const mask = (cells: readonly number[]): bigint => cells.reduce((m, c) => m | bit(c), 0n);

export function neighbors(cell: number, size: number, diagonal = true): number[] {
  const result: number[] = [];
  const r = Math.floor(cell / size), c = cell % size;
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
    if ((!dr && !dc) || (!diagonal && Math.abs(dr) + Math.abs(dc) !== 1)) continue;
    if (r + dr >= 0 && r + dr < size && c + dc >= 0 && c + dc < size) result.push((r + dr) * size + c + dc);
  }
  return result;
}
