import { random } from '../src/engine/random';

export const mean=(xs:readonly number[])=>xs.reduce((a,b)=>a+b,0)/xs.length;
export function standardDeviation(xs:readonly number[]):number {
  if(xs.length<2) return 0;
  const average=mean(xs);
  return Math.sqrt(xs.reduce((sum,x)=>sum+(x-average)**2,0)/(xs.length-1));
}
export function quantile(xs:readonly number[],p:number):number {
  const sorted=[...xs].sort((a,b)=>a-b),index=(sorted.length-1)*p;
  return sorted[Math.floor(index)]+(sorted[Math.ceil(index)]-sorted[Math.floor(index)])*(index%1);
}
/** Resample entire boards (or within-board differences), never individual shots. */
export function interval(xs:readonly number[],seed:number,resamples=5000):[number,number] {
  const rng=random(seed),averages:number[]=[];
  for(let sample=0;sample<resamples;sample++) {
    let total=0;
    for(let i=0;i<xs.length;i++) total+=xs[Math.floor(rng()*xs.length)];
    averages.push(total/xs.length);
  }
  return [quantile(averages,.025),quantile(averages,.975)];
}
export function pairedDifferences(a:readonly {seed:number;shots:number}[],b:readonly {seed:number;shots:number}[]):number[] {
  const reference=new Map(b.map(r=>[r.seed,r.shots]));
  if(a.length!==b.length || reference.size!==b.length || new Set(a.map(r=>r.seed)).size!==a.length) throw new Error('Paired comparison requires unique matching boards.');
  return a.map(r=>{
    const baseline=reference.get(r.seed);
    if(baseline===undefined) throw new Error(`Missing paired board ${r.seed}`);
    return r.shots-baseline;
  });
}
