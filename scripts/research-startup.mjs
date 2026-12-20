// Local built directories only. Fresh browser contexts, alternating order.
// Measure time to the first painted recommendation, not network latency.
import { chromium, webkit, devices } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';
const base = '/sea-battle-solver/';
const baseline = process.argv[2];
if (!baseline) throw Error('Pass a directory containing the baseline dist');
const servers = [];
async function serve(root) {
  const server = createServer(async (req, res) => {
    try {
      if (!req.url.startsWith(base) || req.url.includes('..')) throw Error();
      const file = req.url.slice(base.length) || 'index.html';
      const mime = {
        html: 'text/html',
        js: 'application/javascript',
        css: 'text/css',
        webmanifest: 'application/manifest+json',
        png: 'image/png',
        svg: 'image/svg+xml',
      }[file.split('.').at(-1)];
      const buf = await readFile(join(root, file));
      res.writeHead(200, { 'content-type': mime }).end(buf);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  servers.push(server);
  return 'http://127.0.0.1:' + server.address().port + base;
}
const roots = { baseline: await serve(baseline), candidate: await serve('dist') };
const stats = (values) => {
  values.sort((a, b) => a - b);
  return { median: (values[4] + values[5]) / 2, p90: values[8], max: values[9] };
};
try {
  for (const engine of [chromium, webkit]) {
    const b = await engine.launch();
    try {
      const rows = { baseline: [], candidate: [] };
      for (let i = 0; i < 10; i++)
        for (const label of i % 2 ? ['baseline', 'candidate'] : ['candidate', 'baseline']) {
          const p = await b.newPage({ ...devices['iPhone 13'] });
          const errors = [],
            external = [];
          p.on('pageerror', (e) => errors.push(e.message));
          p.on('console', (m) => {
            if (m.type() === 'error') errors.push(m.text());
          });
          p.on('request', (r) => {
            if (!r.url().startsWith(roots[label])) external.push(r.url());
          });
          await p.addInitScript(() => {
            window.cls = PerformanceObserver.supportedEntryTypes.includes('layout-shift') ? 0 : null;
            if (window.cls !== null)
              new PerformanceObserver((list) => {
                for (const e of list.getEntries()) if (!e.hadRecentInput) window.cls += e.value;
              }).observe({ type: 'layout-shift', buffered: true });
            const tick = () => {
              const board = document.querySelector('.board');
              if (board && !window.boardTime) window.boardTime = performance.now();
              if (document.querySelector('#cell-33.recommended')) window.readyTime = performance.now();
              else requestAnimationFrame(tick);
            };
            requestAnimationFrame(tick);
          });
          await p.goto(roots[label]);
          await p.waitForFunction(() => !!window.readyTime);
          await p.evaluate(async () => {
            await navigator.serviceWorker.ready;
          });
          await p.waitForTimeout(250);
          const item = await p.evaluate(() => ({
            board: window.boardTime,
            ready: window.readyTime,
            cls: window.cls,
            top: document.querySelector('.board').getBoundingClientRect().top,
          }));
          rows[label].push(item);
          if (process.env.DEMO_SCREENSHOTS && label === 'candidate' && i === 0) {
            await p.screenshot({
              path: process.env.DEMO_SCREENSHOTS + '/' + engine.name() + '-opening.png',
              scale: 'css',
            });
            await p.getByRole('button', { name: 'Set up my fleet' }).tap();
            await p.locator('#own-0').tap();
            await p.locator('#own-3').tap();
            await p.screenshot({
              path: process.env.DEMO_SCREENSHOTS + '/' + engine.name() + '-setup.png',
              scale: 'css',
            });
          }
          assert.deepEqual(errors, []);
          assert.deepEqual(external, []);
          await p.close();
        }
      for (const [label, data] of Object.entries(rows)) {
        console.log(
          JSON.stringify({
            browser: engine.name(),
            label,
            n: data.length,
            board: stats(data.map((x) => x.board)),
            ready: stats(data.map((x) => x.ready)),
            maxCLS: data[0].cls === null ? null : Math.max(...data.map((x) => x.cls)),
            top: [...new Set(data.map((x) => x.top))],
          }),
        );
      }
    } finally {
      await b.close();
    }
  }
} finally {
  for (const s of servers) s.close();
}
