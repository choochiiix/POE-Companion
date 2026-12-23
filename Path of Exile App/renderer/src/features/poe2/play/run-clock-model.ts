import { campaignActs } from '../campaign/campaign-planner.ts';

export const clockStorageKey = 'poe-companion.play.run-clock.v1.poe2';
export const maxSplits = 24;
const maxElapsed = 30 * 24 * 60 * 60 * 1000;
const maxRecords = 100;
export type Best = { labels: string[]; splits: number[]; time: number; finishedAt: number };
export type ClockRun = { labels: string[]; splits: number[]; status: 'idle' | 'running' | 'paused' | 'finished'; elapsed: number; startedAt: number | null; finishedAt: number | null; reference?: Best };
export type ClockStore = { version: 1; run: ClockRun; bests: Best[] };
export const campaignSplits = campaignActs.filter(act => act.id !== 'endgame').map(act => act.title);
export const endgameSplits = campaignActs.map(act => act.title);

export function validateLabels(value: unknown): string[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > maxSplits || value.some(label => typeof label !== 'string' || !label.trim() || label.trim().length > 64)) throw new TypeError('Use 1–24 split names, 1–64 characters each.');
  return value.map(label => label.trim());
}
export function routeKey(labels: readonly string[]) { return JSON.stringify(labels); }
export function personalBest(store: ClockStore, labels = store.run.labels) { return store.bests.find(best => routeKey(best.labels) === routeKey(labels)); }
const object = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === 'object' && !Array.isArray(value));
const duration = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= maxElapsed;
const timestamp = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 8.64e15;
const bounded = (value: number) => Math.max(0, Math.min(maxElapsed, Math.floor(value)));

function parseSplits(value: unknown, labels: string[]): number[] {
  if (!Array.isArray(value) || value.length > labels.length || value.some((split,index) => !duration(split) || index > 0 && split < value[index - 1])) throw new TypeError('Invalid split times.');
  return [...value];
}
function parseBest(value: unknown): Best {
  if (!object(value)) throw new TypeError('Invalid personal best.');
  const labels = validateLabels(value.labels), splits = parseSplits(value.splits, labels);
  if (splits.length !== labels.length || !duration(value.time) || value.time !== splits.at(-1) || !timestamp(value.finishedAt)) throw new TypeError('Invalid personal best.');
  return { labels, splits, time: value.time, finishedAt: value.finishedAt };
}
export function freshRun(labels: string[]): ClockRun {
  return { labels: validateLabels(labels), splits: [], status:'idle', elapsed:0, startedAt:null, finishedAt:null };
}
export function initialClock(): ClockStore { return { version:1, run:freshRun(campaignSplits), bests:[] }; }
export function parseClock(raw: string | null): ClockStore {
  if (raw === null) return initialClock();
  if (raw.length > 350_000) throw new TypeError('Run clock data is too large.');
  const value: unknown = JSON.parse(raw);
  if (!object(value) || value.version !== 1 || !object(value.run) || !Array.isArray(value.bests) || value.bests.length > maxRecords) throw new TypeError('Invalid run clock data.');
  const run = value.run;
  const labels = validateLabels(run.labels), splits = parseSplits(run.splits, labels);
  const status = run.status;
  if (status !== 'idle' && status !== 'running' && status !== 'paused' && status !== 'finished' || !duration(run.elapsed) || (splits.at(-1) ?? 0) > run.elapsed) throw new TypeError('Invalid run clock state.');
  if (status === 'running' ? !timestamp(run.startedAt) : run.startedAt !== null) throw new TypeError('Invalid clock start.');
  if (status === 'finished' ? !timestamp(run.finishedAt) || splits.length !== labels.length || run.elapsed !== splits.at(-1) : run.finishedAt !== null || splits.length === labels.length) throw new TypeError('Invalid completed run.');
  if (status === 'idle' && (run.elapsed !== 0 || splits.length > 0)) throw new TypeError('Idle clock contains elapsed time.');
  const bests = value.bests.map(parseBest);
  if (new Set(bests.map(best => routeKey(best.labels))).size !== bests.length) throw new TypeError('Duplicate personal best route.');
  const reference = run.reference === undefined ? undefined : parseBest(run.reference);
  if (reference && routeKey(reference.labels) !== routeKey(labels)) throw new TypeError('Comparison route differs.');
  return { version:1, run:{ labels, splits, status, elapsed:run.elapsed, startedAt:run.startedAt as number|null, finishedAt:run.finishedAt as number|null, ...(reference ? {reference} : {}) }, bests };
}

/** Elapsed at the given moment; the caller may supply monotonic time since the last anchor. */
export function elapsedAt(run: ClockRun, wallNow: number, monotonicSinceStart?: number) {
  return run.status === 'running' ? bounded(run.elapsed + Math.max(0, monotonicSinceStart ?? wallNow - (run.startedAt ?? wallNow))) : run.elapsed;
}
export function changeRoute(store: ClockStore, labels: string[]): ClockStore {
  if (store.run.status !== 'idle') throw new TypeError('Start a fresh run before changing splits.');
  return { ...store, run:freshRun(labels) };
}
export function startClock(store: ClockStore, wallNow: number): ClockStore {
  const run = store.run;
  if (run.status !== 'idle' && run.status !== 'paused') return store;
  const reference = run.status === 'idle' ? personalBest(store) : run.reference;
  return { ...store, run: { ...run, status:'running', startedAt:wallNow, ...(reference ? { reference } : {}) } };
}
export function pauseClock(store: ClockStore, elapsed: number): ClockStore {
  if (store.run.status !== 'running') return store;
  return { ...store, run: { ...store.run, status:'paused', elapsed:bounded(elapsed), startedAt:null } };
}
function replaceBest(bests: Best[], best: Best | undefined, labels: string[]) {
  const others = bests.filter(row => routeKey(row.labels) !== routeKey(labels));
  return (best ? [...others, best] : others).sort((a,b) => a.finishedAt - b.finishedAt).slice(-maxRecords);
}
export function splitClock(store: ClockStore, elapsed: number, wallNow: number): ClockStore {
  const run = store.run;
  if (run.status !== 'running') return store;
  const time = bounded(Math.max(elapsed, run.splits.at(-1) ?? 0));
  const splits = [...run.splits,time];
  if (splits.length < run.labels.length) return { ...store, run:{...run,splits,elapsed:time,startedAt:wallNow} };
  const previous = personalBest(store);
  const best: Best = { labels:[...run.labels], splits:[...splits], time, finishedAt:wallNow };
  return { ...store, run:{...run,splits,elapsed:time,status:'finished',startedAt:null,finishedAt:wallNow}, bests: !previous || time < previous.time ? replaceBest(store.bests,best,run.labels) : store.bests };
}
export function undoSplit(store: ClockStore, elapsed: number, wallNow: number): ClockStore {
  const run = store.run;
  if (!run.splits.length) return store;
  const splits = run.splits.slice(0,-1);
  const currentBest = personalBest(store);
  const recordedThisRun = run.status === 'finished' && currentBest?.finishedAt === run.finishedAt && currentBest.time === run.elapsed && JSON.stringify(currentBest.splits) === JSON.stringify(run.splits);
  const bests = recordedThisRun ? replaceBest(store.bests,run.reference,run.labels) : store.bests;
  const running = run.status === 'running' || run.status === 'finished';
  return { ...store, bests, run:{ ...run, splits, elapsed:bounded(Math.max(elapsed,splits.at(-1) ?? 0)), status:running ? 'running' : 'paused', startedAt:running ? wallNow : null, finishedAt:null } };
}
export function resetClock(store: ClockStore): ClockStore { return { ...store, run:freshRun(store.run.labels) }; }

export function clockRows(run: ClockRun) {
  return run.labels.map((label,index) => {
    const time = run.splits[index];
    const previous = index > 0 ? run.splits[index - 1] : 0;
    const best = run.reference?.splits[index];
    return { label, time, segment: time === undefined ? undefined : time - previous, best, delta: time === undefined || best === undefined ? undefined : time - best };
  });
}
export function formatClock(ms:number, tenths = true) {
  const value = Math.max(0,Math.floor(ms));
  const hours = Math.floor(value / 3600000), minutes = Math.floor(value / 60000) % 60, seconds = Math.floor(value / 1000) % 60;
  return `${String(hours).padStart(2,'0')}:${String(minutes).padStart(2,'0')}:${String(seconds).padStart(2,'0')}${tenths ? `.${Math.floor(value / 100) % 10}` : ''}`;
}
export function formatDelta(ms:number) { return `${ms < 0 ? '−' : '+'}${formatClock(Math.abs(ms))}`; }
export function runSummary(run:ClockRun, elapsed:number) {
  return [`PoE2 run · ${formatClock(elapsed)} · ${run.status}`, '', ...clockRows(run).map(row => `${row.label}: ${row.time === undefined ? '—' : formatClock(row.time)}${row.segment === undefined ? '' : ` (segment ${formatClock(row.segment)})`}${row.delta === undefined ? '' : ` · ${formatDelta(row.delta)} vs PB`}`)].join('\n');
}
const csvCell = (value:string) => `"${(/^[=+\-@\t\r]/.test(value) ? "'" + value : value).replace(/"/g,'""')}"`;
export function runCsv(run:ClockRun) {
  return ['Split,Cumulative milliseconds,Segment milliseconds,PB milliseconds,Delta milliseconds',...clockRows(run).map(row=>[csvCell(row.label),row.time??'',row.segment??'',row.best??'',row.delta??''].join(','))].join('\r\n');
}
