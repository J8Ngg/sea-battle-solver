import { expect,it } from 'vitest';
import { derive,initialHistory } from '../engine/gameState';
import { gameSession,startSession } from './gameSession';

it('quick-entry guards use the latest state, including previously queued actions',()=>{
  let s=startSession(initialHistory());
  s=gameSession(s,{type:'mode',value:'miss'});
  s=gameSession(s,{type:'select',cell:0});
  s=gameSession(s,{type:'mode',value:'hit'});
  s=gameSession(s,{type:'select',cell:0});
  expect(s.history.present.misses).toEqual([0]);
  expect(s.history.present.hits).toEqual([]);
  expect(s.history.past).toHaveLength(1);
  expect(s.error).toMatch(/Quick entry/);
  expect(s.selected).toBeNull();
  expect(gameSession(s,{type:'mark',value:'hit'})).toBe(s);
});
it('sink edits and failed validation preserve the draft, inventory, and unrelated observations',()=>{
  let s=startSession(initialHistory());
  s=gameSession(s,{type:'select',cell:14});
  s=gameSession(s,{type:'start-sink'});
  s=gameSession(s,{type:'select',cell:25});
  expect(gameSession(s,{type:'mark',value:'unavailable'})).toBe(s);
  expect(gameSession(s,{type:'reopen'})).toBe(s);
  s=gameSession(s,{type:'confirm-sink'});
  expect(s.error).toMatch(/straight/);expect(s.draft).toEqual([14,25]);
  expect(s.history.present.sunk).toEqual([]);
  s=gameSession(s,{type:'toggle-segment'});
  s=gameSession(s,{type:'confirm-sink'});
  expect(s.history.present.sunk).toEqual([[14]]);
  expect(derive(s.history.present).blocked.has(25)).toBe(true);
  s=gameSession(s,{type:'select',cell:14});s=gameSession(s,{type:'reopen'});
  expect(derive(s.history.present).blocked.size).toBe(0);
  s=gameSession(s,{type:'mark',value:'clear'});
  expect(s.history.present.hits).toEqual([]);
  s=gameSession(s,{type:'undo'});s=gameSession(s,{type:'undo'});
  expect(s.history.present.sunk).toEqual([[14]]);
});
it('large controls select without firing and can correct either coordinate axis',()=>{
  let s=startSession(initialHistory());
  s=gameSession(s,{type:'mode',value:'miss'});
  s=gameSession(s,{type:'aim',axis:'row',value:7});
  expect(s.selected).toBeNull();
  s=gameSession(s,{type:'aim',axis:'column',value:3});expect(s.selected).toBe(73);
  s=gameSession(s,{type:'aim',axis:'column',value:4});expect(s.selected).toBe(74);
  expect(s.history.present.misses).toEqual([]);
  s=gameSession(s,{type:'mark',value:'miss'});expect(s.history.present.misses).toEqual([74]);
  expect(s.selected).toBeNull();expect(s.row).toBeNull();expect(s.column).toBeNull();
});
