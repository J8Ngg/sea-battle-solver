import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium, devices } from 'playwright';

const destination = fileURLToPath(new URL('../docs/screenshots/', import.meta.url));
mkdirSync(destination, { recursive: true });
const url = process.argv[2] || 'http://127.0.0.1:4173/sea-battle-solver/';
const browser = await chromium.launch();
try {
  for (const [name, options] of [
    ['mobile', { ...devices['iPhone 13'], colorScheme: 'light', deviceScaleFactor: 1 }],
    ['mobile-large-controls', { ...devices['iPhone 13'], viewport:{width:320,height:844}, colorScheme: 'light', deviceScaleFactor: 1 }],
    ['desktop', { viewport: { width: 1200, height: 900 }, colorScheme: 'light' }],
  ]) {
    const context = await browser.newContext(options);
    const page = await context.newPage();
    await page.addInitScript(() => {
      localStorage.setItem('sea-battle-solver:v1', JSON.stringify({ version: 1, history: {
        past: [], future: [], present: {
          rules: { size: 10, fleet: [4,3,3,2,2,2,1,1,1,1], noTouch: true, hitContinues: true },
          misses: [0,8,22,33,58], hits: [32], sunk: [[73,74,75,76],[14]], unavailable: [],
        },
      } }));
    });
    await page.goto(url);
    await page.waitForFunction(() => /^[A-J](10|[1-9])$/.test(document.querySelector('.next-coordinate')?.textContent ?? ''));
    if(name==='mobile-large-controls') {
      await page.getByRole('button',{name:'Large controls',exact:true}).click();
      await page.getByRole('button',{name:'Row E',exact:true}).click();
      await page.getByRole('button',{name:'Column 4',exact:true}).click();
    }
    await page.screenshot({ path: `${destination}${name}.png`, fullPage: true });
    await context.close();
  }
} finally { await browser.close(); }
