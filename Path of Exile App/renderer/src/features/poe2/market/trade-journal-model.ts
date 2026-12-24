export type JournalItem = { id: string; type: string; name: string };
export type Trade = { id: string; item: JournalItem; quote: string; side: 'buy' | 'sell'; quantity: number; unitPrice: number; time: number };
export type JournalUndo = { id: string; previous: Trade | null };
export type JournalSession = { id: string; name: string; trades: Trade[]; undo: JournalUndo | null };
export type JournalSave = { version: 1; league: string; sessions: JournalSession[]; selectedId: string };
export const MAX_JOURNAL_SESSIONS = 30, MAX_TRADES = 500;

const text = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0 &&
  value.length <= 512 && !/[\x00-\x1f]/.test(value);
const amount = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1e15;
const date = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value > 0 && value <= 253_402_300_799_999;
export const journalItemKey = (item: JournalItem) => JSON.stringify([item.type, item.id]);
export const tradeScope = (trade: Trade) => JSON.stringify([trade.quote, trade.item.type, trade.item.id]);

function validTrade(value: unknown): Trade | null {
  if (!value || typeof value !== 'object') return null;
  const row = value as Trade;
  if (!text(row.id) || !row.item || !text(row.item.id) || !text(row.item.type) || !text(row.item.name) ||
    !text(row.quote) || !['buy','sell'].includes(row.side) || !amount(row.quantity) || !Number.isSafeInteger(row.quantity) ||
    row.quantity < 1 || !amount(row.unitPrice) || !date(row.time)) return null;
  return { id: row.id, item: { id: row.item.id, name: row.item.name, type: row.item.type },
    quote: row.quote, side: row.side, quantity: row.quantity, unitPrice: row.unitPrice, time: row.time };
}

export function emptyJournal(league: string): JournalSave { return { version: 1, league, sessions: [], selectedId: '' }; }
export function validateJournal(value: unknown, league: string): JournalSave | null {
  if (!value || typeof value !== 'object') return null;
  const data = value as JournalSave;
  if (data.version !== 1 || data.league !== league || !Array.isArray(data.sessions) || data.sessions.length > MAX_JOURNAL_SESSIONS) return null;
  const ids = new Set<string>();
  const sessions: JournalSession[] = [];
  for (const session of data.sessions) {
    if (!session || !text(session.id) || !text(session.name) || ids.has(session.id) ||
      !Array.isArray(session.trades) || session.trades.length > MAX_TRADES) return null;
    const trades: Trade[] = [];
    const tradeIds = new Set<string>();
    for (const raw of session.trades) {
      const trade = validTrade(raw);
      if (!trade || tradeIds.has(trade.id)) return null;
      tradeIds.add(trade.id);
      trades.push(trade);
    }
    let undo: JournalUndo | null = null;
    if (session.undo !== null && session.undo !== undefined) {
      if (!text(session.undo.id) || !tradeIds.has(session.undo.id)) return null;
      const previous = session.undo.previous === null ? null : validTrade(session.undo.previous);
      if (session.undo.previous !== null && (!previous || previous.id !== session.undo.id)) return null;
      undo = { id: session.undo.id, previous };
    }
    sessions.push({ id: session.id, name: session.name, trades, undo });
    ids.add(session.id);
  }
  return { version: 1, league, sessions, selectedId: ids.has(data.selectedId) ? data.selectedId : sessions[0]?.id || '' };
}

export function putTrade(session: JournalSession, trade: Trade): JournalSession | null {
  const checked = validTrade(trade);
  if (!checked) return null;
  const previous = session.trades.find((entry) => entry.id === checked.id) || null;
  if (!previous && session.trades.length >= MAX_TRADES) return null;
  return { ...session, trades: previous ? session.trades.map((entry) => entry.id === trade.id ? checked : entry) : [...session.trades, checked],
    undo: { id: checked.id, previous } };
}

export function undoTrade(session: JournalSession): JournalSession {
  if (!session.undo) return session;
  const action = session.undo;
  return { ...session, trades: action.previous
    ? session.trades.map((trade) => trade.id === action.id ? action.previous! : trade)
    : session.trades.filter((trade) => trade.id !== action.id), undo: null };
}

type Lot = { quantity: number; unitPrice: number };
type Position = { item: JournalItem; quote: string; lots: Lot[]; realized: number; matched: number; unmatched: number; unmatchedProceeds: number; grossBuys: number; grossSales: number };
type Group = { quote: string; realized: number; basis: number; outstanding: number; matched: number; unmatched: number;
  unmatchedProceeds: number; grossBuys: number; grossSales: number; records: number; timeline: { time: number; realized: number; basis: number }[] };

/** FIFO accounting within each exact item + league session + entered currency. No cross-currency pairing. */
export function journalReport(trades: Trade[]) {
  const ordered = trades.map((trade, index) => ({ trade, index })).sort((a, b) => a.trade.time - b.trade.time || a.index - b.index);
  const positions = new Map<string, Position>();
  const groups = new Map<string, Group>();
  const byTrade = new Map<string, { matched: number; unmatched: number; realized: number | null }>();
  for (const { trade } of ordered) {
    const key = tradeScope(trade);
    const position = positions.get(key) ?? { item: trade.item, quote: trade.quote, lots: [], realized: 0,
      matched: 0, unmatched: 0, unmatchedProceeds: 0, grossBuys: 0, grossSales: 0 };
    const group = groups.get(trade.quote) ?? { quote: trade.quote, realized: 0, basis: 0, outstanding: 0,
      matched: 0, unmatched: 0, unmatchedProceeds: 0, grossBuys: 0, grossSales: 0, records: 0, timeline: [] };
    group.records++;
    if (trade.side === 'buy') {
      position.lots.push({ quantity: trade.quantity, unitPrice: trade.unitPrice });
      const cost = trade.quantity * trade.unitPrice;
      position.grossBuys += cost;
      group.grossBuys += cost;
      group.basis += cost;
      group.outstanding += trade.quantity;
      byTrade.set(trade.id, { matched: 0, unmatched: 0, realized: null });
    } else {
      let remaining = trade.quantity, matched = 0, matchedBasis = 0;
      while (remaining && position.lots.length) {
        const lot = position.lots[0];
        const quantity = Math.min(remaining, lot.quantity);
        matched += quantity; remaining -= quantity; lot.quantity -= quantity;
        matchedBasis += quantity * lot.unitPrice;
        if (!lot.quantity) position.lots.shift();
      }
      const profit = matched * trade.unitPrice - matchedBasis;
      const total = trade.quantity * trade.unitPrice;
      const unknown = remaining * trade.unitPrice;
      position.realized += profit; position.matched += matched; position.unmatched += remaining;
      position.unmatchedProceeds += unknown; position.grossSales += total;
      group.realized += profit; group.basis -= matchedBasis; group.outstanding -= matched;
      group.matched += matched; group.unmatched += remaining; group.unmatchedProceeds += unknown; group.grossSales += total;
      byTrade.set(trade.id, { matched, unmatched: remaining, realized: matched ? profit : null });
    }
    group.basis = Math.max(0, group.basis);
    group.timeline.push({ time: trade.time, realized: group.realized, basis: group.basis });
    positions.set(key, position);
    groups.set(trade.quote, group);
  }
  return {
    byTrade,
    positions: [...positions.values()].map(({ lots, ...position }) => ({
      ...position, outstanding: lots.reduce((total, lot) => total + lot.quantity, 0),
      basis: lots.reduce((total, lot) => total + lot.quantity * lot.unitPrice, 0),
    })),
    groups: [...groups.values()],
  };
}
