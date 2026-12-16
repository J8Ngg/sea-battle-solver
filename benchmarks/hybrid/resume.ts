import { spawnSync } from 'node:child_process';
import { linkSync,readFileSync,writeFileSync,mkdirSync,cpSync } from 'node:fs';
import assert from 'node:assert/strict';
import type { Row } from './game';
const root='benchmarks/results/conservative-hybrid/';
const src=root+(process.argv[2]||'screen')+'/';
const out=process.argv[3]||'local-repeat';
if(!/^local-[a-z0-9-]+$/.test(out))throw Error('Choose a new local folder');
const dst=root+out+'/';
const read=(file:string)=>JSON.parse(readFileSync(file,'utf8'));
const {cfg}=read(src+'manifest.json');
const total=cfg.n*cfg.populations.length;
mkdirSync(dst);mkdirSync(dst+'checkpoints');
cpSync(src+'manifest.json',dst+'manifest.json');
// Immutable checkpoints are only read. Recomputed records are newly created.
for(let i=0;i<total-cfg.workers;i++)linkSync(src+'checkpoints/'+i+'.json',dst+'checkpoints/'+i+'.json');
const run=(workers:number)=>spawnSync(process.execPath,['--import','tsx','benchmarks/hybrid/run.ts','--out',out,
  '--stage',cfg.stage,'--workers',String(workers),...(cfg.stage==='screen'?[]:['--arms',cfg.arms.slice(2).join(',')]),'--resume'],{encoding:'utf8'});
assert.match(run(cfg.workers-1).stderr,/unchanged configuration/);
const result=run(cfg.workers);
assert.equal(result.status,0,result.stderr);
const before=read(src+'completed.json'),after=read(dst+'completed.json');
for(const k of ['signature','boardHash','games','decisions'])assert.equal(after[k],before[k]);
const trace=(r:Row)=>Object.values(r.games).map(g=>g.steps.map(t=>({...t,ms:0,extra:0})));
let regenerated=0;
for(let i=total-cfg.workers;i<total;i++){
  const file='checkpoints/'+i+'.json',a=trace(read(src+file)),b=trace(read(dst+file));
  assert.deepEqual(a,b);regenerated+=b.flat().length;
}
writeFileSync(dst+'resume.json',JSON.stringify({configMismatchRejected:true,boardHash:before.boardHash,
  decisions:before.decisions,regeneratedLayouts:cfg.workers,identicalStepsExcludingTimes:regenerated},null,2)+'\n');
