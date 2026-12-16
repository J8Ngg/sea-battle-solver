import { expect, test } from '@playwright/test';
import fixtures from '../benchmarks/hybrid/fixtures.json' with {type: 'json'};

test('balanced search survives a manual import, history edits and an offline restart', async ({page, context}) => {
  await page.goto('./');
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.reload();
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  await expect(page.locator('.next-coordinate')).toHaveText('D4');
  await page.getByRole('button', {name:'Settings'}).click();
  await page.locator('input[type=file]').setInputFiles({name:'manual.json', mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify({version:0, state:fixtures.manual}))});
  await expect(page.locator('.method')).toHaveText('Balanced search');
  await expect(page.locator('.next-coordinate')).toHaveText('F4');
  await expect(page.locator('.recommendation-context')).not.toContainText(/%|equal|forced/i);
  await page.getByLabel('Heatmap', {exact:true}).check();
  await expect(page.locator('.heatmap-legend')).toContainText('placement scores only');
  await page.locator('#cell-53').tap();
  await expect(page.locator('.selected-score')).toHaveText(/^Score \d+$/);
  await page.getByRole('button', {name:'Undo'}).tap();
  await expect(page.locator('.next-coordinate')).toHaveText('D4');
  await page.getByRole('button', {name:'Redo'}).tap();
  await expect(page.locator('.next-coordinate')).toHaveText('F4');
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('.method')).toHaveText('Balanced search');
  await expect(page.locator('#cell-53')).toHaveAccessibleName(/^F4 unknown, recommended, Score/);
  await expect(page.locator('.cell.tied')).toHaveCount(0);
  await page.setViewportSize({width:320, height:568});
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('reordering genuine worker replies cannot move a selection or reveal a draft suggestion', async ({page}) => {
  // Queue real module-worker messages after delivery, including one from an obsolete worker.
  await page.addInitScript(() => {
    const held: (() => void)[] = [];
    Object.assign(window, {held});
    const descriptor = Object.getOwnPropertyDescriptor(Worker.prototype, 'onmessage')!;
    Object.defineProperty(Worker.prototype, 'onmessage', {
      ...descriptor,
      set(handler: (event: MessageEvent) => void) {
        descriptor.set!.call(this, (event: MessageEvent) => held.push(() => handler(event)));
      },
    });
  });
  const wait = (n: number) => page.waitForFunction(count =>
    (window as Window & {held?: unknown[]}).held?.length === count, n);
  const deliver = (i: number) => page.evaluate(index =>
    (window as Window & {held?: (() => void)[]}).held![index](), i);
  await page.goto('./');
  await wait(1);
  await page.locator('#cell-0').tap();
  await page.getByRole('button', {name:'Miss', exact:true}).tap();
  await wait(2);
  await page.locator('#cell-14').tap();
  await page.getByRole('button', {name:'Sink ship'}).tap();
  await deliver(1);
  await expect(page.locator('.cell.recommended')).toHaveCount(0);
  await expect(page.locator('#cell-14')).toHaveClass(/draft/);
  await page.getByRole('button', {name:'Cancel sink'}).tap();
  await expect(page.locator('.next-coordinate')).toHaveText('A8');
  await deliver(0);
  await expect(page.locator('.next-coordinate')).toHaveText('A8');
  await expect(page.locator('#cell-14')).toHaveClass(/selected/);
  await page.getByRole('button', {name:'Settings'}).click();
  await page.getByLabel('Strategy').selectOption('information');
  await wait(3);
  await page.getByLabel('Search budget').selectOption('80000');
  await wait(4);
  await deliver(2);
  await expect(page.locator('.cell.recommended')).toHaveCount(0);
  await deliver(3);
  await expect(page.locator('.method')).toHaveText('Heuristic');
  await expect(page.locator('.recommendation-context')).toContainText('Information unavailable');
  await expect(page.locator('#cell-14')).toHaveClass(/selected/);
  await page.getByRole('button', {name:'Hit', exact:true}).tap();
  await expect(page.locator('#cell-14')).toHaveClass(/hit/);
});
