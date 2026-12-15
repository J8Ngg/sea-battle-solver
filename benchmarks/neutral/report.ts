import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync,writeFileSync } from 'node:fs';
import { mean,quantile,standardDeviation } from '../statistics';
import { stream } from './streams';
import { feature,feedback } from './boards';
import type { Game,Row } from './game';
import { newGame } from '../../src/engine/types';

const out=process.argv[2]||'pilot';
if(!/^[a-z0-9_-]+$/.test(out))throw Error('invalid directory');
const dir='benchmarks/results/neutral-sampling/'+out+'/';
const read=(file:string)=>JSON.parse(readFileSync(dir+file+'.json','utf8'));
const write=(file:string,data:unknown)=>writeFileSync(dir+file+'.json',JSON.stringify(data,(_,v)=>
  typeof v==='number'?+v.toFixed(7):v,file==='replays'?0:2)+'\n');
const {hashes,cfg,signature}=read('manifest'),done=read('completed');
const hash=(o:unknown)=>createHash('sha256').update(JSON.stringify(o)).digest('hex');
assert.equal(hash({hashes,cfg}),signature);
assert(done.complete&&done.signature===signature&&done.boards===cfg.n*5);
const main=cfg.stage==='main';
const stats=(x:number[])=>{
  const xs=x.slice().sort((a,b)=>a-b);
  const q=(p:number)=>{const k=(xs.length-1)*p;
    return xs[Math.floor(k)]+(k%1)*(xs[Math.ceil(k)]-xs[Math.floor(k)]);};
  const sd=standardDeviation(x);
  return {n:x.length,mean:mean(x),sd,variance:sd*sd,min:xs[0],median:q(.5),p90:q(.9),p95:q(.95),p99:q(.99),max:xs.at(-1)};
};
function tally(values:string[]){
  const bins:Record<string,number>={};
  for(const v of values)bins[v]=(bins[v]??0)+1;
  return bins;
}
function ci(d:number[],tag:string){
  const next=stream('bootstrap/'+tag);
  const means=Array.from({length:10000},()=>{
    let total=0;
    for(let j=0;j<d.length;j++)total+=d[Math.floor(next()/4294967296*d.length)];
    return total/d.length;
  });
  return {ci95:[.025,.975].map(p=>quantile(means,p)),ci99:[.005,.995].map(p=>quantile(means,p))};
}
function risk(events:number,n:number){
  const p=events/n;
  const w=(z:number)=>(p+z*z/(2*n)+z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n)))/(1+z*z/n);
  return {events,n,p,ci95:[w(-1.95996398454),w(1.95996398454)],upper95:w(1.64485362695),upper99:w(2.32634787404)};
}
function contrast(xs:number[],tag:string){
  return {...stats(xs),...ci(xs,tag),fewer:mean(xs.map(x=>+(x<0))),tie:mean(xs.map(x=>+(x===0))),
    more:mean(xs.map(x=>+(x>0))),tails:Object.fromEntries([5,10,15,20].map(k=>[k,risk(xs.filter(x=>x>=k).length,xs.length)]))};
}
const delta=(r:Row,arm:string,vs='standard')=>r.games[arm].shots-r.games[vs].shots;
const phases=['early','middle','late','target'];
function describe(rows:Row[],arm:string){
  const games=rows.map(r=>r.games[arm]),st=games.flatMap(g=>g.steps);
  const sampled=st.filter(t=>t.ess!==undefined),reasons=tally(st.map(x=>x.reason));
  const changed=st.filter(t=>t.base!==t.cell).length;
  const first=games.map(g=>g.steps.findIndex(t=>t.hit)+1);
  const d=rows.map(r=>delta(r,arm));
  const worst=rows[d.indexOf(Math.max(...d))];
  return {arm,pop:rows[0].pop,shots:stats(games.map(g=>g.shots)),misses:mean(games.map(g=>g.shots))-20,
    firstHit:stats(first),opening:tally(games.map(g=>String(g.steps[0].cell))),hitAtOne:mean(first.map(i=>+(i===1))),
    delta:contrast(d,rows[0].pop+'/'+arm),worstSeed:worst.seed,
    steps:st.length,reasons,changed,
    fractions:{exact:(reasons.exact||0)/st.length,sampled:(reasons.sample||0)/st.length,
      heuristic:1-((reasons.sample||0)+(reasons.exact||0)+(reasons.opening||0))/st.length,
      unresolved:0,initialSearchStopped:1-(reasons.exact||0)/st.length},
    decisionMs:stats(st.map(t=>t.ms)),extraMs:stats(st.map(t=>t.extra)),
    gameMs:stats(games.map(g=>g.steps.reduce((a,t)=>a+t.ms,0))),over48:st.filter(t=>t.extra>=48).length,
    overDeadline:st.filter(t=>t.ms>=(arm==='deeper'?2500:700)).length,
    work:st.reduce((a,t)=>a+t.work,0),support:sampled.length?{ess:stats(sampled.map(t=>t.ess!)),
      share:stats(sampled.map(t=>t.share!)),acceptance:stats(sampled.map(t=>t.accepted!/t.work))}:null,
    phases:Object.fromEntries(phases.map(p=>{
      const ts=st.filter(t=>t.phase===p);
      return [p,{n:ts.length,hits:ts.filter(t=>t.hit).length,changed:ts.filter(t=>t.cell!==t.base).length,
        reasons:tally(ts.map(t=>t.reason)),shots:stats(games.map(g=>g.steps.filter(t=>t.phase===p).length))}];
    }))};
}
function common(rows:Row[],source:string){
  const probes=rows.slice(0,200).flatMap(r=>r.games[source].steps.flatMap((t,i)=>{
    if(i%10)return [];
    const a=source==='standard'?t.probe!:t;
    assert(a.cell!==null&&a.cell!==undefined);
    if(t.reason==='exact'||t.phase==='target')assert(a.cell===t.base&&a.work===0);
    return [{phase:t.phase,sunk:t.sunk,i,base:+t.baseHit,hit:+a.hit,changed:a.cell!==t.base,reason:a.reason}];
  }));
  const subset=(x:typeof probes)=>{
    const y=x.filter(t=>t.changed);
    return {n:x.length,changed:y.length,baselineHits:x.filter(t=>t.base).length,guardHits:x.filter(t=>t.hit).length,
      gained:y.filter(t=>t.hit&&!t.base).length,lost:y.filter(t=>!t.hit&&t.base).length,reasons:tally(x.map(t=>t.reason))};
  };
  return {source,pop:rows[0].pop,all:subset(probes),byPhase:phases.map(p=>[p,subset(probes.filter(t=>t.phase===p))]),
    bySunk:Array.from({length:10},(_,j)=>subset(probes.filter(t=>t.sunk===j))),
    byStep:Array.from({length:6},(_,j)=>subset(probes.filter(t=>t.i===j*10)))};
}
function panel(rows:Row[],arm:string){
  const x=rows.slice(0,40).map(r=>Array.from({length:5},(_,j)=>delta(r,arm+(j||''))));
  const boardMeans=x.map(a=>mean(a.slice(1)));
  return {pop:rows[0].pop,arm,boardMeans:stats(boardMeans),...ci(boardMeans,'panel/'+rows[0].pop+'/'+arm),
    withinBoardSD:mean(x.map(a=>standardDeviation(a))),anySevere:x.filter(a=>a.some(v=>v>=15)).length,
    allSevere:x.filter(a=>a.every(v=>v>=15)).length,
    streams:x[0].map((_,j)=>{const d=x.map(a=>a[j]);return {...stats(d),severe:d.filter(v=>v>=15).length,
      opener:rows[0].games[arm+(j||'')].steps[0].cell};})};
}
function tails(rows:Row[],arm:string){
  const severe=rows.filter(r=>delta(r,arm)>=15);
  const profile=(rs:Row[])=>{
    const a=rs.flatMap(r=>r.games[arm].steps.filter(t=>t.reason==='sample'));
    return {n:rs.length,changes:a.length,meanESS:mean(a.map(t=>t.ess!)),meanShare:mean(a.map(t=>t.share!)),
      borderCells:mean(rs.map(r=>feature(r.ships.flat(),10)[0])),
      corners:mean(rs.map(r=>r.ships.filter(b=>feature(b,10)[1]).length)),
      firstHitGap:mean(rs.map(r=>r.games[arm].steps.findIndex(t=>t.hit)-r.games.standard.steps.findIndex(t=>t.hit))),
      phaseGap:Object.fromEntries(phases.map(p=>[p,mean(rs.map(r=>{
        const size=(g:Game)=>g.steps.filter(t=>t.phase===p).length;return size(r.games[arm])-size(r.games.standard);
      }))])),
      hitChangeByPhase:Object.fromEntries(phases.map(p=>[p,a.filter(t=>t.phase===p).reduce((n,t)=>n+Number(t.hit)-Number(t.baseHit),0)]))};
  };
  return {pop:rows[0].pop,arm,all:profile(rows),severe:profile(severe),seeds:severe.map(r=>r.seed),
    openingOutcomes:['00','01','10','11'].map(k=>{
      const rs=rows.filter(r=>+r.games.standard.steps[0].hit+''+(+r.games[arm].steps[0].hit)===k);
      return {standardThenArm:k,...risk(rs.filter(r=>delta(r,arm)>=15).length,rs.length)};
    })};
}
function replay(r:Row,arm:string,label:string){
  function trace(g:Game) {
    let s=newGame();
    return g.steps.map(t=>{
      const next=feedback(s,r.ships,t.cell);
      const result=next.sunk.length>s.sunk.length?next.sunk.at(-1):t.hit?'hit':'miss';
      s=next;
      return [t.cell,result,t.base,t.reason,t.gap,t.se,t.ess];
    });
  }
  return {arm,label,pop:r.pop,index:r.index,seed:r.seed,ships:r.ships,delta:delta(r,arm),
    standard:trace(r.games.standard),alternative:trace(r.games[arm])};
}
const summary=[],checks=[],panels=[],replays:ReturnType<typeof replay>[]=[],losses=[],other=[];
const boards:unknown[]=[];
const pairs:string[]=[];
const arms:string[]=cfg.arms;
const names=main?[...arms,...Array.from({length:4},(_,i)=>['history'+(i+1),'guard'+(i+1)]).flat()]:arms;
pairs.push(['pop','index','seed','layoutSHA256',...names].join());
let decisions=0,games=0;
for(let p=0;p<5;p++){
  const rows:Row[]=Array.from({length:cfg.n},(_,i)=>{
    const r:Row=read('checkpoints/'+(5*i+p));
    assert(r.pop===cfg.populations[p]&&r.index===i&&r.seed===cfg.seed+p*30000023+7919*i);
    boards[5*i+p]=[r.seed,r.pop,r.ships];
    const layout=r.ships.map(x=>x.join()).sort().join('|');
    pairs.push([r.pop,i,r.seed,hash(layout),...names.map(a=>r.games[a]?.shots??'')].join());
    games+=Object.keys(r.games).length;
    for(const g of Object.values(r.games)){
      assert(g.steps.length===g.shots&&g.steps.filter(t=>t.hit).length===20);
      decisions+=g.shots;
    }
    return r;
  });
  for(const a of arms){
    summary.push(describe(rows,a));
    if(a==='standard')continue;
    const xs=rows.map(r=>delta(r,a));
    const entry=(value:number,label:string)=>replays.push(replay(rows[xs.indexOf(value)],a,label));
    entry(Math.max(...xs),'worst');
    if(main){
      entry(Math.min(...xs),'best');
      entry(0,'tie');
      panels.push(panel(rows,a));losses.push(tails(rows,a));
    }
  }
  if(main)for(const a of ['standard','guard'])checks.push(common(rows,a));
  for(const [a,b] of main?[['guard','history']]:[['history','historyD4'],['historyD4','standard'],['history','firstF1'],['guard','open']]){
    other.push({pop:rows[0].pop,a,b,...contrast(rows.map(r=>delta(r,a,b)),rows[0].pop+'/'+a+'/'+b)});
  }
}
assert.equal(hash(boards),done.boardHash);
assert.equal(games,done.games);assert.equal(decisions,done.decisions);
const primary=summary.filter(x=>x.arm==='guard');
const passes=(x:typeof primary[number],threshold:number)=>x.delta.mean<=-threshold&&x.delta.ci99[1]<0;
const gates=main?{efficacy:primary.filter(x=>['edge','corner','smallEdge'].includes(x.pop)&&passes(x,1)).length>=2,
  uniform:passes(primary[0],.5),harm:primary.every(x=>x.delta.ci99[1]<=.5),
  severe:primary.every(x=>x.delta.tails[15].upper95<=.05)}:undefined;
write('summary',{done,gates,summary,other});
write('replays',{columns:['cell','feedback (sink=group)','standard at same state','reason','gap','se','ess'],replays});
if(main)write('diagnostics',{checks,panels,losses});
writeFileSync(dir+'pairs.csv',pairs.join('\n')+'\n');
const csv=['pop,arm,n,mean,median,sd,p90,p95,p99,delta,low95,high95,low99,high99,severe,upper95,worst,worstSeed'];
for(const {pop,arm,shots:x,delta:d,worstSeed} of summary)
  csv.push([pop,arm,x.n,x.mean,x.median,x.sd,x.p90,x.p95,x.p99,d.mean,...d.ci95,...d.ci99,d.tails[15].events,d.tails[15].upper95,d.max,worstSeed].join());
writeFileSync(dir+'summary.csv',csv.join('\n')+'\n');
console.log({gates,games,decisions});
