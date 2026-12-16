import { execFileSync } from 'node:child_process';
import { readFileSync,writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { derive } from '../../src/engine/gameState';
import { solve } from '../../src/engine/solver';
import { newGame,type GameState } from '../../src/engine/types';
import { frame,sample,seedOf,top } from './sample';
import { refine } from './policy';
import { feedback } from './boards';
import { mean,quantile } from '../statistics';
import type { Row } from './game';
const dir='benchmarks/results/neutral-sampling/';
function exact(s:GameState) {
  const {remaining,available}=derive(s);
  assert(!s.hits.length);
  const input=[1,2,3,4].map(n=>remaining.filter(l=>l===n).length).join(' ')+' '+
    Array.from({length:100},(_,i)=>Number(available.includes(i))).join('')+'\n';
  const [count,...v]=execFileSync(process.argv[2],[],{input,encoding:'utf8'}).trim().split(' ').map(Number);
  assert(v.length===100&&count>0);
  const b=solve(s,{maxNodes:200000,maxMs:Infinity}),p=v.map(x=>x/count);
  if(b.probabilities){assert.equal(b.configurations,count);assert.deepEqual(p,b.probabilities);}
  return {p,count,overlap:!!b.probabilities,available};
}
const measures=[],cases=[];
for(let i=0;i<40;i++){
  const r:Row=JSON.parse(readFileSync(dir+(process.argv[3]||'pilot')+'/checkpoints/'+i+'.json','utf8'));
  let s=newGame();
  const seen=new Set();
  for(const [t,m] of r.games.standard.steps.entries()){
    const phase=s.sunk.length<=2?'early':s.sunk.length<=6?'middle':'check';
    if(!s.hits.length&&!seen.has(phase)&&(
      phase==='early'&&i<15&&t>=12||phase==='middle'&&s.sunk.length>=4||phase==='check'&&m.reason==='exact')){
      seen.add(phase);
      const {p,count,overlap,available}=exact(s);
      cases.push({i,t,phase,s,count,overlap});
      if(phase!=='check')for(const legacy of [false,true])for(const n of [256,1024,4096]){
        const f=frame(s,legacy);
        const b=solve(s,{maxMs:Infinity});
        for(let rep=0;rep<8;rep++){
          const d=sample(f,n,legacy?(seedOf(s)^Math.imul(0x9e3779b9,rep))>>>0:rep+'/a')!;
          const c=top(d.probabilities),err=available.map(j=>Math.abs(p[j]-d.probabilities[j]));
          const a=n===1024&&!legacy?refine(s,b,'guard',Infinity,rep):null;
          measures.push({phase,legacy,n,mae:mean(err),mse:mean(err.map(x=>x*x)),max:Math.max(...err),
            regret:Math.max(...p)-p[c],ess:d.ess,base:Math.max(...p)-p[m.base],
            diff:p[c]-p[m.base],chosen:c,accepted:a?.reason==='sample',gap:a&&p[a.cell!]-p[m.base]});
        }
      }
    }
    s=feedback(s,r.ships,m.cell);
  }
  console.log(i,cases.length);
}
const summary=[];
for(const phase of ['early','middle'])for(const legacy of [false,true])for(const n of [256,1024,4096]){
  const x=measures.filter(v=>v.legacy===legacy&&v.phase===phase&&v.n===n);
  summary.push({phase,legacy,n,replicates:x.length,mae:mean(x.map(v=>v.mae)),rmse:Math.sqrt(mean(x.map(v=>v.mse))),
    max:Math.max(...x.map(v=>v.max)),regret:mean(x.map(v=>v.regret)),regret95:quantile(x.map(v=>v.regret),.95),
    exactBest:x.filter(v=>v.regret===0).length,meanESS:mean(x.map(v=>v.ess)),baseRegret:mean(x.map(v=>v.base)),
    rawWorse:x.filter(v=>v.diff<0).length,overrides:x.filter(v=>v.accepted).length,
    worseOverrides:x.filter(v=>v.accepted&&v.gap!<0).length});
}
writeFileSync(dir+(process.argv[4]||'early')+'.json',JSON.stringify({cases,summary})+'\n',{flag:'wx'});
