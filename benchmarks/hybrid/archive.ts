import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { play,type Row } from '../neutral/game';
import { draw } from '../neutral/boards';
import { standardDeviation,mean } from '../statistics';
const src=process.argv[2]+'/benchmarks/results/neutral-sampling/';
const read=(file:string)=>JSON.parse(readFileSync(src+file+'.json','utf8'));
const {hashes,signature,cfg}=read('main/manifest');
const digest=(b:Buffer|string)=>createHash('sha256').update(b).digest('hex');
assert.equal(signature,digest(JSON.stringify({hashes,cfg})));
for(const [key,value] of Object.entries(hashes))assert.equal(digest(readFileSync(key)),value);
const rows=readFileSync(src+'main/pairs.csv','utf8').trim().split('\n').slice(1).map(l=>l.split(','));
const effects=[];
for(const p of cfg.populations){
  const d=rows.filter(t=>t[0]===p).map(t=>+t[6]-Number(t[4]));
  assert.equal(d.length,2000);
  const previous=read('main/summary').summary.find((a:{arm:string,pop:string})=>a.arm==='guard'&&a.pop===p);
  assert.equal(previous.delta.mean,mean(d));
  effects.push({p,mean:mean(d),sd:standardDeviation(d),severe:d.filter(x=>x>=15).length});
}
let decisions=0;
const openings:Record<string,number>={};
for(const block of ['main','pilot']){
  for(let i=0;i<15;i++){
    const r:Row=read(block+'/checkpoints/'+i);
    assert.deepEqual(draw(r.pop,r.seed).ships,r.ships);
    const arms=block==='main'?['standard','history','guard'] as const:['mid'] as const;
    for(const arm of arms){
      const g=play(r.ships,arm);
      assert.deepEqual(g.steps.map(t=>[t.cell,t.hit,t.reason]),r.games[arm].steps.map(t=>[t.cell,t.hit,t.reason]));
      decisions+=g.shots;openings[arm]=g.steps[0].cell;
    }
  }
}
const pilot=readFileSync(src+'pilot/pairs.csv','utf8').trim().split('\n').map(l=>l.split(','));
const mid=pilot[0].indexOf('mid');
const delayed=mean(pilot.slice(1).map(t=>+t[mid]-Number(t[4])));
assert.equal(delayed,-.24);
assert.deepEqual(openings,{standard:33,history:50,guard:2,mid:33});
console.log(JSON.stringify({signature,files:Object.keys(hashes).length,openings,decisions,games:60,delayed,effects},null,2));
