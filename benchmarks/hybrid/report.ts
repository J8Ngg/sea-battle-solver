import { createHash } from 'node:crypto';
import { readFileSync,writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { mean } from '../statistics';
import { populations } from '../neutral/boards';
import type { Row } from './game';
import { describe,contrast,draws,bounds } from './metrics';
import { repeated,subgroup,trace,common,delta,strict } from './diagnostics';
import { edge } from './policy';

const out=process.argv[2]||'main';
if(!/^[a-z0-9_-]+$/.test(out))throw Error('Invalid run name');
const dir='benchmarks/results/conservative-hybrid/'+out+'/';
const read=(file:string)=>JSON.parse(readFileSync(dir+file+'.json','utf8'));
const write=(file:string,data:unknown)=>writeFileSync(dir+file+'.json',JSON.stringify(data,(_,v)=>
  typeof v==='number'?+v.toFixed(8):v,file==='replays'?0:2)+'\n');
const hash=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const {cfg,signature,hashes}=read('manifest'),done=read('completed'),audit=read('recheck');
assert(cfg.stage==='main'&&cfg.n===4000&&cfg.arms.join()==='standard,guard,diversity');
assert.equal(hash({hashes,cfg}),signature);
assert(done.signature===signature&&done.complete&&done.boards===20000&&done.games===63000);
assert(audit.violations===0&&audit.decisions===done.decisions&&audit.games===done.games);
const boards:unknown[]=[],summary=[],diagnostics=[],replays=[],subgroups=[];
const names=['standard','guard','diversity',...Array.from({length:5},(_,i)=>['guard'+(i+1),'diversity'+(i+1)]).flat()];
const pairs=[['pop','index','seed','layoutSHA256','A3','D4',...names].join()];
const csv=['population,arm,n,shots,sdShots,medianShots,meanDelta,sdDelta,medianDelta,p90Delta,p95Delta,p99Delta,minDelta,maxDelta,low95,high95,low99,high99,fewer,tie,more,ge5,ge10,ge15,ge20,upper95,upper99,worstSeed'];
const mainDraws=[],guardDraws=[],alternateDraws=[];
let primaryDecisions=0,streamDecisions=0;
for(let p=0;p<5;p++){
  const pop=populations[p];
  const rows:Row[]=Array.from({length:cfg.n},(_,i)=>{
    const r:Row=read('checkpoints/'+(5*i+p));
    assert(r.pop===pop&&r.index===i&&r.seed===cfg.seed+p*41000003+7919*i);
    boards[5*i+p]=[r.seed,r.pop,r.ships];
    const layout=r.ships.map(x=>x.join()).sort().join('|');
    pairs.push([pop,i,r.seed,hash(layout),+r.ships.flat().includes(2),+r.ships.flat().includes(33),...names.map(a=>r.games[a]?.shots??'')].join());
    for(const g of Object.values(r.games))if(g.rep)streamDecisions+=g.shots;else primaryDecisions+=g.shots;
    return r;
  });
  const d=rows.map(r=>delta(r)),g=rows.map(r=>delta(r,'guard'));
  const early=rows.map(r=>r.games.diversity.steps.filter(t=>t.phase==='early').length-r.games.standard.steps.filter(t=>t.phase==='early').length);
  const reduction=rows.map(r=>{
    const count=(name:string)=>r.games[name].steps.slice(0,10).filter(t=>t.phase!=='target'&&edge(t.cell)).length;
    return count('guard')-count('diversity');
  });
  const [ds,gs,es,rs]=draws([d,g,early,reduction],pop+'/main');
  const vsGuard=contrast(d.map((v,i)=>v-g[i]),ds.map((v,i)=>v-gs[i]));
  mainDraws.push(ds);guardDraws.push(gs);
  const candidate=contrast(d,ds),guard=contrast(g,gs);
  const policies=cfg.arms.map((name:string)=>{
    const data=describe(rows,name);
    const c=name==='guard'?guard:name==='diversity'?candidate:null;
    const worstSeed=c?rows[(name==='guard'?g:d).indexOf(c.max)].seed:null;
    const columns=c?[c.mean,c.sd,c.median,c.p90,c.p95,c.p99,c.min,c.max,...c.ci95,...c.ci99,
      ...c.counts,...[5,10,15,20].map(k=>c.tails[k].k),c.tails[15].upper95,c.tails[15].upper99,worstSeed]:Array(22).fill('');
    csv.push([pop,name,rows.length,data.shots!.mean,data.shots!.sd,data.shots!.median,...columns].join());
    return {...data,worstSeed};
  });
  const early999=strict(es);
  const trajectory={early:mean(early),early999,early95:bounds(es).ci95,reduction:mean(reduction),reduction95:bounds(rs).ci95,
    warning:mean(early)>.5&&early999[0]>0||mean(reduction)<1};
  summary.push({pop,policies,candidate,guard,vsGuard,trajectory});
  const a=repeated(rows,'diversity'),b=repeated(rows,'guard');
  alternateDraws.push(a.sample);
  diagnostics.push({pop,standard:common(rows,'standard'),hybrid:common(rows,'diversity'),panel:[a.evidence,b.evidence]});
  if(pop==='edge')for(const arm of ['diversity','guard'])for(const fixed of [true,false])subgroups.push(subgroup(rows,arm,fixed));
  for(const [label,value] of [['best',candidate.min],['tie',0],['worst',candidate.max]] as const){
    const index=d.indexOf(value);
    if(index>=0)replays.push(trace(rows[index],label));
  }
}
assert.equal(hash(boards),done.boardHash);
assert.equal(primaryDecisions+streamDecisions,done.decisions);
const aggregate=(x:number[][])=>x[0].map((_,i)=>mean(x.map(a=>a[i])));
const hd=aggregate(mainDraws),gd=aggregate(guardDraws),ad=aggregate(alternateDraws);
const r=hd.flatMap((v,i)=>gd[i]<0?[v/gd[i]]:[]);
const H=mean(summary.map(x=>x.candidate.mean)),G=mean(summary.map(x=>x.guard.mean));
const A=mean(diagnostics.map(x=>x.panel[0].alternate.mean));
const balanced={hybrid:{delta:H,...bounds(hd)},guard:{delta:G,...bounds(gd)},
  hybridMinusGuard:{delta:H-G,...bounds(hd.map((v,i)=>v-gd[i]))},
  retention:{ratio:G<0?H/G:null,valid:r.length,...(r.length?bounds(r):{})},
  alternate:{delta:A,strict:strict(ad),...bounds(ad)}};
const subgroupResult=subgroups[0];
const gates={
  peripheral:summary.filter(x=>['edge','corner','smallEdge'].includes(x.pop)&&x.candidate.mean<=-1&&x.candidate.ci99[1]<0).length>=2,
  uniform:summary[0].candidate.mean<=-.5&&summary[0].candidate.ci99[1]<0,
  meanSafety:summary.every(x=>x.candidate.ci99[1]<=.5),
  severe:summary.every(x=>x.candidate.tails[15].p<=.05&&x.candidate.tails[15].upper95<=.05),
  subgroup:subgroupResult.sufficient&&!subgroupResult.warning,
  trajectory:!summary[3].trajectory.warning,
  streams:!diagnostics.some(x=>x.panel[0].warning)&&!(A>H/2&&strict(ad)[0]>H/2),
};
write('summary',{done,primaryDecisions,streamDecisions,audit,summary,balanced,gates});
write('diagnostics',{diagnostics,subgroups});
write('replays',{columns:'cell,feedback,phase,reason,base,leader,nominee,density,baseDensity,prob,baseProb,gap,se,ess,share',replays});
writeFileSync(dir+'pairs.csv',pairs.join('\n')+'\n');
writeFileSync(dir+'summary.csv',csv.join('\n')+'\n');
console.log({primaryDecisions,streamDecisions,gates,balanced});
