// Optional axe tool path keeps accessibility tooling out of the player bundle.
import { chromium, webkit, devices } from 'playwright';
import { preview } from 'vite';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';
const [axe, out, build = 'dist'] = process.argv.slice(2);
if (!axe || !out) throw Error('Pass a local axe.min.js and a new results directory');
mkdirSync(out, { mode: 0o700 });
const host = '127.0.0.1',
  port = 4191;
const server = await preview({
  build: { outDir: resolve(build) },
  preview: { host, port, strictPort: true },
  logLevel: 'error',
});
const rows = [];
try {
  for (const engine of [chromium, webkit]) {
    const b = await engine.launch();
    try {
      for (const [width, height, colorScheme] of [
        [320, 568, 'light'],
        [568, 320, 'dark'],
        [390, 844, 'dark'],
        [1366, 768, 'light'],
      ]) {
        const tag = engine.name() + '-' + width + 'x' + height;
        const mobile = width < 1000;
        const p = await b.newPage({
          ...(mobile ? devices[engine === webkit ? 'iPhone 13' : 'Pixel 7'] : {}),
          viewport: { width, height },
          screen: { width, height },
          colorScheme,
        });
        p.setDefaultTimeout(12000);
        await p.goto('http://' + host + ':' + port + '/sea-battle-solver/');
        await p.locator('#cell-33.recommended').waitFor();
        await p.addScriptTag({ path: axe });
        const click = (name) => p.getByRole('button', { name, exact: true }).click();
        const dialog = p.getByRole('dialog');
        await click('Set up my fleet');
        const check = async (state) => {
          const result = await p.evaluate(async () => {
            const d = document.querySelector('dialog');
            const report = await window.axe.run(d, {
              runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
              resultTypes: ['violations', 'incomplete'],
            });
            const trim = (v) =>
              v.map((row) => ({
                id: row.id,
                nodes: row.nodes.length,
                first: row.nodes[0]?.target,
                help: row.nodes[0]?.failureSummary,
              }));
            return {
              axe: report.testEngine.version,
              violations: trim(report.violations),
              incomplete: trim(report.incomplete),
              overflow: d.scrollWidth - d.clientWidth,
            };
          });
          rows.push({ tag, state, ...result });
          console.log(
            tag,
            state,
            JSON.stringify(result.violations.map((r) => r.id)),
            'overflow',
            result.overflow,
          );
          writeFileSync(join(out, 'axe.json'), JSON.stringify(rows, null, 2));
        };
        await check('empty');
        await p.locator('#own-0').click();
        await click('Confirm ship');
        await p.locator('#own-14').click();
        await check('invalid');
        await click('Cancel');
        await click('Large coordinate controls');
        await p.getByLabel('Fleet Row').selectOption({ label: 'J' });
        await p.getByLabel('Fleet Column').selectOption({ label: '10' });
        await click('Choose J10');
        await check('picker');
        await p.screenshot({ path: join(out, tag + '-picker.png'), scale: 'css' });
        await p.evaluate(() => (document.documentElement.style.fontSize = '200%'));
        await check('zoom');
        await dialog.evaluate((d) => d.scrollTo(0, 0));
        await p.screenshot({ path: join(out, tag + '-zoom.png'), scale: 'css' });
        await p.close();
      }
    } finally {
      await b.close();
    }
  }
  assert(rows.every((row) => row.violations.length === 0 && row.overflow <= 1));
} finally {
  await server.close();
}
