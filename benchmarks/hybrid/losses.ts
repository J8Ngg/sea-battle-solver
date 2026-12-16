import { readFileSync,writeFileSync } from 'node:fs';
import { execFileSync,spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { newGame } from '../../src/engine/types';
import { derive } from '../../src/engine/gameState';
import { mean } from '../statistics';
import { feedback,populations } from '../neutral/boards';
import { stream } from '../neutral/streams';
import { play,type Row } from './game';
import { delta } from './diagnostics';
import { decisions } from './metrics';
import assert from 'node:assert/strict';
const dir='benchmarks/results/conservative-hybrid/'+(process.argv[3]||'main')+'/';
const read=(name:string)=>JSON.parse(readFileSync(dir+name+'.json','utf8'));
const slot=process.argv[4];
assert(read('completed').complete);
if(slot===undefined){
  const jobs=populations.map((_,i)=>spawn(process.execPath,['--import','tsx',fileURLToPath(import.meta.url),
    process.argv[2],process.argv[3]||'main',String(i)],{stdio:'inherit'}));
  await Promise.all(jobs.map(j=>new Promise<void>((ok,fail)=>j.on('exit',c=>c?fail(Error('failed '+c)):ok()))));
  const results=populations.map((_,i)=>read('tails'+i+'.local'));
  writeFileSync(dir+'losses.json',JSON.stringify(results)+'\n');
}else{
  type RecordCase={index:number,seed:number,severe:boolean,delta:number,guard:number,alternate:number[],
    phase:Record<string,number>,finalSingleton:number,baselineSingleton:number,checks:{reason:string,proposal:number}[]};
  const p=Number(slot),data:RecordCase[]=[],next=stream('hybrid/diagnostic-selection/'+p);
  const list=Array.from({length:4000},(_,i)=>({i,key:next()})).sort((a,b)=>a.key-b.key);
  const selected:{i:number,severe:boolean}[]=[];
  let controls=0,newGames=0,newDecisions=0;
  for(const {i} of list){
    const r:Row=read('checkpoints/'+(i*5+p)),severe=delta(r)>=15;
    if(severe||controls<30){
      selected.push({i,severe});
      if(!severe)controls++;
    }
  }
  let counted=0;
  for(const {i,severe} of selected){
    const r:Row=read('checkpoints/'+(i*5+p)),{diversity,standard}=r.games;
    const alternate=Array.from({length:5},(_,j)=>{
      const key='diversity'+(j+1);
      const g=r.games[key]||play(r.ships,'diversity',j+1);
      if(!r.games[key]){newGames++;newDecisions+=g.shots;}
      return g.shots-standard.shots;
    });
    const m=decisions(diversity,r.ships),b=decisions(standard,r.ships);
    const phase:Record<string,number>={};
    for(const k of ['early','middle','late','target','firstHit','sink3','sink7','sink9','borderHunt10'])phase[k]=m[k]-b[k];
    const checks=[];
    if(counted++<40){
      let s=newGame();
      const visited=new Set<string>();
      for(const [t,x] of diversity.steps.entries()){
        // At most the first override and first declined proposal after five sinks.
        if(x.sunk>=5&&x.nominee!==undefined&&x.gap!==undefined&&!visited.has(x.reason)){
          visited.add(x.reason);
          const {remaining,available}=derive(s);
          const input=[1,2,3,4].map(n=>remaining.filter(l=>l===n).length).join(' ')+' '+
            Array.from({length:100},(_,j)=>Number(available.includes(j))).join('')+'\n';
          const [count,...v]=execFileSync(process.argv[2],[],{input,encoding:'utf8'}).trim().split(' ').map(Number);
          assert(v.length===100&&count>0&&v[x.cell]&&v[x.nominee]&&v[x.base]);
          checks.push({t,sunk:x.sunk,reason:x.reason,count,proposal:(v[x.nominee]-v[x.base])/count,
            regret:(Math.max(...v)-v[x.cell])/count,estimate:x.gap,se:x.se});
        }
        s=feedback(s,r.ships,x.cell);
      }
    }
    data.push({index:i,seed:r.seed,severe,delta:delta(r),guard:delta(r,'guard'),alternate,phase,
      finalSingleton:m.finalSingleton,baselineSingleton:b.finalSingleton,checks});
  }
  const summary=[true,false].map(severe=>{
    const x=data.filter(r=>r.severe===severe);
    if(!x.length)return {severe,n:0};
    const a=x.flatMap(r=>r.alternate),checks=x.flatMap(r=>r.checks);
    const accept=checks.filter(c=>c.reason==='sample'),decline=checks.filter(c=>c.reason==='gap');
    return {severe,n:x.length,mean:mean(x.map(t=>t.delta)),alternate:mean(a),replicated:a.filter(t=>t>=15).length,
      none:x.filter(t=>t.alternate.every(y=>y<15)).length,all:x.filter(t=>t.alternate.every(y=>y>=15)).length,
      alsoGuard:x.filter(t=>t.guard>=15).length,finalSingleton:mean(x.map(t=>t.finalSingleton)),standardSingleton:mean(x.map(t=>t.baselineSingleton)),
      phase:Object.fromEntries(Object.keys(x[0].phase).map(k=>[k,mean(x.map(t=>t.phase[k]))])),
      exact:{accepted:accept.length,worse:accept.filter(c=>c.proposal<0).length,
        declined:decline.length,better:decline.filter(c=>c.proposal>0).length}};
  });
  writeFileSync(dir+'tails'+p+'.local.json',JSON.stringify({pop:populations[p],newGames,newDecisions,summary,data}));
}
