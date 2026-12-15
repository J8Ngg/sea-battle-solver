import { performance } from 'node:perf_hooks';
import { writeFileSync } from 'node:fs';
import { newGame } from '../../src/engine/types';
import { solve } from '../../src/engine/solver';
import { decide,type Arm } from './policy';
import { quantile } from '../statistics';
import { sample,frame } from '../neutral/sample';
import fixtures from './fixtures.json';
const stats=(xs:number[])=>[.5,.95,.99,1].map(p=>quantile(xs,p));
const results=[],budgets=[];
for(const [name,s] of Object.entries({opening:newGame(),...fixtures})){
  const rows=[];
  for(let i=0;i<110;i++)for(let j=0;j<3;j++) {
    const arm=(['standard','guard','diversity'] as Arm[])[(i+j)%3];
    const start=performance.now();
    const b=solve(s);
    const extra=performance.now();
    const a=decide(s,b,arm,Math.min(start+700,extra+48));
    const end=performance.now();
    if(i>=10)rows.push({arm,ms:end-start,extra:end-extra,reason:a.reason});
  }
  for(const arm of ['standard','guard','diversity']){
    const x=rows.filter(r=>r.arm===arm);
    results.push({name,arm,n:x.length,ms:stats(x.map(t=>t.ms)),extra:stats(x.map(t=>t.extra)),
      reasons:[...new Set(x.map(t=>t.reason))]});
  }
  if(!s.hits.length&&solve(s).method==='Heuristic'){
    const f=frame(s);
    for(const n of [256,1024,4096]){
      const ms=[];
      for(let i=0;i<105;i++){
        const start=performance.now();
        sample(f,n,'timing/'+i);
        if(i>=5)ms.push(performance.now()-start);
      }
      budgets.push({name,n,ms:stats(ms)});
    }
  }
}
writeFileSync('benchmarks/results/conservative-hybrid/'+(process.argv[2]||'node')+'.json',JSON.stringify({
  percentiles:[.5,.95,.99,1],results,budgets,processMaxRSSKiB:process.resourceUsage().maxRSS,
  finalProcessMemoryBytes:process.memoryUsage()},null,2)+'\n',{flag:'wx'});
