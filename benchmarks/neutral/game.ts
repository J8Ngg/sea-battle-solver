import { derive, validate } from '../../src/engine/gameState';
import { newGame } from '../../src/engine/types';
import { solve } from '../../src/engine/solver';
import { refine, type Arm } from './policy';
import { draw, feedback, type Population } from './boards';

export const pilotArms:Arm[]=['standard','history','historyD4','firstF1','firstA3','open','guard','mid','deeper'];
export function play(ships:number[][],arm:Arm,rep=0,probes?:Arm) {
  let s=newGame();
  const steps=[];
  while(s.sunk.length<10) {
    const start=performance.now();
    const b=solve(s,{maxNodes:arm==='deeper'?80000:8000,maxMs:Infinity});
    const extra=performance.now();
    const choice=refine(s,b,arm,Infinity,rep);
    const end=performance.now(),cell=choice.cell,base=b.recommendation;
    const legal=derive(s).available;
    if(cell===null||base===null||!legal.includes(cell)||!legal.includes(base)||b.status!=='ready'||b.certification==='none'||
      (b.probabilities&&!b.probabilities[cell])||(cell!==base&&!(choice.estimate!>0||choice.reason==='opening')))
      throw Error('uncertified '+JSON.stringify({s,choice,b}));
    const next=feedback(s,ships,cell);
    const occupied=(c:number)=>ships.some(t=>t.includes(c));
    const probe:ReturnType<typeof refine>|undefined=probes&&steps.length%10===0?refine(s,b,probes,Infinity):undefined;
    if(probe&&(probe.cell===null||!legal.includes(probe.cell)))throw Error('bad probe');
    steps.push({...choice,cell,base,hit:occupied(cell),baseHit:occupied(base),sunk:s.sunk.length,
      phase:s.hits.length?'target':s.sunk.length>=7?'late':s.sunk.length>=3?'middle':'early',
      ms:end-start,extra:end-extra,probe:probe?{...probe,hit:occupied(probe.cell!)}:undefined});
    if(steps.length>100||validate(next).length||next.misses.length+next.hits.length+next.sunk.flat().length!==steps.length)
      throw Error('bad feedback');
    s=next;
  }
  if(s.hits.length||steps.length!==s.misses.length+20||s.sunk.some(r=>!ships.some(t=>r.join()===t.join())))
    throw Error('bad end');
  return {arm,rep,steps,shots:steps.length};
}
export type Game=ReturnType<typeof play>;
export function simulate(pop:Population,index:number,seed:number,arms:Arm[],panel=false,probes?:Arm) {
  const start=performance.now();
  const {ships,attempts}=draw(pop,seed);
  if(validate({...newGame(),sunk:ships}).length)throw Error('invalid fleet');
  const list=arms.map(arm=>({arm,rep:0}));
  if(panel)for(let rep=1;rep<=4;rep++)for(const arm of arms.slice(1))list.push({arm,rep});
  const offset=index%list.length,games:Record<string,Game>={};
  for(const {arm,rep} of [...list.slice(offset),...list.slice(0,offset)])
    games[arm+(rep||'')]=play(ships,arm,rep,arm==='standard'?probes:undefined);
  return {pop,index,seed,ships,attempts,games,ms:performance.now()-start,rss:process.resourceUsage().maxRSS};
}
export type Row=ReturnType<typeof simulate>;
