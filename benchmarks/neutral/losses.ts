// Exploratory only. No changes to selection, eligibility or primary estimates.
import { readFileSync,writeFileSync } from 'node:fs';
import { execFileSync,spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { newGame } from '../../src/engine/types';
import { derive } from '../../src/engine/gameState';
import { mean } from '../statistics';
import { feedback,populations } from './boards';
import { play,type Row } from './game';
const dir='benchmarks/results/neutral-sampling/'+(process.argv[3]||'main')+'/';
const read=(name:string)=>JSON.parse(readFileSync(dir+name+'.json','utf8'));
const slot=process.argv[4];
if(slot===undefined){
  const jobs=populations.map((_,i)=>spawn(process.execPath,['--import','tsx',fileURLToPath(import.meta.url),
    process.argv[2],process.argv[3]||'main',String(i)],{stdio:'inherit'}));
  await Promise.all(jobs.map(j=>new Promise<void>((ok,fail)=>j.on('exit',c=>c?fail(Error('failed '+c)):ok()))));
  const results=populations.map((_,i)=>read('tails'+i+'.local'));
  writeFileSync(dir+'losses.json',JSON.stringify(results)+'\n');
}else{
  const p=Number(slot),data=[];
  for(let i=0;i<2000;i++){
    const r:Row=read('checkpoints/'+(i*5+p));
    const {guard,standard}=r.games;
    const delta=guard.shots-standard.shots;
    if(delta<15&&i%20!==0)continue;
    const alternate=delta>=15?Array.from({length:4},(_,j)=>(r.games['guard'+(j+1)]||
      play(r.ships,'guard',j+1)).shots-standard.shots):[];
    let s=newGame();
    const checks=[];
    for(const [t,m] of guard.steps.entries()) {
      // Last part of middle hunt onwards. Conditional count independent of the sampler.
      if(m.reason==='sample'&&m.sunk>=5){
        const {remaining,available}=derive(s);
        const input=[1,2,3,4].map(n=>remaining.filter(l=>l===n).length).join(' ')+' '+
          Array.from({length:100},(_,j)=>Number(available.includes(j))).join('')+'\n';
        const [count,...v]=execFileSync(process.argv[2],[],{input,encoding:'utf8'}).trim().split(' ').map(Number);
        if(!count||v.length!==100||!v[m.cell]||!v[m.base])throw Error('bad support');
        checks.push({t,sunk:m.sunk,count,gap:(v[m.cell]-v[m.base])/count,regret:(Math.max(...v)-v[m.cell])/count,
          estimate:m.gap,se:m.se,ess:m.ess!,hit:m.hit,base:m.baseHit});
      }
      s=feedback(s,r.ships,m.cell);
    }
    data.push({index:i,seed:r.seed,delta,alternate,checks});
  }
  const severe=data.filter(r=>r.delta>=15);
  const summary=[severe,data.filter(r=>r.delta<15)].map(rows=>{
    const checks=rows.flatMap(r=>r.checks);
    return {boards:rows.length,n:checks.length,wrong:checks.filter(c=>c.gap<0).length,
      repeatedWrong:rows.filter(r=>r.checks.filter(c=>c.gap<0).length>=2).length,
      gap:mean(checks.map(c=>c.gap)),regret:mean(checks.map(c=>c.regret)),
      actual:mean(checks.map(c=>+c.hit-Number(c.base))),meanEss:mean(checks.map(c=>c.ess))};
  });
  const result={pop:populations[p],summary,replicateMean:mean(severe.map(r=>mean(r.alternate))),
    none:severe.filter(r=>r.alternate.every(x=>x<15)).length,all:severe.filter(r=>r.alternate.every(x=>x>=15)).length,data};
  writeFileSync(dir+'tails'+p+'.local.json',JSON.stringify(result));
}
