import { initialHistory, type History, validate } from '../engine/gameState';
import type { GameState } from '../engine/types';

export const SAVE_KEY = 'sea-battle-solver:v1';
export const RECOVERY_KEY = 'sea-battle-solver:recovery';

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function numbers(value: unknown): value is number[] { return Array.isArray(value) && value.every(Number.isInteger); }

export function validState(value: unknown): value is GameState {
  if (!object(value) || !object(value.rules)) return false;
  const r = value.rules;
  if (typeof r.size !== 'number' || !numbers(r.fleet) || typeof r.noTouch !== 'boolean' || typeof r.hitContinues !== 'boolean') return false;
  if (!numbers(value.misses) || !numbers(value.hits) || !Array.isArray(value.sunk) || !value.sunk.every(numbers)) return false;
  if (!Array.isArray(value.unavailable) || !value.unavailable.every(u => object(u) && Number.isInteger(u.cell) && typeof u.reason === 'string' && u.reason.length <= 500)) return false;
  return validate(value as unknown as GameState).length === 0;
}

export function decodeSave(raw: string): History {
  if (raw.length > 2_000_000) throw new Error('Save is too large (maximum 2 MB).');
  const data: unknown = JSON.parse(raw);
  if (!object(data)) throw new Error('Invalid save file.');
  // A documented v0 state-only format can be migrated without guessing fields.
  if (data.version === 0 && validState(data.state)) return initialHistory(data.state);
  if (data.version !== 1 || !object(data.history)) throw new Error('Unsupported save version. Export it for recovery before resetting.');
  const h = data.history;
  if (!validState(h.present) || !Array.isArray(h.past) || !Array.isArray(h.future) || h.past.length + h.future.length > 150 || !h.past.every(validState) || !h.future.every(validState)) throw new Error('Save contains invalid observations or history.');
  return { present: h.present, past: h.past, future: h.future };
}

export const encodeSave = (history: History): string => JSON.stringify({ version: 1, history });

export function restore(storage: Pick<Storage, 'getItem' | 'setItem'>): { history: History; warning?: string; recovery?: string } {
  let raw: string | null = null;
  try {
    raw = storage.getItem(SAVE_KEY);
    return { history: raw ? decodeSave(raw) : initialHistory() };
  } catch (error) {
    if (raw) { try { storage.setItem(RECOVERY_KEY, raw); } catch { /* Keep the in-memory copy available for export. */ } }
    return { history: initialHistory(), warning: `Could not restore your save: ${error instanceof Error ? error.message : 'Browser storage unavailable.'}`, recovery: raw ?? undefined };
  }
}
