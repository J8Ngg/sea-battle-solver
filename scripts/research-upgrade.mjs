// Run after building the default candidate. Pass the 08020af dist as argv[2].
// Test a real v1 shell and save through the transition to the actual v2 release.
import { chromium, webkit, devices } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const path = '/sea-battle-solver/',
  key = 'sea-battle-solver:v1';
let directory = process.argv[2];
if (!directory) throw Error('Pass the original 08020af dist directory');
const mime = {
  html: 'text/html',
  js: 'application/javascript',
  css: 'text/css',
  svg: 'image/svg+xml',
  png: 'image/png',
  webmanifest: 'application/manifest+json',
};
const server = createServer(async (req, res) => {
  try {
    if (!req.url.startsWith(path) || req.url.includes('..')) throw Error();
    const file = req.url.slice(path.length) || 'index.html';
    const body = await readFile(join(directory, file));
    res
      .writeHead(200, {
        'Content-Type': mime[file.split('.').at(-1)],
        'Cache-Control': file === 'sw.js' ? 'no-store' : 'public, max-age=600',
      })
      .end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const url = 'http://127.0.0.1:' + server.address().port + path;
const save = (p) => p.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);
const open = async (p) => {
  await p.goto(url);
  await p.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await p.reload();
  await p.waitForFunction(() => !!navigator.serviceWorker.controller);
};
try {
  for (const engine of [chromium, webkit]) {
    directory = process.argv[2];
    const b = await engine.launch();
    try {
      const ctx = await b.newContext({ ...devices['iPhone 13'] });
      const api = [];
      ctx.on('request', (r) => {
        if (r.url().includes('/v1/')) api.push(r.url());
      });
      const old = await ctx.newPage();
      await open(old);
      await old.locator('#cell-0').tap();
      await old.getByRole('button', { name: 'Miss', exact: true }).tap();
      await old.getByLabel('Heatmap', { exact: true }).check();
      const original = await save(old);
      assert.equal(original.version, 1);
      assert.deepEqual(original.history.present.misses, [0]);
      directory = 'dist';
      await old.evaluate(async () => {
        await (await navigator.serviceWorker.ready).update();
      });
      await old.waitForFunction(async () => !!(await navigator.serviceWorker.ready).waiting);
      await old.reload();
      assert.deepEqual(await save(old), original);
      await old.close();
      const p = await ctx.newPage();
      await p.goto(url + 'icon.svg');
      await p.waitForFunction(async () => {
        const reg = await navigator.serviceWorker.getRegistration();
        return reg?.active?.state === 'activated' && !reg.waiting;
      });
      await p.goto(url);
      await p.locator('#cell-0.miss').waitFor();
      const next = await save(p);
      assert.equal(next.version, 2);
      assert.deepEqual(next.history, original.history);
      const f = next.frames[next.history.past.length];
      assert.equal(f.source, 'legacy');
      assert.deepEqual(f.trace, []);
      assert(await p.getByLabel('Heatmap', { exact: true }).isChecked());
      const click = (name) => p.getByRole('button', { name, exact: true }).tap();
      await click('Set up my fleet');
      await p.locator('#own-0').tap();
      await p.locator('#own-3').tap();
      await click('Confirm ship');
      await click('Back to game');
      await click('Add one opponent shot');
      await ctx.setOffline(true);
      await p.reload();
      await p.locator('#cell-0.miss').waitFor();
      const offline = await save(p);
      const side = offline.frames[offline.history.past.length].side;
      assert.deepEqual(side.ships, [[0, 1, 2, 3]]);
      assert(side.corrected && side.opponent === 1);
      await click('Undo');
      await p.locator('#cell-33.recommended').waitFor();
      await click('Redo');
      await p.locator('#cell-0.miss').waitFor();
      assert.deepEqual(await save(p), offline);
      assert.deepEqual(api, []);
      console.log(
        engine.name(),
        'PASS v1 to v2 actual waiting update, legacy evidence, settings, defense and count offline, undo and redo',
      );
    } finally {
      await b.close();
    }
  }
} finally {
  server.close();
}
