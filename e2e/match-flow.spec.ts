import { expect, test } from '@playwright/test';
import { derive } from '../src/engine/gameState';
import { newGame } from '../src/engine/types';
import { SAVE_KEY } from '../src/persistence/storage';

test('the first suggestion selects a square and never fires on its own', async ({page}) => {
  await page.goto('./');
  await expect(page.locator('.opening')).toContainText('10–15 shots');
  await expect(page.locator('.opening')).toContainText('from shot one');
  const suggestion = page.getByRole('button',{name:/Select suggested square/});
  await expect(suggestion).toBeEnabled();
  const coordinate = await suggestion.textContent();
  await suggestion.tap();
  await expect(page.locator('.progress')).toContainText('0 shots recorded');
  await expect(page.locator('.selected-score')).toContainText('Score');
  await page.getByRole('button',{name:'Miss',exact:true}).tap();
  await expect(page.getByRole('button',{name:coordinate+' miss',exact:true})).toBeVisible();
  await expect(page.locator('.opening')).toHaveCount(0);
  await page.getByRole('button',{name:'Undo'}).tap();
  await expect(page.locator('.opening')).toBeVisible();
  await page.getByRole('button',{name:'Redo'}).tap();
  await expect(page.locator('.progress')).toContainText('1 shot recorded');
});

test('ten manual shots feed the next suggestion and switching back is immediate', async ({page}) => {
  await page.setViewportSize({width:320,height:568});
  await page.goto('./');
  await expect(page.locator('.recommended')).toHaveCount(1);
  const top = () => page.locator('.board').evaluate(el => Math.round(el.getBoundingClientRect().top+scrollY));
  const initialY = await top();
  await page.getByRole('button',{name:'Quick miss'}).tap();
  for (let i=0;i<10;i++) {
    await page.locator('#cell-'+i).tap();
    expect(await top()).toBe(initialY);
  }
  await expect(page.locator('.progress')).toContainText('10 shots recorded');
  await expect(page.locator('.cell.miss')).toHaveCount(10);
  await expect(page.locator('.next-coordinate')).toHaveText(/^[B-J]/);
  await page.locator('.next-coordinate').tap();
  await expect(page.getByRole('button',{name:'Select',exact:true})).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('.cell.miss')).toHaveCount(10);
  await page.getByRole('button',{name:'Hit',exact:true}).tap();
  await expect(page.locator('.progress')).toContainText('11 shots recorded');
  await expect(page.locator('.progress')).toContainText('Targeting hits');
  await page.reload();
  await expect(page.locator('.opening')).toHaveCount(0);
  await expect(page.locator('.cell.hit')).toHaveCount(1);
  await expect(page.locator('.cell.miss')).toHaveCount(10);
  await expect(page.locator('.cell.unknown.recommended')).toHaveCount(1);
});

test('import, resume and choose J1 instead of B1 from ten equivalent final squares', async ({page}) => {
  const open = [10,14,18,47,53,90,93,97,98,99];
  const state = newGame();
  state.sunk = [[2,12,22,32],[39,49,59],[35,45,55],[73,74],[67,77],[30,40],[95],[70],[16]];
  state.misses = derive(state).available.filter(i=>!open.includes(i) && i!==0);
  state.unavailable = [{cell:0,reason:'manual'}];
  await page.goto('./');
  await page.getByRole('button',{name:'Settings'}).click();
  const file = page.locator('input[type=file]');
  await file.setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('{')});
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.locator('.progress')).toContainText('0 shots recorded');
  await file.setInputFiles({name:'board.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({version:0,state}))});
  await expect(page.locator('.progress')).toContainText('29 shots recorded');
  await expect(page.locator('.opening')).toHaveCount(0);
  await page.getByRole('button',{name:'Undo'}).click();
  await expect(page.locator('.opening')).toBeVisible();
  await page.getByRole('button',{name:'Redo'}).click();
  await page.reload();
  await expect(page.locator('.next-coordinate')).toHaveText('B1');
  await expect(page.locator('.recommendation-context')).toContainText('10 equally likely · 1/10 each');
  await expect(page.locator('.cell.tied')).toHaveCount(9);
  await expect(page.locator('#cell-0')).not.toHaveClass(/tied/);
  await page.getByRole('button',{name:/J1 unknown, equally likely, 10% hit/}).tap();
  await expect(page.locator('.selected-score')).toHaveText('10% hit');
  await page.getByRole('button',{name:'Sink ship'}).tap();
  await expect(page.locator('.cell.tied,.cell.recommended')).toHaveCount(0);
  await page.getByText('Game details & corrections').click();
  await expect(page.getByRole('button',{name:'Mark selected unavailable'})).toBeDisabled();
  await page.getByRole('button',{name:'Confirm sunk (1)'}).tap();
  await expect(page.locator('.recommendation-context')).toContainText('30 shots recorded');
  await expect(page.locator('.recommendation-context')).toContainText('10 misses');
  await page.getByRole('button',{name:'Undo'}).tap();
  await expect(page.locator('.cell.tied')).toHaveCount(9);
});

test('information ties can have unequal hit probabilities and shading follows bits', async ({page}) => {
  const state = {...newGame({size:3,fleet:[2],noTouch:true,hitContinues:true}),misses:[1,2,3]};
  await page.addInitScript(({key,state}) => localStorage.setItem(key,JSON.stringify({version:0,state})),{key:SAVE_KEY,state});
  await page.goto('./');
  await page.getByRole('button',{name:'Settings'}).click();
  await page.getByLabel('Strategy').selectOption('information');
  await page.getByLabel('Heatmap',{exact:true}).check();
  await expect(page.locator('.recommendation-context')).toContainText('4 tied on information');
  await expect(page.locator('.recommendation-context')).toContainText('60% hit chance');
  await expect(page.locator('.heatmap-legend')).toContainText('expected information in bits');
  await page.locator('#cell-4').click();
  await expect(page.locator('.selected-score')).toHaveText('40% hit · 0.97 bits');
  await expect(page.locator('#cell-4')).toHaveAccessibleName(/tied for information/);
  await expect(page.locator('#cell-0')).not.toHaveAttribute('style',/--shade/);
  for (const colorScheme of ['light','dark'] as const) {
    await page.emulateMedia({colorScheme});
    const shade = (id:number) => page.locator('#cell-'+id).evaluate(el => parseFloat(getComputedStyle(el).getPropertyValue('--shade')));
    expect(await shade(7)).toEqual(await shade(4));
    expect(await shade(7)).toBeGreaterThan(await shade(6));
  }
  await page.getByLabel('Strategy').selectOption('hit');
  await expect(page.locator('.heatmap-legend')).toContainText('exact hit probability');
  await expect(page.locator('.cell.tied')).toHaveCount(0);
});

test('a stale tab cannot replace newer observations on hide and can recover either copy', async ({page,context}) => {
  await page.goto('./');
  await expect(page.locator('.recommended')).toHaveCount(1);
  const second = await context.newPage();
  await second.goto('./');
  await expect(second.locator('.recommended')).toHaveCount(1);
  await page.locator('#cell-25').click();
  await page.getByRole('button',{name:'Hit',exact:true}).click();
  await expect(second.getByRole('alert')).toContainText('Saving here is paused');
  await second.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true})));
  await second.getByRole('button',{name:'Load saved game'}).click();
  await expect(second.locator('#cell-25')).toHaveAccessibleName('C6 hit');
  await second.locator('#cell-0').click();
  await second.getByRole('button',{name:'Miss',exact:true}).click();
  await page.getByRole('button',{name:'Overwrite saved game'}).click();
  await expect(second.getByRole('alert')).toContainText('Saving here is paused');
  await second.reload();
  await expect(second.locator('#cell-25')).toHaveAccessibleName('C6 hit');
  await expect(second.locator('#cell-0')).toHaveAccessibleName(/^A1 unknown/);
});

test('small phone touch targets, resized text, keyboard focus and landscape', async ({page}) => {
  await page.setViewportSize({width:320,height:568});
  await page.goto('./');
  await expect(page.locator('.recommended')).toHaveCount(1);
  const cell = page.locator('#cell-99');
  const box = await cell.boundingBox();
  expect(box?.width).toBeGreaterThanOrEqual(24);
  expect(box?.height).toBeGreaterThanOrEqual(24);
  await expect(page.getByRole('button',{name:'Sink ship'})).toBeInViewport({ratio:1});
  await cell.tap();
  await expect(page.getByRole('status',{name:'Selected coordinate'})).toHaveText('J10 selected');
  await cell.focus();
  await page.keyboard.press('Home');
  await expect(page.locator('#cell-90')).toBeFocused();
  expect(await page.locator('#cell-90').evaluate(el=>getComputedStyle(el).outlineStyle)).not.toBe('none');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('status',{name:'Selected coordinate'})).toHaveText('J1 selected');
  await page.getByRole('button',{name:'Settings'}).click();
  await page.evaluate(()=>{document.documentElement.style.fontSize='200%'});
  for (const [width,height] of [[320,568],[844,390],[1200,900]]) {
    await page.setViewportSize({width,height});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  }
});

test('production HTML has useful instructions and the canonical address before hydration', async ({browser,baseURL}) => {
  const context = await browser.newContext({javaScriptEnabled:false});
  const page = await context.newPage();
  await page.goto(baseURL!);
  await expect(page).toHaveTitle('Sea Battle Solver for GamePigeon');
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href','https://jonathan-garcia.dev/sea-battle-solver/');
  await page.locator('#about > summary').click();
  await page.locator('#help summary').click();
  await expect(page.locator('#help')).toContainText('10–15 shots');
  await expect(page.locator('#help')).toContainText('One turn can include several shots');
  await page.locator('#model summary').click();
  await expect(page.locator('#model a')).toHaveAttribute('href',/benchmarks\/results\/expanded\/README.md/);
  await context.close();
});
