import { mean,quantile,standardDeviation as sd } from '../statistics';
import { stream } from '../neutral/streams';
import { edge } from './policy';
import type { Game,Row } from './game';

export const stats=(x:number[])=>x.length?{n:x.length,mean:mean(x),sd:sd(x),median:quantile(x,.5),
  p90:quantile(x,.9),p95:quantile(x,.95),p99:quantile(x,.99),min:Math.min(...x),max:Math.max(...x)}:null;
export function draws(values:number[][],tag:string){
  const rng=stream('hybrid/resample/'+tag),n=values[0].length;
  const out=values.map(()=>new Float64Array(10000));
  for(let b=0;b<10000;b++){
    for(let i=0;i<n;i++){
      const j=Math.floor(rng()/4294967296*n);
      for(let k=0;k<values.length;k++)out[k][b]+=values[k][j];
    }
    for(const a of out)a[b]/=n;
  }
  return out.map(x=>Array.from(x));
}
export const bounds=(x:number[])=>({ci95:[.025,.975].map(p=>quantile(x,p)),ci99:[.005,.995].map(p=>quantile(x,p))});
export function wilson(n:number,k:number){
  const p=k/n;
  const limit=(z:number)=>(p+z*z/(2*n)+z*Math.sqrt((p*(1-p)+z*z/(4*n))/n))/(1+z*z/n);
  return {n,k,p,upper95:limit(1.644853627),upper99:limit(2.326347874),ci95:[limit(-1.959963985),limit(1.959963985)]};
}
export function contrast(d:number[],sample:number[]){
  const counts=[d.filter(x=>x<0).length,d.filter(x=>x===0).length,d.filter(x=>x>0).length];
  return {...stats(d)!,...bounds(sample),counts,tails:Object.fromEntries([5,10,15,20].map(t=>[t,wilson(d.length,d.filter(x=>x>=t).length)]))};
}
export function decisions(g:Game,ships:number[][]){
  const t=g.steps;
  const early=t.filter(x=>x.phase==='early'),hunt=t.filter(x=>x.phase!=='target');
  const target=t.filter(x=>x.phase==='target');
  const out:Record<string,number>={
    shots:t.length,firstHit:t.findIndex(x=>x.hit)+1,firstSink:t.findIndex(x=>x.sunk===1),
    openingHit:+t[0].hit,early:early.length,earlyBorder:early.filter(x=>edge(x.cell)).length,
    earlyBorderMiss:early.filter(x=>edge(x.cell)&&!x.hit).length,hunt:hunt.length,target:target.length,
    huntMiss:hunt.filter(x=>!x.hit).length,targetMiss:target.filter(x=>!x.hit).length,
    middle:t.filter(x=>x.phase==='middle').length,late:t.filter(x=>x.phase==='late').length,
    gameMs:t.reduce((a,x)=>a+x.ms,0),paths:t.reduce((a,x)=>a+x.work,0),
    changed:t.filter(x=>x.cell!==x.base).length,belowTop:t.filter(x=>x.cell!==x.base&&x.leader!==x.cell).length,
    nomineesBelowTop:t.filter(x=>x.sacrifice!>1e-12).length,
    exact:t.filter(x=>x.reason==='exact').length,fullWork:t.filter(x=>x.work===2048).length
  };
  const order=new Map(t.map((x,i)=>[x.cell,i+1]));
  const fleet=ships.map(f=>({length:f.length,discovery:Math.min(...f.map(c=>order.get(c)!)),
    sink:Math.max(...f.map(c=>order.get(c)!)),cells:f})).sort((a,b)=>a.sink-b.sink);
  for(const l of [1,2,3,4]){
    const group=fleet.filter(b=>b.length===l);
    out['discoverLength'+l]=mean(group.map(b=>b.discovery));
    out['sinkLength'+l]=mean(group.map(b=>b.sink));
  }
  for(const [i,b] of fleet.entries())out['sink'+(i+1)]=b.sink;
  out.finalSingleton=+(fleet[9].length===1);
  if(out.finalSingleton){
    const blocked=new Set(t.slice(0,fleet[8].sink).map(x=>x.cell));
    for(const boat of fleet.slice(0,9))for(const c of boat.cells)for(let j=0;j<100;j++)
      if(Math.abs(j%10-c%10)<2&&Math.abs(Math.floor(j/10)-Math.floor(c/10))<2)blocked.add(j);
    out.finalN=100-blocked.size;out.finalShots=t.length-fleet[8].sink;
  }
  for(const k of [10,20,30]){
    out['atRisk'+k]=+(t.length>=k);
    if(t.length<k)continue;
    const subset=t.slice(0,k),h=subset.filter(x=>x.phase!=='target');
    out['borderHunt'+k]=h.filter(x=>edge(x.cell)).length;
    out['borderAll'+k]=subset.filter(x=>edge(x.cell)).length;
    out['hunt'+k]=h.length;out['hit'+k]=subset.filter(x=>x.hit).length;
    out['sinks'+k]=fleet.filter(x=>x.sink<=k).length;
  }
  return out;
}
export function describe(rows:Row[],arm:string){
  const data:Record<string,number[]>={},reasons:Record<string,number>={};
  const shares=[],ess=[],regret=[],latency=[],extra=[];
  for(const r of rows){
    const g=r.games[arm];
    for(const [k,v] of Object.entries(decisions(g,r.ships)))(data[k]??=[]).push(v);
    for(const t of g.steps){
      reasons[t.reason]=(reasons[t.reason]||0)+1;
      if(t.share!==undefined)shares.push(t.share);
      if(t.ess!==undefined)ess.push(t.ess);
      if(t.reason==='sample')regret.push(t.sacrifice!);
      latency.push(t.ms);extra.push(t.extra);
    }
  }
  const fields=Object.fromEntries(Object.entries(data).map(([k,x])=>[k,{n:x.length,mean:mean(x),sd:sd(x)}]));
  const times=(v:number[])=>{
    v.sort((a,b)=>a-b);
    const q=(p:number)=>{const i=p*(v.length-1);return v[Math.floor(i)]*(1-i%1)+v[Math.ceil(i)]*(i%1);};
    return {n:v.length,mean:mean(v),p50:q(.5),p95:q(.95),p99:q(.99),max:v.at(-1)};
  };
  return {arm,fields,reasons,shots:stats(data.shots),gameTime:stats(data.gameMs),latency:times(latency),
    extra:times(extra),weights:shares.length?times(shares):null,ess:ess.length?times(ess):null,
    foregone:regret.length?times(regret):null,opening:rows[0].games[arm].steps[0].cell};
}
