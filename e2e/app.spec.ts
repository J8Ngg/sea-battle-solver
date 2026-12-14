import { test, expect } from '@playwright/test';
import { initialHistory } from '../src/engine/gameState';
import { newGame } from '../src/engine/types';
import { encodeSave, SAVE_KEY } from '../src/persistence/storage';
import { PREFERENCES_KEY } from '../src/persistence/preferences';

test('mobile entry, sink, correction, undo, redo, and refresh', async ({page}) => {
  const errors:string[]=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto('./');
  await expect(page.locator('.next-coordinate')).toHaveText(/^[A-J](10|[1-9])$/);
  await page.getByRole('button',{name:/^A1 unknown/}).click();
  await page.getByRole('button',{name:'Miss',exact:true}).click();
  await expect(page.getByRole('button',{name:'A1 miss',exact:true})).toBeVisible();
  await page.getByRole('button',{name:/^H6 unknown/}).click();
  await page.getByRole('button',{name:'Hit',exact:true}).click();
  await page.getByRole('button',{name:/^H7 unknown/}).click();
  await page.getByRole('button',{name:'Sink ship',exact:true}).click();
  await page.getByRole('button',{name:'Confirm sunk (2)'}).click();
  await expect(page.getByRole('button',{name:'G5 blocked',exact:true})).toBeVisible();
  await expect(page.getByLabel('2-cell ships remaining: 2')).toBeVisible();
  await page.getByRole('button',{name:'Undo',exact:true}).click();
  await expect(page.getByRole('button',{name:/^G5 unknown/})).toBeVisible();
  await page.getByRole('button',{name:'Redo',exact:true}).click();
  await page.reload();
  await expect(page.getByRole('button',{name:'H7 sunk',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'H7 sunk',exact:true}).click();
  await page.getByRole('button',{name:'Reopen ship',exact:true}).click();
  await expect(page.getByRole('button',{name:/^G5 unknown/})).toBeVisible();
  await page.getByRole('button',{name:'Clear cell',exact:true}).click();
  await expect(page.getByRole('button',{name:/^H7 unknown/})).toBeVisible();
  await page.getByRole('button',{name:'Undo',exact:true}).click();
  await expect(page.getByRole('button',{name:'H7 hit',exact:true})).toBeVisible();
  expect(errors).toEqual([]);
});

test('a singleton final sink completes the game without another suggestion', async ({page}) => {
  const saved=encodeSave(initialHistory(newGame({size:3,fleet:[1],noTouch:true,hitContinues:true})));
  await page.addInitScript(({key,value})=>localStorage.setItem(key,value),{key:SAVE_KEY,value:saved});
  await page.goto('./');
  await page.getByRole('button',{name:/^B2 unknown/}).click();
  await page.getByRole('button',{name:'Sink ship',exact:true}).click();
  await page.getByRole('button',{name:'Confirm sunk (1)'}).click();
  await expect(page.locator('.next-coordinate')).toHaveText('Done.');
  await expect(page.locator('.cell.recommended')).toHaveCount(0);
});

test('contradictions are visible and clear after correction', async ({page}) => {
  const state={...newGame({size:3,fleet:[2],noTouch:true,hitContinues:true}),misses:[1,2,3,4,5,6,7,8]};
  await page.addInitScript(({key,value})=>localStorage.setItem(key,value),{key:SAVE_KEY,value:encodeSave(initialHistory(state))});
  await page.goto('./');
  await expect(page.getByRole('alert')).toContainText('No legal complete fleet');
  await expect(page.locator('.cell.recommended')).toHaveCount(0);
  await page.getByRole('button',{name:'A2 miss',exact:true}).click();
  await page.getByRole('button',{name:'Clear cell',exact:true}).click();
  await expect(page.locator('.next-coordinate')).toHaveText('A1');
  await expect(page.getByText('Forced hit · 100% hit chance')).toBeVisible();
});

test('narrow screen has no horizontal overflow, and keyboard navigation works', async ({page}) => {
  await page.setViewportSize({width:320,height:740});
  await page.goto('./');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await expect(page.getByRole('button',{name:/^J10 unknown/})).toBeVisible();
  await page.getByRole('button',{name:/^A1 unknown/}).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('button',{name:/^A2 unknown/})).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('button',{name:/^B2 unknown/})).toBeFocused();
  await page.getByRole('button',{name:'Settings',exact:true}).click();
  await page.getByLabel('Appearance').selectOption('dark');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test('production shell and solver worker reload and run offline under the repository subpath', async ({page,context}) => {
  await page.goto('./');
  await page.evaluate(async()=>{await navigator.serviceWorker.ready;});
  await page.reload();
  await page.waitForFunction(()=>Boolean(navigator.serviceWorker.controller));
  await page.getByRole('button',{name:/^A1 unknown/}).click();
  await page.getByRole('button',{name:'Miss',exact:true}).click();
  await page.getByLabel('Heatmap', {exact:true}).check();
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('button',{name:'A1 miss',exact:true})).toBeVisible();
  await expect(page.getByLabel('Heatmap', {exact:true})).toBeChecked();
  await expect(page.locator('.next-coordinate')).toHaveText(/^[A-J](10|[1-9])$/);
  await page.getByRole('button',{name:/^B5 unknown/}).click();
  await page.getByRole('button',{name:'Sink ship',exact:true}).click();
  await page.getByRole('button',{name:'Confirm sunk (1)'}).click();
  await expect(page.getByRole('button',{name:'C6 blocked',exact:true})).toBeVisible();
  await expect(page.locator('.next-coordinate')).toHaveText(/^[A-J](10|[1-9])$/);
});

for (const width of [320,375,390]) test(`large input at ${width}px selects, corrects, sinks, and stays within viewport`, async ({page})=>{
  await page.setViewportSize({width,height:844});
  await page.goto('./');
  await page.getByRole('button',{name:'Large controls',exact:true}).click();
  const picker=page.getByRole('region',{name:'Large coordinate picker'});
  for (const box of await picker.getByRole('button').evaluateAll(buttons=>buttons.map(button=>{
    const {width,height}=button.getBoundingClientRect();return {width,height};
  }))) {expect(box.width).toBeGreaterThanOrEqual(44);expect(box.height).toBeGreaterThanOrEqual(44);}
  await picker.getByRole('button',{name:'Row H',exact:true}).click();
  await picker.getByRole('button',{name:'Column 4',exact:true}).click();
  await expect(page.getByRole('status',{name:'Selected coordinate'})).toHaveText('H4 selected');
  await picker.getByRole('button',{name:'Column 5',exact:true}).click();
  await expect(page.getByRole('status',{name:'Selected coordinate'})).toHaveText('H5 selected');
  await page.getByRole('button',{name:'Hit',exact:true}).click();
  await expect(page.getByRole('button',{name:/^H4 unknown/})).toBeVisible();
  await expect(page.getByRole('button',{name:'H5 hit',exact:true})).toBeVisible();
  await picker.getByRole('button',{name:'Row H',exact:true}).click();
  await picker.getByRole('button',{name:'Column 6',exact:true}).click();
  await page.getByRole('button',{name:'Sink ship',exact:true}).click();
  await picker.getByRole('button',{name:'Column 7',exact:true}).click();
  await page.getByRole('button',{name:'Add H7 to ship',exact:true}).click();
  await expect(page.getByRole('button',{name:'Confirm sunk (3)',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Remove H7 from ship',exact:true}).click();
  await page.getByRole('button',{name:'Confirm sunk (2)',exact:true}).click();
  await expect(page.getByRole('button',{name:'G4 blocked',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Undo',exact:true}).click();
  await expect(page.getByRole('button',{name:/^G4 unknown/})).toBeVisible();
  await expect(page.getByRole('button',{name:'H5 hit',exact:true})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.getByRole('button',{name:'Quick miss'}).click();
  await expect(picker).toHaveCount(0);
  await page.getByRole('button',{name:/^A1 unknown/}).click();
  await expect(page.getByRole('button',{name:'A1 miss',exact:true})).toBeVisible();
});

test('all preferences survive reload, undo, and new game independently of game state', async ({page})=>{
  await page.goto('./');
  await page.getByRole('button',{name:'Settings',exact:true}).click();
  await page.getByRole('combobox',{name:'Strategy',exact:true}).selectOption('information');
  await page.getByRole('combobox',{name:'Search budget',exact:true}).selectOption('80000');
  await page.getByRole('combobox',{name:'Appearance',exact:true}).selectOption('dark');
  await page.getByLabel('Heatmap',{exact:true}).check();
  await page.getByRole('button',{name:/^A1 unknown/}).click();
  await page.getByRole('button',{name:'Miss',exact:true}).click();
  await page.reload();
  await expect(page.getByRole('button',{name:'A1 miss',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Settings',exact:true}).click();
  const verify=async()=>{
    await expect(page.getByRole('combobox',{name:'Strategy',exact:true})).toHaveValue('information');
    await expect(page.getByRole('combobox',{name:'Search budget',exact:true})).toHaveValue('80000');
    await expect(page.getByRole('combobox',{name:'Appearance',exact:true})).toHaveValue('dark');
    await expect(page.getByLabel('Heatmap',{exact:true})).toBeChecked();
  };
  await verify();
  await page.getByRole('button',{name:'New game',exact:true}).click();
  await page.getByRole('button',{name:'Start new game',exact:true}).click();
  await verify();
  await page.getByRole('button',{name:'Undo',exact:true}).click();
  await verify();
  await expect(page.getByRole('button',{name:'A1 miss',exact:true})).toBeVisible();
});

test('information fallback and heatmap certification are explicit',async({page})=>{
  await page.goto('./');
  await page.getByRole('button',{name:'Settings',exact:true}).click();
  await page.getByRole('combobox',{name:'Strategy',exact:true}).selectOption('information');
  await expect(page.getByText('Information gain unavailable within search budget. Using legal-placement heuristic.')).toBeVisible();
  await expect(page.locator('.recommendation-context').getByText('16 equal scores',{exact:true})).toBeVisible();
  await page.getByLabel('Heatmap',{exact:true}).check();
  await expect(page.locator('.heatmap-legend')).toContainText('Only the recommended square is certified');
  await expect(page.locator('.recommendation-context')).not.toContainText('%');
  await expect(page.locator('.cell.tied')).toHaveCount(0);
});

test('exact information positions do not show a fallback warning',async({page})=>{
  await page.addInitScript(({key,value})=>localStorage.setItem(key,value),{
    key:SAVE_KEY,value:encodeSave(initialHistory(newGame({size:3,fleet:[1],noTouch:true,hitContinues:true})))
  });
  await page.goto('./');
  await page.getByRole('button',{name:'Settings',exact:true}).click();
  await page.getByRole('combobox',{name:'Strategy',exact:true}).selectOption('information');
  await expect(page.locator('.method')).toHaveText('Exact');
  await expect(page.getByText(/Information gain unavailable/)).toHaveCount(0);
  await page.getByLabel('Heatmap',{exact:true}).check();
  await expect(page.locator('.heatmap-legend')).toContainText('All positive-scoring cells occur in legal complete fleets');
});

test('page lifecycle and tab return retain observations and usable controls',async({page,context})=>{
  await page.goto('./');
  await page.getByRole('button',{name:'Quick miss'}).click();
  await page.getByRole('button',{name:/^J10 unknown/}).click();
  await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true})));
  const other=await context.newPage();
  await other.goto('about:blank');
  await page.bringToFront();
  await other.close();
  await page.reload();
  await expect(page.getByRole('button',{name:'J10 miss',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Undo',exact:true}).click();
  await expect(page.getByRole('button',{name:/^J10 unknown/})).toBeVisible();
  await expect(page.locator('.next-coordinate')).toHaveText(/^[A-J](10|[1-9])$/);
});

test('unsupported preferences fall back without discarding a valid game',async({page})=>{
  await page.addInitScript(({gameKey,game,prefKey})=>{
    localStorage.setItem(gameKey,game);localStorage.setItem(prefKey,JSON.stringify({version:999,values:{theme:'dark'}}));
  },{gameKey:SAVE_KEY,game:encodeSave(initialHistory({...newGame(),misses:[0]})),prefKey:PREFERENCES_KEY});
  await page.goto('./');
  await expect(page.getByRole('button',{name:'A1 miss',exact:true})).toBeVisible();
  await expect(page.locator('.notice')).toContainText(/preferences/i);
  await page.getByRole('button',{name:'Settings',exact:true}).click();
  await expect(page.getByRole('combobox',{name:'Appearance',exact:true})).toHaveValue('system');
});

test('rapid input cancels old work and quick-entry does not overwrite observations', async ({page}) => {
  await page.goto('./');
  await page.getByRole('button',{name:'Quick miss'}).click();
  for (const coord of ['A1','A2','A3','A4','A5','A6']) await page.getByRole('button',{name:new RegExp(`^${coord} unknown`)}).click();
  await expect(page.locator('.next-coordinate')).toHaveText(/^[A-J](10|[1-9])$/);
  const next=await page.locator('.next-coordinate').textContent();
  expect(['A1','A2','A3','A4','A5','A6']).not.toContain(next);
  await page.getByRole('button',{name:'Quick hit'}).click();
  await page.getByRole('button',{name:'A1 miss',exact:true}).click();
  await expect(page.getByRole('alert')).toContainText('Quick entry only changes unknown cells');
  await expect(page.getByRole('button',{name:'Hit',exact:true})).toBeDisabled();
  await expect(page.getByRole('button',{name:'A1 miss',exact:true})).toBeVisible();
});
