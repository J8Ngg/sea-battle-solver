import { corpus,outcome } from './oracle';
import { derive } from '../../src/engine/gameState';
import { candidates } from '../../src/engine/placements';
import { search } from '../../src/engine/search';
import { solve } from '../../src/engine/solver';
import { writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const key=(ships:number[][])=>ships.map(t=>t.join()).sort().join('|');
const record={states:0,hunts:0,actions:0,outcomes:0,paths:0,maxWeightError:0,maxEntropyError:0};
for(const group of corpus(75))for(const original of group.states){
  const s=structuredClone(original);
  if(s.misses.length&&record.states%5===1)s.unavailable.push({cell:s.misses.pop()!,reason:'test'});
  record.states++;
  const originalFleets=group.ref.filter(s),prep=candidates(s),d=derive(s);
  const expected=new Map<string,number>();
  const observed=new Map<string,number>();
  const add=(m:Map<string,number>,x:string)=>m.set(x,(m.get(x)||0)+1);
  for(const {f} of originalFleets)for(const c of d.available)add(expected,c+'/'+outcome(s,f,c).key);
  const r=search(prep,{maxNodes:1e7,deadline:Infinity},ps=>{
    for(const c of d.available){
      const ship=ps.find(t=>t.cells.includes(c));
      const feedback=!ship?'miss':ship.cells.filter(k=>!s.hits.includes(k)).length===1?'sink '+ship.cells.join():'hit';
      add(observed,c+'/'+feedback);
    }
  });
  assert(r.exhaustive); assert.deepEqual(observed,expected);
  record.outcomes+=observed.size;
  const info=solve(s,{strategy:'information',maxNodes:1e7,maxMs:Infinity});
  for(const c of d.available){
    let h=0;
    for(const [k,n] of expected)if(k.startsWith(c+'/')){
      const p=n/originalFleets.length; h-=p*Math.log2(p);
    }
    record.maxEntropyError=Math.max(record.maxEntropyError,Math.abs(h-info.scores[c]));record.actions++;
  }
  if(s.hits.length)continue;
  record.hunts++;
  const masses=new Map<string,number>();
  function enumerate(path:number[][],blocked:bigint,q:number,w:number){
    if(path.length===d.remaining.length){
      const k=key([...s.sunk,...path]);record.paths++;
      masses.set(k,(masses.get(k)||0)+q*w);return;
    }
    const list=prep.byLength.get(d.remaining[path.length])!.filter(t=>!(t.mask&blocked));
    for(const t of list)enumerate([...path,t.cells],blocked|t.halo,q/list.length,w*list.length);
  }
  enumerate([],0n,1,1);
  assert.equal(masses.size,originalFleets.length);
  const multiplicity=d.remaining.reduce((m,l,j)=>m*d.remaining.slice(0,j+1).filter(x=>x===l).length,1);
  for(const {f} of originalFleets){
    const v=masses.get(key(f));assert(v);
    record.maxWeightError=Math.max(record.maxWeightError,Math.abs(v-multiplicity));
  }
}
assert(record.maxEntropyError<1e-12&&record.maxWeightError<1e-12);
console.log(record);
writeFileSync('benchmarks/results/neutral-sampling/'+(process.argv[2]||'paths')+'.json',JSON.stringify(record,null,2)+'\n',{flag:'wx'});
