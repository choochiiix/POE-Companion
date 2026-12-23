import { clockStorageKey, elapsedAt, initialClock, parseClock, type ClockRun, type ClockStore } from './run-clock-model.ts';

type Snapshot = { store: ClockStore; warning: string };
let snapshot: Snapshot | undefined;
let savedRaw: string | null = null;
let sessionOnly = false;
let anchor: { run: ClockRun; performanceStart: number; wallOffset: number } | undefined;
const listeners = new Set<() => void>();
const publish = () => listeners.forEach(listener => listener());

function anchorRun(run: ClockRun) {
  anchor = run.status === 'running' ? { run, performanceStart: performance.now(), wallOffset: Math.max(0,Date.now() - (run.startedAt ?? Date.now())) } : undefined;
}
export function readClockSnapshot(): Snapshot {
  if (snapshot) return snapshot;
  try { savedRaw = localStorage.getItem(clockStorageKey); }
  catch { sessionOnly = true; snapshot = { store:initialClock(), warning:'Storage unavailable. Clock and records last for this session.' }; return snapshot; }
  try { snapshot = { store:parseClock(savedRaw), warning:'' }; }
  catch { snapshot = { store:initialClock(), warning:'Saved clock data could not be read. A fresh clock is ready.' }; }
  anchorRun(snapshot.store.run);
  return snapshot;
}
export function subscribeClock(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }
export function clockElapsed(run: ClockRun) {
  if (run.status !== 'running') return run.elapsed;
  if (!anchor || anchor.run !== run) anchorRun(run);
  return elapsedAt(run,Date.now(),anchor ? anchor.wallOffset + Math.max(0, performance.now() - anchor.performanceStart) : undefined);
}

export function updateClock(update: (store: ClockStore, elapsed: number, wallNow: number) => ClockStore) {
  const current = readClockSnapshot();
  const now = Date.now(), elapsed = clockElapsed(current.store.run);
  const next = update(current.store, elapsed, now);
  if (next === current.store) return;
  const checked = parseClock(JSON.stringify(next));
  if (!sessionOnly) {
    let raw: string | null;
    try { raw = localStorage.getItem(clockStorageKey); }
    catch { sessionOnly = true; raw = savedRaw; }
    if (!sessionOnly && raw !== savedRaw) {
      snapshot = undefined; anchor = undefined; readClockSnapshot(); publish();
      throw new TypeError('Run clock changed in another tab. Review and try again.');
    }
    if (!sessionOnly) {
      const encoded = JSON.stringify(checked);
      try { localStorage.setItem(clockStorageKey, encoded); savedRaw = encoded; }
      catch { sessionOnly = true; }
    }
  }
  snapshot = { store: checked, warning:sessionOnly ? 'Storage unavailable. Clock and records last for this session.' : '' };
  anchorRun(checked.run);
  publish();
}
if (typeof window !== 'undefined') window.addEventListener('storage', event => {
  if (event.key !== clockStorageKey && event.key !== null) return;
  if (sessionOnly) { if (snapshot) snapshot = { ...snapshot, warning:'Another tab changed the clock. Session data remains available.' }; }
  else { snapshot = undefined; anchor = undefined; }
  publish();
});
