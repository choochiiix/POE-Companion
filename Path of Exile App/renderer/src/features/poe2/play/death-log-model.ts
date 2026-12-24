export const deathStorageKey = 'poe-companion.play.death-log.v1';
export const maxDeathSessions = 40, maxDeathEntries = 250;
export const mechanics = [
  'Physical hit', 'Fire hit', 'Cold hit', 'Lightning hit', 'Chaos hit',
  'Damage over time / ground effect', 'Stun / interruption', 'Freeze / chill',
  'Bleed / poison', 'Resource depletion', 'Positioning / timing', 'Unknown / other',
] as const;
export type Mechanic = typeof mechanics[number];
export type DeathEntry = { id: string; timestamp: number; level: number | null; area: string; mechanics: Mechanic[]; note: string };
export type DeathSession = { id: string; name: string; buildId: string; buildName: string; created: number; archivedAt?: number; entries: DeathEntry[] };
type Undo = { sessionId: string; entryId: string; previous?: DeathEntry };
export type DeathStore = { version: 1; sessions: DeathSession[]; selectedId: string; undo?: Undo };

export function initialDeathStore(): DeathStore { return { version: 1, sessions: [], selectedId: '' }; }
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const text = (value: unknown, maximum: number, optional = false): value is string => typeof value === 'string' &&
  value.length <= maximum && (optional || !!value.trim()) && !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(value);
const time = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value > 0 && value <= 8.64e15;
function validateEntry(raw: unknown): DeathEntry {
  if (!record(raw) || !text(raw.id, 128) || !time(raw.timestamp) || raw.level !== null &&
    (typeof raw.level !== 'number' || !Number.isInteger(raw.level) || raw.level < 1 || raw.level > 100) ||
    !text(raw.area, 120, true) || !text(raw.note, 500, true) || !Array.isArray(raw.mechanics) ||
    raw.mechanics.some(value => !mechanics.includes(value as Mechanic)) || new Set(raw.mechanics).size !== raw.mechanics.length)
    throw Error('Invalid death observation.');
  return { id: raw.id, timestamp: raw.timestamp, level: raw.level as number | null, area: raw.area,
    mechanics: [...raw.mechanics] as Mechanic[], note: raw.note };
}
export function validateDeathStore(raw: unknown): DeathStore {
  if (!record(raw) || raw.version !== 1 || !Array.isArray(raw.sessions) || raw.sessions.length > maxDeathSessions ||
    typeof raw.selectedId !== 'string') throw Error('Invalid death log.');
  const sessions = raw.sessions.map(value => {
    if (!record(value) || !text(value.id, 128) || !text(value.name, 160) || !text(value.buildId, 420) ||
      !text(value.buildName, 420) || !time(value.created) ||
      value.archivedAt !== undefined && (!time(value.archivedAt) || value.archivedAt < value.created) ||
      !Array.isArray(value.entries) || value.entries.length > maxDeathEntries) throw Error('Invalid death session.');
    const entries = value.entries.map(validateEntry);
    if (new Set(entries.map(entry => entry.id)).size !== entries.length) throw Error('Duplicate death observation.');
    return { id: value.id, name: value.name, buildId: value.buildId, buildName: value.buildName, created: value.created,
      ...(value.archivedAt !== undefined ? { archivedAt: value.archivedAt as number } : {}), entries };
  });
  if (new Set(sessions.map(session => session.id)).size !== sessions.length ||
    (sessions.length ? !sessions.some(session => session.id === raw.selectedId) : raw.selectedId !== '')) throw Error('Invalid death session selection.');
  let undo: Undo | undefined;
  if (raw.undo !== undefined) {
    if (!record(raw.undo) || !text(raw.undo.sessionId, 128) || !text(raw.undo.entryId, 128)) throw Error('Invalid undo entry.');
    const undoRecord = raw.undo;
    const session = sessions.find(row => row.id === undoRecord.sessionId);
    if (!session?.entries.some(entry => entry.id === undoRecord.entryId)) throw Error('Missing undo observation.');
    const previous = raw.undo.previous === undefined ? undefined : validateEntry(raw.undo.previous);
    if (previous && previous.id !== raw.undo.entryId) throw Error('Invalid previous observation.');
    undo = { sessionId: raw.undo.sessionId, entryId: raw.undo.entryId, previous };
  }
  return { version: 1, sessions, selectedId: raw.selectedId, ...(undo ? { undo } : {}) };
}

export function addSession(store: DeathStore, session: Omit<DeathSession, 'entries' | 'archivedAt'>) {
  if (store.sessions.length >= maxDeathSessions) throw Error('Death log session limit reached.');
  return validateDeathStore({ ...store, sessions: [...store.sessions, { ...session, entries: [] }], selectedId: session.id, undo: undefined });
}
export function selectSession(store: DeathStore, id: string) {
  if (!store.sessions.some(row => row.id === id)) throw Error('Death session unavailable.');
  return { ...store, selectedId: id };
}
export function archiveSession(store: DeathStore, id: string, archivedAt?: number) {
  return validateDeathStore({ ...store, sessions: store.sessions.map(session => session.id === id ? { ...session, archivedAt } : session), undo: undefined });
}
export function recordDeath(store: DeathStore, sessionId: string, entry: DeathEntry, editing = false) {
  const session = store.sessions.find(row => row.id === sessionId);
  if (!session || session.archivedAt) throw Error('Choose an unarchived death session first.');
  const previous = session.entries.find(row => row.id === entry.id);
  if (editing ? !previous : !!previous || session.entries.length >= maxDeathEntries) throw Error('Death observation unavailable or session full.');
  return validateDeathStore({ ...store,
    sessions: store.sessions.map(row => row.id === sessionId ? { ...row, entries: previous ?
      row.entries.map(value => value.id === entry.id ? entry : value) : [...row.entries, entry] } : row),
    undo: { sessionId, entryId: entry.id, previous },
  });
}
export function undoDeath(store: DeathStore) {
  if (!store.undo) return store;
  const undo = store.undo;
  return validateDeathStore({ ...store, undo: undefined, sessions: store.sessions.map(row => row.id === undo.sessionId ? {
    ...row, entries: undo.previous ? row.entries.map(entry => entry.id === undo.entryId ? undo.previous : entry) :
      row.entries.filter(entry => entry.id !== undo.entryId),
  } : row) });
}
export function deathPatterns(sessions: readonly DeathSession[]) {
  return mechanics.map(mechanic => ({
    mechanic,
    count: sessions.reduce((total, session) => total + session.entries.filter(entry => entry.mechanics.includes(mechanic)).length, 0),
    sessions: sessions.filter(session => session.entries.some(entry => entry.mechanics.includes(mechanic))).length,
  })).filter(row => row.count > 0).sort((a, b) => b.count - a.count || a.mechanic.localeCompare(b.mechanic));
}
