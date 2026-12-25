import { count, exactKeys, replay, validSide, validTrace, type Frame } from '../research/model';
import { startMatch, type MatchHistory } from '../state/match';
import { initialHistory, validate } from '../engine/gameState';
import { boards, isSize, matchesBoard, rulesFor, type Size } from '../engine/modes';
import { newGame, type GameState } from '../engine/types';

export const SAVE_KEY = 'sea-battle-solver:v1';
export const RECOVERY_KEY = 'sea-battle-solver:recovery';

export const scoped = (key: string, size: Size) => (size === 10 ? key : key + ':' + boards[size].id);
export const saveKey = (size: Size) => scoped(SAVE_KEY, size);
function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function numbers(value: unknown, limit: number): value is number[] {
  return Array.isArray(value) && value.length <= limit && value.every(Number.isInteger);
}

export function validState(value: unknown): value is GameState {
  if (!object(value) || !object(value.rules)) return false;
  const r = value.rules;
  if (
    typeof r.size !== 'number' ||
    !numbers(r.fleet, 20) ||
    typeof r.noTouch !== 'boolean' ||
    typeof r.hitContinues !== 'boolean'
  )
    return false;
  // Bound work before geometry validation compares each ship with its neighbors.
  if (!numbers(value.misses, 100) || !numbers(value.hits, 100)) return false;
  if (
    !Array.isArray(value.sunk) ||
    value.sunk.length > r.fleet.length ||
    !value.sunk.every((ship) => numbers(ship, 10))
  )
    return false;
  if (
    !Array.isArray(value.unavailable) ||
    value.unavailable.length > 100 ||
    !value.unavailable.every(
      (u) => object(u) && Number.isInteger(u.cell) && typeof u.reason === 'string' && u.reason.length <= 500,
    )
  )
    return false;
  return validate(value as unknown as GameState).length === 0;
}

// Do not copy unknown fields into history, worker messages or future exports.
function observations({ rules, misses, hits, sunk, unavailable }: GameState): GameState {
  const { size, fleet, noTouch, hitContinues } = rules;
  return {
    rules: { size, fleet, noTouch, hitContinues },
    misses,
    hits,
    sunk,
    unavailable: unavailable.map(({ cell, reason }) => ({ cell, reason })),
  };
}

export function decodeSave(raw: string, size: Size = 10): MatchHistory {
  if (raw.length > 2_000_000) throw new Error('Save is too large (maximum 2 MB).');
  const data: unknown = JSON.parse(raw);
  if (!object(data)) throw new Error('Invalid save file.');
  const mismatch = 'Save does not match this board size or fleet. Select the correct size before importing.';
  const compatible = (state: GameState) =>
    !isSize(state.rules.size)
      ? size === 10 && data.mode === undefined
      : state.rules.size === size && matchesBoard(state.rules);
  if (
    (data.mode !== undefined && data.mode !== boards[size].id) ||
    (size !== 10 && (data.version !== 3 || data.mode !== boards[size].id)) ||
    (size === 10 && data.version === 3)
  )
    throw new Error(mismatch);
  // A documented v0 state-only format can be migrated without guessing fields.
  if (data.version === 0 && validState(data.state) && compatible(data.state))
    return initialHistory(observations(data.state));
  if ((data.version !== 1 && data.version !== 2 && data.version !== 3) || !object(data.history))
    throw new Error('Unsupported save version. Export it for recovery before resetting.');
  const h = data.history;
  if (
    !validState(h.present) ||
    !Array.isArray(h.past) ||
    !Array.isArray(h.future) ||
    h.past.length + h.future.length > 150 ||
    !h.past.every(validState) ||
    !h.future.every(validState)
  )
    throw new Error('Save contains invalid observations or history.');
  const history = {
    present: observations(h.present),
    past: h.past.map(observations),
    future: h.future.map(observations),
  };
  const states = [...history.past, history.present, ...history.future];
  if (!states.every(compatible)) throw new Error(mismatch);
  if (data.version === 1) return history;
  const frames = data.frames as Frame[];
  if (
    !Array.isArray(frames) ||
    frames.length !== states.length ||
    !frames.every(
      (f, i) =>
        exactKeys(f, 'match source trace outcome side') &&
        Number.isSafeInteger(f.match) &&
        f.match >= 0 &&
        f.match < 1e9 &&
        ['live', 'legacy', 'import', 'corrected'].includes(f.source) &&
        (f.outcome === null || ['won', 'lost', 'abandoned', 'practice', 'unknown'].includes(f.outcome)) &&
        validSide(f.side, states[i].rules) &&
        validTrace(f.trace) &&
        replay(states[i], f.trace, f.source, states[i].rules.fleet.length) &&
        (!count(states[i]) || f.side.started),
    )
  )
    throw new Error('Invalid match journal. Keep the original file for recovery.');
  return { ...history, frames };
}

// Stable key order keeps reading a game in a second tab from looking like an edit.
export const encodeSave = ({ past, present, future, frames }: MatchHistory): string =>
  JSON.stringify({
    version: present.rules.size === 8 || present.rules.size === 9 ? 3 : frames ? 2 : 1,
    mode:
      isSize(present.rules.size) && [...past, ...future].every((s) => isSize(s.rules.size))
        ? boards[present.rules.size].id
        : undefined,
    history: { past, present, future },
    frames:
      frames ??
      (present.rules.size === 8 || present.rules.size === 9
        ? startMatch({ past, present, future }).history.frames
        : undefined),
  });

export function restore(
  storage: Pick<Storage, 'getItem' | 'setItem'>,
  size: Size = 10,
): { history: MatchHistory; source: string | null; warning?: string; recovery?: string } {
  let raw: string | null = null;
  try {
    raw = storage.getItem(saveKey(size));
    return {
      source: raw,
      history: raw !== null ? decodeSave(raw, size) : initialHistory(newGame(rulesFor(size))),
    };
  } catch (error) {
    if (raw) {
      try {
        storage.setItem(scoped(RECOVERY_KEY, size), raw);
      } catch {
        /* Keep the in-memory copy available for export. */
      }
    }
    return {
      source: raw,
      history: initialHistory(newGame(rulesFor(size))),
      warning: `Could not restore your save: ${error instanceof Error ? error.message : 'Browser storage unavailable.'}`,
      recovery: raw ?? undefined,
    };
  }
}
