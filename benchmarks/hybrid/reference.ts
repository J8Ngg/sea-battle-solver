import { execFileSync } from 'node:child_process';
import { readFileSync,writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { derive } from '../../src/engine/gameState';
import { solve } from '../../src/engine/solver';
import { newGame,type GameState } from '../../src/engine/types';
import { feedback } from '../neutral/boards';
import { refine } from '../neutral/policy';
import { frame,sample,transforms,transform } from '../neutral/sample';
import { mean,quantile } from '../statistics';
import { decide,nominate,type Arm } from './policy';
import type { Row } from './game';

const dir='benchmarks/results/conservative-hybrid/';
const inputs:{s:GameState,group:string,id:number}[]=[];
for(let i=0;i<40;i++){
  const r:Row=JSON.parse(readFileSync(dir+(process.argv[3]||'screen')+'/checkpoints/'+i+'.json','utf8'));
  let s=newGame();
  const seen=new Set<string>();
  for(const [step,t] of r.games.standard.steps.entries()){
    const group=s.sunk.length<3?'early':s.sunk.length<7?'middle':t.reason==='exact'?'exact':'late';
    if(!s.hits.length&&!seen.has(group)&&(group==='early'?i<20&&step>=12:group!=='middle'||s.sunk.length>=4)){
      inputs.push({s,group,id:i});seen.add(group);
    }
    s=feedback(s,r.ships,t.cell);
  }
}
const request=inputs.map(({s})=>{
  const d=derive(s);
  return [1,2,3,4].map(n=>d.remaining.filter(l=>l===n).length).join(' ')+' '+
    Array.from({length:100},(_,i)=>+d.available.includes(i)).join('');
}).join('\n')+'\n';
const data=execFileSync(process.argv[2],[],{input:request,encoding:'utf8'}).trim().split('\n');
const rows=[],states=[];
let overlap=0,equivariance=0,guardParity=0;
for(const [index,{s,group,id}] of inputs.entries()){
  const [count,...v]=data[index].trim().split(' ').map(Number);
  assert(count>0&&v.length===100);
  const p=v.map(x=>x/count);
  const b=solve(s,{maxMs:Infinity}),ref=solve(s,{maxMs:Infinity,maxNodes:500000});
  if(ref.probabilities){assert.equal(count,ref.configurations);assert.deepEqual(p,ref.probabilities);overlap++;}
  states.push({s,group,id,count,dfsComplete:!!ref.probabilities});
  const {available,remaining}=derive(s);
  for(let rep=0;rep<4;rep++){
    const d=sample(frame(s),1024,rep+'/a')!;
    assert(d&&Math.abs(d.probabilities.reduce((a,b)=>a+b,0)-remaining.reduce((a,b)=>a+b,0))<1e-10);
    d.probabilities.forEach((x,i)=>{if(!available.includes(i)||!p[i])assert.equal(x,0);});
    for(const arm of ['guard','ramp','diversity'] as Arm[]){
      const a=decide(s,b,arm,Infinity,rep);
      if(arm==='guard'){
        const prev=refine(s,b,'guard',Infinity,rep);
        assert.equal(prev.reason,a.reason);assert.equal(prev.cell,a.cell);guardParity++;
      }
      assert(a.cell!==null&&p[a.cell]>0);
      if(rep===0&&group==='early'){
        const q=nominate(d.probabilities,b.scores,s.sunk.length,arm)!;
        for(const g of transforms(10)){
          const t=transform(s,g),w=sample(frame(t),1024,'0/a')!.probabilities;
          const z=nominate(w,solve(t,{maxMs:Infinity}).scores,s.sunk.length,arm)!;
          const left=q.scores??d.probabilities,right=z.scores??w;
          equivariance=Math.max(equivariance,...left.map((x,i)=>Math.abs(x-right[g[i]])));
          assert(Math.abs(left[q.nominee]-right[z.nominee])<1e-12);
        }
      }
      const base=b.recommendation!,actual=p[a.cell]-p[base],best=Math.max(...p);
      if(b.probabilities)assert(a.work===0&&a.cell===base);
      rows.push({arm,group,regret:best-p[a.cell],baseRegret:best-p[base],exactBest:+(p[a.cell]===best),
        override:+(a.cell!==base),wrong:+(actual<0),lowerRank:+(a.reason==='sample'&&a.sacrifice!>1e-12),
        gain:actual,error:a.gap===undefined?undefined:a.gap-(p[a.nominee!]-p[base])});
    }
  }
}
assert(equivariance<1e-12);
const summary=[];
for(const arm of ['guard','ramp','diversity'])for(const group of ['early','middle','late','exact']){
  const x=rows.filter(r=>r.arm===arm&&r.group===group);
  if(!x.length)continue;
  const errors=x.flatMap(t=>t.error===undefined?[]:[t.error]);
  summary.push({arm,group,n:x.length,regret:mean(x.map(t=>t.regret)),p95:quantile(x.map(t=>t.regret),.95),
    baselineRegret:mean(x.map(t=>t.baseRegret)),exactBest:mean(x.map(t=>t.exactBest)),
    override:x.filter(t=>t.override).length,wrong:x.filter(t=>t.wrong).length,lowerRank:x.filter(t=>t.lowerRank).length,
    gain:mean(x.map(t=>t.gain)),confirmations:errors.length,confirmationError:mean(errors),absolute:mean(errors.map(Math.abs))});
}
console.log({overlap,equivariance,guardParity,n:states.length});
writeFileSync(dir+(process.argv[4]||'reference')+'.json',JSON.stringify({states,overlap,equivariance,guardParity,summary})+'\n',{flag:'wx'});
