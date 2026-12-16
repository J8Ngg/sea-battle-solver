import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { solveForWorker } from '../../src/engine/balanced';
import { newGame } from '../../src/engine/types';
import { validReply } from '../../src/workers/protocol';
import { feedback } from '../neutral/boards';
import type { Row } from './game';

const root = 'benchmarks/results/conservative-hybrid/';
const stage = process.argv[2] || 'screen', out = process.argv[3] || 'parity-local';
assert(/^[a-z0-9-]+$/.test(stage) && /^[a-z0-9-]+$/.test(out));
const options = {strategy: 'hit' as const, maxMs: 700, maxNodes: 8000};
const summary = {stage, layouts: 50, decisions: 0, changed: 0, belowLeader: 0, exact: 0, targeting: 0,
  clockFallbacks: 0, discrepancies: 0};
for (let i = 0; i < summary.layouts; i++) {
  const row: Row = JSON.parse(readFileSync(root + stage + '/checkpoints/' + i + '.json', 'utf8'));
  let state = newGame();
  for (const step of row.games.diversity.steps) {
    const actual = solveForWorker(state, options);
    assert(validReply({id: 1, result: actual}, state, options));
    summary.decisions++;
    if (actual.balanced) {
      summary.changed++;
      if (step.leader !== step.cell) summary.belowLeader++;
    }
    if (step.reason === 'exact') summary.exact++;
    if (state.hits.length) summary.targeting++;
    if (step.reason === 'sample' && !actual.balanced && actual.recommendation === step.base && actual.elapsedMs >= 48) {
      summary.clockFallbacks++;
    } else if (actual.recommendation !== step.cell || !!actual.balanced !== (step.reason === 'sample') ||
        (actual.method === 'Exact') !== (step.reason === 'exact')) summary.discrepancies++;
    // Follow the archived evidence even if the device clock expires.
    state = feedback(state, row.ships, step.cell);
  }
  assert.equal(solveForWorker(state, options).status, 'complete');
}
console.log(summary);
writeFileSync(root + out + '.json', JSON.stringify(summary, null, 2) + '\n', {flag: 'wx'});
assert.equal(summary.discrepancies, 0);
