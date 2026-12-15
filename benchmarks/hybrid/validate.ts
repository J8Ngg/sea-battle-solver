import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { candidates } from '../../src/engine/placements';
import { newGame, type GameState } from '../../src/engine/types';
import { derive } from '../../src/engine/gameState';
import { search } from '../../src/engine/search';
import { solve } from '../../src/engine/solver';
import { corpus,sum } from '../neutral/oracle';
import { frame,sample,seedOf,top,transform,transforms } from '../neutral/sample';
import { passes,reliable,refine } from '../neutral/policy';
import { mean,quantile } from '../statistics';
import { play,type Row } from '../neutral/game';
import { feedback } from '../neutral/boards';
import opening from '../results/neutral-sampling/opening.json';

const root='benchmarks/results/conservative-hybrid/';
const pilot=process.argv[2]||'screen';
const file=process.argv[3]||'validation';
const write=(a:unknown)=>writeFileSync(root+file+'.json',JSON.stringify(a,null,2)+'\n',{flag:'wx'});
const key=(f:number[][])=>f.map(t=>t.join()).sort().join('|');
const solved=(s:GameState,limit=8000)=>solve(s,{maxMs:Infinity,maxNodes:limit});
let matched=0;
for(let i=0;i<25;i++){
  const {pop,seed,ships,games}=JSON.parse(readFileSync(process.argv[4]+'/benchmarks/results/adaptive-opponents/main/checkpoints/'+i+'.json','utf8'));
  for(const arm of ['standard','history'] as const) {
    const trace=play(ships,arm);
    assert.deepEqual(trace.steps.map(x=>x.cell),games[arm==='history'?'matched':arm].steps.map((x:{cell:number})=>x.cell),pop+seed);
    matched+=trace.shots;
  }
}
const small={states:0,target:0,forced:0,manual:0,marginals:0,leaves:0,maxError:0,exactFleets:0};
type State={s:GameState,p:number[],group:string,base:number,count:number};
const states:State[]=[];
for(const {states:cases,ref} of corpus(75)) {
  let used=0;
  for(const original of cases) {
    const s=structuredClone(original);
    if(s.misses.length&&small.states%5===1) {
      s.unavailable.push({cell:s.misses.pop()!,reason:'test'});small.manual++;
    }
    const fleets=ref.filter(s).map(({f})=>f), expected=new Set(fleets.map(key));
    const actual=new Set<string>();
    const r=search(candidates(s),{maxNodes:1e7,deadline:Infinity},ps=>actual.add(key([...s.sunk,...ps.map(p=>p.cells)])));
    const exact=solved(s,1e7);
    assert(r.exhaustive&&r.configurations===expected.size&&exact.configurations===expected.size);
    assert.deepEqual(actual,expected);
    small.exactFleets+=expected.size;
    const p=exact.probabilities!;
    for(const c of derive(s).available) {
      const v=fleets.filter(f=>f.some(t=>t.includes(c))).length/fleets.length;
      small.marginals++; small.maxError=Math.max(small.maxError,Math.abs(v-p[c]));
      assert.equal(exact.forced.includes(c),v===1);
    }
    assert.equal(p[exact.recommendation!],Math.max(...p));
    small.states++; if(exact.forced.length)small.forced++;
    if(s.hits.length){small.target++;assert.equal(sample(frame(s),64,'z'),null);continue;}
    for(const old of [true,false]){
      const f=frame(s,old);
      const allowed=new Set(ref.filter(f.state).map(({f})=>key(f)));
      sample(f,128,old?seedOf(s):'z',Infinity,undefined,(ships,w)=>{
        assert(w>0&&allowed.has(key([...f.state.sunk,...ships.map(t=>t.cells)])));small.leaves++;
      });
    }
    if(used++<12) states.push({s,p,group:'tiny',base:exact.recommendation!,count:expected.size});
  }
}
assert(small.maxError<1e-12);
console.log({matched,small});
const coverage:Record<string,number>={};
const seen=new Set<string>();
let first150={};
for(let i=0;i<240;i++) {
  if(i===150)first150={...coverage};
  const r:Row=JSON.parse(readFileSync(root+pilot+'/checkpoints/'+i+'.json','utf8'));
  let s=newGame();
  const wanted=new Set(['target','lateExact','late','middle']);
  for(const [step,m] of r.games.standard.steps.entries()) {
    if(s.sunk.length>=6||s.sunk.length===5&&step>=32) {
      const group=s.hits.length?'target':m.reason==='exact'?'lateExact':s.sunk.length>=7?'late':'middle';
      if(wanted.delete(group)&&!seen.has(frame(s).key)){
        seen.add(frame(s).key);
        const ref=solved(s,500000);
        const k=group+(ref.probabilities?'Complete':'Capped');
        coverage[k]=(coverage[k]??0)+1;
        if(ref.probabilities) {
          const b=solved(s);
          assert.equal(b.recommendation,m.base);
          if(s.hits.length||b.probabilities)assert.equal(refine(s,b,'guard',Infinity).work,0);
          if(!s.hits.length)states.push({s,p:ref.probabilities,base:m.base,count:ref.configurations!,group});
        }
      }
    }
    s=feedback(s,r.ships,m.cell);
  }
}
console.log({first150,coverage});
assert(states.filter(x=>['middle','late'].includes(x.group)).length>=100);
console.log(coverage);
const orbit=(c:number)=>Math.min(...transforms(10).map(g=>g[c]));
const truth=Array.from({length:100},(_,c)=>opening.orbits.find(o=>o.cell===orbit(c))!.exact);
assert(Math.abs(sum(truth)-20)<1e-10);
states.push({s:newGame(),p:truth,base:33,count:opening.fleets,group:'opening'});
const votes:Record<string,Record<number,number>>={};
const ranks=(v:number[])=>v.map(x=>v.reduce((a,y)=>a+(y<x-1e-12?-1:y>x+1e-12?1:0),0));
const dot=(x:number[],y:number[])=>sum(x.map((v,i)=>v*y[i]));
const rho=(x:number[],y:number[])=>dot(x,y)/Math.sqrt(dot(x,x)*dot(y,y));
const strata:Record<string,Record<string,number[]>>={};
const add=(name:string,values:Record<string,number|number[]>)=>{
  const bin=strata[name]??={};
  for(const [k,x] of Object.entries(values))if(Array.isArray(x))(bin[k]??=[]).push(...x);
    else if(Number.isFinite(x))(bin[k]??=[]).push(x);
};
let residual=0,rawResidual=0,compared=0;
for(const {s,p,base,group,count} of states){
  const {available,remaining}=derive(s);
  const ranksTrue=ranks(available.map(c=>p[c]));
  if(compared<32&&group!=='tiny'){
    for(const g of transforms(10)){
      const t=transform(s,g);
      for(const l of [false,true]){
        const a=sample(frame(s,l),1024,l?seedOf(s):'sym')!;
        const b=sample(frame(t,l),1024,l?seedOf(t):'sym')!;
        const diff=Math.max(...a.probabilities.map((x,i)=>Math.abs(x-b.probabilities[g[i]])));
        if(l)rawResidual=Math.max(rawResidual,diff);else residual=Math.max(residual,diff);
      }
    }
    compared++;
  }
  for(const legacy of [true,false])for(const n of [256,1024,4096]){
    const f=frame(s,legacy),prefix=group+'/'+(legacy?'historical':'pooled')+'/'+n;
    const bins=[prefix];
    if(n===1024&&group!=='tiny'&&group!=='opening')bins.push(prefix+'/'+(count<1000?'under1k':count<10000?'1k-10k':'10k+'));
    const choices:number[]=[],final:number[]=[];
    const reps=group==='opening'?128:4;
    for(let rep=0;rep<reps;rep++){
      const unique=new Set<string>(),paths=new Set<string>();
      const start=performance.now();
      const d=sample(f,n,legacy?(seedOf(s)^Math.imul(0x9e3779b9,rep))>>>0:rep+'/a',Infinity,undefined,
        (ships)=>{if(n===1024){
          const labels=ships.map(t=>t.cells.length*256+t.id);
          paths.add(labels.join()); unique.add(labels.sort((a,b)=>a-b).join());
        }});
      const elapsed=performance.now()-start;
      if(!d){for(const k of bins)add(k,{empty:1,fallback:1});continue;}
      const v=d.probabilities,c=top(v);
      assert(c>=0&&p[c]>0&&Math.abs(sum(v)-sum(remaining))<1e-9);
      const err=available.map(j=>Math.abs(v[j]-p[j]));
      const b=!legacy&&c!==base?sample(f,n,rep+'/b',Infinity,[c,base]):null;
      const accept=!!b&&reliable(d,n)&&reliable(b,n)&&passes(b.delta,b.se);
      const picked=accept?c:base;
      choices.push(c); final.push(picked);
      if(group==='opening') {
        const m=votes[prefix]??={};m[orbit(c)]=(m[orbit(c)]??0)+1;
      }
      const truthGap=p[c]-p[base];
      const stats={absError:err,squared:dot(err,err)/err.length,exactBest:+(p[c]===Math.max(...p)),
        regret:Math.max(...p)-p[c],gapError:v[c]-v[base]-truthGap,absGapError:Math.abs(v[c]-v[base]-truthGap),
        spearman:rho(ranksTrue,ranks(available.map(i=>v[i]))),massError:Math.abs(sum(v)-sum(remaining)),empty:0,
        ess:d.ess,share:d.maxShare,acceptance:d.accepted/n,unique:n===1024?unique.size:NaN,
        duplicatePaths:n===1024?d.accepted-paths.size:NaN,msWithObserver:elapsed,
        confirmationError:b?b.delta-truthGap:NaN,se:b?.se??NaN,
        within2se:b?+(Math.abs(b.delta-truthGap)<=2*b.se+1e-12):NaN,
        fallback:legacy?+(d.ess<40):+!accept,wrongAmongOverrides:accept?+(truthGap<0):NaN,
        override:+accept,finalRegret:legacy?NaN:Math.max(...p)-p[picked],
        baseRegret:Math.max(...p)-p[base],rawWrong:c===base?NaN:+(truthGap<0)};
      for(const k of bins)add(k,stats);
    }
    for(const k of bins)add(k,{count,distinctTop:new Set(choices).size,distinctGated:legacy?NaN:new Set(final).size});
  }
}
assert(residual<1e-12);
const metrics=Object.fromEntries(Object.entries(strata).map(([k,b])=>[k,Object.fromEntries(
  Object.entries(b).map(([m,x])=>[m,{n:x.length,mean:mean(x),p95:quantile(x,.95),max:Math.max(...x),
    rms:m==='absError'?Math.sqrt(dot(x,x)/x.length):undefined}]))]));
write({first150,matched,small,coverage,compared,residual,rawResidual,votes,metrics});
