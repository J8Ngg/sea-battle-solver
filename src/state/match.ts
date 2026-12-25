import { initialHistory, type History } from '../engine/gameState';
import type { GameState } from '../engine/types';
import {
  count,
  frame,
  sorted,
  standard,
  type Frame,
  type Observation,
  type Outcome,
  type Side,
} from '../research/model';
import { gameSession, startSession, type GameSession } from './gameSession';

export type MatchHistory = History & { frames?: Frame[] };
type BaseAction = Parameters<typeof gameSession>[1];
export type Session = GameSession & { history: MatchHistory };
type Event =
  | BaseAction
  | { type: 'side'; patch: Partial<Side> }
  | { type: 'finish'; outcome: Outcome | null }
  | { type: 'replace-match'; state: GameState; imported?: Frame };
export function startMatch(h: MatchHistory = initialHistory()): Session {
  const frames =
    h.frames ??
    [...h.past, h.present, ...h.future].map((s, i) => ({
      ...frame(i, count(s) ? 'legacy' : 'live'),
      side: { ...frame(i).side, started: count(s) > 0 },
    }));
  return { ...startSession(h), history: { ...h, frames } };
}
export const current = (h: MatchHistory) => h.frames![h.past.length];
function observation(before: GameState, after: GameState): Observation | null | undefined {
  if (after.sunk.length > before.sunk.length) {
    const g = sorted(after.sunk.at(-1)!);
    const fresh = g.filter((c) => !before.hits.includes(c));
    return fresh.length ? ['sink', g, fresh] : null;
  }
  if (
    after.sunk.length < before.sunk.length ||
    before.hits.some((c) => !after.hits.includes(c)) ||
    before.misses.some((c) => !after.misses.includes(c))
  )
    return null;
  if (after.hits.length > before.hits.length) return ['hit', after.hits.at(-1)!];
  if (after.misses.length > before.misses.length) return ['miss', after.misses.at(-1)!];
}
export function matchReducer(s: Session, a: Event): Session {
  const h = s.history,
    frames = h.frames!,
    i = h.past.length,
    f = current(h);
  if (a.type === 'side' || a.type === 'finish') {
    const side =
      a.type === 'side' ? { ...f.side, ...a.patch } : { ...f.side, started: f.side.started || !!a.outcome };
    if (a.type === 'side' && (side.opponent ?? 0) > 0) side.started = true;
    const next = frames.map((entry, j) =>
      entry.match !== f.match
        ? entry
        : { ...entry, side, outcome: j === i && a.type === 'finish' ? a.outcome : null },
    );
    return { ...s, history: { ...h, frames: next } };
  }
  if (a.type === 'replace-match') {
    // Replacing even an empty offense must not discard an old defense.
    const id = 1 + Math.max(...frames.map((t) => t.match));
    const next = a.imported
      ? { ...frame(id, 'import'), side: a.imported.side, outcome: a.imported.outcome }
      : frame(id);
    return startMatch({
      past: [...h.past, h.present].slice(-150),
      present: a.state,
      future: [],
      frames: [...frames.slice(0, i + 1), next].slice(-151),
    });
  }
  const result = gameSession(s, a);
  if (result.history === h) return result;
  if (a.type === 'undo' || a.type === 'redo') return { ...result, history: { ...result.history, frames } };
  const e =
    standard(h.present) && h.present.sunk.length < h.present.rules.fleet.length ? observation(h.present, result.history.present) : null;
  const started = f.side.started || count(result.history.present) > 0;
  const side = { ...f.side, started };
  const updated = frames.slice(0, i + 1).map((t) => (t.match === f.match ? { ...t, side } : t));
  const next: Frame = {
    ...f,
    side,
    outcome: null,
    trace: e === null ? [] : e ? [...f.trace, e] : f.trace,
    source: e === null && f.source !== 'import' ? 'corrected' : f.source,
  };
  return { ...result, history: { ...result.history, frames: [...updated, next].slice(-151) } };
}
