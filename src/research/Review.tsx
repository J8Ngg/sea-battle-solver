import { useState } from 'react';
import type { Props } from './MatchTools';
import {
  localAPI,
  newReceipt,
  parseReceipt,
  privateText,
  project,
  send,
  type Choices,
  type Receipt,
} from './contribution';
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
}: {
  props: Props;
  attempts: Attempt[];
  record: (a: Attempt) => void;
}) {
  const { board, match, strategy, budget, disabled, exportGame } = props;
  const [choices, set] = useState<Choices>({ offense: false, defense: false, metrics: false });
  const [adult, age] = useState(false),
    [permission, allow] = useState(false),
    [consent, agree] = useState(false);
  const [status, report] = useState(''),
    [busy, wait] = useState(false);

  const available = !!localAPI();
  const payload = project(board, match, choices, strategy, budget, true);
  const ready = !!payload && adult && permission && consent && available && !disabled;
  const body = JSON.stringify(payload);
  const prior = attempts.find((a) => a.body === body);
  function choose(key: keyof Choices, value: boolean) {
    set({ ...choices, [key]: value });
    age(false);
    allow(false);
    agree(false);
    report('');
  }
  async function submit() {
    if (!ready || !payload || busy) return;
    const a = prior ?? { body, receipt: newReceipt(), accepted: false };
    record(a);
    report('');
    wait(true);
    try {
      if (!a.accepted) {
        const error = await send(a.receipt, payload);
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
      'Offensive board and history',
      count(board) ? (board.sunk.length === 10 ? 'complete' : 'partial') : 'unavailable',
    ],
    [
      'defense',
      'Defensive layout',
      match.side.ships.length ? (match.side.ships.length === 10 ? 'complete' : 'partial') : 'unavailable',
    ],
    [
      'metrics',
      'Opponent shots and precision',
      match.side.opponent === null ? 'not tracked' : String(match.side.opponent),
    ],
  ] as const;
  return (
    <>
      <p>
        <strong>
          {available
            ? 'Local synthetic demo only. Use made-up games.'
            : 'Online submissions are disabled. You can review or export locally.'}
        </strong>
      </p>
      <p>
        Choose at least one board. Outcome, source and versions accompany it. Offensive settings reflect review
        time. Cell 0 is A1, 9 is A10 and 99 is J10. A sink lists the whole ship and newly entered cells, which
        may have unknown order.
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
      {payload && (
        <p>
          Outcome · {payload.outcome} · Source · {payload.source}.{' '}
          {payload.offense && (
            <>
              History · {payload.offense.history} · {payload.offense.trace.length} entries · {strategy},{' '}
              {budget} nodes.{' '}
            </>
          )}
          {payload.defense && <>Fleet · {payload.defense.phase}. </>}Standard 10 × 10 · journal-1 · pilot-1.
        </p>
      )}
      {payload && (
        <details>
          <summary>Data to share</summary>
          <pre>{JSON.stringify({ ...payload, adult, permission, consent }, null, 2)}</pre>
        </details>
      )}
      <p>
        We study placements and search patterns in aggregate. Only the project owner may analyze raw records.
        The demo sends selections only to local Cloudflare emulation. A future pilot would send the selection
        and a random receipt to Cloudflare, which may process IP addresses and network logs. This is not
        anonymous.
      </p>
      <p>
        Keep the receipt private. Use Withdraw contribution with it to delete live data early. Without it we may
        be unable to locate your contribution. Proposed limits are 180 days for records, 14 for review and up to
        7 more for provider recovery copies. Published aggregate results may remain.
      </p>
      <p>
        Skip if anyone’s age or permission is uncertain. No names or account needed. Changing sections resets
        permission.
      </p>
      {available && (
        <>
          <Check label="I am 18 or older and eligible." value={adult} disabled={busy} change={age} />
          <Check
            label="The other player is an adult and agreed to this sharing."
            value={permission}
            disabled={busy}
            change={allow}
          />
          <Check
            label="I consent to research use of the selected data."
            value={consent}
            disabled={busy}
            change={agree}
          />
        </>
      )}
      {available && !prior?.accepted && (
        <button className="primary" disabled={!ready || busy} onClick={submit}>
          {busy ? 'Sending…' : 'Submit research contribution'}
        </button>
      )}
      {prior && <SaveReceipt receipt={prior.receipt} />}
      {status && <p role="alert">{status}</p>}
      {prior && (
        <p role="status">
          {busy
            ? 'Waiting for confirmation…'
            : prior.accepted
              ? 'Contribution stored locally.'
              : 'Save your private receipt even if confirmation fails.'}
        </p>
      )}
      {disabled && <p>Resolve the saved game conflict before submitting.</p>}
      <button disabled={busy} onClick={exportGame}>
        Export my game
      </button>
    </>
  );
}
export function Withdrawal({ receipt, forget }: { receipt?: Receipt; forget: (r: Receipt) => void }) {
  const [text, set] = useState(''),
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
        error || 'Request processed. Any matching record was removed. Receipts cannot be checked for a match.',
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
        Paste the private receipt from your download. Deletion cannot be undone and does not change this game.
        We cannot recover lost receipts.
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
      {receipt && <button onClick={() => set(privateText(receipt))}>Use latest receipt</button>}
      <button disabled={busy || !parseReceipt(text)} onClick={withdraw}>
        Delete contribution
      </button>
      {status && <p role="status">{status}</p>}
    </>
  );
}
export function SaveReceipt({ receipt, index }: { receipt: Receipt; index?: number }) {
  return <button onClick={() => download(receipt)}>Download private receipt{index ? ' ' + index : ''}</button>;
}
