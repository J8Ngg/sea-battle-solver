import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium, devices } from 'playwright';

const destination = fileURLToPath(new URL('../docs/screenshots/', import.meta.url));
mkdirSync(destination, { recursive: true });
const url = process.argv[2] || 'http://127.0.0.1:4173/sea-battle-solver/';
const browser = await chromium.launch();
try {
  for (const [name, options] of [
    ['opening', { ...devices['iPhone 13'], colorScheme: 'light', deviceScaleFactor: 1 }],
    ['singleton', { ...devices['iPhone 13'], colorScheme: 'dark', deviceScaleFactor: 1 }],
    ['mobile', { ...devices['iPhone 13'], colorScheme: 'light', deviceScaleFactor: 1 }],
    ['mobile-large-controls', { ...devices['iPhone 13'], viewport:{width:320,height:844}, colorScheme: 'light', deviceScaleFactor: 1 }],
    ['desktop', { viewport: { width: 1200, height: 900 }, colorScheme: 'light' }],
  ]) {
    const context = await browser.newContext(options);
    const page = await context.newPage();
    await page.addInitScript((scenario) => {
      if (scenario === 'opening') return;
      // Nine confirmed ships. The ten remaining open squares include B1 and J1.
      const observations = scenario === 'singleton' ? {
        misses: [0,1,4,5,6,7,8,9,19,37,52,79,89,91,92], hits: [],
        sunk: [[2,12,22,32],[39,49,59],[35,45,55],[73,74],[67,77],[30,40],[95],[70],[16]],
      } : {misses:[0,8,22,33,58],hits:[32],sunk:[[73,74,75,76],[14]]};
      localStorage.setItem('sea-battle-solver:v1', JSON.stringify({ version: 1, history: {
        past: [], future: [], present: {
          rules: { size: 10, fleet: [4,3,3,2,2,2,1,1,1,1], noTouch: true, hitContinues: true },
          ...observations, unavailable: [],
        },
      } }));
    }, name);
    await page.goto(url);
    await page.waitForFunction(() => /^[A-J](10|[1-9])$/.test(document.querySelector('.next-coordinate')?.textContent ?? ''));
    if(name==='mobile-large-controls') {
      await page.getByRole('button',{name:'Large controls',exact:true}).click();
      await page.getByRole('button',{name:'Row E',exact:true}).click();
      await page.getByRole('button',{name:'Column 4',exact:true}).click();
    }
    if (name==='singleton') {
      await page.locator('#cell-90').click();
      await page.locator('.recommendation-context').getByText(/10 equally likely/).waitFor({timeout:2000});
    }
    await page.screenshot({ path: `${destination}astra-${name}.png`, fullPage: true });
    await context.close();
  }
} finally { await browser.close(); }
