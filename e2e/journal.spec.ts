import { test, expect, type Page } from '@playwright/test';
import { SAVE_KEY } from '../src/persistence/storage';

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true });
const read = (p: Page) =>
  p.evaluate((key) => {
    const s = JSON.parse(localStorage.getItem(key)!);
    return s.frames[s.history.past.length];
  }, SAVE_KEY);
test('optional defense can resume, repair and clear without firing or restarting the solver', async ({
  page,
  context,
}) => {
  const calls: string[] = [],
    workers: string[] = [];
  context.on('request', (r) => {
    if (r.url().includes('/v1/')) calls.push(r.url());
  });
  page.on('worker', (w) => workers.push(w.url()));
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('./');
  await expect(page.locator('#cell-33')).toHaveClass(/recommended/);
  const initial = workers.length;
  await button(page, 'Set up my fleet').tap();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  const a = page.locator('#own-0');
  const box = await a.boundingBox();
  expect(box!.width).toBeGreaterThanOrEqual(24);
  await a.tap();
  await page.locator('#own-12').tap();
  await expect(dialog.getByRole('alert')).toContainText('straight');
  await page.locator('#own-3').tap();
  await button(page, 'Confirm ship').tap();
  await page.locator('#own-14').tap();
  await page.locator('#own-16').tap();
  await expect(dialog.getByRole('alert')).toContainText('touches');
  await button(page, 'Cancel').tap();
  await page.locator('#own-99').focus();
  await page.keyboard.press('Home');
  await expect(page.locator('#own-90')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(button(page, 'My fleet · 1/10')).toBeFocused();
  expect(workers.length).toBe(initial);
  await expect(page.locator('.progress')).toContainText('0 shots recorded');
  await page.reload();
  await button(page, 'My fleet · 1/10').tap();
  await expect(page.locator('#own-3')).toHaveAccessibleName('A4 placed');
  await page.locator('#own-1').tap();
  await button(page, 'Remove ship').tap();
  await button(page, 'Large coordinate controls').tap();
  await dialog.getByRole('button', { name: /1-cell ·/ }).tap();
  await button(page, 'Choose A1').tap();
  await button(page, 'Confirm ship').tap();
  await button(page, 'Clear my fleet').tap();
  await button(page, 'Keep fleet').tap();
  expect((await read(page)).side.ships).toEqual([[0]]);
  await button(page, 'Clear my fleet').tap();
  await button(page, 'Confirm clear fleet').tap();
  await button(page, 'Back to game').tap();
  expect((await read(page)).side.ships).toEqual([]);
  expect(calls).toEqual([]);
});
test('opponent aggregate separates unknown from zero and survives suspension, export and replacement', async ({
  page,
}) => {
  await page.goto('./');
  await button(page, 'Opponent shots · Not tracked').tap();
  await page.getByLabel('Shot total').fill('0');
  await button(page, 'Set total').tap();
  await expect(button(page, 'Opponent shots · 0')).toBeVisible();
  await button(page, 'Add one opponent shot').tap();
  await button(page, '+5').tap();
  await button(page, 'Subtract one opponent shot').tap();
  await expect(button(page, 'Opponent shots · 5')).toBeVisible();
  await page.getByLabel('Shot total').fill('100');
  await page.getByLabel('Precision').selectOption('estimated');
  await button(page, 'Set total').tap();
  await expect(button(page, 'Add one opponent shot')).toBeDisabled();
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })));
  await page.reload();
  await expect(button(page, 'Opponent shots · ≈ 100')).toBeVisible();
  await button(page, 'Settings').tap();
  const file = page.waitForEvent('download');
  await button(page, 'Export game').tap();
  const path = await (await file).path();
  await button(page, 'New game').tap();
  await button(page, 'Start new game').tap();
  await expect(button(page, 'Opponent shots · Not tracked')).toBeVisible();
  await button(page, 'Undo').tap();
  await expect(button(page, 'Opponent shots · ≈ 100')).toBeVisible();
  await button(page, 'Redo').tap();
  await page.locator('input[type=file]').setInputFiles(path);
  await expect(button(page, 'Opponent shots · ≈ 100')).toBeVisible();
  expect((await read(page)).source).toBe('import');
  await button(page, 'Opponent shots · ≈ 100').tap();
  await button(page, 'Reset to unknown').tap();
  expect((await read(page)).side.opponent).toBeNull();
  await expect(page.locator('.progress')).toContainText('0 shots recorded');
});
test('defense and opponent edits cannot overwrite a newer tab', async ({ page, context }) => {
  await page.goto('./');
  await expect(page.locator('.recommended')).toHaveCount(1);
  const other = await context.newPage();
  await other.goto('./');
  await expect(other.locator('.recommended')).toHaveCount(1);
  await button(page, 'Add one opponent shot').tap();
  await expect(other.getByRole('alert')).toContainText('Saving here is paused');
  await other.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')));
  await button(other, 'Load saved game').click();
  await expect(button(other, 'Opponent shots · 1')).toBeVisible();
  await button(other, 'Set up my fleet').tap();
  await other.locator('#own-0').tap();
  await other.locator('#own-30').tap();
  await button(other, 'Confirm ship').tap();
  await expect(page.getByRole('alert')).toContainText('Saving here is paused');
  await page.reload();
  expect((await read(page)).side.ships).toEqual([[0, 10, 20, 30]]);
});
test('explicit outcomes, selective private preview and no network on normal or practice play', async ({
  page,
  context,
}) => {
  const calls: string[] = [];
  context.on('request', (r) => {
    if (r.url().includes('/v1/')) calls.push(r.url());
  });
  await page.goto('./');
  await page.locator('#cell-1').tap();
  await button(page, 'Miss').tap();
  for (const outcome of ['won', 'lost', 'abandoned', 'unknown', 'practice']) {
    await button(page, 'End match').tap();
    await expect(button(page, 'Finish match')).toBeDisabled();
    await page.getByLabel('Outcome').selectOption(outcome);
    await button(page, 'Finish match').tap();
    await expect(page.getByRole('dialog')).toContainText(outcome);
    if (outcome === 'practice') await expect(button(page, 'Contribute match')).toHaveCount(0);
    else {
      await button(page, 'Contribute match').tap();
      await expect(page.getByLabel(/Defensive layout/)).toBeDisabled();
      await expect(page.getByRole('dialog').locator('input:checked')).toHaveCount(0);
      await page.getByLabel(/Offensive board/).check();
      await expect(page.locator('pre')).not.toContainText('"defense"');
      await expect(button(page, 'I consent and submit for research')).toHaveCount(0);
    }
    await page.keyboard.press('Escape');
    await page.reload();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await button(page, 'Match summary').tap();
    await button(page, 'Resume match').tap();
  }
  expect(calls).toEqual([]);
});
test('defense dialog wraps under large text, dark theme and landscape', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('./');
  await button(page, 'Set up my fleet').tap();
  await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
  for (const [width, height] of [
    [320, 568],
    [844, 390],
    [1200, 800],
  ]) {
    await page.setViewportSize({ width, height });
    expect(await page.getByRole('dialog').evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(button(page, 'Set up my fleet')).toBeFocused();
});
test('tab boundaries, browser Back, storage quota warning and continued play', async ({ page }) => {
  await page.addInitScript((key) => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, value) {
      if (k === key) throw new DOMException('Full', 'QuotaExceededError');
      return original.call(this, k, value);
    };
  }, SAVE_KEY);
  await page.goto('./');
  await expect(page.getByText(/Could not save in this browser/)).toBeVisible();
  await button(page, 'End match').click();
  await button(page, 'Close dialog').focus();
  await page.keyboard.press('Shift+Tab');
  await expect(page.getByLabel('Outcome')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(button(page, 'Close dialog')).toBeFocused();
  await page.goBack();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await button(page, 'Add one opponent shot').tap();
  await expect(button(page, 'Opponent shots · 1')).toBeVisible();
  await page.locator('#cell-0').tap();
  await button(page, 'Miss').tap();
  await expect(page.locator('#cell-0')).toHaveClass(/miss/);
});

test('research download matches selected fields and full backup is separate', async ({ page, context }) => {
  const { readFile } = await import('node:fs/promises');
  const calls: string[] = [];
  context.on('request', (r) => {
    if (r.method() === 'POST' || r.url().includes('/v1/')) calls.push(r.url());
  });
  const download = async (label: string) => {
    const event = page.waitForEvent('download');
    await button(page, label).tap();
    const file = await event;
    return JSON.parse(await readFile(await file.path(), 'utf8'));
  };
  await page.goto('./');
  await button(page, 'Set up my fleet').tap();
  await page.locator('#own-0').tap();
  await button(page, 'Confirm ship').tap();
  await button(page, 'Back to game').tap();
  await button(page, 'Add one opponent shot').tap();
  await page.locator('#cell-77').tap();
  await button(page, 'Miss').tap();
  await button(page, 'End match').tap();
  await page.getByLabel('Outcome').selectOption('abandoned');
  await button(page, 'Finish match').tap();
  await expect(page.locator('#research-privacy')).toHaveCount(0);
  const save = await download('Download full game save');
  expect(save.frames[save.history.past.length].side.ships).toEqual([[0, 1, 2, 3]]);
  expect(save.history.present.misses).toEqual([77]);
  await button(page, 'Contribute match').tap();
  await expect(button(page, 'Download full game save')).toHaveCount(0);
  await expect(button(page, 'Download selected data')).toHaveCount(0);
  await page.getByLabel(/Defensive layout/).check();
  const defense = await download('Download selected data');
  expect(defense).toEqual(JSON.parse((await page.locator('pre').textContent())!));
  expect(Object.keys(defense).sort()).toEqual(['build', 'defense', 'outcome', 'rules', 'schema', 'source']);
  expect(defense.schema).toBe(4);
  expect(save.version).toBe(2);
  expect(defense.defense.ships).toEqual([[0, 1, 2, 3]]);
  await page.getByLabel(/Defensive layout/).uncheck();
  await page.getByLabel(/Offensive board/).check();
  await page.getByLabel(/Opponent shot count/).check();
  const offense = await download('Download selected data');
  expect(offense.offense.trace).toEqual([['miss', 77]]);
  expect(offense.metrics.opponent).toBe(1);
  expect(offense.defense).toBeUndefined();
  expect(calls).toEqual([]);
});
