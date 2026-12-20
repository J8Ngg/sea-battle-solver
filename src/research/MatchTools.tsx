import { useEffect, useRef, useState, type Dispatch } from 'react';
import type { GameState, Strategy } from '../engine/types';
import type { matchReducer } from '../state/match';
import { count, standard, type Frame, type Outcome, type Precision, type Side } from './model';
import { Review, Withdrawal, SaveReceipt, type Attempt } from './Review';
import { localAPI } from './contribution';
import { Defense } from './Defense';

export interface Props {
  match: Frame;
  board: GameState;
  dispatch: Dispatch<Parameters<typeof matchReducer>[1]>;
  disabled: boolean;
  strategy: Strategy;
  budget: number;
  exportGame: () => void;
}
type Screen = 'fleet' | 'end' | 'summary' | 'invite' | 'review' | 'withdraw';
const titles = {
  fleet: 'My fleet',
  end: 'End match',
  summary: 'Match summary',
  invite: 'Help improve Sea Battle Solver',
  review: 'Review contribution',
  withdraw: 'Withdraw contribution',
};
const quiet = 'sea-battle-solver:skip-research';

function Counter({ side, update }: { side: Side; update: (p: Partial<Side>) => void }) {
  const n = side.opponent;
  const [editing, edit] = useState(false);
  const change = (opponent: number, precision: Precision = n === null ? 'exact' : side.precision) =>
    update({ opponent, precision });
  return (
    <div className="tracker">
      <div className="section-heading">
        <button className="link" aria-live="polite" aria-expanded={editing} onClick={() => edit(!editing)}>
          Opponent shots · {n === null ? 'Not tracked' : (side.precision === 'estimated' ? '≈ ' : '') + n}
        </button>
        <button aria-label="Add one opponent shot" disabled={n === 100} onClick={() => change((n ?? 0) + 1)}>
          +1
        </button>
      </div>
      {editing && (
        <>
          <p>
            Count shots, including extra shots after hits. Tap +1 for each shot. Set 0 for an observed zero.
          </p>
          <div className="button-row">
            <button disabled={!n} aria-label="Subtract one opponent shot" onClick={() => change(n! - 1)}>
              −1
            </button>
            <button disabled={(n ?? 0) > 95} onClick={() => change((n ?? 0) + 5)}>
              +5
            </button>
            <button onClick={() => update({ opponent: null, precision: 'unknown' })}>Reset to unknown</button>
          </div>
          <form
            key={String(n) + side.precision}
            onSubmit={(e) => {
              e.preventDefault();
              const form = new FormData(e.currentTarget);
              const value = Number(form.get('shots'));
              if (Number.isInteger(value) && value >= 0 && value <= 100)
                change(value, form.get('precision') as Precision);
            }}
          >
            <label>
              Shot total
              <input
                name="shots"
                type="number"
                inputMode="numeric"
                min="0"
                max="100"
                required
                defaultValue={n ?? ''}
              />
            </label>
            <label>
              Precision
              <select name="precision" defaultValue={side.precision === 'estimated' ? 'estimated' : 'exact'}>
                <option value="exact">Exact as counted</option>
                <option value="estimated">Estimated</option>
              </select>
            </label>
            <button>Set total</button>
          </form>
        </>
      )}
    </div>
  );
}
export function MatchTools(props: Props) {
  const { match, board, dispatch, disabled, exportGame } = props;
  const { side, outcome } = match;
  const [screen, show] = useState<Screen | null>(null);
  const [answer, select] = useState<Outcome | ''>('');
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const attempt = attempts.at(-1);
  function record(next: Attempt) {
    setAttempts((old) => [...old.filter((a) => a.receipt.id !== next.receipt.id), next]);
  }
  const [message, notice] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const returnToBoard = useRef(false);
  const open = screen !== null;
  const available = standard(board) && !!(side.ships.length || count(board));
  const offered = available && outcome !== 'practice';
  function update(patch: Partial<Side>) {
    dispatch({ type: 'side', patch });
  }
  function close() {
    show(null);
  }
  useEffect(() => {
    const el = dialog.current;
    if (!el || !open) return;
    el.showModal();
    const target = opener.current;
    // Keep the browser's Back action inside the match on first dismissal.
    const marker = 'seaBattleDialog';
    let pushed = false;
    try {
      window.history.pushState({ [marker]: true }, '');
      pushed = true;
    } catch {
      /* embedded browser */
    }
    const back = () => show(null);
    const contain = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const controls = [
        ...el.querySelectorAll<HTMLElement>(
          'button:enabled,input:enabled,select:enabled,summary,[tabindex="0"]',
        ),
      ].filter((c) => c.tabIndex >= 0 && c.getClientRects().length);
      const first = controls[0],
        last = controls.at(-1);
      if (
        e.shiftKey &&
        (document.activeElement === first || document.activeElement === el.querySelector('h2'))
      ) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    };
    el.addEventListener('keydown', contain);
    window.addEventListener('popstate', back);
    return () => {
      el.removeEventListener('keydown', contain);
      window.removeEventListener('popstate', back);
      const popDialog = pushed && window.history.state?.[marker];
      el.close();
      if (returnToBoard.current) {
        returnToBoard.current = false;
        // Explicitly returning to play should reveal the selected square, even
        // when history restores a scroll position far below the board.
        const cell = document.querySelector<HTMLElement>('.play-area .cell[tabindex="0"]');
        cell?.focus({ preventScroll: true });
        const reveal = () => {
          if (!cell || document.activeElement !== cell) return;
          const board = cell.closest('.board')!;
          const area = cell.closest('.play-area')!;
          const top = area.getBoundingClientRect().top;
          const bottom = board.getBoundingClientRect().bottom;
          if (top >= 0 && bottom <= innerHeight) return;
          if (bottom - top <= innerHeight) area.scrollIntoView({ block: 'start' });
          else cell.scrollIntoView({ block: 'nearest' });
        };
        if (popDialog) window.addEventListener('popstate', () => requestAnimationFrame(reveal), { once: true });
        reveal();
      } else target?.focus();
      if (popDialog) window.history.back();
    };
  }, [open]);
  useEffect(() => {
    if (screen) {
      dialog.current?.scrollTo(0, 0);
      dialog.current?.querySelector('h2')?.focus();
    }
  }, [screen]);
  function finish(value: Outcome) {
    dispatch({ type: 'finish', outcome: value });
    let skip = false;
    try {
      skip = localStorage.getItem(quiet) === 'yes';
    } catch {
      /* preferences unavailable */
    }
    show(!localAPI() || skip || !available || value === 'practice' ? 'summary' : 'invite');
  }
  return (
    <section
      className="match-tools"
      aria-label="Optional match tools"
      onClickCapture={(e) => {
        if (!open && e.target instanceof HTMLElement) opener.current = e.target.closest('button');
      }}
    >
      <div className="section-heading">
        <button disabled={disabled} onClick={() => show('fleet')}>
          {side.ships.length ? 'My fleet · ' + side.ships.length + '/10' : 'Set up my fleet'}
        </button>
        <button
          disabled={disabled}
          onClick={() => {
            select('');
            show(outcome ? 'summary' : 'end');
          }}
        >
          {outcome ? 'Match summary' : 'End match'}
        </button>
      </div>
      {!side.ships.length && !side.started && !outcome && (
        <p className="muted">Optional · Save your fleet while you can still see it in GamePigeon.</p>
      )}
      {!outcome && <Counter side={side} update={update} />}
      {outcome && <p>Ended · {outcome}. Editing the board reopens this match.</p>}
      {localAPI() && (
        <details>
          <summary>Research receipts</summary>
          {attempt && (
            <>
              <p>
                Keep this private before you close the tab or change matches. It can remove a submission even
                after a lost response.
              </p>
              {attempts.map((a, i) => (
                <SaveReceipt key={a.receipt.id} receipt={a.receipt} index={i + 1} />
              ))}
            </>
          )}
          <button onClick={() => show('withdraw')}>Withdraw contribution</button>
        </details>
      )}
      {message && <p role="status">{message}</p>}
      <dialog
        ref={dialog}
        aria-labelledby="tool-heading"
        onCancel={(e) => {
          e.preventDefault();
          close();
        }}
      >
        {screen && (
          <>
            <div className="section-heading">
              <h2 tabIndex={-1} id="tool-heading">
                {titles[screen]}
              </h2>
              <button
                aria-label={screen === 'fleet' ? undefined : 'Close dialog'}
                onClick={() => {
                  returnToBoard.current = screen === 'fleet';
                  close();
                }}
              >
                {screen === 'fleet' ? 'Back to game' : 'Close'}
              </button>
            </div>
            {screen === 'fleet' && <Defense side={side} update={update} />}
            {screen === 'end' && (
              <>
                <p>Keep a local summary. You can return to play or correct your board at any time.</p>
                <label>
                  Outcome
                  <select value={answer} onChange={(e) => select(e.target.value as Outcome)}>
                    <option value="">Choose outcome</option>
                    {['won', 'lost', 'abandoned', 'practice', 'unknown'].map((o) => (
                      <option key={o} value={o}>
                        {o === 'practice' ? 'Practice / test' : o}
                      </option>
                    ))}
                  </select>
                </label>
                <button className="primary" disabled={!answer} onClick={() => answer && finish(answer)}>
                  Finish match
                </button>
              </>
            )}
            {screen === 'summary' && (
              <>
                <p>
                  Outcome · {outcome}. {count(board)} shots recorded · {board.sunk.length} ships sunk.
                </p>
                <p>
                  My fleet · {side.ships.length ? side.ships.length + '/10' : 'Unavailable'}. Opponent shots ·{' '}
                  {side.opponent === null ? 'Not tracked' : side.opponent + ' (' + side.precision + ')'}.
                </p>
                {offered && <button onClick={() => show('review')}>Contribute match</button>}
                {!offered && (
                  <p>
                    {outcome === 'practice'
                      ? 'Practice stays local.'
                      : 'Research needs a standard match with at least one recorded board.'}
                  </p>
                )}
                <button onClick={exportGame}>Export my game</button>
                <button
                  onClick={() => {
                    dispatch({ type: 'finish', outcome: null });
                    close();
                  }}
                >
                  Resume match
                </button>
              </>
            )}
            {screen === 'invite' && (
              <>
                <p>
                  We study how people place ships and search. Sharing is optional. Your game stays here unless
                  you choose to submit.
                </p>
                <button className="primary" onClick={() => show('review')}>
                  Review contribution
                </button>
                <button onClick={close}>Not now</button>
                <button
                  onClick={() => {
                    try {
                      localStorage.setItem(quiet, 'yes');
                    } catch {
                      notice('Could not save your preference.');
                    }
                    close();
                  }}
                >
                  Don't ask again
                </button>
              </>
            )}
            {screen === 'review' && (
              <Review
                key={JSON.stringify([match, props.strategy, props.budget])}
                props={props}
                attempts={attempts}
                record={record}
              />
            )}
            {screen === 'withdraw' && (
              <Withdrawal
                receipt={attempt?.receipt}
                forget={(r) =>
                  setAttempts((old) =>
                    old.filter((a) => a.receipt.secret !== r.secret || a.receipt.id !== r.id),
                  )
                }
              />
            )}
          </>
        )}
      </dialog>
    </section>
  );
}
