import { expect, test } from '@playwright/test';

const appBundle = /\/assets\/index-[^/]+\.js$/;

test('a delayed board reserves the first screen and gives way to one game', async ({ page }) => {
  let releaseBundle: () => void = () => {};
  const bundleGate = new Promise<void>((resolve) => { releaseBundle = resolve; });
  await page.route(appBundle, async (route) => {
    await bundleGate;
    await route.continue();
  });

  try {
    await page.goto('./', { waitUntil: 'commit' });
    await expect(page.getByText('Loading the board…', { exact: true })).toBeVisible();
    const guide = page.locator('.guide');
    await expect(guide.locator('#about > summary')).toBeVisible();
    expect(await guide.evaluate((element) => element.getBoundingClientRect().top)).toBeGreaterThanOrEqual(
      await page.evaluate(() => window.innerHeight - 1),
    );
    await guide.locator('#about > summary').click();
    await expect(guide.getByRole('link', { name: 'Benchmark and limitations' })).toBeVisible();
  } finally {
    releaseBundle();
  }

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sea Battle Solver');
  await expect(page.getByRole('button', { name: /^A1 unknown/ })).toBeVisible();
  await expect(page.getByText('Loading the board…', { exact: true })).toBeHidden();
  await page.reload();
  await expect(page.locator('#about')).toHaveJSProperty('open', true);
});

test('a failed bundle brings the guide back above the fold', async ({ page }) => {
  await page.route(appBundle, (route) => route.abort());
  await page.goto('./');
  await expect(page.getByRole('link', { name: 'Reload the board' })).toBeInViewport();
  await expect(page.locator('#about > summary')).toBeInViewport();
  await page.locator('#about > summary').click();
  await expect(page.locator('.guide-intro')).toBeInViewport();
  await expect(page.getByText('Loading the board…', { exact: true })).toBeHidden();
});

test.describe('JavaScript disabled', () => {
  test.use({ javaScriptEnabled: false });

  test('the instructions and evidence remain available at the top of the page', async ({ page }) => {
    await page.goto('./');
    await expect(page.locator('.board')).toHaveCount(0);
    await expect(page.locator('#about > summary')).toBeInViewport();
    await expect(page.locator('#about')).toHaveJSProperty('open', false);
    await page.locator('#about > summary').click();
    await expect(page.locator('.guide-intro')).toBeInViewport();
    await expect(page.getByRole('link', { name: 'Open-source code' })).toBeInViewport();
    await page.locator('#help summary').click();
    await expect(page.getByText(/Enter results by hand/)).toBeVisible();
    await expect(page.getByText('Loading the board…', { exact: true })).toBeHidden();
  });
});

test('the guide toggles by keyboard, remembers both choices and keeps the footer available', async ({ page }) => {
  await page.goto('./');
  const guide = page.locator('#about');
  const summary = guide.locator(':scope > summary');
  const back = page.getByRole('link', { name: 'Back to board' });
  const benchmark = guide.getByRole('link', { name: 'Benchmark and limitations' });
  await expect(summary).toHaveText('About this solver & how to play.');
  await expect(guide).toHaveJSProperty('open', false);
  await expect(guide).toContainText('20,000 fresh simulated fleet layouts');
  await expect(guide).toContainText('1.079 fewer shots');
  await expect(guide).toContainText('Unaffiliated with GamePigeon.');
  await expect(benchmark).toBeHidden();
  await expect(back).toBeVisible();
  await summary.focus();
  await page.keyboard.press('Enter');
  await expect(benchmark).toBeVisible();
  await expect(summary).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(benchmark).toBeFocused();
  await page.locator('#help summary').tap();
  await expect(guide.getByRole('heading', { name: 'When to follow suggestions' })).toBeVisible();
  await page.reload();
  await expect(guide).toHaveJSProperty('open', true);
  await expect(benchmark).toBeVisible();
  await summary.focus();
  await page.keyboard.press('Space');
  await expect(guide).toHaveJSProperty('open', false);
  await page.keyboard.press('Tab');
  await expect(back).toBeFocused();
  await page.reload();
  await expect(guide).toHaveJSProperty('open', false);
  await expect(back).toBeVisible();
});

test('instruction anchors reveal nested topics without changing the saved choice', async ({ page }) => {
  await page.goto('./#help');
  await expect(page.locator('#help > ol')).toBeVisible();
  await page.goto('./#model');
  await expect(page.locator('#model a')).toBeVisible();
  await page.goto('./');
  await page.reload();
  await expect(page.locator('#about')).toHaveJSProperty('open', false);
});

test('the guide works at narrow widths with large text even when storage is blocked', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('Blocked', 'SecurityError'); } });
  });
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('./');
  await expect(page.locator('.board')).toBeVisible();
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  const guide = page.locator('.guide');
  for (const selector of ['#about', '#help', '#model', '#about']) {
    await page.locator(selector + ' > summary').tap();
    expect(await guide.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  }
  await expect(page.locator('#about')).toHaveJSProperty('open', false);
  await expect(page.getByRole('link', { name: 'Back to board' })).toBeVisible();
});

test('a disclosure change survives an immediate reload even before toggle dispatch', async ({ page }) => {
  await page.goto('./');
  await page.locator('#cell-99').waitFor();
  for (const open of [true, false]) {
    const loaded = page.waitForEvent('load');
    await page.evaluate((open) => {
      const guide = document.querySelector<HTMLDetailsElement>('#about')!;
      guide.open = open;
      window.location.reload();
    }, open);
    await loaded;
    await expect.poll(() => page.evaluate(() => localStorage.getItem('sea-battle-solver:about-open'))).toBe(String(open));
    await expect(page.locator('#about')).toHaveJSProperty('open', open);
  }
});
