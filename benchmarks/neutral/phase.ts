import { readFileSync,writeFileSync } from 'node:fs';
import { mean } from '../statistics';
import type { Game, Row } from './game';
import { populations } from './boards';
const dir='benchmarks/results/neutral-sampling/'+(process.argv[2]||'main')+'/';
function phases(g:Game){
  const end=g.steps.filter(t=>t.sunk===9);
  return {shots:g.shots,throughSeven:g.steps.filter(t=>t.sunk<7).length,throughNine:g.shots-end.length,
    final:end.length,finalSingleton:+(end.filter(t=>t.hit).length===1),
    openingMisses:g.steps.slice(0,10).filter(t=>!t.hit).length,
    perimeterFirst10:g.steps.slice(0,10).filter(t=>t.cell<10||t.cell>=90||[0,9].includes(t.cell%10)).length};
}
function summarize(rs:Row[]) {
  const severe=rs.filter(r=>r.games.guard.shots-r.games.standard.shots>=15);
  return [rs,severe].map(list=>Object.fromEntries(['standard','guard'].map(arm=>{
    const xs=list.map(r=>phases(r.games[arm]));
    return [arm,{n:list.length,...Object.fromEntries(Object.keys(xs[0]||{}).map(k=>[k,mean(xs.map(x=>x[k as keyof typeof x]))]))}];
  })));
}
const results=populations.map((pop,p)=>{
  const rows:Row[]=Array.from({length:2000},(_,i)=>JSON.parse(readFileSync(dir+'checkpoints/'+(5*i+p)+'.json','utf8')));
  const both=rows.filter(r=>r.games.guard.steps[0].hit&&r.games.standard.steps[0].hit);
  return {pop,overallAndSevere:summarize(rows),bothHitAndSevere:summarize(both)};
});
writeFileSync(dir+'phase.json',JSON.stringify(results,null,2)+'\n');
