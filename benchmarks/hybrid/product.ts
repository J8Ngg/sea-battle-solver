import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { chromium, devices, webkit } from 'playwright';
import { preview } from 'vite';
import { solve } from '../../src/engine/solver';
import { newGame } from '../../src/engine/types';
import { quantile } from '../statistics';
import { decide } from './policy';
import fixtures from './fixtures.json';

const base = process.env.VITE_BASE_PATH || '/sea-battle-solver/';
const out = process.argv[2] || 'product-local', baseline = !!process.argv[3];
assert(/^[a-z0-9-]+$/.test(out));
const dir = process.argv[3] || 'dist';
const assets = readdirSync(dir + '/assets').map(file => {
  const content = readFileSync(dir + '/assets/' + file);
  return {file, bytes: content.length, sha256: createHash('sha256').update(content).digest('hex')};
});
const worker = assets.find(x => x.file.startsWith('solver.worker-'));
assert(worker);
const server = await preview({base, build: {outDir:dir}, preview:{host:'127.0.0.1', port:0}, logLevel:'error'});
const address = server.httpServer.address();
assert(address && typeof address !== 'string');
const url = 'http://127.0.0.1:' + address.port + base;
const timings = (values: number[]) => [.5, .95, .99, 1].map(p => +quantile(values,p).toFixed(3));
const results = [];
try {
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch();
    try {
      const page = await browser.newPage({...devices['iPhone 13']});
      await page.addInitScript({content:'globalThis.__name = fn => fn'});
      await page.goto(url);
      await page.waitForSelector('#cell-33.recommended');
      const fixturesMeasured = [];
      for (const [name, state] of Object.entries({opening:newGame(), ...fixtures})) {
        const b = solve(state, {maxMs:Infinity});
        const reference = decide(state, b, baseline ? 'standard' : 'diversity', Infinity);
        const records = await page.evaluate(async ({state, src}) => {
          const rows = [];
          for (let id = 1; id <= 33; id++) {
            const start = performance.now();
            const worker = new Worker(src, {type:'module'});
            try {
              const row = await new Promise<{ms:number, inside:number, cell:number|null, changed:boolean,
                method:string, status:string, certification:string}>((resolve,reject) => {
                const timer = setTimeout(() => reject(Error('worker did not respond')), 6000);
                worker.onerror = () => reject(Error('worker error'));
                worker.onmessage = ({data}) => {
                  clearTimeout(timer);
                  const r = data?.result;
                  if (!r || data.id !== id || data.error) return reject(Error('unexpected reply'));
                  resolve({ms: performance.now() - start, inside:r.elapsedMs, cell:r.recommendation,
                    changed:!!r.balanced, method:r.method, status:r.status, certification:r.certification});
                };
                worker.postMessage({id,state,options:{strategy:'hit', maxNodes:8000, maxMs:700}});
              });
              if (id > 3) rows.push(row);
            } finally { worker.terminate(); }
          }
          return rows;
        }, {state, src: new URL('assets/' + worker.file, url).href});
        let fallback = 0;
        for (const r of records) {
          assert(r.status === b.status && r.method === b.method && r.certification === b.certification);
          if (reference.reason === 'sample' && !r.changed && r.inside >= 48 && r.cell === b.recommendation) fallback++;
          else assert(r.cell === reference.cell && r.changed === (reference.reason === 'sample'), name);
        }
        fixturesMeasured.push({name, expected:reference.cell, n:records.length, fallback,
          changed:records.filter(r=>r.changed).length, roundTrip:timings(records.map(x=>x.ms)),
          inside:timings(records.map(x=>x.inside))});
      }
      // Exercise a real React state change, worker startup and post-reply frame for each edit.
      await page.locator('#cell-0').tap();
      await page.getByRole('button', {name:'Miss',exact:true}).tap();
      const miss = baseline ? 'D4' : 'A8';
      await page.waitForFunction(text => document.querySelector('.next-coordinate')?.textContent === text, miss);
      const ui = await page.evaluate(async miss => {
        const frames: number[] = [], edit: number[] = [];
        const frame = () => new Promise<number>(resolve => requestAnimationFrame(resolve));
        let last = await frame();
        for (let i = 0; i < 60; i++) {
          const undo = i % 2 === 0;
          const start = performance.now();
          document.querySelector<HTMLButtonElement>(undo ? '[aria-label="Undo"]' : '[aria-label="Redo"]')!.click();
          do {
            const t = await frame();
            frames.push(t - last);
            last = t;
            if (performance.now() - start > 3000) throw Error('UI did not settle');
          } while (!document.querySelector('.cell.unknown.recommended') ||
              document.querySelector('.next-coordinate')?.textContent !== (undo ? 'D4' : miss) ||
              !!document.querySelector('#cell-0.miss') === undo);
          edit.push(performance.now() - start);
        }
        return {frames, edit};
      }, miss);
      results.push({browser:engine.name(), version:browser.version(), fixtures:fixturesMeasured,
        ui:{frames:ui.frames.length, frameInterval:timings(ui.frames), over50ms:ui.frames.filter(x=>x>50).length,
          edits:ui.edit.length, editToFrame:timings(ui.edit)}});
      console.log(engine.name(), Math.max(...fixturesMeasured.map(f=>f.roundTrip[1])), results.at(-1)!.ui);
    } finally { await browser.close(); }
  }
} finally { await server.close(); }
writeFileSync('benchmarks/results/conservative-hybrid/' + out + '.json',
  JSON.stringify({baseline, base, assets, percentiles:['p50','p95','p99','max'], results}, null, 2) + '\n', {flag:'wx'});
assert(results.every(r=>r.fixtures.every(f=>f.roundTrip[1]<=100)));
