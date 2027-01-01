import { useSyncExternalStore } from 'react';

export const goalLabels = {
  life: 'Life', energyShield: 'Energy Shield',
  fire: 'Fire', cold: 'Cold', lightning: 'Lightning', chaos: 'Chaos',
  strength: 'Strength', dexterity: 'Dexterity', intelligence: 'Intelligence',
  spirit: 'Remaining Spirit',
} as const;
export type GoalKey = keyof typeof goalLabels;
export type Goals = Partial<Record<GoalKey, number>>;
export const goalKeys = Object.keys(goalLabels) as GoalKey[];
export const isResistance = (key: string): key is 'fire' | 'cold' | 'lightning' | 'chaos' =>
  ['fire', 'cold', 'lightning', 'chaos'].includes(key);

export const defaultGoals: Goals = Object.freeze({ fire: 75, cold: 75, lightning: 75 });
export const goalsPrefix = 'poe-companion.poe2.goals.v1:';
export function validateGoals(raw: unknown): Goals {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw Error('Invalid goal list.');
  const goals: Goals = {};
  for (const [name, value] of Object.entries(raw)) {
    const key = name as GoalKey;
    if (!goalKeys.includes(key) || !Number.isSafeInteger(value) || value < 0 || value > 1_000_000)
      throw Error('Use whole-number goals from 0 to 1,000,000.');
    goals[key] = value;
  }
  return goals;
}

// Keep the session fallback isolated to writes that could not reach local storage.
const temporary = new Map<string, string>();
const listeners = new Set<() => void>();
function notify() { listeners.forEach(listener => listener()); }
function subscribe(listener: () => void) {
  listeners.add(listener);
  const refresh = (event: StorageEvent) => {
    if (event.key === null || event.key.startsWith(goalsPrefix)) listener();
  };
  window.addEventListener('storage', refresh);
  return () => { listeners.delete(listener); window.removeEventListener('storage', refresh); };
}
function stored(id: string) {
  const key = goalsPrefix + id;
  if (temporary.has(key)) return temporary.get(key)!;
  try { return localStorage.getItem(key); } catch { return null; }
}
function decode(raw: string | null): Goals | null {
  if (raw === null) return defaultGoals;
  try { return validateGoals(JSON.parse(raw)); } catch { return null; }
}
export function readGoals(buildId: string) { return decode(stored(buildId)) ?? {}; }
export function useGoals(buildId: string) {
  const raw = useSyncExternalStore(subscribe, () => stored(buildId));
  const goals = decode(raw);
  const warning = temporary.has(goalsPrefix + buildId) ? 'Goals are saved for this session only.'
    : goals === null ? 'Saved goals could not be read. Check your goal settings.' : '';
  return { goals: goals ?? {}, warning };
}
export function saveGoals(id: string, goals: Goals) {
  const key = goalsPrefix + id;
  const encoded = JSON.stringify(validateGoals(goals));
  try {
    localStorage.setItem(key, encoded);
    temporary.delete(key);
  } catch { temporary.set(key, encoded); }
  notify();
}
