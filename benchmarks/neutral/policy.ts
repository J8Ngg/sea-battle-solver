import { DEFAULT_RULES, type GameState, type SolveResult } from '../../src/engine/types';
import { frame,sample,seedOf,top } from './sample';

export const settings={trials:1024,extraMs:48,standardMs:700,nodes:8000,minFraction:.2,maxShare:.025,floor:.01,z:1.5};
export type Arm='standard'|'deeper'|'history'|'historyD4'|'firstF1'|'firstA3'|'open'|'guard'|'mid';
export type Choice={cell:number|null,reason:string,work:number,ess?:number,share?:number,accepted?:number,
  gap?:number,se?:number,estimate?:number,challenger?:number};
type Estimate=NonNullable<ReturnType<typeof sample>>;
export function reliable(e:Pick<Estimate,'ess'|'maxShare'|'accepted'>,n:number){
  return e.accepted>0&&Number.isFinite(e.ess)&&e.ess>=settings.minFraction*n&&
    e.maxShare>0&&e.maxShare<=settings.maxShare;
}
export function passes(delta:number,se:number){
  return Number.isFinite(delta)&&Number.isFinite(se)&&se>=0&&delta>Math.max(settings.floor,settings.z*se);
}
// The original result remains available verbatim, even when the research action differs.
export function refine(s:GameState,b:SolveResult,arm:Arm,deadline:number,rep=0,nodes=8000):Choice {
  const cell=b.recommendation;
  const log:Choice={cell,reason:'base',work:0};
  const fallback=(reason:string):Choice=>({...log,reason});
  if(b.status!=='ready'||cell===null||b.certification==='none')return fallback(b.status);
  if(b.method==='Exact')return fallback('exact');
  if(s.hits.length)return fallback('target');
  if(arm==='standard'||arm==='deeper')return log;
  if(nodes!==8000||b.strategyRequested!=='hit'||s.rules.size!==10||!s.rules.noTouch||
     !s.rules.hitContinues||s.rules.fleet.join()!==DEFAULT_RULES.fleet.join())return fallback('unsupported');
  if(performance.now()>=deadline)return fallback('time');
  const empty=!s.misses.length&&!s.sunk.length&&!s.unavailable.length;
  if(arm==='firstF1'||arm==='firstA3')
    return empty?{...log,reason:'opening',cell:arm==='firstF1'?50:2}:log; // Exact positive counts in opening.json
  if((arm==='historyD4'&&empty)||(arm==='mid'&&s.sunk.length<3))return fallback('phase');
  const legacy=arm==='history'||arm==='historyD4',f=frame(s,legacy);
  const n=settings.trials;
  log.work=n;
  const discovery=sample(f,n,legacy?(seedOf(s)^Math.imul(0x9e3779b9,rep))>>>0:rep+'/a',deadline);
  if(!discovery)return fallback(performance.now()>=deadline?'time':'empty');
  log.ess=discovery.ess; log.share=discovery.maxShare; log.accepted=discovery.accepted;
  if(legacy?discovery.ess<40:!reliable(discovery,n))return fallback('support');
  const best=top(discovery.probabilities);
  if(best<0)return fallback('empty');
  if(performance.now()>=deadline)return fallback('time');
  if(best===cell)return fallback('same');
  log.challenger=best;
  if(legacy||arm==='open')return {...log,cell:best,reason:'sample',estimate:discovery.probabilities[best]};
  log.work+=n;
  const second=sample(f,n,rep+'/b',deadline,[best,cell]);
  if(!second)return fallback(performance.now()>=deadline?'time':'empty');
  log.ess=Math.min(log.ess,second.ess); log.share=Math.max(log.share,second.maxShare);
  log.accepted+=second.accepted;
  if(!reliable(second,n))return fallback('support');
  log.gap=second.delta; log.se=second.se;
  if(performance.now()>=deadline)return fallback('time');
  if(!passes(second.delta,second.se))return fallback('gap');
  return {...log,cell:best,reason:'sample',estimate:second.probabilities[best]};
}
