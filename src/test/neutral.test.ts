import { expect,it } from 'vitest';
import { solve } from '../engine/solver';
import { newGame, type GameState } from '../engine/types';
import { applyAction,derive } from '../engine/gameState';
import { passes,reliable,refine } from '../../benchmarks/neutral/policy';
import { sample,frame,transforms,transform,top,seedOf } from '../../benchmarks/neutral/sample';
import cases from '../../benchmarks/neutral/fixtures.json';
import { bruteForce } from './oracle';

const base=(s:GameState)=>solve(s,{maxMs:Infinity});
const guard=(s:GameState)=>refine(s,base(s),'guard',Infinity);
it('preserves baseline status and exact singletons, never presents a sampled forced hit',()=>{
  expect(guard(cases.complete)).toMatchObject({reason:'complete',work:0,cell:null});
  const b=base(cases.after40),d=derive(cases.after40);
  expect(d.remaining).toEqual([1]);
  for(const i of d.available)expect(b.probabilities![i]).toBe(1/d.available.length);
  expect(guard(cases.after40)).toMatchObject({reason:'exact',work:0,cell:b.recommendation});
  const s=newGame(),r=base(s);
  expect(refine(s,r,'guard',Infinity)).toMatchObject({reason:'sample',work:2048});
  expect(r.forced).toEqual([]);
  expect(refine(s,{...r,status:'unresolved',recommendation:null},'guard',Infinity).reason).toBe('unresolved');
});
it('refuses malformed geometry, overlap, diagonal contact, exhausted evidence and bad inventory',()=>{
  for(const sunk of [[[0,11]],[[1,2,12]],[[0,1,2,3,4]],[[0],[11]],[[1],[1]],[[0,1,2,3],[20,21,22,23]]])
    expect(guard({...newGame(),sunk}).reason).toBe('impossible');
  const s={...newGame(),misses:Array.from({length:100},(_,i)=>i)};
  expect(guard(s).reason).toBe('impossible');
  expect(sample(frame(s),100,'x')).toBeNull();
});
it('keeps multiple unresolved ships and exact anonymous-hit evidence in the enumerator',()=>{
  const s={...newGame({size:5,noTouch:true,hitContinues:true,fleet:[3,2,1]}),hits:[0,24]};
  expect(base(s).configurations).toBe(bruteForce(s).length);
  expect(base(s).configurations).toBeGreaterThan(0);
  expect(sample(frame(s),128,'a')).toBeNull();
  expect(guard(cases.after2).reason).toBe('target');
});
it('has no posterior cache across restrictions, corrections, order changes or undo',()=>{
  const s=cases.manual, changed=applyAction(s,{type:'mark',cell:99,value:'clear'});
  expect(frame(changed).key).not.toEqual(frame(s).key);
  expect(guard({...s,misses:[...s.misses].reverse()})).toEqual(guard(s));
  expect(guard(applyAction(changed,{type:'replace',state:s}))).toEqual(guard(s));
  expect(sample(frame(s),1024,'a')!.probabilities[99]).toBe(0);
  const empty=newGame();
  expect(top(sample(frame(empty,true),1024,seedOf(empty))!.probabilities)).toBe(50);
});
it('rejects weak, invalid and numerical failure cases',()=>{
  for(const ess of [NaN,Infinity,-1,0,1e-310,12])expect(reliable({ess,maxShare:.001,accepted:1000},1024)).toBe(false);
  expect(reliable({ess:900,maxShare:1,accepted:1000},1024)).toBe(false);
  expect(reliable({ess:900,maxShare:.001,accepted:0},1024)).toBe(false);
  for(const x of [0,NaN,Infinity,1e-308])expect(passes(x,.01)).toBe(false);
  expect(guard(cases.concentrated)).toMatchObject({reason:'support',cell:base(cases.concentrated).recommendation});
  const s=newGame();
  for(const n of [0,-1,NaN,8193])expect(sample(frame(s),n,'a')).toBeNull();
  expect(sample(frame(s),1024,'a',0)).toBeNull();
  expect(refine(s,base(s),'guard',0)).toMatchObject({cell:33,reason:'time',work:0});
  expect(refine(s,base(s),'guard',Infinity,0,80000).work).toBe(0);
  expect(refine(s,solve(s,{strategy:'information'}),'guard',Infinity).work).toBe(0);
});
it('pools only equivalent maps and preserves mass on symmetric and asymmetric boards',()=>{
  const group=transforms(10);
  expect(new Set(group.map(g=>g.join())).size).toBe(8);
  for(const g of group)for(const h of group)expect(group).toContainEqual(g.map(c=>h[c]));
  for(const s of [newGame(),cases.manual,cases.after20,{...newGame(),misses:[0,99]}]) {
    const map=(t:GameState)=>sample(frame(t),256,'x')!.probabilities;
    const v=map(s);
    expect(v.reduce((a,b)=>a+b,0)).toBeCloseTo(20-s.sunk.flat().length,10);
    for(const g of group) {
      const w=map(transform(s,g));
      expect(Math.max(...v.map((x,c)=>Math.abs(x-w[g[c]])))).toBeLessThan(1e-12);
    }
  }
});
