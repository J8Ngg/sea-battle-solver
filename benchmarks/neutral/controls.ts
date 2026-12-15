import { readFileSync,writeFileSync } from 'node:fs';
import { mean,quantile } from '../statistics';
import { stream } from './streams';
import type { Row } from './game';
import { frame,sample,seedOf,top } from './sample';
import { newGame } from '../../src/engine/types';
const dir='benchmarks/results/neutral-sampling/'+(process.argv[2]||'pilot')+'/';
const rows:Row[]=Array.from({length:375},(_,i)=>JSON.parse(readFileSync(dir+'checkpoints/'+i+'.json','utf8')));
const s=newGame();
const opening=[true,false].map(legacy=>{
  const f=frame(s,legacy);
  const first=sample(f,1024,legacy?seedOf(s):'0/a')!;
  const second=sample(f,1024,'0/b',Infinity,[top(first.probabilities),33])!;
  return {legacy,first,choice:top(first.probabilities),confirmation:legacy?undefined:second};
});
const comparisons=[['firstF1','standard'],['firstA3','standard'],['deeper','standard'],['history','standard'],
  ['historyD4','standard'],['history','historyD4'],['history','firstF1'],['guard','open'],['guard','standard'],['mid','standard']];
const effects=comparisons.map(([a,b])=>{
  const x=rows.map(r=>r.games[a].shots-r.games[b].shots);
  const rng=stream('development/'+a+'/'+b);
  const averages=Array.from({length:10000},()=>{
    let total=0;
    for(let p=0;p<5;p++)for(let j=0;j<75;j++)total+=x[5*Math.floor(75*rng()/4294967296)+p];
    return total/x.length;
  });
  return {a,b,mean:mean(x),ci95:[.025,.975].map(p=>quantile(averages,p))};
});
writeFileSync(dir+'controls.json',JSON.stringify({effects,opening},null,2)+'\n');
