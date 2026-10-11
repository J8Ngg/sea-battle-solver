import { expect,it } from 'vitest';
import { solve } from './solver';
import { newGame } from './types';

it('exposes a certified heuristic fallback without probabilities or blanket cell certification',()=>{
  const r=solve(newGame(),{strategy:'information',maxMs:Infinity});
  expect(r.status).toBe('ready');expect(r.strategyRequested).toBe('information');
  expect(r.strategyUsed).toBe('hit');expect(r.fallbackReason).toBe('search-budget');
  expect(r.certification).toBe('recommendation-only');expect(r.probabilities).toBeUndefined();
});
it('exposes exact information gain with no fallback',()=>{
  const r=solve(newGame({size:3,fleet:[1],noTouch:true,hitContinues:true}),{strategy:'information'});
  expect(r.method).toBe('Exact');expect(r.strategyUsed).toBe('information');
  expect(r.certification).toBe('all-scored-cells');expect(r.fallbackReason).toBeNull();
});
it('does not certify any shot when computation is unresolved or evidence is impossible',()=>{
  expect(solve(newGame(),{maxNodes:0,maxMs:0}).certification).toBe('none');
  expect(solve({...newGame(),hits:[0,11]}).certification).toBe('none');
});
