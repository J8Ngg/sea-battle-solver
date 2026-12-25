import { useState } from 'react';
import type { Props } from './MatchTools';
import {
  canSubmit,
  contact,
  downloadSelection,
  mode,
  selection,
  synthetic,
  newReceipt,
  parseReceipt,
  privateText,
  project,
  send,
  type Choices,
  type Receipt,
} from './contribution';
import { ResearchPrivacy } from './Privacy';
import { count } from './model';

export type Attempt = { body: string; receipt: Receipt; accepted: boolean };
function Check({
  label,
  value,
  change,
  disabled = false,
}: {
  label: string;
  value: boolean;
  change: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label className="choice">
      <input type="checkbox" disabled={disabled} checked={value} onChange={(e) => change(e.target.checked)} />
      {label}
    </label>
  );
}
function download(r: Receipt) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([privateText(r)], { type: 'text/plain' }));
  link.download = 'sea-battle-receipt.txt';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
export function Review({
  props,
  attempts,
  record,
  dismiss,
  withdraw,
}: {
  props: Props;
  attempts: Attempt[];
  record: (a: Attempt) => void;
  dismiss: () => void;
  withdraw: (r: Receipt) => void;
}) {
  const { board, match, strategy, budget, disabled } = props;
  const [choices, set] = useState<Choices>({ offense: false, defense: false, metrics: false });
  const [eligible16, age] = useState<boolean>();
  const [status, report] = useState(''),
    [busy, wait] = useState(false);

  const { size, fleet } = board.rules;
  const available = canSubmit();
  const payload = project(board, match, choices, strategy, budget, synthetic);
  const inconsistent =
    choices.metrics &&
    match.outcome === 'lost' &&
    match.side.precision === 'exact' &&
    (match.side.opponent ?? 0) < fleet.reduce((a, b) => a + b, 0);
  const ready = !inconsistent && !!payload && eligible16 === true && available && !disabled;
  const body = JSON.stringify(payload);
  const prior = attempts.find((a) => a.body === body);
  const submitting = available && !prior?.accepted;
  function choose(key: keyof Choices, value: boolean) {
    set({ ...choices, [key]: value });
    age(undefined);
    report('');
  }
  async function submit() {
    if (!ready || !payload || busy || !submitting) return;
    const a = prior ?? { body, receipt: newReceipt(), accepted: false };
    record(a);
    report('');
    wait(true);
    try {
      if (!a.accepted) {
        const error = await send(a.receipt, { ...payload, eligible16: true, consent: true });
        if (error) {
          report(error);
          return;
        }
      }
      record({ ...a, accepted: true });
    } catch (err) {
      report((err as Error).message);
    } finally {
      wait(false);
    }
  }
  const offered = [
    [
      'offense',
      'Offensive board and your shots',
      count(board) ? (board.sunk.length === fleet.length ? 'complete' : 'partial') : 'unavailable',
    ],
    [
      'defense',
      'Defensive layout',
      match.side.ships.length
        ? match.side.ships.length === fleet.length
          ? 'complete'
          : 'partial'
        : 'unavailable',
    ],
    [
      'metrics',
      'Opponent shot count',
      match.side.opponent === null
        ? 'not tracked'
        : String(match.side.opponent) + ' (' + match.side.precision + ')',
    ],
  ] as const;
  return (
    <>
      <p>
        <strong>
          {!available
            ? 'Online submissions are disabled. You can review or export locally.'
            : synthetic
              ? mode === 'local'
                ? 'Local test only. Use made-up games.'
                : 'Cloudflare staging. Use made-up games only.'
              : 'Optional research · Ages 16+'}
        </strong>
      </p>
      <p>
        Choose one or both {size}×{size} boards. Each includes the outcome, source and versions.
      </p>
      {offered.map(([key, label, description]) => (
        <Check
          key={key}
          label={label + ' · ' + description}
          value={choices[key]}
          disabled={busy || description === 'unavailable'}
          change={(v) => choose(key, v)}
        />
      ))}
      {inconsistent && (
        <p role="alert">
          That exact opponent count is too low for a loss. Correct it or leave the count out.
        </p>
      )}
      {payload && (
        <>
          <p>
            Outcome · {payload.outcome} · Source · {payload.source}.{' '}
            {payload.offense && (
              <>
                History · {payload.offense.history} · {payload.offense.trace.length}{' '}
                {payload.offense.trace.length === 1 ? 'entry' : 'entries'} ·{' '}
                {strategy === 'information' ? 'Information gain' : 'Hit search'}, {budget} nodes at
                review.{' '}
              </>
            )}
            {payload.defense && (
              <>
                Fleet · {payload.defense.phase}
                {payload.defense.corrected ? ' · edited' : ''}.{' '}
              </>
            )}
            {payload.metrics && (
              <>
                Opponent shots · {payload.metrics.opponent ?? 'unknown'} ({payload.metrics.precision}).
              </>
            )}
          </p>
          <details>
            <summary>{submitting ? 'Review submission fields' : 'View selected data'}</summary>
            <p>
              0 is A1, {size - 1} is A{size} and {size * size - 1} is {String.fromCharCode(64 + size)}
              {size}. A sink lists the whole ship, then newly entered cells. Their order may be unknown.
              {submitting &&
                ' This shows the payload if you confirm eligibility and submit. A random receipt ID and private code travel separately in the same request.'}
            </p>
            <pre>
              {JSON.stringify(
                submitting ? { ...payload, eligible16: true, consent: true } : selection(payload),
                null,
                2,
              )}
            </pre>
          </details>
          <button disabled={busy} onClick={() => downloadSelection(payload)}>
            Download selected data
          </button>
          <p className="muted">Local copy only. No consent answers, notes or undo history.</p>
        </>
      )}
      {!available && (
        <p>
          Selections stay local. GitHub Pages logs visits, including IP addresses. Keep downloads private.
        </p>
      )}
      {available && <ResearchPrivacy />}
      {submitting && (
        <>
          {inconsistent && (
            <p role="alert">
              That exact opponent count is too low for a loss. Correct it or leave the count out.
            </p>
          )}
          {payload && (
            <fieldset className="age-choice" disabled={busy}>
              <legend>Are you at least 16 years old?</legend>
              <div>
                {[true, false].map((answer) => (
                  <label key={String(answer)} className="choice">
                    <input
                      type="radio"
                      name="eligible16"
                      checked={eligible16 === answer}
                      onChange={() => age(answer)}
                    />
                    {answer ? 'Yes' : 'No'}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          {eligible16 === false && <p role="status">Research is for ages 16 and up. You can keep playing.</p>}
          <button className="primary" disabled={busy} onClick={dismiss}>
            Skip research
          </button>
          <button disabled={!ready || busy} onClick={submit}>
            {busy ? 'Sending…' : 'I consent and submit for research'}
          </button>
        </>
      )}
      {status && <p role="alert">{status}</p>}
      {prior && (
        <p role="status">
          {busy
            ? 'Waiting for confirmation…'
            : prior.accepted
              ? mode === 'local'
                ? 'Contribution stored locally.'
                : 'Contribution stored. Download your private receipt now.'
              : 'Save your private receipt even if confirmation fails.'}
        </p>
      )}
      {prior && (
        <>
          <SaveReceipt receipt={prior.receipt} />
          <button disabled={busy} onClick={() => withdraw(prior.receipt)}>
            Withdraw this contribution
          </button>
        </>
      )}
      {disabled && <p>Resolve the saved game conflict before submitting.</p>}
    </>
  );
}
export function Withdrawal({
  receipt,
  selected,
  forget,
}: {
  receipt?: Receipt;
  selected?: Receipt;
  forget: (r: Receipt) => void;
}) {
  const [text, set] = useState(selected ? privateText(selected) : ''),
    [status, report] = useState(''),
    [busy, wait] = useState(false);
  async function withdraw() {
    const r = parseReceipt(text);
    if (!r || busy) return;
    wait(true);
    report('');
    try {
      const error = await send(r);
      report(
        error ||
          'Request processed. Any matching record was removed. Receipts cannot be checked for a match.',
      );
      if (!error) {
        set('');
        forget(r);
      }
    } catch (err) {
      report((err as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <p>
        {selected ? 'Your selected receipt is filled in.' : 'Paste the private receipt from your download.'}{' '}
        Deletion cannot be undone and does not change this game. We cannot recover lost receipts. This sends
        the receipt {mode === 'local' ? 'to the local test server' : 'to Cloudflare'}. If a submission was
        still pending, repeat deletion once it settles.
        {contact && <> Privacy questions · {contact}.</>}
      </p>
      <label>
        Private receipt
        <input
          type="password"
          autoComplete="off"
          value={text}
          maxLength={100}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      {receipt && !selected && <button onClick={() => set(privateText(receipt))}>Use latest receipt</button>}
      <button disabled={busy || !parseReceipt(text)} onClick={withdraw}>
        Delete contribution
      </button>
      {status && <p role="status">{status}</p>}
    </>
  );
}
export function SaveReceipt({ receipt, index }: { receipt: Receipt; index?: number }) {
  return (
    <button onClick={() => download(receipt)}>Download private receipt{index ? ' ' + index : ''}</button>
  );
}
