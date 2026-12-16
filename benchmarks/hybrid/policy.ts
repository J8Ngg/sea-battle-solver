import { DEFAULT_RULES,type GameState,type SolveResult } from '../../src/engine/types';
import { sample,frame,top } from '../neutral/sample';
import { settings,reliable,passes } from '../neutral/policy';

export const priority=['firstSink','threshold','diversity','blend','ramp'] as const;
export type Variant=typeof priority[number];
export type Arm=Variant|'standard'|'guard'|'guardD4';
export const edge=(c:number)=>c<10||c>=90||c%10===0||c%10===9;
export interface Choice {
  cell:number|null; reason:string; work:number; leader?:number; nominee?:number;
  density?:number; baseDensity?:number; prob?:number; baseProb?:number; rank?:number; sacrifice?:number;
  ess?:number; share?:number; accepted?:number; gap?:number; se?:number; confirmed?:number;
}
export function ranks(v:number[],cells:number[]){
  const sorted=[...cells].sort((a,b)=>v[a]-v[b]);
  const r=v.map(()=>0);
  for(let i=0,j;i<sorted.length;i=j){
    j=i+1;
    while(j<sorted.length&&Math.abs(v[sorted[j]]-v[sorted[i]])<=1e-12)j++;
    for(let k=i;k<j;k++)r[sorted[k]]=sorted.length===1?.5:(i+j-1)/2/(sorted.length-1);
  }
  return r;
}
export function nominate(p:number[],h:number[],sunk:number,arm:Arm) {
  const leader=top(p);
  if(leader<0||!p.every(x=>Number.isFinite(x)&&x>=0&&x<=1+1e-12))return null;
  if(sunk>=3||!['blend','ramp','diversity'].includes(arm))return {leader,nominee:leader};
  const cells=p.flatMap((x,i)=>x>0&&h[i]>0&&Number.isFinite(h[i])?[i]:[]);
  if(!cells.length)return null;
  if(arm==='diversity'){
    const bestInterior=top(p.map((x,c)=>edge(c)||!(h[c]>0)?0:x));
    const nominee=edge(leader)&&bestInterior>=0&&p[leader]-p[bestInterior]<=.06?bestInterior:leader;
    return {leader,nominee};
  }
  const a=arm==='blend'?.5:[.35,.55,.75][sunk];
  const hp=ranks(h,cells),pp=ranks(p,cells);
  const scores=p.map((_,i)=>(1-a)*hp[i]+a*pp[i]);
  const nominee=top(scores);
  return nominee<0?null:{leader,nominee,rank:scores[nominee],scores};
}
export function decide(s:GameState,b:SolveResult,arm:Arm,deadline:number,rep=0,nodes=8000):Choice {
  const cell=b.recommendation,log:Choice={cell,reason:'base',work:0};
  const keep=(reason:string)=>({...log,reason});
  if(b.status!=='ready'||cell===null||b.certification==='none')return keep(b.status);
  if(b.method==='Exact')return keep('exact');
  if(s.hits.length)return keep('target');
  if(arm==='standard')return log;
  if(nodes!==8000||b.strategyRequested!=='hit'||s.rules.size!==10||!s.rules.noTouch||
    !s.rules.hitContinues||s.rules.fleet.join()!==DEFAULT_RULES.fleet.join())return keep('unsupported');
  if((arm==='firstSink'&&!s.sunk.length)||(arm==='guardD4'&&!s.misses.length&&!s.sunk.length&&!s.unavailable.length))
    return keep('phase');
  if(performance.now()>=deadline)return keep('time');
  const f=frame(s),n=settings.trials;
  log.work=n;
  const d=sample(f,n,rep+'/a',deadline);
  if(!d)return keep(performance.now()>=deadline?'time':'empty');
  log.ess=d.ess; log.share=d.maxShare; log.accepted=d.accepted;
  if(!reliable(d,n))return keep('support');
  const p=d.probabilities,q=nominate(p,b.scores,s.sunk.length,arm);
  if(!q||!(p[q.nominee]>0))return keep('empty');
  const {nominee:c,leader}=q;
  log.leader=leader; log.nominee=c; log.rank=q.rank;
  log.density=b.scores[c];log.baseDensity=b.scores[cell];log.prob=p[c];log.baseProb=p[cell];
  log.sacrifice=p[leader]-p[c];
  if(performance.now()>=deadline)return keep('time');
  if(c===cell)return keep('same');
  log.work+=n;
  const other=sample(f,n,rep+'/b',deadline,[c,cell]);
  if(!other)return keep(performance.now()>=deadline?'time':'empty');
  log.ess=Math.min(d.ess,other.ess);log.share=Math.max(d.maxShare,other.maxShare);log.accepted+=other.accepted;
  if(!reliable(other,n))return keep('support');
  log.gap=other.delta;log.se=other.se;log.confirmed=other.probabilities[c];
  if(performance.now()>=deadline)return keep('time');
  if(!passes(other.delta,other.se))return keep('gap');
  if(arm==='threshold'&&s.sunk.length<3&&other.delta<=.09)return keep('threshold');
  return {...log,reason:'sample',cell:c};
}
