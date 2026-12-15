import { solve } from '../../src/engine/solver';
import { settings } from '../neutral/policy';
import { decide,type Arm } from './policy';
import type { GameState } from '../../src/engine/types';

// A single response prevents the displayed choice changing after a baseline reply.
self.onmessage=({data}:{data:{state:GameState,id:number,key:string,method:Arm,expire:boolean}|null})=>{
  if(!data)return;
  const {state,id,method,key,expire}=data;
  if(!Number.isSafeInteger(id)||!state?.rules||!['hits','misses','sunk','unavailable'].every(k=>Array.isArray(state[k as keyof GameState]))||
     key!==JSON.stringify([state,method])||!['guard','standard','diversity'].includes(method))return;
  const start=performance.now();
  const baseline=solve(state);
  const extra=performance.now();
  const deadline=Math.min(start+settings.standardMs,extra+(expire?0:settings.extraMs));
  const decision=decide(state,baseline,method,deadline);
  self.postMessage({id,key,baseline,decision,inside:performance.now()-start,baseMs:extra-start,extra:performance.now()-extra});
};
