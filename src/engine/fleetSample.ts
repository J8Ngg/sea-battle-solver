import { candidates, geometry, type Placement } from './placements';
import { validate } from './gameState';
import type { GameState, Rules } from './types';

// Frozen neutral sampler. See benchmarks/results/conservative-hybrid/methods.md.
// xoshiro128** with separate domain/evidence/replicate tags. No sampled board state.
function stream(tag: string) {
  function hash(i: number) {
    let x = 2166136261 ^ i;
    for (let j = 0; j < tag.length; j++)
      x = Math.imul(x ^ tag.charCodeAt(j), 16777619);
    x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
    x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
    return x ^ (x >>> 16);
  }
  let a = hash(0), b = hash(1), c = hash(2), d = hash(3);
  if (!(a | b | c | d))
    throw Error('zero initial state');
  return () => {
    const x = Math.imul(b, 5), t = b << 9;
    const result = Math.imul((x << 7) | (x >>> 25), 9);
    c ^= a;
    d ^= b;
    b ^= c;
    a ^= d;
    c ^= t;
    d = (d << 11) | (d >>> 21);
    return result >>> 0;
  };
}

function popcount(x: number) {
  x -= (x >>> 1) & 0x55555555;
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
  return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
}

// Each length has at most 180 placements, hence six 32-bit words.
// Precompute conflicts from the placements that cover each cell.
function buildCompatibilityTable(r: Rules) {
  const incidence = Array.from({ length: r.size ** 2 }, () => new Uint32Array(30));
  const all = [[], ...Array.from({ length: 4 }, (_, i) => geometry(r, i + 1))] as Placement[][];
  for (let len = 1; len <= 4; len++)
    for (const p of all[len])
      for (const c of p.cells)
        incidence[c][len * 6 + (p.id >>> 5)] |= 1 << (p.id & 31);
  return all.map(items => items.map(p => {
    const conflicts = new Uint32Array(30);
    for (let c = 0; c < incidence.length; c++)
      if (p.halo & (1n << BigInt(c)))
        for (let j = 6; j < 30; j++)
          conflicts[j] |= incidence[c][j];
    return { p, conflicts };
  }));
}
const tables = new Map<string, ReturnType<typeof buildCompatibilityTable>>();

export function top(probabilities: number[]) {
  let best = -1;
  for (let i = 0; i < probabilities.length; i++)
    if (probabilities[i] > 0 &&
      (best === -1 || probabilities[i] > probabilities[best] + 1e-12))
      best = i;
  return best;
}

function transforms(n: number) {
  return Array.from({ length: 8 }, (_, op) => Array.from({ length: n * n }, (_, i) => {
    let x = Math.floor(i / n), y = i % n;
    if (op >= 4)
      y = n - 1 - y;
    for (let k = 0; k < op % 4; k++)
      [x, y] = [y, n - 1 - x];
    return x * n + y;
  }));
}

function transform(s: GameState, map: number[]) {
  const sorted = (list: number[]) => list.map(c => map[c]).sort((a, b) => a - b);
  const { size, fleet, noTouch, hitContinues } = s.rules;
  return { rules: { size, fleet, noTouch, hitContinues }, misses: sorted(s.misses), hits: sorted(s.hits),
    sunk: s.sunk.map(sorted).sort((a, b) => a[0] - b[0]),
    unavailable: sorted(s.unavailable.map(u => u.cell)).map(cell => ({ cell, reason: '' })) };
}

export function frame(s: GameState) {
  // Pool only symmetries that send all the public evidence to the same image.
  const group = transforms(s.rules.size);
  let key = '', maps: number[][] = [], state = s;
  for (const g of group) {
    const next = transform(s, g), k = JSON.stringify(next);
    if (!key || k < key) {
      key = k;
      state = next;
      maps = [];
    }
    if (k === key)
      maps.push(g);
  }
  return { state, maps, key };
}
export const TRIALS = 1024;

export function sample(f: ReturnType<typeof frame>, id: '0/a' | '0/b', deadline: number, pair?: [
  number,
  number
]) {
  const { state: s, maps } = f;
  if (s.hits.length || validate(s).length || s.rules.fleet.some(l => l > 4) ||
    performance.now() >= deadline)
    return null;
  const key = s.rules.size + '-' + s.rules.noTouch;
  if (!tables.has(key))
    tables.set(key, buildCompatibilityTable(s.rules));
  const rows = tables.get(key)!;
  const { remaining, byLength } = candidates(s);
  const base = new Uint32Array(30), masks = new Uint32Array(30);
  for (const [len, list] of byLength)
    for (const p of list)
      base[len * 6 + (p.id >>> 5)] |= 1 << (p.id & 31);
  const next = stream('hunt/' + id + '/' + f.key);
  const occupancy = new Float64Array(s.rules.size ** 2), diff = new Float64Array(occupancy.length);
  if (pair)
    for (const g of maps) {
      diff[g[pair[0]]] += 1 / maps.length;
      diff[g[pair[1]]] -= 1 / maps.length;
    }
  let sum = 0, sum2 = 0, largest = 0, accepted = 0, wx = 0, wx2 = 0;
  const fleet: Placement[] = Array(remaining.length);
  // Counts and conflicts use a fixed six-word block indexed by ship length.
  outer: for (let i = 0; i < TRIALS; i++) {
    if ((i & 31) === 0 && performance.now() >= deadline)
      return null;
    masks.set(base);
    let inv = 1;
    for (let d = 0; d < remaining.length; d++) {
      const len = remaining[d], offset = 6 * len;
      let count = 0;
      for (let j = offset; j < offset + 6; j++)
        count += popcount(masks[j]);
      if (!count)
        continue outer;
      inv *= count;
      // Avoid modulo bias. Abort the estimate on an exceptional rejection run.
      const end = 4294967296 - 4294967296 % count;
      let u = next(), k = 0;
      while (u >= end) {
        if (++k > 8)
          return null;
        u = next();
      }
      let rank = u % count, j = offset;
      while (rank >= popcount(masks[j])) {
        rank -= popcount(masks[j]);
        j++;
      }
      let word = masks[j];
      while (rank-- > 0)
        word &= word - 1;
      const placementId = 32 * (j - offset) + 31 - Math.clz32(word & -word);
      const chosen = rows[len][placementId];
      fleet[d] = chosen.p;
      for (let b = 6; b < offset + 6; b++)
        masks[b] &= ~chosen.conflicts[b];
    }
    // Only complete paths contribute. inv = 1/q, with equal label multiplicities.
    accepted++;
    sum += inv;
    sum2 += inv * inv;
    largest = Math.max(largest, inv);
    let x = 0;
    for (const ship of fleet)
      for (const c of ship.cells) {
        occupancy[c] += inv;
        x += diff[c];
      }
    wx += inv * inv * x;
    wx2 += inv * inv * x * x;
  }
  if (!accepted || !(sum > 0 && sum2 > 0 && Number.isFinite(sum * sum + sum2)) || performance.now() >= deadline)
    return null;
  const probabilities = Array.from(occupancy, (_, c) => maps.reduce((v, g) => v + occupancy[g[c]], 0) / maps.length / sum);
  const delta = pair ? probabilities[pair[0]] - probabilities[pair[1]] : 0;
  // Weighted paired difference on the independent confirmation batch.
  const se = Math.sqrt(Math.max(0, wx2 - 2 * delta * wx + delta * delta * sum2)) / sum;
  return { probabilities, accepted, ess: sum * sum / sum2, maxShare: largest / sum, delta, se };
}
