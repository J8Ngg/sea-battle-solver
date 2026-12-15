import { expect,it } from 'vitest';
import { applyAction,derive } from '../engine/gameState';
import { solve } from '../engine/solver';
import { newGame } from '../engine/types';
import { draw,feedback } from '../../benchmarks/neutral/boards';
import { passes,reliable,refine } from '../../benchmarks/neutral/policy';
import { decide,nominate,priority,ranks } from '../../benchmarks/hybrid/policy';
import fixtures from '../../benchmarks/neutral/fixtures.json';

it('assigns equal midranks, avoids unsupported cells and rejects nonfinite inputs',()=>{
  expect(ranks([5,5,5],[0,1,2])).toEqual([.5,.5,.5]);
  expect(ranks([2,2],[1])).toEqual([0,.5]);
  expect(ranks([1,1,5],[0,1,2])).toEqual([.25,.25,1]);
  for(const arm of priority){
    for(const x of [0,NaN,Infinity,-1])expect(nominate([x,0],[1,2],0,arm)).toBeNull();
    expect(nominate([.2,0],[1,8],0,arm)?.nominee).toBe(0);
  }
  expect(reliable({accepted:0,ess:0,maxShare:0},1024)).toBe(false);
  expect(passes(Infinity,0)).toBe(false);
  expect(passes(.01,0)).toBe(false);
});
it('keeps final singleton logic on one legal action and refuses impossible histories',()=>{
  const s=structuredClone(fixtures.after40);
  const [last,...rest]=derive(s).available;s.misses.push(...rest);
  const b=solve(s);
  expect(b.forced).toEqual([last]);
  for(const arm of priority){
    expect(decide(s,b,arm,Infinity)).toEqual({reason:'exact',cell:last,work:0});
    const bad={...s,misses:[...s.misses,last]};
    expect(decide(bad,solve(bad),arm,Infinity).reason).toBe('impossible');
    expect(decide(fixtures.complete,solve(fixtures.complete),arm,Infinity).work).toBe(0);
  }
});
it('preserves prior Guard and all bypasses including custom rules, exhausted time and new game',()=>{
  const s=newGame(),b=solve(s);
  for(const t of [s,fixtures.manual,fixtures.after2,fixtures.after20,fixtures.after40,fixtures.concentrated]){
    const base=solve(t);
    for(const id of [0,3]){
      const old=refine(t,base,'guard',Infinity,id);
      expect(decide(t,base,'guard',Infinity,id)).toMatchObject({cell:old.cell,reason:old.reason,work:old.work});
    }
  }
  for(const arm of priority){
    expect(decide(s,b,arm,0).work).toBe(0);
    expect(decide(s,b,arm,Infinity,0,80000).reason).toBe('unsupported');
    expect(decide(s,solve(s,{strategy:'information'}),arm,Infinity).work).toBe(0);
    const custom=newGame({...s.rules,noTouch:false});
    expect(decide(custom,solve(custom),arm,Infinity).work).toBe(0);
    expect(decide(fixtures.after2,solve(fixtures.after2),arm,Infinity).reason).toBe('target');
    expect(decide(fixtures.concentrated,solve(fixtures.concentrated),arm,Infinity).cell)
      .toBe(solve(fixtures.concentrated).recommendation);
    expect(decide(newGame(),solve(newGame()),arm,Infinity)).toEqual(decide(s,b,arm,Infinity));
  }
});
it('two hidden layouts with identical feedback cannot influence a decision',()=>{
  const a=draw('edge',49218).ships,b=draw('interior',58317).ships;
  const misses=derive(newGame()).available.filter(c=>!a.flat().includes(c)&&!b.flat().includes(c)).slice(0,6);
  const history=(ships:number[][])=>misses.reduce((s,c)=>feedback(s,ships,c),newGame());
  const x=history(a),y=history(b);
  expect(x).toEqual(y);expect(a).not.toEqual(b);
  const changed=applyAction(x,{type:'mark',cell:misses[0],value:'clear'});
  const corrected=applyAction(changed,{type:'mark',cell:misses[0],value:'miss'});
  for(const arm of priority){
    const expected=decide(x,solve(x),arm,Infinity);
    expect(decide(y,solve(y),arm,Infinity)).toEqual(expected);
    expect(decide(corrected,solve(corrected),arm,Infinity)).toEqual(expected);
  }
});
it('uses an unchanged full guard from three sinks onward',()=>{
  const s={...newGame(),sunk:fixtures.complete.sunk.slice(0,3)},b=solve(s);
  for(const arm of priority)expect(decide(s,b,arm,Infinity)).toEqual(decide(s,b,'guard',Infinity));
});
