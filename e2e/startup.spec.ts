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
    await expect(guide.getByRole('link', { name: 'Benchmark and limitations' })).toBeVisible();
    expect(await guide.evaluate((element) => element.getBoundingClientRect().top)).toBeGreaterThanOrEqual(
      await page.evaluate(() => window.innerHeight - 1),
    );
  } finally {
    releaseBundle();
  }

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sea Battle Solver');
  await expect(page.getByRole('button', { name: /^A1 unknown/ })).toBeVisible();
  await expect(page.getByText('Loading the board…', { exact: true })).toBeHidden();
});

test('a failed bundle brings the guide back above the fold', async ({ page }) => {
  await page.route(appBundle, (route) => route.abort());
  await page.goto('./');
  await expect(page.getByRole('link', { name: 'Reload the board' })).toBeInViewport();
  await expect(page.locator('.guide-intro')).toBeInViewport();
  await expect(page.getByText('Loading the board…', { exact: true })).toBeHidden();
});

test.describe('JavaScript disabled', () => {
  test.use({ javaScriptEnabled: false });

  test('the instructions and evidence remain available at the top of the page', async ({ page }) => {
    await page.goto('./');
    await expect(page.getByText('Enable JavaScript to use the interactive Sea Battle board.')).toBeInViewport();
    await expect(page.locator('.guide-intro')).toBeInViewport();
    await expect(page.getByRole('link', { name: 'Open-source code' })).toBeInViewport();
    await page.locator('#help summary').click();
    await expect(page.getByText(/Enter results by hand/)).toBeVisible();
    await expect(page.getByText('Loading the board…', { exact: true })).toBeHidden();
  });
});
