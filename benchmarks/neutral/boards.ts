import { DEFAULT_RULES, type GameState } from '../../src/engine/types';
import { geometry } from '../../src/engine/placements';
import { stream } from './streams';
import { applyAction } from '../../src/engine/gameState';
export function feature(cells:number[],n:number) {
  let edge=0, corner=0;
  for (const c of cells) {
    const x=c%n===0 || c%n===n-1;
    const y=c<n || c>=n*n-n;
    if (x||y) edge++;
    if (x&&y&&cells.length===1) corner++;
  }
  return [edge,corner];
}

export const populations=['uniform','edge','corner','interior','smallEdge'] as const;
export type Population=typeof populations[number];
function weight(population:Population,cells:number[]) {
  const [e,k]=feature(cells,10);
  switch(population) {
    case 'edge': return 1.5**e;
    case 'interior': return 1.5**(cells.length-e);
    case 'corner': return 5**k;
    case 'smallEdge': return cells.length<=2 && e>0?2.5:1;
    default: return 1;
  }
}
const proposals=Object.fromEntries(populations.map(pop=>[pop,DEFAULT_RULES.fleet.map(len=>{
  let total=0;
  const list=geometry(DEFAULT_RULES,len).map(p=>({p,threshold:total+=weight(pop,p.cells)}));
  return {list,total};
})]));
export function draw(pop:Population,seed:number) {
  const next=stream('layout/'+pop+'/'+seed);
  const rng=()=>next()/4294967296;
  trial: for(let attempts=1;attempts<=5000000;attempts++) {
    let blocked=0n;
    const ships:number[][]=[];
    for(const {list,total} of proposals[pop]) {
      const target=rng()*total;
      let a=0,b=list.length-1;
      while(a<b) {const mid=(a+b)>>>1; if(list[mid].threshold>target)b=mid; else a=mid+1;}
      const p=list[a].p;
      if(p.mask & blocked) continue trial;
      blocked|=p.halo;
      ships.push([...p.cells]);
    }
    return {ships,attempts};
  }
  throw new Error('Fleet generation exhausted '+seed);
}
export function feedback(s:GameState,ships:number[][],cell:number) {
  const boat=ships.find(t=>t.includes(cell));
  return applyAction(s,!boat?{type:'mark',cell,value:'miss'}:
    boat.every(x=>x===cell||s.hits.includes(x))?{type:'sink',cells:boat}:{type:'mark',cell,value:'hit'});
}
