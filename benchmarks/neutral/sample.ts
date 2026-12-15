import { candidates, geometry, type Placement } from '../../src/engine/placements';
import { validate } from '../../src/engine/gameState';
import { random } from '../../src/engine/random';
import type { GameState, Rules } from '../../src/engine/types';
import { stream } from './streams';

export function seedOf(s:GameState) {
  let h=39872101;
  // Geometry only. Edit sequence, hint, hidden board and generator seed are absent.
  const marks=new Uint8Array(s.rules.size**2);
  for(const c of s.misses) marks[c]=1;
  for(const c of s.sunk.flat()) marks[c]=2;
  for(const u of s.unavailable) marks[u.cell]=3;
  for(const x of marks) h=Math.imul(h^x,16777619);
  return h>>>0;
}

function pop(x:number) {
  x-=(x>>>1)&0x55555555;
  x=(x&0x33333333)+((x>>>2)&0x33333333);
  return (((x+(x>>>4))&0x0f0f0f0f)*0x01010101)>>>24;
}
// Each length has at most 180 placements, hence six 32-bit words.
// Precompute compatibility by cell incidence rather than scanning every pair.
function table(r:Rules) {
  const incidence=Array.from({length:r.size**2},()=>new Uint32Array(30));
  const all=[[],...Array.from({length:4},(_,i)=>geometry(r,i+1))] as Placement[][];
  for(let len=1;len<=4;len++) for(const p of all[len]) for(const c of p.cells)
    incidence[c][len*6+(p.id>>>5)]|=1<<(p.id&31);
  return all.map(items=>items.map(p=>{
    const conflicts=new Uint32Array(30);
    for(let c=0;c<incidence.length;c++) if(p.halo&(1n<<BigInt(c)))
      for(let j=6;j<30;j++) conflicts[j]|=incidence[c][j];
    return {p,conflicts};
  }));
}
const tables=new Map<string,ReturnType<typeof table>>();

export function top(probabilities:number[]) {
  let best=-1;
  for(let i=0;i<probabilities.length;i++) if(probabilities[i]>0 &&
    (best===-1||probabilities[i]>probabilities[best]+1e-12)) best=i;
  return best;
}

export function transforms(n:number) {
  return Array.from({length:8},(_,op)=>Array.from({length:n*n},(_,i)=>{
    let x=Math.floor(i/n),y=i%n;
    if(op>=4)y=n-1-y;
    for(let k=0;k<op%4;k++) [x,y]=[y,n-1-x];
    return x*n+y;
  }));
}
export function transform(s:GameState,map:number[]) {
  const sorted=(list:number[])=>list.map(c=>map[c]).sort((a,b)=>a-b);
  return {rules:s.rules,misses:sorted(s.misses),hits:sorted(s.hits),
    sunk:s.sunk.map(sorted).sort((a,b)=>a[0]-b[0]),
    unavailable:sorted(s.unavailable.map(u=>u.cell)).map(cell=>({cell,reason:''}))};
}
export function frame(s:GameState,legacy=false) {
  const group=transforms(s.rules.size);
  if(legacy)return {state:s,maps:[group[0]],key:''};
  let key='',maps:number[][]=[],state=s;
  for(const g of group){
    const next=transform(s,g),k=JSON.stringify(next);
    if(!key||k<key) {key=k; state=next; maps=[];}
    if(k===key)maps.push(g);
  }
  return {state,maps,key};
}
type Observer=(ships:Placement[],w:number)=>void;
export function sample(f:ReturnType<typeof frame>,attempts:number,id:string|number,
  deadline=Infinity,pair?:[number,number],visit?:Observer) {
  const {state:s,maps}=f;
  if(s.hits.length || validate(s).length || s.rules.fleet.some(l=>l>4) ||
     !Number.isInteger(attempts)||attempts<1||attempts>8192 || performance.now()>=deadline) return null;
  const key=s.rules.size+'-'+s.rules.noTouch;
  if(!tables.has(key)) tables.set(key,table(s.rules));
  const rows=tables.get(key)!;
  const {remaining,byLength}=candidates(s);
  const base=new Uint32Array(30), masks=new Uint32Array(30);
  for(const [len,list] of byLength) for(const p of list)
    base[len*6+(p.id>>>5)]|=1<<(p.id&31);

  const historical=typeof id==='number';
  const old=random(historical?id:0);
  const next=stream('hunt/'+id+'/'+f.key);
  const a=new Float64Array(s.rules.size**2), diff=new Float64Array(a.length);
  if(pair)for(const g of maps) {
    diff[g[pair[0]]]+=1/maps.length;
    diff[g[pair[1]]]-=1/maps.length;
  }
  let sum=0,sum2=0,largest=0,accepted=0,wx=0,wx2=0;
  const fleet:Placement[]=Array(remaining.length);
  outer: for(let i=0;i<attempts;i++) {
    if((i&31)===0 && performance.now()>=deadline) return null;
    masks.set(base);
    let inv=1;
    for(let d=0;d<remaining.length;d++) {
      const len=remaining[d], offset=6*len;
      let count=0;
      for(let j=offset;j<offset+6;j++) count+=pop(masks[j]);
      if(!count) continue outer;
      inv*=count;
      let rank:number,j=offset;
      if(historical)rank=Math.floor(old()*count);
      else {
        // Avoid modulo bias. Abort the estimate on an exceptional rejection run.
        const end=4294967296-4294967296%count;
        let u=next(),k=0;
        while(u>=end){if(++k>8)return null; u=next();}
        rank=u%count;
      }
      while(rank>=pop(masks[j])) {rank-=pop(masks[j]); j++;}
      let word=masks[j];
      while(rank-->0) word&=word-1;
      const id=32*(j-offset)+31-Math.clz32(word & -word);
      const chosen=rows[len][id];
      fleet[d]=chosen.p;
      for(let b=6;b<offset+6;b++) masks[b]&=~chosen.conflicts[b];
    }

    visit?.(fleet,inv);
    accepted++;
    sum+=inv; sum2+=inv*inv; largest=Math.max(largest,inv);
    let x=0;
    for(const ship of fleet)for(const c of ship.cells) {a[c]+=inv; x+=diff[c];}
    wx+=inv*inv*x; wx2+=inv*inv*x*x;
  }
  if(!accepted||!(sum>0&&sum2>0&&Number.isFinite(sum*sum+sum2))||performance.now()>=deadline)return null;
  const probabilities=Array.from(a,(_,c)=>maps.reduce((v,g)=>v+a[g[c]],0)/maps.length/sum);
  const delta=pair?probabilities[pair[0]]-probabilities[pair[1]]:0;
  const se=Math.sqrt(Math.max(0,wx2-2*delta*wx+delta*delta*sum2))/sum;
  return {probabilities,accepted,ess:sum*sum/sum2,maxShare:largest/sum,delta,se};
}
