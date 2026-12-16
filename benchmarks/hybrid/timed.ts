import { readFileSync,writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { newGame } from '../../src/engine/types';
import { derive,validate } from '../../src/engine/gameState';
import { solve } from '../../src/engine/solver';
import { feedback } from '../neutral/boards';
import { decide,type Arm } from './policy';
import type { Row } from './game';

const root='benchmarks/results/conservative-hybrid/';
const rows=[];
for(let i=0;i<50;i++){
  const r:Row=JSON.parse(readFileSync(root+(process.argv[2]||'screen')+'/checkpoints/'+i+'.json','utf8'));
  const arms:Arm[]=['guard','diversity'];
  for(const arm of i%2?arms:arms.reverse())for(const limit of [48,1]){
    let s=newGame(),shots=0,expired=0,changes=0,eligible=0,mismatches=0,diverged=false;
    while(s.sunk.length<10){
      const start=performance.now(),b=solve(s),deadline=Math.min(start+700,performance.now()+limit);
      const result=decide(s,b,arm,deadline);
      const cell=result.cell;
      if(result.reason==='time'){
        assert.equal(cell,b.recommendation);expired++;
      }
      if(result.work)eligible++;
      if(cell!==b.recommendation){
        assert(result.reason==='sample'&&result.confirmed!>0&&result.prob!>0);changes++;
      }
      if(!diverged&&cell!==r.games[arm].steps[shots].cell){
        diverged=true;
        if(result.reason!=='time')mismatches++;
      }
      assert(b.certification!=='none'&&cell!==null&&derive(s).available.includes(cell));
      s=feedback(s,r.ships,cell);shots++;
      assert(!validate(s).length&&shots<=100);
    }
    assert.equal(s.misses.length+20,shots);
    rows.push({arm,limit,shots,expired,changes,eligible,mismatches,diverged});
  }
}
const summary=[];
for(const limit of [48,1])for(const arm of ['guard','diversity']){
  const group=rows.filter(x=>x.arm===arm&&x.limit===limit);
  const sum=(key:'expired'|'changes'|'eligible'|'mismatches'|'shots')=>group.reduce((n,x)=>n+x[key],0);
  summary.push({arm,limit,games:group.length,decisions:sum('shots'),eligible:sum('eligible'),expired:sum('expired'),
    changes:sum('changes'),unexplained:sum('mismatches'),diverged:group.filter(x=>x.diverged).length});
}
console.log(summary);
writeFileSync(root+(process.argv[3]||'timed')+'.json',JSON.stringify(summary,null,2)+'\n',{flag:'wx'});
