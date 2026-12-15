import { readFileSync,writeFileSync } from 'node:fs';
import { mean,quantile } from '../statistics';
const dir=process.argv[2]+'/benchmarks/results/adaptive-opponents/main/';
const reasons:Record<string,number>={},kinds:Record<string,number>={};
const ess=[],acceptance=[],extra=[],ms=[],game=[];
let changes=0,targets=0,changedTargets=0,otherOpener=0;
for(let i=0;i<5000;i++){
  const {games}=JSON.parse(readFileSync(dir+'checkpoints/'+i+'.json','utf8'));
  const g=games.matched;
  otherOpener+=Number(g.steps[0].cell!==50);
  let total=0;
  for(const t of g.steps){
    reasons[t.reason]=(reasons[t.reason]||0)+1;kinds[t.kind]=(kinds[t.kind]||0)+1;
    ms.push(t.ms);extra.push(t.extraMs);total+=t.ms;
    if(t.changed)changes++;
    if(t.phase==='target'){targets++;if(t.changed)changedTargets++;}
    if(t.ess!==undefined){ess.push(t.ess);acceptance.push(t.accepted/1024);}
  }
  game.push(total);
}
const stats=(v:number[])=>({n:v.length,mean:mean(v),quantiles:[0,.5,.95,.99,1].map(p=>quantile(v,p))});
const report={reasons,kinds,changes,targets,changedTargets,otherOpener,ess:stats(ess),
  acceptance:stats(acceptance),extraMs:stats(extra),ms:stats(ms),gameMs:stats(game)};
writeFileSync('benchmarks/results/neutral-sampling/'+(process.argv[3]||'historical')+'.json',JSON.stringify(report,null,2)+'\n');
