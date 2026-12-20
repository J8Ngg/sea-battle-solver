// Measure input counts against actual static builds and verify the stored fleet every time.
import { chromium, webkit, devices } from 'playwright';
import { preview } from 'vite';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { writeFileSync } from 'node:fs';
import fixtureShips from './fixture-fleet.json' with { type: 'json' };

const [original, current, output] = process.argv.slice(2);
if (!output) throw Error('Pass the original endpoint build, candidate build and results filename.');
const layouts = { fixture: fixtureShips };
for (let i = 1; i < 4; i++) {
  const previous = Object.values(layouts).at(-1);
  layouts['clockwise' + 90 * i] = previous.map((ship) =>
    ship.map((c) => (c % 10) * 10 + 9 - Math.floor(c / 10)).sort((a, b) => a - b),
  );
}
const results = [];
const center = async (target) => {
  const { x, y, width, height } = await target.boundingBox();
  return { x: x + width / 2, y: y + height / 2 };
};
async function measure(browser, engine, url, method, layout, ships) {
  const p = await browser.newPage({
    ...devices[engine === webkit ? 'iPhone 13' : 'Pixel 7'],
    viewport: { width: 390, height: 844 },
    screen: { width: 390, height: 844 },
  });
  p.setDefaultTimeout(10000);
  const button = (name) => p.getByRole('button', { name, exact: true });
  const own = (c) => p.locator('#own-' + c);
  const draft = () =>
    p.locator('dialog .cell.draft').evaluateAll((els) => els.map((el) => Number(el.id.slice(4))));
  const client = engine === chromium ? await p.context().newCDPSession(p) : null;
  const drag = async (first, last) => {
    const a = await center(own(first)),
      b = await center(own(last));
    if (client) {
      const fire = (type, touchPoints) => client.send('Input.dispatchTouchEvent', { type, touchPoints });
      await fire('touchStart', [a]);
      for (let i = 1; i <= 6; i++)
        await fire('touchMove', [{ x: a.x + ((b.x - a.x) * i) / 6, y: a.y + ((b.y - a.y) * i) / 6 }]);
      await fire('touchEnd', []);
    } else {
      await p.mouse.move(a.x, a.y);
      await p.mouse.down();
      await p.mouse.move(b.x, b.y, { steps: 6 });
      await p.mouse.up();
    }
  };
  try {
    await p.goto(url);
    await p.locator('#cell-33.recommended').waitFor();
    await button('Set up my fleet').tap();
    await p.getByRole('dialog').evaluate((el) => {
      window.inputs = [];
      el.addEventListener('pointerdown', (e) => window.inputs.push(e.pointerType), true);
    });
    if (method === 'drag') await button('Drag').tap();
    let second = 0;
    for (const ship of ships) {
      if (method === 'drag' && ship.length > 1) await drag(ship[0], ship.at(-1));
      else {
        await own(ship[0]).tap();
        if (ship.length > 1 && (method === 'endpoints' || (await draft()).join() !== ship.join())) {
          await own(ship.at(-1)).tap();
          second++;
        }
      }
      assert.deepEqual(await draft(), ship);
      await button('Confirm ship').tap();
    }
    await p.getByText(/10\/10 · Complete/).waitFor();
    const { starts, saved } = await p.evaluate(() => ({
      starts: window.inputs,
      saved: JSON.parse(localStorage.getItem('sea-battle-solver:v1')).frames.at(-1).side.ships,
    }));
    assert.deepEqual(saved, ships);
    assert.equal(starts.length, 20 + second + Number(method === 'drag'));
    const result = {
      engine: engine.name(),
      layout,
      method,
      inputs: starts.length,
      secondEndpoints: second,
      mouse: starts.filter((t) => t === 'mouse').length,
    };
    results.push(result);
    console.log(Object.values(result).join(' '));
  } finally {
    await p.close();
  }
}
for (const [build, methods, port] of [
  [original, ['endpoints'], 4192],
  [current, ['preview', 'drag'], 4193],
]) {
  const host = '127.0.0.1';
  const server = await preview({
    build: { outDir: resolve(build) },
    preview: { host, port, strictPort: true },
    logLevel: 'error',
  });
  try {
    for (const engine of [chromium, webkit]) {
      const b = await engine.launch();
      try {
        for (const [layout, ships] of Object.entries(layouts)) {
          for (const method of methods)
            await measure(
              b,
              engine,
              'http://' + host + ':' + port + '/sea-battle-solver/',
              method,
              layout,
              ships,
            );
        }
      } finally {
        await b.close();
      }
    }
  } finally {
    await server.close();
  }
}
writeFileSync(output, JSON.stringify(results, null, 2) + '\n');
