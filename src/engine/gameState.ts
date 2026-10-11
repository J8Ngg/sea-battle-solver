import { coordinate, neighbors } from './coordinates';
import { newGame, type GameState } from './types';

export function straight(cells: readonly number[], size: number): boolean {
  if (!cells.length || new Set(cells).size !== cells.length || cells.some(c => !Number.isInteger(c) || c < 0 || c >= size * size)) return false;
  const sorted = [...cells].sort((a, b) => a - b);
  const horizontal = sorted.every(c => Math.floor(c / size) === Math.floor(sorted[0] / size));
  const vertical = sorted.every(c => c % size === sorted[0] % size);
  return (horizontal || vertical) && sorted.every((c, i) => !i || c - sorted[i - 1] === (horizontal ? 1 : size));
}

export function derive(state: GameState) {
  const { size, noTouch } = state.rules;
  const remaining = [...state.rules.fleet];
  const sunk = new Set(state.sunk.flat());
  const blocked = new Set<number>();
  for (const ship of state.sunk) {
    const index = remaining.indexOf(ship.length);
    if (index !== -1) remaining.splice(index, 1);
    if (noTouch) for (const cell of ship) for (const n of neighbors(cell, size)) if (!sunk.has(n)) blocked.add(n);
  }
  const observed = new Set([...state.misses, ...state.hits, ...sunk, ...state.unavailable.map(u => u.cell)]);
  const available = Array.from({ length: size * size }, (_, i) => i).filter(c => !observed.has(c) && !blocked.has(c));
  return { remaining: remaining.sort((a, b) => b - a), sunk, blocked, available, observed };
}

export function validate(state: GameState): string[] {
  const errors: string[] = [];
  const { size, fleet, noTouch } = state.rules;
  if (!Number.isInteger(size) || size < 2 || size > 10 || !fleet.length || fleet.length > 20 || fleet.some(n => !Number.isInteger(n) || n < 1 || n > size)) return ['Unsupported board or fleet configuration.'];
  const all = [...state.misses, ...state.hits, ...state.sunk.flat(), ...state.unavailable.map(u => u.cell)];
  if (all.some(c => !Number.isInteger(c) || c < 0 || c >= size * size)) return ['An observation is outside the board.'];
  if (new Set(all).size !== all.length) errors.push('A cell has overlapping observations. Clear or correct it first.');
  const inventory = [...fleet];
  for (const ship of state.sunk) {
    if (!straight(ship, size)) errors.push('A sunk ship must form one straight, contiguous line.');
    const index = inventory.indexOf(ship.length);
    if (index === -1) errors.push(`There is no remaining length-${ship.length} ship. Correct a previous sink.`);
    else inventory.splice(index, 1);
  }
  if (noTouch) {
    state.sunk.forEach((ship, i) => {
      const other = new Set([...state.sunk.filter((_, j) => j !== i).flat(), ...state.hits]);
      for (const c of ship) {
        const conflict = neighbors(c, size).find(n => other.has(n));
        if (conflict !== undefined) errors.push(`${coordinate(conflict, size)} touches the sunk ship at ${coordinate(c, size)}. Correct that hit or reopen the sunk ship.`);
      }
    });
    for (const c of state.hits) {
      const diagonal = neighbors(c, size).find(n => state.hits.includes(n) && Math.floor(n / size) !== Math.floor(c / size) && n % size !== c % size);
      if (diagonal !== undefined) errors.push(`${coordinate(c, size)} and ${coordinate(diagonal, size)} are diagonal hits; straight ships cannot touch diagonally.`);
    }
  }
  if (state.hits.length > inventory.reduce((a, b) => a + b, 0)) errors.push('There are more unresolved hits than remaining ship cells.');
  return [...new Set(errors)];
}

export type Action =
  | { type: 'mark'; cell: number; value: 'hit' | 'miss' | 'clear' | 'unavailable'; reason?: string }
  | { type: 'sink'; cells: number[] }
  | { type: 'reopen'; cell: number }
  | { type: 'replace'; state: GameState };

export function applyAction(state: GameState, action: Action): GameState {
  let next = structuredClone(state);
  if (action.type === 'replace') next = structuredClone(action.state);
  if (action.type === 'mark') {
    const { cell, value } = action;
    if (derive(state).sunk.has(cell)) throw new Error('Reopen the sunk ship before correcting one of its segments.');
    next.hits = next.hits.filter(c => c !== cell);
    next.misses = next.misses.filter(c => c !== cell);
    next.unavailable = next.unavailable.filter(u => u.cell !== cell);
    if (value === 'hit') next.hits.push(cell);
    if (value === 'miss') next.misses.push(cell);
    if (value === 'unavailable') next.unavailable.push({ cell, reason: action.reason?.trim() || 'Marked unavailable by player' });
  }
  if (action.type === 'sink') {
    if (!straight(action.cells, state.rules.size)) throw new Error('Select every ship segment in one straight, contiguous line.');
    const d = derive(state);
    if (action.cells.some(c => state.misses.includes(c) || d.sunk.has(c) || state.unavailable.some(u => u.cell === c))) throw new Error('A selected segment already has a miss, sink, or manual restriction. Correct it first.');
    next.hits = next.hits.filter(c => !action.cells.includes(c));
    next.sunk.push([...action.cells].sort((a, b) => a - b));
  }
  if (action.type === 'reopen') {
    const ship = state.sunk.find(s => s.includes(action.cell));
    if (!ship) throw new Error('Select a sunk ship to reopen.');
    next.sunk = next.sunk.filter(s => !s.includes(action.cell));
    next.hits.push(...ship);
  }
  const errors = validate(next);
  if (errors.length) throw new Error(errors.join(' '));
  return next;
}

export interface History { past: GameState[]; present: GameState; future: GameState[] }
export const initialHistory = (present = newGame()): History => ({ past: [], present, future: [] });
export function commit(history: History, action: Action): History {
  const present = applyAction(history.present, action);
  if (JSON.stringify(present) === JSON.stringify(history.present)) return history;
  return { past: [...history.past, history.present].slice(-150), present, future: [] };
}
export function undo(history: History): History {
  if (!history.past.length) return history;
  return { past: history.past.slice(0, -1), present: history.past.at(-1)!, future: [history.present, ...history.future] };
}
export function redo(history: History): History {
  if (!history.future.length) return history;
  return { past: [...history.past, history.present].slice(-150), present: history.future[0], future: history.future.slice(1) };
}

export function connectedHits(state: GameState, selected: number): number[] {
  if (!state.rules.noTouch) return [selected];
  const group = new Set([selected]);
  const pending = [selected];
  while (pending.length) for (const n of neighbors(pending.pop()!, state.rules.size, false)) {
    if (state.hits.includes(n) && !group.has(n)) { group.add(n); pending.push(n); }
  }
  return [...group].sort((a, b) => a - b);
}
