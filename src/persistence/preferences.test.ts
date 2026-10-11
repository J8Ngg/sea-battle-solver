import { beforeEach,expect,it,vi } from 'vitest';
import { decodePreferences,DEFAULT_PREFERENCES,encodePreferences,PREFERENCES_KEY,restorePreferences } from './preferences';
import { initialHistory } from '../engine/gameState';
import { encodeSave,SAVE_KEY } from './storage';

beforeEach(()=>localStorage.clear());
it('round trips every supported setting',()=>{
  const values={strategy:'information',budget:80000,heatmap:true,theme:'dark'} as const;
  localStorage.setItem(PREFERENCES_KEY,encodePreferences(values));
  expect(restorePreferences()).toEqual({values});
});
it.each(['{','null','[]','{"version":0,"values":{}}','{"version":2,"values":{}}'])('recovers corrupted/outdated preferences without changing the game: %s',raw=>{
  const game=encodeSave(initialHistory());localStorage.setItem(SAVE_KEY,game);
  localStorage.setItem(PREFERENCES_KEY,raw);
  expect(restorePreferences().values).toEqual(DEFAULT_PREFERENCES);
  expect(restorePreferences().warning).toBeTruthy();
  expect(localStorage.getItem(SAVE_KEY)).toBe(game);
});
it('salvages valid fields and rejects coercion, unsupported budgets, and modes',()=>{
  const decoded=decodePreferences(JSON.stringify({version:1,values:{strategy:'optimal',budget:'8000',heatmap:'false',theme:'dark'}}));
  expect(decoded.values).toEqual({...DEFAULT_PREFERENCES,theme:'dark'});
  expect(decoded.warning).toBeTruthy();
});
it('handles blocked storage',()=>{
  const spy=vi.spyOn(Storage.prototype,'getItem').mockImplementation(()=>{throw new Error('Denied');});
  expect(restorePreferences().warning).toMatch(/cannot be saved/);
  spy.mockRestore();
});
