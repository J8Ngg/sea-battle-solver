import type { GameState, Strategy } from '../engine/types';
import { count, groups, provenance, snapshot, standard, type Frame, type Payload } from './model';

export interface Choices {
  offense: boolean;
  defense: boolean;
  metrics: boolean;
}
export function project(
  board: GameState,
  match: Frame,
  choices: Choices,
  strategy: Strategy,
  budget: number,
  synthetic: boolean,
): Payload | null {
  const { side, outcome, trace, source } = match;
  if (!outcome || outcome === 'practice' || !standard(board)) return null;
  const payload: Payload = {
    schema: 1,
    notice: 'pilot-1',
    build: 'journal-1',
    rules: 'standard-10',
    synthetic,
    adult: true,
    permission: true,
    consent: true,
    outcome,
    source,
  };
  if (choices.offense && count(board))
    payload.offense = {
      ...snapshot(board),
      complete: board.sunk.length === 10,
      trace,
      history: provenance(source, trace),
      reviewStrategy: strategy,
      reviewBudget: budget,
    };
  if (choices.defense && side.ships.length)
    payload.defense = {
      ships: groups(side.ships),
      complete: side.ships.length === 10,
      phase: side.phase,
      corrected: side.corrected,
    };
  if (choices.metrics) payload.metrics = { opponent: side.opponent, precision: side.precision };
  return payload.offense || payload.defense ? payload : null;
}
// This release candidate has no remote target. Test mode cannot be enabled by a URL or saved preference.
export function localAPI() {
  return import.meta.env.VITE_SYNTHETIC_PILOT === '1' && location.hostname === '127.0.0.1'
    ? 'http://127.0.0.1:8787/v1/contributions'
    : '';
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
  const api = localAPI();
  if (!api) throw Error('Submission is disabled.');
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
      body: JSON.stringify(payload ? { ...receipt, payload } : receipt),
      signal: controller.signal,
    });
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
