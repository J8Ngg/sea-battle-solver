// Direct array-based audit. No engine rules, generation, decision or feedback imports.
import { readFileSync,writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import type { Row } from './game';
const dir='benchmarks/results/conservative-hybrid/'+(process.argv[2]||'main')+'/';
const read=(x:string)=>JSON.parse(readFileSync(dir+x+'.json','utf8'));
const done=read('completed'),{cfg}=read('manifest');
const near=(a:number,b:number)=>Math.abs(a%10-b%10)<2&&Math.abs(Math.floor(a/10)-Math.floor(b/10))<2;
let games=0,decisions=0,overrides=0,probes=0;
for(let i=0;i<done.boards;i++){
  const r:Row=read('checkpoints/'+i),map=new Map<number,number[]>();
  assert.deepEqual(r.ships.map(t=>t.length),[4,3,3,2,2,2,1,1,1,1]);
  for(const ship of r.ships){
    const step=ship.length===1?1:ship[1]-ship[0];
    assert(step===10||step===1&&Math.floor(ship[0]/10)===Math.floor(ship.at(-1)!/10));
    for(const [j,c] of ship.entries()){
      assert(Number.isInteger(c)&&c>=0&&c<100&&c===ship[0]+j*step);
      for(const [k,t] of map)if(t!==ship)assert(!near(k,c));
      map.set(c,ship);
    }
  }
  const expected=[...cfg.arms];
  if(r.index<cfg.screenDiagnostic)expected.push('guardD4');
  if(r.index<cfg.panel)for(let j=1;j<=5;j++)for(const a of cfg.arms.slice(1))expected.push(a+j);
  assert.deepEqual(Object.keys(r.games).sort(),expected.sort());
  for(const [name,g] of Object.entries(r.games)){
    assert.equal(name,g.arm+(g.rep||''));games++;
    const fired=new Set<number>(),blocked=new Set<number>();
    let sunk=0,hits=0,outstanding=0;
    const allowed=(c:number)=>Number.isInteger(c)&&c>=0&&c<100&&!blocked.has(c);
    for(const [t,m] of g.steps.entries()){
      decisions++;
      assert(allowed(m.cell)&&allowed(m.base));
      assert.equal(m.hit,map.has(m.cell));assert.equal(m.baseHit,map.has(m.base));
      assert.equal(sunk,m.sunk);assert.equal(!!outstanding,m.phase==='target');
      if(m.reason==='exact'||outstanding||name==='standard')assert(m.work===0&&m.cell===m.base);
      if(m.cell!==m.base){
        overrides++;
        assert(m.reason==='sample'&&m.confirmed!>0&&m.confirmed!<=1+1e-12&&m.cell===m.nominee);
        assert(m.prob!>0&&m.work===2048&&m.ess!>=204.8&&m.share!<=.025&&m.gap!>Math.max(.01,1.5*m.se!));
        if(g.arm==='threshold'&&sunk<3)assert(m.gap!>.09);
        if(g.arm==='diversity')assert(m.sacrifice!<=.06);
        if(g.arm==='firstSink')assert(sunk>0);
      }
      assert.equal(!!m.probe,!!(r.index<cfg.probeBoards&&name==='standard'&&t%10===0));
      if(m.probe){
        probes++;assert(allowed(m.probe.cell!));assert.equal(m.probe.hit,map.has(m.probe.cell!));
        if(m.probe.cell!==m.base)assert(m.probe.confirmed!>0&&m.probe.reason==='sample');
      }
      fired.add(m.cell);blocked.add(m.cell);
      const boat=map.get(m.cell);
      if(boat){
        hits++;outstanding++;
        if(boat.every(k=>fired.has(k))){
          sunk++;outstanding-=boat.length;
          for(const k of boat)for(let c=0;c<100;c++)if(near(c,k))blocked.add(c);
        }
      }
      if(sunk===10)assert.equal(t,g.shots-1);
    }
    assert(hits===20&&sunk===10&&outstanding===0&&fired.size===g.shots);
  }
}
assert(games===done.games&&decisions===done.decisions);
writeFileSync(dir+'recheck.json',JSON.stringify({games,decisions,overrides,probes,violations:0},null,2)+'\n');
