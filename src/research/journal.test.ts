import { expect, it } from 'vitest';
import { initialHistory } from '../engine/gameState';
import { newGame } from '../engine/types';
import { decodeSave, encodeSave } from '../persistence/storage';
import { matchReducer, current, startMatch } from '../state/match';
import { project, newReceipt, parseReceipt, privateText } from './contribution';
import { proposal } from './Defense';
import { count, fleetError, frame, provenance, replay, validCount, type Side } from './model';

const move = matchReducer;
const all = { offense: true, defense: true, metrics: true };
const load = (patch: Partial<Side>) => move(startMatch(), { type: 'side', patch });
const shoot = (
  s: ReturnType<typeof startMatch>,
  cell: number,
  value: 'miss' | 'hit' | 'clear' | 'unavailable',
) => move(s, { type: 'commit', action: { type: 'mark', cell, value } });

it('checks touching, bounds, length counts, straight lines and endpoints in both directions', () => {
  expect(proposal(3, 0, 4)).toEqual([0, 1, 2, 3]);
  expect(proposal(99, 79, 3)).toEqual([79, 89, 99]);
  expect(proposal(9, 10, 2)).toEqual([]);
  expect(proposal(1, 12, 2)).toEqual([]);
  expect(proposal(1, 2, 4)).toEqual([]);
  for (const ships of [
    [[100]],
    [[0], [11]],
    [[1], [1]],
    [[0, 2]],
    [
      [0, 1, 2, 3],
      [50, 51, 52, 53],
    ],
  ])
    expect(fleetError(ships)).toBeTruthy();
});
it('keeps one chronological final shot separate from previous hits and batched segments', () => {
  let s = shoot(startMatch(), 12, 'hit');
  s = move(s, { type: 'commit', action: { type: 'sink', cells: [13, 12] } });
  expect(current(s.history).trace).toEqual([
    ['hit', 12],
    ['sink', [12, 13], [13]],
  ]);
  expect(provenance('live', current(s.history).trace)).toBe('observed');
  s = move(s, { type: 'commit', action: { type: 'sink', cells: [98, 99] } });
  const f = current(s.history);
  expect(provenance(f.source, f.trace)).toBe('partial');
  expect(f.trace.at(-1)).toEqual(['sink', [98, 99], [98, 99]]);
  expect(replay(s.history.present, f.trace, f.source)).toBe(true);
  expect(count(s.history.present)).toBe(4);
  expect(decodeSave(encodeSave(s.history))).toEqual(s.history);
});
it('does not log UI, manual exclusions, canceled drafts or corrected history as fresh evidence', () => {
  let s = shoot(startMatch(), 2, 'unavailable');
  s = move(move(move(s, { type: 'select', cell: 40 }), { type: 'start-sink' }), { type: 'cancel-sink' });
  expect(current(s.history).trace).toEqual([]);
  s = shoot(shoot(s, 10, 'miss'), 10, 'hit');
  expect(current(s.history)).toMatchObject({ source: 'corrected', trace: [] });
  s = move(s, { type: 'commit', action: { type: 'sink', cells: [10, 11] } });
  const prev = current(s.history);
  s = move(s, { type: 'commit', action: { type: 'reopen', cell: 11 } });
  expect(current(s.history).trace).toEqual([]);
  expect(current(move(s, { type: 'undo' }).history)).toEqual(prev);
  s = shoot(s, 11, 'clear');
  s = shoot(s, 45, 'miss');
  expect(current(s.history).trace).toEqual([['miss', 45]]);
  expect(count(s.history.present)).toBe(2);
});
it('carries independent defense across offense undo and redo and separates equal empty boards', () => {
  let s = load({ ships: [[99]], phase: 'setup', opponent: 0, precision: 'exact' });
  const board = s.history.present;
  s = move(s, { type: 'side', patch: { opponent: 7 } });
  expect(s.history.present).toBe(board);
  s = move(shoot(s, 99, 'miss'), { type: 'undo' });
  expect(current(s.history).side.opponent).toBe(7);
  s = move(s, { type: 'replace-match', state: newGame() });
  expect(current(s.history).side.ships).toEqual([]);
  expect(current(move(s, { type: 'undo' }).history).side.ships).toEqual([[99]]);
  expect(current(move(move(s, { type: 'undo' }), { type: 'redo' }).history).side.opponent).toBeNull();
});
it('tracks imported and legacy snapshots without inventing prior events', () => {
  const old = initialHistory({ ...newGame(), hits: [13] });
  for (const raw of [encodeSave(old), JSON.stringify({ version: 0, state: old.present })]) {
    const s = startMatch(decodeSave(raw));
    expect(current(s.history).source).toBe('legacy');
    const next = move(startMatch(), {
      type: 'replace-match',
      state: s.history.present,
      imported: current(s.history),
    });
    const f = current(shoot(next, 5, 'miss').history);
    expect(f).toMatchObject({ trace: [['miss', 5]], source: 'import' });
    expect(provenance(f.source, f.trace)).toBe('partial');
  }
});
it('rejects malformed v2 journals and impossible trace projections', () => {
  const h = shoot(startMatch(), 1, 'miss').history;
  for (const bad of [
    { trace: [['hit', 1]] },
    {
      trace: [
        ['miss', 1],
        ['miss', 1],
      ],
    },
    { side: { ...frame(0).side, ships: [[0], [11]] } },
    { trace: [['sink', [0], []]] },
    { source: 'bot' },
  ]) {
    const save = JSON.parse(encodeSave(h));
    Object.assign(save.frames[1], bad);
    expect(() => decodeSave(JSON.stringify(save))).toThrow();
  }
  expect(validCount(0, 'exact')).toBe(true);
  expect(validCount(null, 'unknown')).toBe(true);
  for (const v of [-1, 101, 0.2, null]) expect(validCount(v, 'estimated')).toBe(false);
});
it('only projects reviewed fields, excluding unavailable reasons, unknown fields and inferred cells', () => {
  const s = shoot(load({ ships: [[1]], phase: 'during' }), 10, 'miss');
  const board = { ...s.history.present, unavailable: [{ cell: 35, reason: 'private' }] };
  const f = current(s.history);
  expect(project(board, f, all, 'hit', 8000, true)).toBeNull();
  for (const outcome of ['won', 'lost', 'unknown', 'abandoned', 'practice'] as const) {
    const p = project(board, { ...f, outcome }, all, 'information', 80000, true);
    if (outcome === 'practice') {
      expect(p).toBeNull();
      continue;
    }
    expect(JSON.stringify(p)).not.toContain('private');
    expect(p?.offense).toMatchObject({ reviewStrategy: 'information', reviewBudget: 80000, complete: false });
    const only = project(
      board,
      { ...f, outcome },
      { offense: false, defense: true, metrics: false },
      'hit',
      8000,
      true,
    );
    expect(only?.offense).toBeUndefined();
    expect(only?.metrics).toBeUndefined();
    expect(
      project(board, { ...f, outcome }, { offense: false, defense: false, metrics: true }, 'hit', 8000, true),
    ).toBeNull();
    expect(
      project(
        { ...board, rules: { ...board.rules, hitContinues: false } },
        { ...f, outcome },
        all,
        'hit',
        8000,
        true,
      ),
    ).toBeNull();
  }
});
it('keeps local identities and journal metadata out of every section', () => {
  const s = shoot(load({ ships: [[1]], phase: 'during', opponent: 7, precision: 'exact' }), 10, 'miss');
  const board = {
    ...s.history.present,
    opponentId: 'private',
    unavailable: [{ cell: 35, reason: 'private' }],
  };
  const f = current(s.history);
  const game = {
    ...f,
    outcome: 'abandoned' as const,
    match: 123456,
    opponentName: 'private',
    side: { ...f.side, message: 'private', deviceId: 'private' },
  };
  const p = project(board, game, all, 'hit', 8000, false);
  expect(p).toStrictEqual({
    schema: 4,
    notice: 'pilot-16-v1',
    build: 'balanced-83f7080-rc4',
    rules: 'standard-10',
    synthetic: false,
    outcome: 'abandoned',
    source: 'live',
    offense: {
      hits: [],
      misses: [10],
      sunk: [],
      complete: false,
      trace: [['miss', 10]],
      history: 'observed',
      reviewStrategy: 'hit',
      reviewBudget: 8000,
    },
    defense: { ships: [[1]], complete: false, phase: 'during', corrected: false },
    metrics: { opponent: 7, precision: 'exact' },
  });
  const malformed = JSON.parse(JSON.stringify(game));
  malformed.trace[0].push('private');
  expect(project(board, malformed, all, 'hit', 8000, false)).toBeNull();
  malformed.trace = game.trace;
  malformed.side.opponent = 'private';
  expect(project(board, malformed, all, 'hit', 8000, false)).toBeNull();
});
it('bounds journal lifetime and never includes private receipt material', () => {
  let s = startMatch();
  for (let i = 0; i < 160; i++) s = shoot(s, 0, i % 2 ? 'clear' : 'miss');
  const r = newReceipt();
  expect(parseReceipt(privateText(r))).toEqual(r);
  expect(parseReceipt('bad')).toBeNull();
  expect(privateText(newReceipt())).not.toBe(privateText(r));
  const saved = encodeSave(s.history);
  expect(saved).not.toContain(r.secret);
  expect(decodeSave(saved).frames).toHaveLength(151);
});
it('never manufactures a win and can restore custom rule sinks longer than four cells', () => {
  const custom = newGame({ size: 6, fleet: [5], noTouch: false, hitContinues: false });
  const s = move(startMatch(initialHistory(custom)), {
    type: 'commit',
    action: { type: 'sink', cells: [0, 1, 2, 3, 4] },
  });
  expect(current(s.history).outcome).toBeNull();
  expect(decodeSave(encodeSave(s.history))).toEqual(s.history);
});
it('never creates attestations when preparing the selection', () => {
  const s = shoot(startMatch(), 22, 'miss');
  const p = project(
    s.history.present,
    { ...current(s.history), outcome: 'abandoned' },
    all,
    'hit',
    8000,
    false,
  );
  expect(p).toBeTruthy();
  for (const field of ['consent', 'eligible16', 'adult', 'permission', 'secret', 'id'])
    expect(p).not.toHaveProperty(field);
});
it('pins remote builds to their intended origin and scope', async () => {
  const { endpoint, apiOrigins, gameOrigin, testerOrigin, route } = await import('./targets');
  const path = '/sea-battle-solver/';
  expect(endpoint('production', gameOrigin, path)).toBe(apiOrigins.production + route);
  expect(endpoint('withdraw', gameOrigin, path)).toBe(apiOrigins.production + route);
  expect(endpoint('staging', testerOrigin, path)).toBe(apiOrigins.staging + route);
  expect(endpoint('local', testerOrigin, path)).toBe(apiOrigins.local + route);
  for (const origin of [testerOrigin, gameOrigin + '.example', gameOrigin + ':444', 'null'])
    expect(endpoint('production', origin, path)).toBe('');
  expect(endpoint('production', gameOrigin, '/')).toBe('');
  for (const mode of ['off', 'staging', 'local'] as const) expect(endpoint(mode, gameOrigin, path)).toBe('');
});
