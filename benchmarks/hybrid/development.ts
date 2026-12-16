import { readFileSync,writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mean } from '../statistics';
import { populations } from '../neutral/boards';
import { priority,type Variant } from './policy';
import type { Row } from './game';
import { contrast,describe,draws } from './metrics';

const root='benchmarks/results/conservative-hybrid/';
const stage=process.argv[2]||'screen',dir=root+stage+'/';
const load=(file:string)=>JSON.parse(readFileSync(root+file+'.json','utf8'));
const save=(file:string,x:unknown)=>writeFileSync(dir+file+'.json',JSON.stringify(x,(_,v)=>typeof v==='number'?+v.toFixed(8):v,2)+'\n');
const {cfg,signature}=load(stage+'/manifest'),done=load(stage+'/completed');
const first=cfg.stage==='screen';
assert(done.complete&&done.signature===signature&&['screen','finalists'].includes(cfg.stage));
const hash=(x:unknown)=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const rows:Row[]=Array.from({length:done.boards},(_,i)=>load(stage+'/checkpoints/'+i));
assert.equal(hash(rows.map(r=>[r.seed,r.pop,r.ships])),done.boardHash);
const names:string[]=first?[...cfg.arms,'guardD4']:cfg.arms;
const csv=[['pop','index','seed','layoutSHA256',...names].join()];
for(const r of rows)csv.push([r.pop,r.index,r.seed,hash(r.ships.map(t=>t.join()).sort().join('|')),...names.map(k=>r.games[k]?.shots??'')].join());
writeFileSync(dir+'pairs.csv',csv.join('\n')+'\n');
type D={pop:string,arm:string,delta:number,severe:number,border:number,early:number};
const details=[],measures:D[]=[];
for(const pop of populations)for(const arm of names){
  const group=rows.filter(r=>r.pop===pop&&r.games[arm]);
  const data=describe(group,arm);
  const d=group.map(r=>r.games[arm].shots-r.games.standard.shots);
  const h=group.map(r=>r.games[arm].shots-r.games.guard.shots);
  const [ds,hs]=draws([d,h],cfg.stage+pop+arm);
  details.push({pop,...data,vsStandard:contrast(d,ds),vsGuard:contrast(h,hs)});
  measures.push({pop,arm,delta:mean(d),severe:mean(d.map(x=>+(x>=15))),border:data.fields.borderHunt10.mean,early:data.fields.early.mean});
}
const prior=first?null:load((process.argv[3]||'screen')+'/summary');
const pooled=measures.map(x=>{
  if(!prior)return x;
  const old=prior.measures.find((m:D)=>m.pop===x.pop&&m.arm===x.arm);
  const mix=(k:keyof Pick<D,'delta'|'severe'|'border'|'early'>)=>(old[k]*160+x[k]*400)/560;
  return {...x,delta:mix('delta'),severe:mix('severe'),border:mix('border'),early:mix('early')};
});
function scores(data:D[],arm:string){
  const v=data.filter(x=>x.arm===arm),d=v.map(x=>x.delta);
  const S=-mean(d),U=-d[0],P=-[d[1],d[2],d[4]].sort((a,b)=>a-b)[1],W=Math.max(...d);
  const T=Math.max(...v.map(x=>x.severe)),guard=data.find(x=>x.pop==='interior'&&x.arm==='guard')!;
  const R=guard.border-v[3].border,E=guard.early-v[3].early;
  return {arm,d,S,U,P,W,T,R,E,score:S-.7*Math.max(0,W)-.4*Math.max(0,.5-U)-.4*Math.max(0,1-P)-10*Math.max(0,T-.04)};
}
const variants=priority.filter(a=>names.includes(a));
const ranked=variants.map((arm:Variant)=>{
  const g=scores(pooled,arm),{S,U,P,W,T,R,E}=g;
  const current=scores(measures,arm);
  const stable=[current,prior&&scores(prior.measures,arm)].every(x=>!x||x.S>0&&x.P>0&&x.R>0);
  const eligible=first?S>=.25&&U>=-.6&&P>=.45&&W<=1.25&&T<=.08&&R>=.45:
    S>=.5&&U>=.15&&P>=.70&&W<=.55&&T<=.06&&R>=.60&&stable&&current.d[3]<=.75&&E>=.1;
  return {...g,eligible,current};
});
const remaining=ranked.filter(x=>x.eligible),picks=[];
while(remaining.length&&picks.length<(first?2:1)){
  const best=Math.max(...remaining.map(x=>x.score));
  picks.push(remaining.splice(remaining.findIndex(x=>x.score>=best-.12),1)[0].arm);
}
save('summary',{done,measures,details,ranked,picks});
console.log({picks});
for(const r of ranked)console.log(r.arm,r.eligible,[...r.d,r.S,r.W,r.T,r.R,r.E,r.score].map(x=>x.toFixed(3)).join(' '));
