import type { Item } from '@legacy/market/model.ts';

export type CurrencyDrop = { id: string; name: string; category: string; icon?: string | null };
export type TallyLine = { id: string; name: string; gained: number; spent: number };
export type TallyAction = { id: string; amount: number };
export type LootSession = {
  id: string; name: string; league: string; quote: string; started: number; updated: number;
  lines: TallyLine[]; undo: TallyAction[];
};
export type LootSave = { version: 1; favorites: string[] | null; sessions: LootSession[]; selectedId: string };
export const MAX_FAVORITES = 20, MAX_SESSIONS = 30, MAX_LINES = 250, MAX_UNDO = 100;
const MAX_AMOUNT = 1_000_000_000;

const text = (value: unknown, empty = false): value is string =>
  typeof value === 'string' && (empty || value.trim().length > 0) && value.length <= 512 && !/[\x00-\x1f]/.test(value);
const integer = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= MAX_AMOUNT;

export function validateLoot(value: unknown): LootSave {
  const empty: LootSave = { version: 1, favorites: null, sessions: [], selectedId: '' };
  if (!value || typeof value !== 'object') return empty;
  const data = value as LootSave;
  if (data.version !== 1 || !Array.isArray(data.sessions) || data.sessions.length > MAX_SESSIONS) return empty;
  const favorites = data.favorites === null ? null : Array.isArray(data.favorites)
    ? [...new Set(data.favorites.filter((id) => text(id)))].slice(0, MAX_FAVORITES) : null;
  const sessions: LootSession[] = [];
  const ids = new Set<string>();
  for (const session of data.sessions) {
    if (!session || !text(session.id) || ids.has(session.id) || !text(session.name) ||
      !text(session.league, true) || !text(session.quote, true) || (!session.league && session.quote) ||
      !Number.isSafeInteger(session.started) || session.started <= 0 ||
      !Number.isSafeInteger(session.updated) || session.updated < session.started ||
      !Array.isArray(session.lines) || session.lines.length > MAX_LINES ||
      !Array.isArray(session.undo) || session.undo.length > MAX_UNDO) continue;
    const lines: TallyLine[] = [];
    const lineIds = new Set<string>();
    for (const line of session.lines) {
      if (!line || !text(line.id) || lineIds.has(line.id) || !text(line.name) ||
        !integer(line.gained) || !integer(line.spent)) continue;
      lineIds.add(line.id);
      lines.push({ id: line.id, name: line.name, gained: line.gained, spent: line.spent });
    }
    const undo = session.undo.filter((action) => action && lineIds.has(action.id) &&
      Number.isSafeInteger(action.amount) && action.amount !== 0 && Math.abs(action.amount) <= MAX_AMOUNT)
      .map((action) => ({ id: action.id, amount: action.amount }));
    ids.add(session.id);
    sessions.push({ id: session.id, name: session.name, league: session.league, quote: session.quote,
      started: session.started, updated: session.updated, lines, undo });
  }
  return { version: 1, favorites, sessions, selectedId: ids.has(data.selectedId) ? data.selectedId : sessions[0]?.id || '' };
}

export function validateCurrencyCatalog(value: unknown): CurrencyDrop[] {
  if (!value || typeof value !== 'object' || !Array.isArray((value as { currencies?: unknown }).currencies)) return [];
  const seen = new Set<string>();
  const rows: CurrencyDrop[] = [];
  for (const row of (value as { currencies: CurrencyDrop[] }).currencies) {
    if (!row || !text(row.id) || !text(row.name) || !text(row.category) || seen.has(row.id)) continue;
    seen.add(row.id);
    const icon = typeof row.icon === 'string' && /^\/poe2\/crafting\/currency\/[a-z0-9_-]+\.(?:webp|png)$/i.test(row.icon) ? row.icon : null;
    rows.push({ id: row.id, name: row.name, category: row.category, icon });
  }
  return rows;
}

export function tally(session: LootSession, currency: Pick<CurrencyDrop, 'id' | 'name'>, delta: number, now = Date.now()): LootSession {
  if (!Number.isSafeInteger(delta) || !delta || Math.abs(delta) > MAX_AMOUNT) return session;
  const old = session.lines.find((line) => line.id === currency.id);
  if (!old && session.lines.length >= MAX_LINES) return session;
  const line = old ?? { id: currency.id, name: currency.name, gained: 0, spent: 0 };
  const gained = line.gained + Math.max(0, delta);
  const spent = line.spent + Math.max(0, -delta);
  if (!integer(gained) || !integer(spent)) return session;
  const next = { ...line, gained, spent };
  return { ...session, updated: Math.max(session.started, now),
    lines: old ? session.lines.map((entry) => entry.id === next.id ? next : entry) : [...session.lines, next],
    undo: [...session.undo, { id: currency.id, amount: delta }].slice(-MAX_UNDO) };
}

export function undoTally(session: LootSession, now = Date.now()): LootSession {
  const last = session.undo.at(-1);
  if (!last) return session;
  const line = session.lines.find((entry) => entry.id === last.id);
  if (!line) return { ...session, undo: session.undo.slice(0, -1) };
  const gained = line.gained - Math.max(0, last.amount);
  const spent = line.spent - Math.max(0, -last.amount);
  if (!integer(gained) || !integer(spent)) return { ...session, undo: session.undo.slice(0, -1) };
  return { ...session, updated: Math.max(session.started, now), undo: session.undo.slice(0, -1),
    lines: session.lines.map((entry) => entry.id === line.id ? { ...line, gained, spent } : entry) };
}

export function tallyValue(session: LootSession, quotes: ReadonlyMap<string, Item | null>) {
  const rows = session.lines.filter((line) => line.gained || line.spent).map((line) => {
    const item = quotes.get(line.id);
    const price = session.quote && item?.primary === session.quote &&
      item.name.trim().toLocaleLowerCase() === line.name.trim().toLocaleLowerCase() &&
      typeof item.price === 'number' && Number.isFinite(item.price) && item.price > 0 &&
      Number.isFinite(item.time) && item.time > 0 ? item.price : null;
    const net = line.gained - line.spent;
    return { line, item, price, net, value: price === null ? null : price * net };
  });
  const priced = rows.filter((row) => row.price !== null);
  const gained = priced.reduce((sum, row) => sum + row.line.gained * row.price!, 0);
  const spent = priced.reduce((sum, row) => sum + row.line.spent * row.price!, 0);
  return { rows, priced: priced.length, knownNet: gained - spent, knownGained: gained, knownSpent: spent,
    net: priced.length === rows.length ? gained - spent : null };
}

export function tallyReport(session: LootSession, quotes: ReadonlyMap<string, Item | null>) {
  const result = tallyValue(session, quotes);
  return [
    session.name + ' | ' + (session.league || 'Offline / unscoped'),
    'Accounting currency: ' + (session.quote || 'Unspecified'),
    'Known net: ' + result.knownNet + ' (' + result.priced + '/' + result.rows.length + ' priced currencies)',
    ...result.rows.map((row) => `${row.line.name}: +${row.line.gained} / -${row.line.spent} = ${row.net} | ${row.value === null ? 'Unpriced' : row.value + ' ' + session.quote}`),
  ].join('\n');
}
