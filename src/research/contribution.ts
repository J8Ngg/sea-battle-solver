import type { Size } from '../engine/modes';
import { endpoint, type Mode } from './targets';
import type { GameState, Strategy } from '../engine/types';
import {
  count,
  groups,
  provenance,
  versionFor,
  snapshot,
  standard,
  validTrace,
  validCount,
  type Frame,
  type Payload,
} from './model';

export interface Choices {
  offense: boolean;
  defense: boolean;
  metrics: boolean;
}
export type Preview = ReturnType<typeof versionFor> &
  Omit<Payload, 'eligible16' | 'consent' | keyof ReturnType<typeof versionFor>>;
export function project(
  board: GameState,
  match: Frame,
  choices: Choices,
  strategy: Strategy,
  budget: number,
  synthetic: boolean,
): Preview | null {
  const { side, outcome, trace, source } = match;
  if (!outcome || outcome === 'practice' || !standard(board)) return null;
  const payload: Preview = {
    ...versionFor(board.rules.size as Size),
    synthetic,
    outcome,
    source,
  };
  if (choices.offense && count(board)) {
    if (!validTrace(trace)) return null;
    payload.offense = {
      ...snapshot(board),
      complete: board.sunk.length === board.rules.fleet.length,
      trace,
      history: provenance(source, trace),
      reviewStrategy: strategy,
      reviewBudget: budget,
    };
  }
  if (choices.defense && side.ships.length)
    payload.defense = {
      ships: groups(side.ships),
      complete: side.ships.length === board.rules.fleet.length,
      phase: side.phase,
      corrected: side.corrected,
    };
  if (choices.metrics) {
    if (!validCount(side.opponent, side.precision, board.rules.size ** 2)) return null;
    payload.metrics = { opponent: side.opponent, precision: side.precision };
  }
  return payload.offense || payload.defense ? payload : null;
}
export const mode = import.meta.env.RESEARCH_MODE as Mode;
export const operator = import.meta.env.RESEARCH_OPERATOR as string;
export const contact = import.meta.env.RESEARCH_CONTACT as string;
export const synthetic = mode === 'local' || mode === 'staging';
export const researchAPI = () =>
  import.meta.env.RESEARCH_MODE === 'off' ? '' : endpoint(mode, location.origin, location.pathname);
export const canSubmit = () => mode !== 'withdraw' && !!researchAPI();

// A private section download is never an attestation or an importable save.
export function selection(p: Preview) {
  const { schema, build, rules, source, outcome, offense, defense, metrics } = p;
  return { schema, build, rules, source, outcome, offense, defense, metrics };
}
export function downloadSelection(p: Preview) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(
    new Blob([JSON.stringify(selection(p), null, 2)], { type: 'application/json' }),
  );
  link.download = 'sea-battle-research-selection.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
export type Receipt = { id: string; secret: string };
export function newReceipt(): Receipt {
  const random = (n: number) =>
    Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, '0')).join('');
  return { id: random(16), secret: random(32) };
}
export function privateText(r: Receipt) {
  return r.id + '.' + r.secret;
}
export function parseReceipt(text: string) {
  if (!/^[a-f0-9]{32}\.[a-f0-9]{64}$/.test(text.trim())) return null;
  const [id, secret] = text.trim().split('.');
  return { id, secret };
}
export async function send(receipt: Receipt, payload?: Payload) {
  const api = researchAPI();
  if (
    !api ||
    (payload &&
      (!canSubmit() ||
        payload.synthetic !== synthetic ||
        payload.eligible16 !== true ||
        payload.consent !== true))
  )
    throw Error('Submission is disabled.');
  if (!navigator.onLine) throw Error('Offline. Keep your game and try again online.');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(api + (payload ? '' : '/delete'), {
      method: 'POST',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
      redirect: 'error',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: receipt.id, secret: receipt.secret, payload }),
      signal: controller.signal,
    });
    if (payload && response.status === 503)
      return 'Submissions are unavailable. Keep your receipt and game. Nothing will retry automatically.';
    if (response.status === 429) return 'Intake limit reached. Keep your receipt and try later.';
    if (response.status === 409) return 'This receipt is closed or already in use. No new match was added.';
    if (response.status === 422 || response.status === 400)
      return 'Check the layout, outcome and shot totals before trying again.';
    if (response.status !== 200 || (await response.json()).result !== (payload ? 'stored' : 'processed'))
      throw Error();
    return '';
  } catch {
    throw Error('No confirmation. The request may have arrived. Keep your receipt and retry manually.');
  } finally {
    clearTimeout(timeout);
  }
}
