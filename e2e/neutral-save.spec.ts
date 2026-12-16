import { test,expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { decodeSave } from '../src/persistence/storage';

test('a downloaded manual board restores its evidence in a fresh session',async({page,browser,baseURL})=>{
  await page.goto('./');
  await page.getByRole('button',{name:/^A1 unknown/}).click();
  await page.getByRole('button',{name:'Miss',exact:true}).click();
  await expect(page.locator('.cell.miss')).toHaveCount(1);
  await expect(page.locator('.cell.unknown.recommended')).toHaveCount(1);
  await page.getByRole('button',{name:'Settings'}).click();
  const downloading=page.waitForEvent('download');
  await page.getByRole('button',{name:'Export game'}).click();
  const file=await downloading;
  const raw=await readFile(await file.path(),'utf8');
  expect(decodeSave(raw).present.misses).toEqual([0]);
  const other=await browser.newPage();
  try {
    await other.goto(baseURL!);
    await other.getByRole('button',{name:'Settings'}).click();
    await other.locator('input[type=file]').setInputFiles({name:file.suggestedFilename(),
      mimeType:'application/json',buffer:Buffer.from(raw)});
    await expect(other.locator('.cell.miss')).toHaveCount(1);
    await expect(other.getByRole('button',{name:'A1 miss',exact:true})).toBeVisible();
    // Balanced search can fall back to the placement ranking when its time budget expires.
    await expect(other.locator('.cell.unknown.recommended')).toHaveCount(1);
    await expect(other.locator('.next-coordinate')).toHaveText(/^[A-J](?:10|[1-9])$/);
  }finally{await other.close();}
});
