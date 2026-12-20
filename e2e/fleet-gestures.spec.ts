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

test('desktop pointer drag snaps to line, preserves grab offset, supports cancellation and safe edits', async ({
  page: p,
}) => {
  await open(p, 1366, 768);
  await button(p, 'Drag').click();
  async function drag(from: number, to: number, offset = 0, cancel = false) {
    const a = await center(own(p, from)),
      b = await center(own(p, to));
    await p.mouse.move(a.x, a.y);
    await p.mouse.down();
    await p.mouse.move(b.x + offset, b.y, { steps: 6 });
    if (cancel) await p.evaluate(() => window.dispatchEvent(new Event('blur')));
    await p.mouse.up();
  }
  await drag(0, 3, 0, true);
  expect(await draft(p)).toEqual([]);
  await drag(0, 3, 7);
  expect(await draft(p)).toEqual([0, 1, 2, 3]);
  await button(p, 'Confirm ship').click();
  await drag(2, 54, -5);
  expect(await draft(p)).toEqual([52, 53, 54, 55]);
  await button(p, 'Save move').click();
  await drag(54, 59);
  await expect(p.getByRole('alert')).toContainText('entire ship');
  await expect(button(p, 'Confirm ship')).toBeDisabled();
  await button(p, 'Cancel').click();
  await drag(0, 22);
  await expect(p.getByRole('alert')).toContainText('straight');
  await button(p, 'Cancel').click();
  await drag(99, 79);
  expect(await draft(p)).toEqual([79, 89, 99]);
  await button(p, 'Confirm ship').click();
  expect((await saved(p)).ships).toEqual([
    [52, 53, 54, 55],
    [79, 89, 99],
  ]);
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

for (const [w, h] of [
  [320, 568],
  [375, 667],
  [390, 844],
  [430, 932],
  [412, 915],
  [568, 320],
  [844, 390],
]) {
  test('drag and cancellation at ' + w + 'x' + h, async ({ page: p, browserName }) => {
    await open(p, w, h);
    if (browserName === 'webkit') {
      // WebKit has touch taps but no CDP touch stream. Exercise native mouse pointer capture here.
      await button(p, 'Drag').tap();
      const top = await p.getByRole('dialog').evaluate((d) => d.scrollTop);
      const drag = async (from: number, to: number, offset: number) => {
        const a = await center(own(p, from)),
          b = await center(own(p, to));
        await p.mouse.move(a.x, a.y);
        await p.mouse.down();
        await p.mouse.move(b.x + offset, b.y, { steps: 5 });
        await p.mouse.up();
      };
      await drag(0, 30, 4);
      expect(await draft(p)).toEqual([0, 10, 20, 30]);
      await button(p, 'Confirm ship').tap();
      await drag(10, 19, 30);
      expect(await draft(p)).toEqual([]);
      await drag(10, 15, -5);
      expect(await draft(p)).toEqual([5, 15, 25, 35]);
      await button(p, 'Save move').tap();
      expect((await saved(p)).ships).toEqual([[5, 15, 25, 35]]);
      expect(await p.getByRole('dialog').evaluate((d) => d.scrollTop)).toEqual(top);
      await button(p, 'Back to game').tap();
      await expect(p.locator('.progress')).toContainText('0 shots recorded');
      return;
    }
    const client = await p.context().newCDPSession(p);
    const dialog = p.getByRole('dialog');
    const scroll = () => dialog.evaluate((d) => d.scrollTop);
    const docTop = await p.evaluate(() => scrollY);
    const touch = async (type: string, points: { x: number; y: number }[]) =>
      client.send('Input.dispatchTouchEvent', {
        type: type as 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel',
        touchPoints: points.map((point, id) => ({ ...point, id })),
      });
    const stroke = async (from: number, to: number, mode = 'drop', dx = 0, dy = 0) => {
      const a = await center(own(p, from)),
        b = await center(own(p, to));
      await touch('touchStart', [a]);
      for (let i = 1; i <= 6; i++)
        await touch('touchMove', [
          { x: a.x + ((b.x + dx - a.x) * i) / 6, y: a.y + ((b.y + dy - a.y) * i) / 6 },
        ]);
      if (mode === 'second') await touch('touchStart', [b, await center(own(p, 67))]);
      await touch(mode === 'cancel' || mode === 'second' ? 'touchCancel' : 'touchEnd', []);
      await p.waitForTimeout(75);
    };
    if (w === 320) {
      await stroke(86, 16);
      await expect.poll(scroll).toBeGreaterThan(20);
      expect(await draft(p)).toEqual([]);
      await p.waitForTimeout(320);
      await dialog.evaluate((d) => d.scrollTo(0, 0));
    }
    await button(p, 'Drag').tap();
    const top = await scroll();
    await stroke(0, 30, 'cancel');
    expect(await draft(p)).toEqual([]);
    await stroke(1, 31, 'second');
    expect(await draft(p)).toEqual([]);
    await stroke(0, 3, 'drop', 0, 4);
    expect(await draft(p)).toEqual([0, 1, 2, 3]);
    expect((await saved(p)).ships).toEqual([]);
    await button(p, 'Confirm ship').tap();
    await stroke(2, 62, 'drop', 5, 3);
    expect(await draft(p)).toEqual([60, 61, 62, 63]);
    await button(p, 'Save move').tap();
    await stroke(61, 69, 'drop', 30);
    expect(await draft(p)).toEqual([]);
    await stroke(99, 79, 'drop', -4);
    expect(await draft(p)).toEqual([79, 89, 99]);
    await button(p, 'Confirm ship').tap();
    expect((await saved(p)).ships).toEqual([
      [60, 61, 62, 63],
      [79, 89, 99],
    ]);
    expect(await scroll()).toEqual(top);
    expect(await p.evaluate(() => scrollY)).toEqual(docTop);
    await button(p, 'Back to game').tap();
    await expect(p.locator('.progress')).toContainText('0 shots recorded');
  });
}
