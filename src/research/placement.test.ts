import { expect, test } from 'vitest';
import { anchored, dragLine, validatePlacement } from './placement';

test('every starting square has a straight, on-board preview along each requested axis', () => {
  for (let cell = 0; cell < 100; cell++) {
    for (const n of [1, 2, 3, 4]) {
      for (const axis of [1, 10]) {
        const result = anchored([], cell, n, undefined, axis);
        const cells = result.cells;
        expect(cells.length).toBe(n);
        expect([cells[0], cells.at(-1)]).toContain(cell);
        expect(cells.every((c, i) => c >= 0 && c < 100 && c === cells[0] + axis * i)).toBe(true);
        if (axis === 1) expect(cells.every((c) => Math.floor(c / 10) === Math.floor(cell / 10))).toBe(true);
        expect(validatePlacement([], result)).toBe('');
      }
    }
  }
});

test('a drag snaps to the chosen length without wrapping, including a short stroke at the edge', () => {
  for (let first = 0; first < 100; first++) {
    const x = first % 10,
      y = Math.floor(first / 10);
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const step = dx + 10 * dy;
      const inBounds = (i: number) => x + dx * i >= 0 && x + dx * i <= 9 && y + dy * i >= 0 && y + dy * i <= 9;
      if (!inBounds(1)) continue;
      for (const n of [2, 3, 4]) {
        const result = dragLine([], first, first + step, n);
        if (!inBounds(n - 1)) expect(result).toMatch(/entire ship/);
        else
          expect(result).toEqual({
            anchor: first,
            cells: Array.from({ length: n }, (_, i) => first + i * step).sort((a, b) => a - b),
          });
      }
    }
  }
  expect(dragLine([], 1, 77, 1)).toEqual({ cells: [77], anchor: 77 });
  expect(dragLine([], 5, 16, 4)).toMatch(/straight/);
  expect(dragLine([], 1, 24, 4)).toEqual({ anchor: 1, cells: [1, 2, 3, 4] });
});

test('moving by any segment preserves the grab point and checks both board edges', () => {
  for (const ship of [
    [40, 41, 42, 43],
    [6, 16, 26, 36],
  ]) {
    for (const grab of ship) {
      for (let target = 0; target < 100; target++) {
        const result = dragLine([ship], grab, target, 0);
        const dx = (target % 10) - (grab % 10);
        const dy = Math.floor(target / 10) - Math.floor(grab / 10);
        const coords = ship.map((c) => [(c % 10) + dx, Math.floor(c / 10) + dy]);
        if (coords.flat().some((v) => v < 0 || v > 9)) expect(result).toMatch(/entire ship/);
        else {
          const cells = coords.map(([x, y]) => y * 10 + x);
          expect(result).toEqual({ cells, edit: 0, anchor: cells[0] });
        }
      }
    }
  }
});

test('only the ship being edited is removed for validation, and a blocked first choice can pivot', () => {
  const ships = [
    [0, 1, 2, 3],
    [6, 7],
  ];
  expect(validatePlacement(ships, { cells: [1, 2, 3, 4], anchor: 1, edit: 0 })).toBe('');
  expect(validatePlacement(ships, { cells: [2, 3, 4, 5], anchor: 2, edit: 0 })).toMatch(/touches/);
  expect(validatePlacement(ships, { cells: [3, 4, 5, 6], anchor: 3, edit: 0 })).toMatch(/overlap/);
  expect(anchored([[3, 4]], 0, 3).cells).toEqual([0, 10, 20]);
  expect(ships).toEqual([
    [0, 1, 2, 3],
    [6, 7],
  ]);
});
