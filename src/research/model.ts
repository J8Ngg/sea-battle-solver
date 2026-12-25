import { boards, matchesBoard, type Size } from '../engine/modes';
import { validate } from '../engine/gameState';
import { DEFAULT_RULES, newGame, type GameState, type Rules, type Strategy } from '../engine/types';

export type Outcome = 'won' | 'lost' | 'abandoned' | 'unknown' | 'practice';
export type Phase = 'setup' | 'during' | 'reconstructed' | 'unknown';
export type Precision = 'exact' | 'estimated' | 'unknown';
export type Source = 'live' | 'legacy' | 'import' | 'corrected';
export type Observation = ['hit' | 'miss', number] | ['sink', number[], number[]]; // group, newly supplied cells
export interface Side {
  ships: number[][];
  phase: Phase;
  corrected: boolean;
  opponent: number | null;
  precision: Precision;
  started: boolean;
}
export interface Frame {
  match: number; // local undo boundary only
  source: Source;
  trace: Observation[];
  outcome: Outcome | null;
  side: Side;
}

export const emptySide = (): Side => ({
  ships: [],
  phase: 'unknown',
  corrected: false,
  opponent: null,
  precision: 'unknown',
  started: false,
});
export const frame = (match: number, source: Source = 'live'): Frame => ({
  match,
  source,
  trace: [],
  outcome: null,
  side: emptySide(),
});
export const standard = (s: GameState) => matchesBoard(s.rules) && s.rules.hitContinues;
export const sorted = (cells: number[]) => [...cells].sort((a, b) => a - b);
export const groups = (ships: number[][]) => ships.map(sorted).sort((a, b) => a[0] - b[0]);
export const exactKeys = (v: unknown, keys: string) =>
  !!v &&
  typeof v === 'object' &&
  !Array.isArray(v) &&
  Object.keys(v).length === keys.split(' ').length &&
  keys.split(' ').every((k) => Object.hasOwn(v, k));
export const cell = (n: unknown): n is number =>
  typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < 100;
export function cells(v: unknown, max = 100): v is number[] {
  return Array.isArray(v) && v.length <= max && v.every(cell) && new Set(v).size === v.length;
}
export function fleet(v: unknown): v is number[][] {
  return Array.isArray(v) && v.length <= 10 && v.every((g) => cells(g, 4) && g.length > 0);
}
export function fleetError(ships: number[][], rules: Rules = DEFAULT_RULES) {
  return (
    validate({ ...newGame(rules), sunk: ships })[0]
      ?.replaceAll('sunk ship', 'ship')
      .replace('Correct that hit or reopen the ship.', 'Move one ship first.') ?? ''
  );
}
export function validCount(opponent: unknown, precision: unknown, limit = 100) {
  return precision === 'unknown'
    ? opponent === null
    : (precision === 'exact' || precision === 'estimated') &&
        typeof opponent === 'number' &&
        Number.isInteger(opponent) &&
        opponent >= 0 &&
        opponent <= limit;
}
export function validSide(v: Side, rules: Rules = DEFAULT_RULES) {
  return (
    exactKeys(v, 'ships phase corrected opponent precision started') &&
    fleet(v.ships) &&
    !fleetError(v.ships, rules) &&
    ['setup', 'during', 'unknown', 'reconstructed'].includes(v.phase) &&
    typeof v.started === 'boolean' &&
    typeof v.corrected === 'boolean' &&
    validCount(v.opponent, v.precision, rules.size ** 2)
  );
}
export type Snapshot = Pick<GameState, 'hits' | 'misses' | 'sunk'>;
export const snapshot = (s: Snapshot): Snapshot => ({
  hits: sorted(s.hits),
  misses: sorted(s.misses),
  sunk: groups(s.sunk),
});
export const count = (s: Snapshot) => s.hits.length + s.misses.length + s.sunk.flat().length;
export function validTrace(v: unknown): v is Observation[] {
  return (
    Array.isArray(v) &&
    v.length <= 100 &&
    v.every(
      (e) =>
        Array.isArray(e) &&
        ((e.length === 2 && (e[0] === 'miss' || e[0] === 'hit') && cell(e[1])) ||
          (e.length === 3 &&
            e[0] === 'sink' &&
            cells(e[1], 4) &&
            e[1].length > 0 &&
            cells(e[2], 4) &&
            e[2].length > 0 &&
            e[2].every((c: number) => e[1].includes(c)))),
    )
  );
}
// Invert the suffix from its final snapshot. A hit already present when a ship
// sinks is restored, not fired again. No prefix is manufactured for partial data.
export function replay(s: Snapshot, trace: Observation[], source: Source, total = 10) {
  if (s.sunk.length === total && trace.length && trace.at(-1)?.[0] !== 'sink') return false;
  const hits = new Set(s.hits),
    misses = new Set(s.misses),
    sunk = new Set(s.sunk.map((g) => sorted(g).join()));
  for (let i = trace.length - 1; i >= 0; i--) {
    const e = trace[i];
    if (e[0] === 'sink') {
      if (!sunk.delete(e[1].join()) || e[2].join() !== sorted(e[2]).join()) return false;
      for (const c of e[1]) if (!e[2].includes(c)) hits.add(c);
    } else if (!(e[0] === 'miss' ? misses : hits).delete(e[1])) return false;
  }
  return source !== 'live' || hits.size + misses.size + sunk.size === 0;
}
export function provenance(source: Source, trace: Observation[]) {
  if (!trace.length) return 'snapshot_only';
  return source === 'live' && !trace.some((e) => e[0] === 'sink' && e[2].length !== 1)
    ? 'observed'
    : 'partial';
}
// Shared by the form and Worker. This version is independent of local game saves.
export const researchVersion = {
  schema: 4,
  notice: 'pilot-16-v1',
  build: 'balanced-83f7080-rc4',
  rules: 'standard-10',
} as const;
// Keep the original 10x10 wire contract, including fingerprints and idempotent retries.
export function versionFor(size: Size) {
  return size === 10
    ? researchVersion
    : ({
        schema: 5,
        notice: researchVersion.notice,
        build: 'multiboard-v1',
        rules: boards[size].id,
      } as const);
}
export type Payload = ReturnType<typeof versionFor> & {
  synthetic: boolean;
  eligible16: true;
  consent: true;
  outcome: Exclude<Outcome, 'practice'>;
  source: Source;
  offense?: Snapshot & {
    complete: boolean;
    trace: Observation[];
    history: 'observed' | 'partial' | 'snapshot_only';
    reviewStrategy: Strategy;
    reviewBudget: number;
  };
  defense?: { ships: number[][]; complete: boolean; phase: Phase; corrected: boolean };
  metrics?: { opponent: number | null; precision: Precision };
};
