import { applyAction, derive, validate } from './gameState';
import { density, geometry, type Placement } from './placements';
import { random } from './random';
import { solve, DEFAULT_NODES } from './solver';
import { newGame, type GameState, type Rules } from './types';

export type Population = 'uniform' | 'edge-biased';
export type Policy = 'random' | 'parity' | 'density' | 'fleet-hit' | 'fleet-information';

/** Independent named placements + WHOLE-FLEET rejection. All labeled tuples
 * have equal mass in uniform mode; each unlabeled legal fleet has exactly
 * product(multiplicity!) preimages. Never retry only the colliding ship. */
export function generateFleet(rules: Rules, seed: number, population: Population = 'uniform', maxAttempts = 5_000_000) {
  const rng = random(seed);
  const lists = rules.fleet.map(length => geometry(rules, length));
  const weights = lists.map(ps => ps.map(p => population === 'uniform' ? 1 : 1 + 2 * p.cells.filter(c => Math.floor(c/rules.size) === 0 || Math.floor(c/rules.size) === rules.size-1 || c%rules.size === 0 || c%rules.size === rules.size-1).length));
  const totals = weights.map(ws => ws.reduce((a,b) => a+b,0));
  function choose(i: number): Placement {
    if (population === 'uniform') return lists[i][Math.floor(rng()*lists[i].length)];
    let target = rng()*totals[i];
    for (let j=0;j<lists[i].length;j++) { target-=weights[i][j]; if (target<0) return lists[i][j]; }
    return lists[i].at(-1)!;
  }
  for (let attempts=1; attempts<=maxAttempts; attempts++) {
    let forbidden = 0n;
    const ships: number[][] = [];
    for (let i=0;i<lists.length;i++) {
      const p = choose(i);
      if (p.mask & forbidden) break; // Discard entire tuple, including its valid prefix.
      forbidden |= p.halo; ships.push([...p.cells]);
    }
    if (ships.length === rules.fleet.length) return { ships, attempts };
  }
  throw new Error(`Fleet generation exhausted ${maxAttempts} attempts (seed ${seed}).`);
}

export interface Decision { cell: number | null; method: string; retries: number }
export function decision(state: GameState, policy: Policy, rng: () => number, maxNodes = DEFAULT_NODES): Decision {
  const d = derive(state);
  if (policy === 'fleet-hit' || policy === 'fleet-information') {
    // Node limits determine decisions reproducibly; the browser also has a time cap.
    let result = solve(state, {maxNodes,maxMs:Infinity,strategy:policy === 'fleet-hit' ? 'hit' : 'information'});
    let retries=0;
    if (result.status === 'unresolved') {
      retries++;
      result = solve(state,{maxNodes:maxNodes*10,maxMs:Infinity,strategy:policy === 'fleet-hit' ? 'hit' : 'information'});
    }
    if (result.status !== 'ready') throw new Error(`${policy}: ${result.status}: ${result.explanation}`);
    return {cell:result.recommendation, method:result.method, retries};
  }
  if (policy === 'random') return {cell:d.available[Math.floor(rng()*d.available.length)] ?? null,method:'random',retries:0};
  const scores = density(state);
  if (policy === 'density') return {cell:[...d.available].sort((a,b)=>scores[b]-scores[a] || a-b)[0] ?? null,method:'density',retries:0};
  if (state.hits.length && Math.max(...scores)>0) {
    const best = Math.max(...scores);
    const tied = d.available.filter(c=>scores[c]===best);
    return {cell:tied[Math.floor(rng()*tied.length)],method:'target',retries:0};
  }
  // Search one parity first, but never abandon the other: singleton boats remain.
  const preferred = d.available.filter(c=>(Math.floor(c/state.rules.size)+c%state.rules.size)%2===0);
  const pool = preferred.length ? preferred : d.available;
  return {cell:pool[Math.floor(rng()*pool.length)] ?? null,method:'parity',retries:0};
}

export interface SimulationResult {
  shots: number;
  misses: number;
  ownTurns: number;
  opponentOpportunities: number;
  decisionMs: number[];
  methods: Record<string, number>;
  retries: number;
  illegal: number;
  consistencyFailures: number;
}

export function simulate(rules: Rules, hiddenShips: number[][], policy: Policy, seed: number, maxNodes = DEFAULT_NODES): SimulationResult {
  if (validate({...newGame(rules),sunk:hiddenShips}).length || hiddenShips.length !== rules.fleet.length) throw new Error('Simulator received an invalid hidden fleet.');
  let state = newGame(rules);
  const rng = random(seed);
  const fired = new Set<number>();
  const result: SimulationResult = {shots:0,misses:0,ownTurns:1,opponentOpportunities:0,decisionMs:[],methods:{},retries:0,illegal:0,consistencyFailures:0};
  while (state.sunk.length < rules.fleet.length) {
    const start = performance.now();
    // Policies see only the immutable public observation snapshot.
    const next = decision(structuredClone(state),policy,rng,maxNodes);
    result.decisionMs.push(performance.now()-start);
    result.methods[next.method]=(result.methods[next.method]??0)+1;
    result.retries+=next.retries;
    const cell=next.cell;
    if (cell === null || fired.has(cell) || !derive(state).available.includes(cell)) throw new Error(`Illegal ${policy} recommendation: ${cell}`);
    fired.add(cell); result.shots++;
    const ship = hiddenShips.find(s=>s.includes(cell));
    if (!ship) { result.misses++; state=applyAction(state,{type:'mark',cell,value:'miss'}); }
    else if (ship.every(c=>fired.has(c))) state=applyAction(state,{type:'sink',cells:ship});
    else state=applyAction(state,{type:'mark',cell,value:'hit'});
    if (validate(state).length || result.shots>rules.size**2) throw new Error('Simulation consistency failure.');
    if (state.sunk.length < rules.fleet.length && (!rules.hitContinues || !ship)) {
      result.ownTurns++; result.opponentOpportunities++;
    }
  }
  return result;
}
