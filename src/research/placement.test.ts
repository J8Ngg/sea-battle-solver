import { expect, test } from 'vitest';
import { anchored, validatePlacement } from './placement';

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
