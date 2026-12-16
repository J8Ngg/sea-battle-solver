import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, renameSync, existsSync } from 'node:fs';
import { cpus,release } from 'node:os';
import { fileURLToPath } from 'node:url';
import { populations } from './boards';
import { simulate, pilotArms, type Row } from './game';
import { settings, type Arm } from './policy';
import { DEFAULT_RULES } from '../../src/engine/types';

const args=process.argv;
function option(k:string,f:string) {
  const i=args.indexOf('--'+k);
  return i<0?f:args[i+1];
}
const stage=option('stage','pilot'), pilot=stage==='pilot';
const out=option('out','local-'+stage);
const workers=Number(option('workers','12')), slot=Number(option('slot','-1'));
const seed=Number(option('seed',pilot?'2110000001':'2910000001'));
const n=pilot?75:2000;
const arms:Arm[]=pilot?pilotArms:['standard','history','guard'];
if(!['main','pilot'].includes(stage)||!Number.isInteger(workers)||workers<1||workers>16||
  !Number.isInteger(slot)||slot< -1||slot>=workers||!Number.isInteger(seed)||seed<1||seed>4e9||
  !/^[a-z0-9_-]{1,40}$/.test(out)) throw new Error('Invalid parameters');
const root=fileURLToPath(new URL('../../',import.meta.url));
const dir=root+'benchmarks/results/neutral-sampling/'+out+'/';
const files=['types','solver','placements','search','gameState','simulation','coordinates','random'].map(n=>'src/engine/'+n+'.ts')
  .concat(['sample.ts','streams.ts','policy.ts','boards.ts','game.ts','run.ts','opening.cpp'].map(n=>'benchmarks/neutral/'+n),
    ['benchmarks/statistics.ts','docs/neutral-sampling-design.md','benchmarks/neutral/fixtures.json','src/test/neutral.test.ts','benchmarks/neutral/validate.ts','benchmarks/neutral/oracle.ts','src/test/oracle.ts','package-lock.json']);
const hash=(x:string|Buffer)=>createHash('sha256').update(x).digest('hex');
const hashes=Object.fromEntries(files.map(f=>[f,hash(readFileSync(root+f))]));
const cfg={stage,workers,n,seed,settings,arms,panel:pilot?0:40,additionalStreams:4,probeBoards:pilot?0:200,populations,rules:DEFAULT_RULES,
  formula:'seed + 30000023*populationIndex + 7919*index',base:'0556e38f85274934fb9f138a3330e8f991e1f888',
  node:process.version,os:release(),cpu:cpus()[0].model};
const signature=hash(JSON.stringify({hashes,cfg}));
const read=(path:string)=>JSON.parse(readFileSync(path,'utf8'));
const save=(name:string,o:unknown)=>writeFileSync(dir+name,JSON.stringify(o,null,2)+'\n');
const path=(i:number)=>dir+'checkpoints/'+i+'.json';
const manifest=dir+'manifest.json';
const start=performance.now();
if(slot===-1) {
  if(existsSync(manifest)) {
    if(!args.includes('--resume')||read(manifest).signature!==signature||!existsSync(dir+'checkpoints'))
      throw new Error('Use a new --out or --resume on local checkpoints with unchanged configuration and source');
  } else {
    mkdirSync(dir+'checkpoints',{recursive:true});
    save('manifest.json',{hashes,cfg,signature});
  }
  const children=Array.from({length:workers},(_,i)=>spawn(process.execPath,['--import','tsx',fileURLToPath(import.meta.url),
    ...args.slice(2),'--slot',String(i)],{stdio:'inherit'}));
  try {
    await Promise.all(children.map(child=>new Promise<void>((resolve,reject)=>{
      child.on('error',reject);
      child.on('exit',code=>code===0?resolve():reject(new Error('Shard failed '+code)));
    })));
  } catch(e) {for(const child of children)child.kill();throw e;}
  let high=0, games=0, decisions=0, boardSeconds=0;
  const boards=Array.from({length:n*populations.length},(_,i)=>{
    const r:Row=read(path(i));
    high=Math.max(high,r.rss);
    games+=Object.keys(r.games).length;
    decisions+=Object.values(r.games).reduce((a,b)=>a+b.shots,0);
    boardSeconds+=r.ms/1000;
    return [r.seed,r.pop,r.ships];
  });
  const unique=new Set(boards.map(b=>(b[2] as number[][]).map(t=>t.join()).sort().join('|')));
  if(unique.size!==boards.length)throw Error('Duplicate layout');
  const result={signature,boardHash:hash(JSON.stringify(boards)),boards:boards.length,complete:true,games,decisions,
    workerMaxRSSKiB:high,boardSeconds,wallSeconds:(performance.now()-start)/1000,resumed:args.includes('--resume')};
  save('completed.json',result);
  console.log(result);
} else {
  if(read(manifest).signature!==signature) throw new Error('Manifest changed');
  // One disjoint warmup board per process.
  simulate('edge',slot,901555+slot,['standard','guard']);
  for(let i=slot;i<n*populations.length;i+=workers) {
    // Interleave scenarios to spread generation and arm costs.
    const index=Math.floor(i/populations.length), pi=i%populations.length, pop=populations[pi];
    const key=seed+pi*30000023+index*7919;
    if(existsSync(path(i))) {
      const prev=read(path(i));
      if(Object.keys(prev.games).length!==arms.length+(!pilot&&index<40?8:0)||prev.seed!==key||prev.pop!==pop||prev.index!==index||arms.some(a=>!prev.games[a]?.shots))
        throw new Error('Checkpoint mismatch');
      continue;
    }
    try {
      const record=simulate(pop,index,key,arms,!pilot&&index<40,!pilot&&index<200?arms[2]:undefined);
      writeFileSync(path(i)+'.tmp',JSON.stringify(record));
      renameSync(path(i)+'.tmp',path(i));
    } catch(e) {
      save('failure-'+slot+'.json',{index,pop,key,error:String(e)});
      throw e;
    }
    if(!slot && i%(workers*10)===0) console.log(i,pop,index,'elapsed s',Math.round((performance.now()-start)/1000));
  }
}
