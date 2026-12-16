import assert from 'node:assert/strict';
import { mean,quantile,standardDeviation } from '../statistics';
import { feedback } from '../neutral/boards';
import { newGame } from '../../src/engine/types';
import type { Row,Game } from './game';
import { stats,bounds,draws,wilson } from './metrics';
export const strict=(x:number[])=>[quantile(x,.0005),quantile(x,.9995)];
export const delta=(r:Row,name='diversity')=>r.games[name].shots-r.games.standard.shots;

export function repeated(rows:Row[],arm:string){
  const panel=rows.slice(0,60);
  const matrix=panel.map(r=>Array.from({length:6},(_,i)=>delta(r,arm+(i||''))));
  const alt=matrix.map(x=>mean(x.slice(1)));
  const diff=matrix.map((x,i)=>alt[i]-x[0]);
  const [sample,paired]=draws([alt,diff],rows[0].pop+'/streams/'+arm);
  const streams=matrix[0].map((_,i)=>{
    const d=matrix.map(r=>r[i]);
    return {i,opener:panel[0].games[arm+(i||'')].steps[0].cell,...stats(d)!,severe:d.filter(x=>x>=15).length};
  });
  const ci999=strict(sample);
  return {sample,evidence:{arm,streams,withinBoardSD:stats(matrix.map(x=>standardDeviation(x))),
    allSevere:matrix.filter(x=>x.every(y=>y>=15)).length,anySevere:matrix.filter(x=>x.some(y=>y>=15)).length,
    alternate:{...stats(alt)!,...bounds(sample),ci999},alternateMinusDefault:{...stats(diff),...bounds(paired)},
    warning:mean(alt)>.5&&ci999[0]>.5}};
}
function interval(n:number,k:number,z:number){
  const p=k/n;
  return (p+z*z/(2*n)+z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n)))/(1+z*z/n);
}
// Layout occupancy is read only in the completed-game analysis.
export function subgroup(rows:Row[],arm:string,fixed:boolean){
  const c=fixed?2:rows[0].games[arm].steps[0].cell;
  const both=(r:Row)=>r.ships.flat().includes(c)&&r.ships.flat().includes(33);
  const data=[rows.filter(both),rows.filter(r=>!both(r))].map((list,j)=>{
    const d=list.map(r=>delta(r,arm)),n=d.length,k=d.filter(t=>t>=15).length;
    assert(n>0);
    const [sample]=draws([d],'edge/'+arm+'/'+fixed+'/'+j);
    return {sample,result:{...stats(d)!,...bounds(sample),risk:wilson(n,k),risk999:[-3.290526731,3.290526731].map(z=>interval(n,k,z))}};
  });
  const [a,b]=data.map(d=>d.result);
  const difference=data[0].sample.map((v,i)=>v-data[1].sample[i]);
  const harm=a.mean-b.mean,risk=a.risk.p-b.risk.p;
  const rd999=[a.risk999[0]-b.risk999[1],a.risk999[1]-b.risk999[0]],ci999=strict(difference);
  return {arm,fixed,c,group:a,rest:b,harm,...bounds(difference),ci999,risk,rd999,sufficient:Math.min(a.n,b.n)>=100,
    warning:(harm>=2&&ci999[0]>0)||(risk>=.05&&rd999[0]>0)};
}
export function common(rows:Row[],source:string){
  const points=rows.slice(0,300).flatMap(r=>r.games[source].steps.flatMap((t,i)=>{
    if(i%10)return [];
    const a=source==='standard'?t.probe!:t;
    assert(a.cell!==null);
    if(t.reason==='exact'||t.phase==='target')assert(a.cell===t.base&&a.work===0);
    return [{step:i,phase:t.phase,sunk:t.sunk,reason:a.reason,changed:a.cell!==t.base,hit:a.hit,base:t.baseHit,
      below:a.cell!==t.base&&a.cell!==a.leader}];
  }));
  function summarize(ps:typeof points){
    return {n:ps.length,changed:ps.filter(x=>x.changed).length,belowTop:ps.filter(x=>x.below).length,
      exact:ps.filter(x=>x.reason==='exact').length,gained:ps.filter(x=>x.hit&&!x.base).length,
      lost:ps.filter(x=>!x.hit&&x.base).length};
  }
  return {source,overall:summarize(points),phase:Object.fromEntries(['early','middle','late','target'].map(k=>[k,summarize(points.filter(t=>t.phase===k))])),
    byStep:Array.from({length:6},(_,i)=>summarize(points.filter(t=>t.step===10*i))),
    bySunk:Array.from({length:10},(_,i)=>summarize(points.filter(t=>t.sunk===i)))};
}
export function trace(row:Row,reason:string){
  const game=(g:Game)=>{
    let s=newGame();
    return g.steps.map(t=>{
      const next=feedback(s,row.ships,t.cell);
      const response=next.sunk.length>s.sunk.length?next.sunk.at(-1):t.hit?'hit':'miss';
      s=next;
      return [t.cell,response,t.phase,t.reason,t.base,t.leader,t.nominee,t.density,t.baseDensity,t.prob,t.baseProb,t.gap,t.se,t.ess,t.share];
    });
  };
  return {pop:row.pop,index:row.index,seed:row.seed,reason,ships:row.ships,delta:delta(row),
    standard:game(row.games.standard),guard:game(row.games.guard),diversity:game(row.games.diversity)};
}
