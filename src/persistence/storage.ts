import {count,exactKeys,replay,validSide,validTrace,type Frame} from '../research/model';
import type {MatchHistory} from '../state/match';
import { initialHistory, validate } from '../engine/gameState';
import type { GameState } from '../engine/types';

export const SAVE_KEY = 'sea-battle-solver:v1';
export const RECOVERY_KEY = 'sea-battle-solver:recovery';

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function numbers(value: unknown, limit: number): value is number[] {
  return Array.isArray(value) && value.length <= limit && value.every(Number.isInteger);
}

export function validState(value: unknown): value is GameState {
  if (!object(value) || !object(value.rules)) return false;
  const r = value.rules;
  if (typeof r.size !== 'number' || !numbers(r.fleet, 20) || typeof r.noTouch !== 'boolean' || typeof r.hitContinues !== 'boolean') return false;
  // Bound work before geometry validation compares each ship with its neighbors.
  if (!numbers(value.misses, 100) || !numbers(value.hits, 100)) return false;
  if (!Array.isArray(value.sunk) || value.sunk.length > r.fleet.length || !value.sunk.every(ship => numbers(ship, 10))) return false;
  if (!Array.isArray(value.unavailable) || value.unavailable.length > 100 || !value.unavailable.every(u => object(u) && Number.isInteger(u.cell) && typeof u.reason === 'string' && u.reason.length <= 500)) return false;
  return validate(value as unknown as GameState).length === 0;
}

// Do not copy unknown fields into history, worker messages or future exports.
function observations({ rules, misses, hits, sunk, unavailable }: GameState): GameState {
  const {size, fleet, noTouch, hitContinues} = rules;
  return {
    rules: {size, fleet, noTouch, hitContinues}, misses, hits, sunk,
    unavailable: unavailable.map(({cell, reason}) => ({cell, reason})),
  };
}

export function decodeSave(raw: string): MatchHistory {
  if (raw.length > 2_000_000) throw new Error('Save is too large (maximum 2 MB).');
  const data: unknown = JSON.parse(raw);
  if (!object(data)) throw new Error('Invalid save file.');
  // A documented v0 state-only format can be migrated without guessing fields.
  if (data.version === 0 && validState(data.state)) return initialHistory(observations(data.state));
  if ((data.version !== 1 && data.version !== 2) || !object(data.history)) throw new Error('Unsupported save version. Export it for recovery before resetting.');
  const h = data.history;
  if (!validState(h.present) || !Array.isArray(h.past) || !Array.isArray(h.future) || h.past.length + h.future.length > 150 || !h.past.every(validState) || !h.future.every(validState)) throw new Error('Save contains invalid observations or history.');
  const history={present:observations(h.present),past:h.past.map(observations),future:h.future.map(observations)};
  if(data.version===1)return history;
  const boards=[...history.past,history.present,...history.future];
  const frames=data.frames as Frame[];
  if(!Array.isArray(frames)||frames.length!==boards.length||!frames.every((f,i)=>
    exactKeys(f,'match source trace outcome side')&&Number.isSafeInteger(f.match)&&f.match>=0&&f.match<1e9&&
    ['live','legacy','import','corrected'].includes(f.source)&&
    (f.outcome===null||['won','lost','abandoned','practice','unknown'].includes(f.outcome))&&
    validSide(f.side)&&validTrace(f.trace)&&replay(boards[i],f.trace,f.source)&&
    (!count(boards[i])||f.side.started)
  ))throw new Error('Invalid match journal. Keep the original file for recovery.');
  return {...history,frames};
}

// Stable key order keeps reading a game in a second tab from looking like an edit.
export const encodeSave = ({past, present, future, frames}: MatchHistory): string =>
  JSON.stringify({version: frames?2:1, history: {past, present, future},frames});

export function restore(storage: Pick<Storage, 'getItem' | 'setItem'>): { history: MatchHistory; source: string | null; warning?: string; recovery?: string } {
  let raw: string | null = null;
  try {
    raw = storage.getItem(SAVE_KEY);
    return { source: raw, history: raw ? decodeSave(raw) : initialHistory() };
  } catch (error) {
    if (raw) { try { storage.setItem(RECOVERY_KEY, raw); } catch { /* Keep the in-memory copy available for export. */ } }
    return { source: raw, history: initialHistory(), warning: `Could not restore your save: ${error instanceof Error ? error.message : 'Browser storage unavailable.'}`, recovery: raw ?? undefined };
  }
}
