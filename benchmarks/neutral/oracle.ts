// Independent enumeration and actual full-fleet filtering, separate from
// production geometry, search, feedback and posterior scoring.
import { bruteForce } from '../../src/test/oracle';
import type { GameState, Rules } from '../../src/engine/types';

export type Fleet=number[][];
export function start(rules:Rules):GameState {
  return {rules,hits:[],misses:[],sunk:[],unavailable:[]};
}
export function outcome(s:GameState,f:Fleet,c:number) {
  const boat=f.find(row=>row.includes(c));
  if(!boat) return {key:'miss',next:{...s,misses:[...s.misses,c]}};
  const hits=[...s.hits,c];
  if(boat.every(x=>hits.includes(x))) return {key:'sink '+boat.join(),next:{...s,
    hits:hits.filter(x=>!boat.includes(x)),sunk:[...s.sunk,boat]}};
  return {key:'hit',next:{...s,hits}};
}
export const sum=(xs:number[])=>xs.reduce((a,b)=>a+b,0);
export function reference(r:Rules) {
  const prior=bruteForce(start(r)).map(f=>({f}));
  function filter(s:GameState) {
    const unknown=new Set(s.unavailable.map(x=>x.cell).concat(s.misses));
    return prior.filter(({f})=>s.sunk.every(b=>f.some(t=>t.join()===b.join())) &&
      s.hits.every(h=>f.some(t=>t.includes(h))) &&
      f.every(t=>!t.some(c=>unknown.has(c)) && t.some(c=>!s.hits.includes(c))));
  }
  return {prior,filter};
}
export function corpus(count:number) {
  const specs:[number,number[],boolean][]=[
    [3,[2,1],true],[3,[1,1],true],[3,[2,2],false],[4,[2,2],true],
    [4,[2,1,1],true],[4,[3,1],false],[5,[3,2],true],[5,[2,1],true],
  ];
  let seed=1204901;
  const pick=(n:number)=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)>>>6)%n;
  const used=new Set<string>();
  return specs.map(([size,fleet,noTouch])=>{
    const rules={size,fleet,noTouch,hitContinues:true};
    const ref=reference(rules);
    const states:GameState[]=[];
    for(let i=0;states.length<count && i<3000;i++) {
      const {f}=ref.prior[pick(ref.prior.length)];
      let s=start(rules);
      const left=new Set(Array.from({length:size*size},(_,j)=>j));
      for(let j=0;j<1+pick(size*size);j++) {
        if(!left.size||s.sunk.length===fleet.length) break;
        const c=[...left][pick(left.size)];
        left.delete(c);
        s=outcome(s,f,c).next;
        if(noTouch) for(const q of s.sunk.flat()) for(const d of left)
          if(Math.abs(q%size-d%size)<2&&Math.abs(Math.floor(q/size)-Math.floor(d/size))<2) left.delete(d);
      }
      if(s.sunk.length===fleet.length || !left.size) continue;
      const key=JSON.stringify([rules,s.misses.slice().sort(),s.hits.slice().sort(),s.sunk.map(x=>x.join()).sort()]);
      if(!used.has(key)) {used.add(key);states.push(s);}
    }
    if(states.length!==count) throw new Error('Corpus too small');
    return {rules,states,ref};
  });
}
