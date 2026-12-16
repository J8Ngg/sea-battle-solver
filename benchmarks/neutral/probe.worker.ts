import { solve } from '../../src/engine/solver';
import { refine,settings,type Arm } from './policy';
import type { GameState } from '../../src/engine/types';

self.onmessage=({data}:{data:{state:GameState,id:number,key:string,method:Arm,expire:boolean}})=>{
  const {state,id,method,key,expire}=data;
  if(!Number.isSafeInteger(id)||key!==JSON.stringify([state,method])||!['guard','standard'].includes(method))return;
  const start=performance.now();
  const baseline=solve(state);
  if(method==='guard')self.postMessage({id,key,baseline,partial:true});
  const extra=performance.now();
  const deadline=Math.min(start+settings.standardMs,extra+(expire?0:settings.extraMs));
  const decision=refine(state,baseline,method,deadline);
  self.postMessage({id,key,baseline,decision,inside:performance.now()-start,extra:performance.now()-extra});
};
