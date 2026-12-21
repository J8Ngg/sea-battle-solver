import { expect, test, type Page, type Locator } from '@playwright/test';

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true });
const own = (p: Page, n: number) => p.locator('#own-' + n);
const draft = (p: Page) =>
  p.locator('dialog .cell.draft').evaluateAll((els) => els.map((el) => Number(el.id.slice(4))));
const saved = (p: Page) =>
  p.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('sea-battle-solver:v1')!);
    return s.frames[s.history.past.length].side;
  });
async function center(el: Locator) {
  const box = (await el.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}
async function open(p: Page, width: number, height: number) {
  await p.setViewportSize({ width, height });
  await p.goto('./');
  await p.locator('#cell-33.recommended').waitFor();
  await button(p, 'Set up my fleet').tap();
  await expect(p.getByRole('dialog')).toBeVisible();
}

test('tap, rotate, reposition or cancel without committing a speculative placement', async ({ page: p }) => {
  await open(p, 320, 568);
  await own(p, 99).tap();
  expect(await draft(p)).toEqual([96, 97, 98, 99]);
  await button(p, 'Rotate').tap();
  expect(await draft(p)).toEqual([69, 79, 89, 99]);
  await button(p, 'Cancel').tap();
  expect((await saved(p)).ships).toEqual([]);
  await own(p, 0).tap();
  await own(p, 0).tap();
  expect(await draft(p)).toEqual([0, 1, 2, 3]);
  const confirm = button(p, 'Confirm ship'),
    { x, y } = await center(confirm);
  await p.touchscreen.tap(x, y);
  await p.touchscreen.tap(x, y);
  await expect(p.getByRole('dialog')).toBeVisible();
  expect((await saved(p)).ships).toEqual([[0, 1, 2, 3]]);
  await own(p, 1).tap();
  await button(p, 'Rotate').tap();
  await expect(button(p, 'Save move')).toBeEnabled();
  await button(p, 'Cancel').tap();
  expect((await saved(p)).ships).toEqual([[0, 1, 2, 3]]);
  await own(p, 0).tap();
  await own(p, 9).tap();
  await button(p, 'Rotate').tap();
  await button(p, 'Save move').tap();
  expect(await saved(p)).toMatchObject({ ships: [[9, 19, 29, 39]], corrected: true });
  await own(p, 6).tap();
  await own(p, 8).tap();
  await expect(p.getByRole('alert')).toContainText('touches');
  await expect(confirm).toBeDisabled();
  await own(p, 9).tap();
  await expect(p.getByRole('alert')).toContainText('straight');
  await button(p, 'Cancel').tap();
  await own(p, 7).tap();
  await own(p, 9).tap();
  await expect(p.getByRole('alert')).toContainText('overlap');
  await expect(confirm).toBeDisabled();
  await button(p, 'Back to game').tap();
  await expect(p.locator('#cell-33')).toBeFocused();
  await expect(p.locator('#cell-33')).toBeInViewport({ ratio: 1 });
  await p.reload();
  expect((await saved(p)).ships).toEqual([[9, 19, 29, 39]]);
  await expect(p.locator('#cell-33')).toHaveClass(/recommended/);
});

test('keyboard, large picker, orientation change and zoomed text keep the same preview', async ({
  page: p,
}) => {
  await open(p, 375, 667);
  await own(p, 0).focus();
  await p.keyboard.press('ArrowRight');
  await p.keyboard.press('Enter');
  expect(await draft(p)).toEqual([1, 2, 3, 4]);
  await button(p, 'Rotate').press('Space');
  expect(await draft(p)).toEqual([1, 11, 21, 31]);
  await p.setViewportSize({ width: 667, height: 375 });
  expect(await draft(p)).toEqual([1, 11, 21, 31]);
  await button(p, 'Confirm ship').press('Enter');
  await button(p, 'Large coordinate controls').tap();
  await p.getByLabel('Fleet Row').selectOption({ label: 'J' });
  await p.getByLabel('Fleet Column').selectOption({ label: '10' });
  await button(p, 'Choose J10').tap();
  expect(await draft(p)).toEqual([97, 98, 99]);
  await p.evaluate(() => {
    document.documentElement.style.fontSize = '200%';
  });
  for (const [width, height] of [
    [320, 568],
    [568, 320],
    [667, 375],
    [844, 390],
    [1280, 800],
  ]) {
    await p.setViewportSize({ width, height });
    const dialog = p.getByRole('dialog');
    expect(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    for (const name of ['Rotate', 'Confirm ship', 'Choose J10']) {
      await button(p, name).scrollIntoViewIfNeeded();
      await expect(button(p, name)).toBeInViewport();
    }
  }
  await button(p, 'Confirm ship').tap();
  expect((await saved(p)).ships).toEqual([
    [1, 11, 21, 31],
    [97, 98, 99],
  ]);
  await p.keyboard.press('Escape');
  await expect(button(p, 'My fleet · 2/10')).toBeFocused();
});

test('explicit return reveals my chosen square without firing, dismissal restores the opener', async ({
  page: p,
}) => {
  await p.goto('./');
  await p.locator('#cell-33.recommended').waitFor();
  await p.locator('#cell-91').tap();
  for (const [width, height] of [
    [320, 568],
    [375, 667],
    [390, 844],
    [430, 932],
    [568, 320],
    [844, 390],
  ]) {
    await p.setViewportSize({ width, height });
    const opener = button(p, 'Set up my fleet');
    await opener.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await opener.tap();
    await own(p, 2).tap();
    await button(p, 'Back to game').tap();
    await p.waitForFunction(() => !history.state?.seaBattleDialog);
    await p.evaluate(
      () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
    );
    await expect(p.locator('#cell-91')).toBeFocused();
    await expect(p.locator('#cell-91')).toBeInViewport({ ratio: 0.99 });
    await expect(p.locator('#cell-91')).toHaveClass(/selected/);
    await expect(p.locator('.progress')).toContainText('0 shots recorded');
    expect((await saved(p)).ships).toEqual([]);
  }
  await button(p, 'Set up my fleet').tap();
  await p.goBack();
  await expect(button(p, 'Set up my fleet')).toBeFocused();
});

test('fleet placement uses taps and leaves the grid available for scrolling', async ({ page: p, browserName }) => {
  await open(p, 320, 568);
  await expect(button(p, 'Drag')).toHaveCount(0);
  await expect(own(p, 0)).toHaveCSS('touch-action', 'manipulation');
  if (browserName === 'chromium') {
    const client = await p.context().newCDPSession(p);
    const start = await center(own(p, 86));
    const end = await center(own(p, 16));
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
    for (let i = 1; i <= 6; i++) {
      await client.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x: start.x, y: start.y + ((end.y - start.y) * i) / 6 }],
      });
    }
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect.poll(() => p.getByRole('dialog').evaluate((d) => d.scrollTop)).toBeGreaterThan(20);
    expect(await draft(p)).toEqual([]);
    expect((await saved(p)).ships).toEqual([]);
  }
});
