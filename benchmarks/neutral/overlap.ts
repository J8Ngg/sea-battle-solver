import { readFileSync,writeFileSync,readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

const old=resolve(process.argv[2])+'/benchmarks/results/';
const adaptive=resolve(process.argv[3])+'/benchmarks/results/adaptive-opponents/';
const root='benchmarks/results/neutral-sampling/';
const load=(p:string)=>JSON.parse(readFileSync(p,'utf8'));
const hash=(o:unknown)=>createHash('sha256').update(JSON.stringify(o)).digest('hex');
const id=(b:{ships:number[][]})=>hash(b.ships.map(x=>x.join()).sort().join('|'));
function checkpoints(dir:string){
  const source=dir+'/checkpoints/';
  return readdirSync(source).filter(f=>f.endsWith('.json')).map(f=>id(load(source+f)));
}
const {draw,populations}=await import(resolve(process.argv[3])+'/benchmarks/opponents/boards.ts');
const sets:Record<string,string[]>={
  strategies:load(old+'expanded/results.json').boards.map(id),
  smallRun:load(old+'results.json').boards.map(id),
  budget:checkpoints(old+'search-budget-comparison'),budgetPilot:checkpoints(old+'search-budget-pilot'),
  endgame:checkpoints(old+'endgame-lookahead/main'),endgamePilot:checkpoints(old+'endgame-lookahead/pilot'),
  adaptive:checkpoints(adaptive+'main'),adaptivePilot:checkpoints(adaptive+'pilot'),
  adaptiveDev:populations.flatMap((pop:string,p:number)=>Array.from({length:80},(_,i)=>id(draw(pop,613000057+p*10000019+7919*i)))),
  pilot:checkpoints(root+(process.argv[4]||'pilot'))
};
const main=checkpoints(root+(process.argv[5]||'main'));
const seen=new Set(Object.values(sets).flat());
const overlaps=main.filter(h=>seen.has(h));
const records=Object.fromEntries(Object.entries(sets).map(([k,v])=>[k,{n:v.length,sha256:hash(v.sort())}]));
const audit={records,priorDistinct:seen.size,main:main.length,distinct:new Set(main).size,overlaps};
assert.equal(main.length,10000);assert.equal(audit.distinct,main.length);assert.equal(overlaps.length,0);
writeFileSync(root+(process.argv[6]||'overlap')+'.json',JSON.stringify(audit,null,2)+'\n',{flag:'wx'});
