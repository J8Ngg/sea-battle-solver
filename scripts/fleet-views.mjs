// Capture an existing local static build. No driver contacts the public site.
import { chromium, webkit, devices } from 'playwright';
import { preview } from 'vite';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import assert from 'node:assert/strict';
import fixtureShips from './fixture-fleet.json' with { type: 'json' };

const [build, out] = process.argv.slice(2);
if (!build || !out) throw Error('Pass built dist and a new screenshot directory.');
mkdirSync(out, { mode: 0o700 });
const host = '127.0.0.1',
  port = Number(process.env.VIEW_PORT || 4189);
const server = await preview({
  build: { outDir: resolve(build) },
  preview: { host, port, strictPort: true },
  logLevel: 'error',
});
const url = 'http://' + host + ':' + port + '/sea-battle-solver/';
const rows = [];
const cases = [
  [320, 568],
  [375, 667],
  [390, 844],
  [430, 932],
  [412, 915],
];
const desktop = [[1366, 768]];
const rect = (el) => {
  const { x, y, width, height } = el.getBoundingClientRect();
  return [x, y, width, height].map((n) => Math.round(n * 10) / 10);
};

async function capture(b, engine, w, h, theme, touch) {
  const mode = touch ? (engine === webkit ? 'ios' : 'android') : 'desktop-' + engine.name();
  const tag = [mode, w + 'x' + h, theme].join('-');
  const viewport = { width: w, height: h };
  const p = await b.newPage({
    ...(touch ? devices[engine === webkit ? 'iPhone 13' : 'Pixel 7'] : {}),
    screen: viewport,
    viewport,
    colorScheme: theme,
  });
  p.setDefaultTimeout(12000);
  const calls = [],
    errors = [];
  p.on('request', (r) => {
    if (!r.url().startsWith(url) || r.method() !== 'GET') calls.push(r.url());
  });
  p.on('pageerror', (e) => errors.push(e.message));
  const shot = async (label) => {
    // Let the browser finish its native tap indication before taking a still.
    await p.waitForTimeout(155);
    return p.screenshot({ path: join(out, tag + '-' + label + '.png'), scale: 'css', animations: 'disabled' });
  };
  const btn = (name) => p.getByRole('button', { name, exact: true });
  const act = (l) => (touch ? l.tap() : l.click());
  const own = (n) => p.locator('#own-' + n);
  const dialog = p.getByRole('dialog');
  try {
    await p.goto(url, { waitUntil: 'domcontentloaded' });
    await p.locator('#cell-33.recommended').waitFor();
    await p.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    const offense = await p.locator('.board').evaluate(rect);
    await shot('opening');
    await act(btn('Set up my fleet'));
    await dialog.waitFor();
    const grid = await dialog.locator('.board').evaluate(rect);
    const cell = await own(0).evaluate(rect);
    const modal = await dialog.evaluate(rect);
    const scroll = () => dialog.evaluate((d) => d.scrollTop);
    const overflow = () =>
      dialog.evaluate((d) =>
        Math.max(d.scrollWidth - d.clientWidth, document.documentElement.scrollWidth - innerWidth),
      );
    let over = await overflow();
    const start = await scroll();
    await shot('empty');
    await act(own(0));
    await act(own(3));
    const action = await btn('Confirm ship').evaluate(rect);
    const top = await scroll();
    const allVisible = await dialog.evaluate((d) => {
      const r = d.getBoundingClientRect();
      return [...d.querySelectorAll('.board, .placement-actions')].every((e) => {
        const x = e.getBoundingClientRect();
        return x.top >= r.top - 1 && x.bottom <= r.bottom + 1 && x.left >= r.left - 1 && x.right <= r.right + 1;
      });
    });
    over = Math.max(over, await overflow());
    await shot('draft');
    await act(btn('Confirm ship'));
    await act(own(14));
    await act(own(16));
    await dialog.getByRole('alert').waitFor();
    over = Math.max(over, await overflow());
    await shot('error');
    await act(btn('Cancel'));
    const improved = !!(await btn('Rotate').count());
    if (improved) {
      await act(own(1));
      await act(btn('Rotate'));
      await shot('rotate');
      await act(btn('Cancel'));
    }
    let taps = 0,
      scrolls = 0,
      previous = await scroll();
    if (theme === 'light' && (w < h || !touch || h === 320 || h === 390)) {
      await act(own(0));
      await act(btn('Remove ship'));
      await p.evaluate(() => {
        window.fleetClicks = 0;
        document.querySelector('dialog').addEventListener('click', () => window.fleetClicks++, true);
      });
      previous = await scroll();
      const count = async (target) => {
        await act(target);
        const offset = await scroll();
        if (Math.abs(offset - previous) > 1) scrolls++;
        previous = offset;
      };
      for (const ship of fixtureShips) {
        await count(own(ship[0]));
        if (ship.length > 1) await count(own(ship.at(-1)));
        await count(btn('Confirm ship'));
      }
      taps = await p.evaluate(() => window.fleetClicks);
      assert.equal(taps, 26);
      await p.getByText(/10\/10 · Complete/).waitFor();
      const saved = await p.evaluate(() => {
        const data = JSON.parse(localStorage.getItem('sea-battle-solver:v1'));
        return data.frames.at(-1).side.ships;
      });
      assert.deepEqual(saved, fixtureShips);
      await shot('complete');
    }
    let fast = 0;
    if (improved && theme === 'light') {
      if (taps) {
        await act(btn('Clear my fleet'));
        await act(btn('Confirm clear fleet'));
      } else {
        await act(own(0));
        await act(btn('Remove ship'));
      }
      await dialog.evaluate((d) => d.scrollTo(0, 0));
      await p.evaluate(() => {
        window.quickClicks = 0;
        document.querySelector('dialog').addEventListener('click', () => window.quickClicks++, true);
      });
      const topBefore = await scroll();
      for (const ship of fixtureShips) {
        await act(own(ship[0]));
        const selected = await dialog
          .locator('.cell.draft')
          .evaluateAll((els) => els.map((el) => Number(el.id.slice(4))));
        assert.deepEqual(selected, ship);
        await act(btn('Confirm ship'));
      }
      fast = await p.evaluate(() => window.quickClicks);
      assert.equal(fast, 20);
      assert.equal(await scroll(), topBefore);
      await p.getByText(/10\/10 · Complete/).waitFor();
      const stored = await p.evaluate(() => {
        const data = JSON.parse(localStorage.getItem('sea-battle-solver:v1'));
        return data.frames.at(-1).side.ships;
      });
      assert.deepEqual(stored, fixtureShips);
      await shot('quick');
    }
    if (improved) {
      assert.equal(over, 0);
      assert(allVisible && cell[2] >= 24, tag);
    }
    await act(btn('Back to game'));
    await p.locator('#cell-33.recommended').waitFor();
    if (improved) {
      await p.waitForFunction(() => !history.state?.seaBattleDialog);
      await shot('return');
      const onBoard = await p.locator('#cell-33').evaluate((el) => {
        const r = el.getBoundingClientRect();
        return document.activeElement === el && r.top >= -1 && r.bottom <= innerHeight + 1;
      });
      assert(onBoard, tag);
    }
    assert.deepEqual(
      await p
        .locator('.board')
        .evaluate(rect)
        .then((r) => r.slice(2)),
      offense.slice(2),
    );
    assert.match(await p.locator('.progress').textContent(), /^0 shots/);
    assert.deepEqual(calls, []);
    assert.deepEqual(errors, []);
    assert.equal(await dialog.count(), 0);
    rows.push({
      tag,
      w,
      h,
      offense,
      grid,
      cell,
      modal,
      action,
      allVisible,
      over,
      start,
      top,
      taps,
      scrolls,
      fast,
    });
    console.log(
      tag,
      'cell',
      cell[2],
      'in view',
      allVisible,
      'overflow',
      over,
      'taps',
      taps,
      'offset changes',
      scrolls,
    );
    writeFileSync(join(out, 'views.json'), JSON.stringify(rows, null, 2));
  } finally {
    await p.close();
  }
}
try {
  for (const engine of [chromium, webkit]) {
    if (process.env.ENGINE && engine.name() !== process.env.ENGINE) continue;
    const b = await engine.launch();
    try {
      for (const [w, h] of [...cases, ...desktop]) {
        if (w === 412 && engine === webkit) continue;
        const touch = w < 1000;
        for (const [width, height] of touch
          ? [
              [w, h],
              [h, w],
            ]
          : [[w, h]]) {
          for (const theme of ['light', 'dark']) await capture(b, engine, width, height, theme, touch);
        }
      }
    } finally {
      await b.close();
    }
  }
  console.log(rows.length, 'screens tested, clipped placement views', rows.filter((x) => !x.allVisible).length);
} finally {
  await server.close();
}
