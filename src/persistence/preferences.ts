import { scoped } from './storage';
import type { Size } from '../engine/modes';
import type { Strategy } from '../engine/types';

export interface Preferences {
  strategy: Strategy;
  budget: 8000 | 80000;
  heatmap: boolean;
  theme: 'system' | 'light' | 'dark';
}
export const PREFERENCES_KEY = 'sea-battle-solver:preferences';
export const DEFAULT_PREFERENCES: Preferences = {
  strategy: 'hit',
  budget: 8000,
  heatmap: false,
  theme: 'system',
};
export const encodePreferences = (values: Preferences) => JSON.stringify({ version: 1, values });

export function decodePreferences(raw: string | null): { values: Preferences; warning?: string } {
  if (raw === null) return { values: { ...DEFAULT_PREFERENCES } };
  try {
    if (raw.length > 4096) throw new Error('Oversized preferences');
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed !== 'object' ||
      !parsed ||
      !('version' in parsed) ||
      parsed.version !== 1 ||
      !('values' in parsed) ||
      typeof parsed.values !== 'object' ||
      !parsed.values
    )
      throw new Error('Unsupported preferences');
    const v = parsed.values as Record<string, unknown>;
    const values: Preferences = { ...DEFAULT_PREFERENCES };
    let invalid = false;
    if (v.strategy === 'hit' || v.strategy === 'information') values.strategy = v.strategy;
    else invalid = true;
    if (v.budget === 8000 || v.budget === 80000) values.budget = v.budget;
    else invalid = true;
    if (typeof v.heatmap === 'boolean') values.heatmap = v.heatmap;
    else invalid = true;
    if (v.theme === 'light' || v.theme === 'dark' || v.theme === 'system') values.theme = v.theme;
    else invalid = true;
    return {
      values,
      ...(invalid
        ? { warning: 'Some saved preferences were invalid. Defaults were used for those settings.' }
        : {}),
    };
  } catch {
    return {
      values: { ...DEFAULT_PREFERENCES },
      warning:
        'Saved preferences could not be read. Default settings were restored; your game save is separate.',
    };
  }
}
export function restorePreferences(size: Size = 10): ReturnType<typeof decodePreferences> {
  try {
    const result = decodePreferences(localStorage.getItem(scoped(PREFERENCES_KEY, size)));
    const raw = localStorage.getItem('sea-battle-solver:theme');
    const theme = ['system', 'light', 'dark'].find((t) => JSON.stringify(t) === raw);
    if (theme === 'system' || theme === 'light' || theme === 'dark') result.values.theme = theme;
    else if (size !== 10)
      result.values.theme = decodePreferences(localStorage.getItem(PREFERENCES_KEY)).values.theme;
    return result;
  } catch {
    return { values: { ...DEFAULT_PREFERENCES }, warning: 'Preferences cannot be saved in this browser.' };
  }
}
