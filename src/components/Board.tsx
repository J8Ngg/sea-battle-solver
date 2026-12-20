import type { CSSProperties, KeyboardEvent } from 'react';
import { coordinate } from '../engine/coordinates';
import { cellScore } from '../state/shotSummary';
import { derive } from '../engine/gameState';
import type { GameState, SolveResult } from '../engine/types';

interface Props {
  own?: boolean;
  state: GameState;
  selected: number | null;
  onSelect: (cell: number) => void;
  sinkDraft: number[] | null;
  result?: SolveResult;
  heatmap: boolean;
  alternatives?: ReadonlySet<number>;
}

export function Board({ own, state, selected, onSelect, sinkDraft, result, heatmap, alternatives }: Props) {
  const d = derive(state);
  const prefix=own?'own':'cell';
  const size = state.rules.size;
  const maximum = Math.max(...(result?.scores ?? [0]), 1e-10);
  function navigate(event: KeyboardEvent<HTMLButtonElement>, cell: number) {
    const row = Math.floor(cell / size), col = cell % size;
    const destination: Record<string, number> = {
      ArrowUp: Math.max(0, row - 1) * size + col,
      ArrowDown: Math.min(size - 1, row + 1) * size + col,
      ArrowLeft: row * size + Math.max(0, col - 1),
      ArrowRight: row * size + Math.min(size - 1, col + 1),
      Home: row * size, End: row * size + size - 1,
    };
    if (event.key in destination) {
      event.preventDefault();
      document.getElementById(`${prefix}-${destination[event.key]}`)?.focus();
    }
  }
  return <div className="board" role="group" aria-label={own?'My fleet. Rows A to J, columns 1 to 10. Use arrow keys to navigate.':'Enemy board. Rows are letters, columns are numbers. Use arrow keys to navigate.'} style={{ '--size': size } as CSSProperties}>
    <span aria-hidden="true" />
    {Array.from({ length: size }, (_, col) => <span className="axis" key={`c${col}`}>{col + 1}</span>)}
    {Array.from({ length: size }, (_, row) => [
      <span className="axis row-axis" key={`r${row}`}>{String.fromCharCode(65 + row)}</span>,
      ...Array.from({ length: size }, (_, col) => {
        const cell = row * size + col;
        const unavailable = state.unavailable.find(u => u.cell === cell);
        const kind = d.sunk.has(cell) ? 'sunk' : state.hits.includes(cell) ? 'hit' : state.misses.includes(cell) ? 'miss' : unavailable ? 'unavailable' : d.blocked.has(cell) ? 'blocked' : 'unknown';
        const recommended = result?.recommendation === cell;
        const draft = sinkDraft?.includes(cell);
        const tied = alternatives?.has(cell);
        const score = result && kind === 'unknown' ? ', ' + cellScore(result, cell) : '';
        const tieLabel = tied ? result?.strategyUsed === 'information' ? ', tied for information' : ', equally likely' : '';
        const label = `${coordinate(cell, size)} ${own&&kind==='sunk'?'placed':own&&draft?'proposed':kind}${recommended ? ', recommended' : ''}${tieLabel}${score}${unavailable ? `: ${unavailable.reason}` : ''}`;
        const value = result?.scores[cell] ?? 0;
        return <button id={`${prefix}-${cell}`} key={cell} type="button"
          className={`cell ${kind}${selected === cell ? ' selected' : ''}${recommended ? ' recommended' : ''}${tied ? ' tied' : ''}${draft ? ' draft' : ''}`}
          aria-label={label} aria-pressed={sinkDraft ? Boolean(draft) : selected === cell}
          tabIndex={cell === (selected ?? result?.recommendation ?? 0) ? 0 : -1}
          onKeyDown={event => navigate(event, cell)} onClick={() => onSelect(cell)}
          style={heatmap && kind === 'unknown' && value > 0
            ? { '--shade': `${Math.round(6 + value / maximum * 26)}%` } as CSSProperties : undefined}>
          {kind === 'hit' ? '+' : kind === 'sunk' ? '■' : kind === 'miss' ? '×' : kind === 'blocked' ? '·' : kind === 'unavailable' ? '–' : ''}
        </button>;
      }),
    ])}
  </div>;
}
