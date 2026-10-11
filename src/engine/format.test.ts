import { expect, it } from 'vitest';
import { hitChance } from './format';
it('does not display 100% for near-certain but unproven hits', () => {
  expect(hitChance(.9999)).toBe('>99%');
  expect(hitChance(1)).toBe('100%');
  expect(hitChance(.0001)).toBe('<1%');
  expect(hitChance(.425)).toBe('43%');
});
