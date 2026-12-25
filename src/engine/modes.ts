import type { Rules } from './types';

function define<const S extends number>(size: S, fleet: number[]) {
  Object.freeze(fleet);
  return Object.freeze({
    size,
    fleet,
    noTouch: true,
    hitContinues: true,
    id: `${size}x${size}-v1` as const,
    ships: fleet.length,
    cells: size * size,
    occupied: fleet.reduce((a, b) => a + b, 0),
    minimum: Math.min(...fleet),
    maximum: Math.max(...fleet),
  });
}
export const boards = Object.freeze({
  8: define(8, [4, 3, 3, 3, 2, 2, 2]),
  9: define(9, [4, 4, 4, 3, 3, 3, 3, 3]),
  10: define(10, [4, 3, 3, 2, 2, 2, 1, 1, 1, 1]),
});
export type Size = keyof typeof boards;
export const sizes = [8, 9, 10] as const;
export const isSize = (n: unknown): n is Size => n === 8 || n === 9 || n === 10;
export function rulesFor(size: Size): Rules {
  return { size, fleet: [...boards[size].fleet], noTouch: true, hitContinues: true };
}
export function matchesBoard(r: Rules) {
  return isSize(r.size) && r.noTouch && r.fleet.join() === boards[r.size].fleet.join();
}
