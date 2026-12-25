import { test, expect, type Page } from '@playwright/test';
import { SAVE_KEY, saveKey } from '../src/persistence/storage';
import { readFileSync } from 'node:fs';

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true });
const fleets = {
  8: [
    [33, 34, 35, 36],
    [4, 12, 20],
    [16, 17, 18],
    [61, 62, 63],
    [6, 14],
    [39, 47],
    [57, 58],
  ],
  9: [
    [2, 3, 4, 5],
    [31, 32, 33, 34],
    [68, 69, 70, 71],
    [9, 18, 27],
    [20, 29, 38],
    [50, 51, 52],
    [55, 56, 57],
    [72, 73, 74],
  ],
};
for (const n of [8, 9] as const) {
  const size = n + '×' + n,
    ships = fleets[n];
  test(
    size + ' tap setup, attack, clear, summary, backup and research preview',
    async ({ page, context }) => {
      test.setTimeout(85000);
      const calls: string[] = [];
      context.on('request', (r) => {
        if (r.url().includes('/v1/')) calls.push(r.url());
      });
      await page.setViewportSize({ width: n === 8 ? 320 : 390, height: n === 8 ? 568 : 844 });
      await page.goto('./');
      await button(page, size).tap();
      await expect(page.locator('#cell-2')).toHaveClass(/recommended/);
      const cell = page.locator('#cell-' + (n * n - 1));
      await expect(cell).toHaveAccessibleName(n === 8 ? /^H8 / : /^I9 /);
      await cell.focus();
      await page.keyboard.press('Home');
      await expect(page.locator('#cell-' + (n * n - n))).toBeFocused();
      await button(page, 'Set up my fleet').tap();
      await expect(page.locator('[id^="own-"]')).toHaveCount(n * n);
      for (const ship of ships) {
        await page.locator('#own-' + ship[0]).tap();
        await page.locator('#own-' + ship.at(-1)).tap();
        await button(page, 'Confirm ship').tap();
      }
      await expect(page.getByText(/Your fleet is complete/)).toBeVisible();
      await button(page, 'Back to game').tap();
      await button(page, 'Add one opponent shot').tap();
      await page.locator('#cell-0').tap();
      await button(page, 'Miss').tap();
      for (const [j, ship] of ships.entries()) {
        if (!j) {
          await page.locator('#cell-' + ship[0]).tap();
          await button(page, 'Hit').tap();
        }
        await page.locator('#cell-' + ship[j === 0 ? 1 : 0]).tap();
        await button(page, 'Sink ship').tap();
        await expect(button(page, '10×10')).toBeDisabled();
        for (const c of ship.slice(j === 0 ? 2 : 1)) await page.locator('#cell-' + c).tap();
        await button(page, 'Confirm sunk (' + ship.length + ')').tap();
      }
      await expect(page.locator('.recommendation')).toContainText('Fleet cleared');
      await expect(page.locator('.progress')).toContainText(
        (n === 8 ? 20 : 28) + ' shots recorded · 0 ships left',
      );
      await button(page, 'End match').tap();
      await page.getByLabel('Outcome').selectOption('won');
      await button(page, 'Finish match').tap();
      const dialog = page.getByRole('dialog');
      await expect(dialog).toContainText(size + ' · Outcome · won');
      await expect(dialog).toContainText('1 miss · 2 attacking turns');
      await expect(dialog).toContainText('Opponent shots · 1 (exact)');
      const pending = page.waitForEvent('download');
      await button(page, 'Download full game save').tap();
      const buffer = readFileSync(await (await pending).path());
      const saved = JSON.parse(buffer.toString());
      expect(saved.version).toBe(3);
      expect(saved.mode).toBe(n + 'x' + n + '-v1');
      await button(page, 'Contribute match').tap();
      await expect(dialog).toContainText('both ' + size + ' boards');
      await expect(dialog.locator('input:checked')).toHaveCount(0);
      for (const label of [/Offensive board/, /Defensive layout/, /Opponent shot count/])
        await page.getByLabel(label).check();
      await dialog.getByText('View selected data').tap();
      await expect(dialog.locator('pre')).toContainText(saved.mode);
      expect(calls).toEqual([]);
      await button(page, 'Close dialog').tap();
      await button(page, '10×10').tap();
      await button(page, 'Settings').tap();
      const upload = { name: 'backup.json', mimeType: 'application/json', buffer };
      await page.locator('input[type=file]').setInputFiles(upload);
      await expect(page.getByRole('alert')).toContainText('does not match');
      await button(page, size).tap();
      await page.reload();
      await expect(button(page, 'My fleet · ' + ships.length + '/' + ships.length)).toBeVisible();
      await expect(button(page, 'Match summary')).toBeVisible();
      await button(page, 'Settings').tap();
      await page.locator('input[type=file]').setInputFiles(upload);
      await expect(page.locator('.recommendation')).toContainText('Fleet cleared');
      await expect(page.getByRole('alert')).toHaveCount(0);
      expect(calls).toEqual([]);
    },
  );
}
test('independent history, settings and offline restoration with real v2 field layout', async ({
  page,
  context,
}) => {
  const present = {
    rules: { size: 10, fleet: [4, 3, 3, 2, 2, 2, 1, 1, 1, 1], noTouch: true, hitContinues: true },
    hits: [],
    misses: [99],
    sunk: [],
    unavailable: [],
  };
  const f = {
    match: 1,
    source: 'live',
    side: {
      ships: [[0, 1, 2, 3]],
      started: true,
      opponent: 9,
      precision: 'exact',
      phase: 'setup',
      corrected: false,
    },
  };
  const raw = JSON.stringify({
    version: 2,
    history: { past: [{ ...present, misses: [] }], present, future: [] },
    frames: [
      { ...f, trace: [], outcome: null },
      { ...f, trace: [['miss', 99]], outcome: 'abandoned' },
    ],
  });
  await page.goto('./');
  await page.evaluate(([key, raw]) => localStorage.setItem(key, raw), [SAVE_KEY, raw]);
  await page.reload();
  await expect(button(page, 'Match summary')).toBeVisible();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await button(page, '8×8').press('Enter');
  await expect(button(page, '8×8')).toBeFocused();
  await page.getByLabel('Heatmap').check();
  await page.locator('#cell-63').tap();
  await button(page, 'Miss').tap();
  await button(page, 'Undo').tap();
  await button(page, '9×9').tap();
  await expect(page.getByLabel('Heatmap')).not.toBeChecked();
  await page.locator('#cell-80').tap();
  await button(page, 'Miss').tap();
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('#cell-80')).toHaveClass(/miss/);
  await button(page, '8×8').tap();
  await expect(page.locator('#cell-2')).toHaveClass(/recommended/);
  await expect(page.getByLabel('Heatmap')).toBeChecked();
  await button(page, 'Redo').tap();
  await expect(page.locator('#cell-63')).toHaveClass(/miss/);
  await button(page, 'New game').tap();
  await button(page, 'Start new game').tap();
  await expect(page.locator('#cell-63')).toHaveClass(/unknown/);
  await button(page, '9×9').tap();
  await expect(page.locator('#cell-80')).toHaveClass(/miss/);
  await button(page, '10×10').tap();
  await expect(page.locator('#cell-99')).toHaveClass(/miss/);
  expect(await page.evaluate((key) => localStorage.getItem(key), SAVE_KEY)).toBe(raw);
  await button(page, 'Undo').tap();
  await expect(button(page, 'Opponent shots · 9')).toBeVisible();
  await button(page, 'Redo').tap();
  await expect(button(page, 'Match summary')).toBeVisible();
});
test('future schema survives new game and unrelated size writes', async ({ page }) => {
  await page.goto('./');
  await page.evaluate((key) => localStorage.setItem(key, '{"version":99}'), saveKey(9));
  await button(page, '9×9').tap();
  await expect(button(page, 'Export original save')).toBeVisible();
  await button(page, 'New game').tap();
  await expect(button(page, 'Use this new save')).toBeVisible();
  page.on('dialog', (d) => d.accept());
  await button(page, '8×8').tap();
  expect(await page.evaluate((key) => localStorage.getItem(key), saveKey(9))).toBe('{"version":99}');
});
test('phone and desktop layouts across themes and orientation', async ({ page }, info) => {
  await page.goto('./');
  for (const [w, h, n] of [
    [320, 568, 8],
    [375, 812, 9],
    [390, 844, 10],
    [430, 932, 9],
    [844, 390, 8],
    [1366, 850, 9],
  ]) {
    await page.setViewportSize({ width: w, height: h });
    await page.emulateMedia({ colorScheme: w === 375 || w === 430 || w === 844 ? 'dark' : 'light' });
    await button(page, n + '×' + n).click();
    await expect(page.locator('.cell')).toHaveCount(n * n);
    await expect(page.locator('.recommended')).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    expect((await page.locator('#cell-0').boundingBox())!.width).toBeGreaterThanOrEqual(24);
    await page.evaluate(() => scrollTo(0, 0));
    if (process.env.CAPTURE_MODES)
      await page.screenshot({ path: 'research-private/' + info.project.name + w + '.png' });
    await button(page, 'Set up my fleet').click();
    await page.locator('#own-0').click();
    await expect(button(page, 'Confirm ship')).toBeEnabled();
    expect(await page.locator('dialog[open]').evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(
      true,
    );
    if (process.env.CAPTURE_MODES)
      await page.screenshot({ path: 'research-private/own-' + info.project.name + w + '.png' });
    await button(page, 'Back to game').click();
  }
});

test('a short exact count on a loss raises one accessible warning until deselected', async ({ page }) => {
  await page.goto('./');
  await button(page, '9×9').tap();
  await button(page, 'Add one opponent shot').tap();
  await page.locator('#cell-80').tap();
  await button(page, 'Miss').tap();
  await button(page, 'End match').tap();
  await page.getByLabel('Outcome').selectOption('lost');
  await button(page, 'Finish match').tap();
  await button(page, 'Contribute match').tap();
  await page.getByLabel(/Offensive board/).check();
  await page.getByLabel(/Opponent shot count/).check();
  await expect(page.getByRole('alert')).toContainText('too low for a loss');
  await page.getByLabel(/Opponent shot count/).uncheck();
  await expect(page.getByRole('alert')).toHaveCount(0);
});
