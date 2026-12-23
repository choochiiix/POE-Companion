import { deathStorageKey, initialDeathStore, validateDeathStore, type DeathStore } from './death-log-model.ts';

type Snapshot = { store: DeathStore; warning: string };
let snapshot: Snapshot | undefined;
let savedRaw: string | null = null;
let sessionOnly = false;
const listeners = new Set<() => void>();
const publish = () => listeners.forEach(listener => listener());
export function readDeathSnapshot(): Snapshot {
  if (snapshot) return snapshot;
  try {
    savedRaw = localStorage.getItem(deathStorageKey);
    snapshot = { store: savedRaw === null ? initialDeathStore() : validateDeathStore(JSON.parse(savedRaw)), warning: '' };
  } catch {
    sessionOnly = true;
    snapshot = { store: initialDeathStore(), warning: 'Saved death log unavailable or invalid. Existing storage is preserved; new entries remain in this session.' };
  }
  return snapshot;
}
export function subscribeDeaths(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }
export function updateDeaths(update: (store: DeathStore) => DeathStore) {
  const previous = readDeathSnapshot();
  const checked = validateDeathStore(update(previous.store));
  if (!sessionOnly) {
    try {
      const raw = localStorage.getItem(deathStorageKey);
      if (raw !== savedRaw) {
        snapshot = undefined; readDeathSnapshot(); publish();
        throw Error('Death log changed in another tab. Review the updated records and retry.');
      }
    } catch (error) {
      if (snapshot !== previous) throw error;
      sessionOnly = true;
    }
    if (!sessionOnly) {
      try { savedRaw = JSON.stringify(checked); localStorage.setItem(deathStorageKey, savedRaw); }
      catch { sessionOnly = true; }
    }
  }
  snapshot = { store: checked, warning: sessionOnly ? 'Death log is retained in this session only.' : '' };
  publish();
}
if (typeof window !== 'undefined') window.addEventListener('storage', event => {
  if (event.key !== deathStorageKey && event.key !== null) return;
  if (sessionOnly) {
    if (snapshot) snapshot = { ...snapshot, warning: 'Another tab changed saved death records. Session-only observations remain available.' };
  } else snapshot = undefined;
  publish();
});
