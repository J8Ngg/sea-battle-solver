import { expect, it } from 'vitest';
import { generateFleet, simulate, type Policy } from './simulation';
import { DEFAULT_RULES } from './types';
import { validate } from './gameState';
import { newGame } from './types';

it('reproduces whole-fleet rejection boards and validates full inventory and spacing', () => {
  for (const seed of [7,19,923]) {
    const a = generateFleet(DEFAULT_RULES,seed);
    expect(generateFleet(DEFAULT_RULES,seed)).toEqual(a);
    expect(validate({...newGame(),sunk:a.ships})).toEqual([]);
    expect(a.ships.flat()).toHaveLength(20);
  }
});
it('Scenario G: every policy finishes seeded full 10×10 games without duplicate or forbidden shots', () => {
  for (const seed of [7,19,923]) {
    const board = generateFleet(DEFAULT_RULES,seed);
    for (const policy of ['random','parity','density','fleet-hit','fleet-information'] as Policy[]) {
      const result = simulate(DEFAULT_RULES,board.ships,policy,seed);
      expect(result.shots-result.misses).toBe(20);
      expect(result.shots).toBeLessThanOrEqual(100);
      expect(result.ownTurns).toBe(result.misses+1);
      expect(result.opponentOpportunities).toBe(result.misses);
      expect(result.illegal+result.consistencyFailures).toBe(0);
    }
  }
},30_000);
it('counts final victory without inventing an extra opponent opportunity', () => {
  const rules={size:3,fleet:[1],noTouch:true,hitContinues:false};
  const result=simulate(rules,[[8]],'density',1);
  expect(result.opponentOpportunities).toBe(result.shots-1);
  expect(result.ownTurns).toBe(result.shots);
});
