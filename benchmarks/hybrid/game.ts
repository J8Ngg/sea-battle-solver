import { derive,validate } from '../../src/engine/gameState';
import { newGame } from '../../src/engine/types';
import { solve } from '../../src/engine/solver';
import { draw,feedback,type Population } from '../neutral/boards';
import { decide,type Arm,type Choice } from './policy';

export function play(ships:number[][],arm:Arm,rep=0,probe?:Arm,timed=false) {
  let s=newGame();
  const steps=[];
  while(s.sunk.length<10){
    const start=performance.now(),b=solve(s,{maxMs:timed?700:Infinity}),extra=performance.now();
    const a=decide(s,b,arm,timed?Math.min(start+700,extra+48):Infinity,rep);
    const end=performance.now(),cell=a.cell,base=b.recommendation;
    const legal=derive(s).available;
    const certified=(x:Choice)=>x.cell!==null&&legal.includes(x.cell)&&
      (x.cell===base||x.reason==='sample'&&x.confirmed!>0&&x.prob!>0&&x.cell===x.nominee);
    if(cell===null||base===null||!certified(a)||!legal.includes(base)||b.status!=='ready'||b.certification==='none'||
       b.probabilities&&!b.probabilities[cell])throw Error('Uncertified '+JSON.stringify({b,a,s}));
    const alt:Choice|undefined=probe&&steps.length%10===0?decide(s,b,probe,Infinity):undefined;
    if(alt&&!certified(alt))throw Error('Invalid probe');
    const hit=(c:number)=>ships.some(t=>t.includes(c));
    const next=feedback(s,ships,cell);
    steps.push({...a,base,cell,hit:hit(cell),baseHit:hit(base),sunk:s.sunk.length,
      phase:s.hits.length?'target':s.sunk.length>=7?'late':s.sunk.length>=3?'middle':'early',
      ms:end-start,extra:end-extra,probe:alt?{...alt,hit:hit(alt.cell!)}:undefined});
    if(steps.length>100||validate(next).length||next.misses.length+next.hits.length+next.sunk.flat().length!==steps.length)
      throw Error('Invalid feedback');
    s=next;
  }
  if(s.hits.length||steps.length!==s.misses.length+20||s.sunk.some(r=>!ships.some(t=>r.join()===t.join())))
    throw Error('Invalid finish');
  return {arm,rep,steps,shots:steps.length};
}
export type Game=ReturnType<typeof play>;
export function simulate(pop:Population,index:number,seed:number,arms:Arm[],panel=false,probe?:Arm){
  const start=performance.now();
  const {ships,attempts}=draw(pop,seed);
  if(validate({...newGame(),sunk:ships}).length)throw Error('Invalid fleet');
  const list=arms.map(arm=>({arm,rep:0}));
  if(panel)for(let rep=1;rep<=5;rep++)for(const arm of arms.slice(1))list.push({arm,rep});
  const offset=index%list.length,games:Record<string,Game>={};
  for(const {arm,rep} of [...list.slice(offset),...list.slice(0,offset)])
    games[arm+(rep||'')]=play(ships,arm,rep,arm==='standard'?probe:undefined);
  return {pop,index,seed,ships,attempts,games,ms:performance.now()-start,rss:process.resourceUsage().maxRSS};
}
export type Row=ReturnType<typeof simulate>;
