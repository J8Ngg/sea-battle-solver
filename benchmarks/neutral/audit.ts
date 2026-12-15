import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
const root=resolve(process.argv[2])+'/';
const dir=root+'benchmarks/results/adaptive-opponents/main/';
const {hashes,signature}=JSON.parse(readFileSync(dir+'manifest.json','utf8'));
for(const [f,h] of Object.entries(hashes))
  assert.equal(createHash('sha256').update(readFileSync(root+f)).digest('hex'),h,f);
const {play}=await import(root+'benchmarks/opponents/game.ts');
const {settings}=await import(root+'benchmarks/opponents/policy.ts');
const {draw}=await import(root+'benchmarks/opponents/boards.ts');
const cells=(g:{steps:{cell:number}[]})=>g.steps.map(s=>s.cell);
const records=[];
for(let i=0;i<25;i++){
  const {pop,seed,ships,games}=JSON.parse(readFileSync(dir+'checkpoints/'+i+'.json','utf8'));
  assert.deepEqual(draw(pop,seed).ships,ships);
  for(const arm of ['standard','matched']){
    const actual=cells(play(ships,{arm,name:arm,hint:'neutral'},settings));
    assert.deepEqual(actual,cells(games[arm]));
    records.push({pop,seed,arm,opening:actual[0],shots:actual.length});
  }
}
console.log(JSON.stringify({signature,hashes,matchedDecisions:records.reduce((s,r)=>s+r.shots,0),records},null,2));
