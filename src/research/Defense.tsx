import { useState } from 'react';
import { coordinate } from '../engine/coordinates';
import { DEFAULT_RULES } from '../engine/types';
import { type Side, type Phase } from './model';
import { FleetGrid } from './FleetGrid';
import { anchored, direction, proposal, validatePlacement, type Placement } from './placement';
export { proposal } from './placement';

export function Defense({ side, update }: { side: Side; update: (p: Partial<Side>) => void }) {
  const { ships } = side;
  const remaining = [...DEFAULT_RULES.fleet];
  for (const g of ships) remaining.splice(remaining.indexOf(g.length), 1);
  const [preferred, choose] = useState(0);
  const length = remaining.includes(preferred) ? preferred : remaining[0];
  const [draft, set] = useState<Placement>();
  const [error, warn] = useState('');
  const [clear, confirm] = useState(false);
  const [large, show] = useState(false);
  const [aim, point] = useState(0);
  const [drag, toggle] = useState(false);
  const editing = draft?.edit !== undefined;
  const issue = error || (draft ? validatePlacement(ships, draft) : '');
  const ready =
    draft && !issue && (draft.edit === undefined || draft.cells.join() !== ships[draft.edit].join());
  function reset() {
    set(undefined);
    warn('');
    confirm(false);
  }
  function preview(next: Placement | string) {
    confirm(false);
    if (typeof next === 'string') {
      warn(next);
      return;
    }
    warn('');
    set(next);
  }
  function select(c: number) {
    const index = ships.findIndex((g) => g.includes(c));
    if (editing) {
      if (index === draft.edit && c === draft.anchor) return;
      return preview(anchored(ships, c, draft.cells.length, draft.edit, direction(draft.cells)));
    }
    if (draft && length > 1) {
      if (c === draft.anchor) return;
      const group = proposal(draft.anchor, c, length);
      if (!group.length) return warn('Choose a straight ' + length + '-cell ship or cancel.');
      return preview({ cells: group, anchor: draft.anchor });
    }
    if (index >= 0) return preview({ edit: index, cells: ships[index], anchor: ships[index][0] });
    if (length) preview(anchored(ships, c, length));
    else warn('Fleet complete. Tap a ship to edit.');
  }
  function rotate() {
    if (draft)
      preview(
        anchored(ships, draft.anchor, draft.cells.length, draft.edit, direction(draft.cells) === 1 ? 10 : 1),
      );
  }
  function apply(next: number[][]) {
    const phase = side.started && side.phase === 'setup' ? 'during' : side.phase;
    update({
      ships: next,
      phase,
      corrected: side.corrected || side.started || editing || next.length < ships.length,
    });
    reset();
    choose(0);
  }
  function save() {
    if (!draft || !ready) return;
    apply(editing ? ships.map((old, i) => (i === draft.edit ? draft.cells : old)) : [...ships, draft.cells]);
  }
  const label = draft
    ? coordinate(draft.cells[0]) + (draft.cells.length === 1 ? '' : '–' + coordinate(draft.cells.at(-1)!))
    : '';
  return (
    <>
      <section className="placement-panel" aria-label="Fleet placement">
        <div className="fleet-options">
          <div role="group" className="inventory" aria-label="Ships left to place">
            {[4, 3, 2, 1].map((n) => {
              const left = remaining.filter((x) => x === n).length;
              return (
                <button
                  key={n}
                  disabled={!remaining.includes(n)}
                  aria-pressed={!editing && length === n}
                  aria-label={n + '×' + left + ' · ' + n + '-cell · ' + left + ' left'}
                  onClick={() => {
                    choose(n);
                    reset();
                  }}
                >
                  {n}×{left}
                </button>
              );
            })}
          </div>
          <button
            className="drag-toggle"
            aria-pressed={drag}
            onClick={() => {
              toggle(!drag);
              confirm(false);
            }}
          >
            Drag
          </button>
        </div>
        <p className="fleet-instructions">
          {drag
            ? 'Drag on grid. Scroll outside it.'
            : editing
              ? draft.cells.length === 1
                ? 'Tap a new square to move.'
                : 'Tap a new start or rotate.'
              : !length
                ? 'Tap a ship to move or remove it.'
                : length === 1
                  ? 'Tap a square to place one ship.'
                  : 'Tap a start. Confirm, rotate or tap the end.'}
        </p>
        <FleetGrid ships={ships} length={length} draft={draft} drag={drag} select={select} drop={preview} />
        <div className="placement-report" role="status" aria-live="polite" aria-atomic="true">
          {issue ? (
            <p role="alert">{issue}</p>
          ) : (
            <>
              <strong>
                {ships.length}/10 ·{' '}
                {ships.length === 10 ? 'Complete' : ships.length ? 'Partial' : 'Not recorded'}
              </strong>
              <span>
                {draft
                  ? (editing ? 'Move ' : '') + label
                  : length
                    ? 'Place ' + length + '-cell ship'
                    : 'All ships placed'}
              </span>
            </>
          )}
        </div>
        {!length && !draft && !error ? (
          <p className="placement-done">Your fleet is complete. Return to the game when ready.</p>
        ) : (
          <div className="placement-actions">
            <button className="primary" disabled={!ready} onClick={save}>
              {editing ? 'Save move' : 'Confirm ship'}
            </button>
            {(draft?.cells.length ?? length) > 1 && (
              <button disabled={!draft} onClick={rotate}>
                Rotate
              </button>
            )}
            <button disabled={!draft && !error} onClick={reset}>
              Cancel
            </button>
          </div>
        )}
        {editing && (
          <button className="remove-ship" onClick={() => apply(ships.filter((_, i) => i !== draft.edit))}>
            Remove ship
          </button>
        )}
      </section>
      <div className="fleet-more">
        <label>
          When did you record this layout?
          <select value={side.phase} onChange={(e) => update({ phase: e.target.value as Phase })}>
            <option value="unknown">Unknown</option>
            <option value="setup" disabled={side.started && side.phase !== 'setup'}>
              Before play
            </option>
            <option value="during">During play</option>
            <option value="reconstructed">Reconstructed after play</option>
          </select>
        </label>
        <button aria-expanded={large} onClick={() => show(!large)}>
          Large coordinate controls
        </button>
        {large && (
          <div className="button-row">
            {['Row', 'Column'].map((axis, i) => (
              <select
                key={axis}
                aria-label={'Fleet ' + axis}
                value={i ? aim % 10 : Math.floor(aim / 10)}
                onChange={(e) =>
                  point(
                    i ? aim - (aim % 10) + Number(e.target.value) : (aim % 10) + 10 * Number(e.target.value),
                  )
                }
              >
                {Array.from({ length: 10 }, (_, v) => (
                  <option key={v} value={v}>
                    {i ? v + 1 : String.fromCharCode(65 + v)}
                  </option>
                ))}
              </select>
            ))}
            <button onClick={() => select(aim)}>Choose {coordinate(aim)}</button>
          </div>
        )}
        {ships.length > 0 && (
          <div className="button-row">
            {clear ? (
              <>
                <button onClick={() => apply([])}>Confirm clear fleet</button>
                <button onClick={reset}>Keep fleet</button>
              </>
            ) : (
              <button onClick={() => confirm(true)}>Clear my fleet</button>
            )}
          </div>
        )}
      </div>
    </>
  );
}
