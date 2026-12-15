import { spawnSync } from 'node:child_process';
import { cpSync,readFileSync,writeFileSync,mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import type { Row } from './game';
const root='benchmarks/results/neutral-sampling/';
const src=root+(process.argv[2]||'main')+'/';
const out=process.argv[3]||'local-resume';
if(!/^local-[a-z0-9-]+$/.test(out))throw Error('Use a fresh local folder');
const dst=root+out+'/';
const read=(file:string)=>JSON.parse(readFileSync(file,'utf8'));
const {cfg}=read(src+'manifest.json');
mkdirSync(dst);mkdirSync(dst+'checkpoints');
cpSync(src+'manifest.json',dst+'manifest.json');
const total=cfg.n*cfg.populations.length;
for(let i=0;i<total-cfg.workers;i++)cpSync(src+'checkpoints/'+i+'.json',dst+'checkpoints/'+i+'.json');
const run=(seed:number)=>spawnSync(process.execPath,['--import','tsx','benchmarks/neutral/run.ts','--out',out,
  '--stage',cfg.stage,'--workers',String(cfg.workers),'--seed',String(seed),'--resume'],{encoding:'utf8'});
assert.match(run(cfg.seed+1).stderr,/unchanged configuration/);
const result=run(cfg.seed);
assert.equal(result.status,0,result.stderr);
const before=read(src+'completed.json'),after=read(dst+'completed.json');
for(const k of ['signature','boardHash','games','decisions'])assert.equal(after[k],before[k]);
const trace=(r:Row)=>Object.values(r.games).map(g=>g.steps.map(t=>{
  const copy={...t,ms:0,extra:0};
  return copy;
}));
let regenerated=0;
for(let i=total-cfg.workers;i<total;i++){
  const file='checkpoints/'+i+'.json',a=trace(read(src+file)),b=trace(read(dst+file));
  assert.deepEqual(a,b);regenerated+=b.flat().length;
}
writeFileSync(dst+'resume.json',JSON.stringify({seedMismatchRejected:true,boardHash:before.boardHash,
  fullDecisions:before.decisions,regeneratedLayouts:cfg.workers,identicalStepsExcludingTimes:regenerated},null,2)+'\n');
