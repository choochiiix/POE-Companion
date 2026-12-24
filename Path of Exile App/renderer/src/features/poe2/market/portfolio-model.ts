import type { Item } from '@legacy/market/model.ts';

export type Position = {
  id: string;
  type: string;
  name: string;
  quantity: number;
  cost: number | null;
  target: number | null;
  direction: 'above' | 'below';
};

export type PortfolioSave = {
  version: 1;
  league: string;
  quote: string;
  positions: Position[];
};

export const MAX_POSITIONS = 100;
const MAX_NUMBER = 1e15;

function validText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 &&
    value.length <= 512 && !/[\x00-\x1f]/.test(value);
}

function validNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= MAX_NUMBER;
}

export function positionKey(position: Pick<Position, 'id' | 'type'>) {
  return JSON.stringify([position.type, position.id]);
}

export function parsePortfolio(value: unknown, league: string): PortfolioSave | null {
  if (!value || typeof value !== 'object') return null;
  const data = value as Partial<PortfolioSave>;
  if (data.version !== 1 || data.league !== league || !validText(data.quote) ||
      !Array.isArray(data.positions) || data.positions.length > MAX_POSITIONS) return null;
  const positions: Position[] = [];
  const keys = new Set<string>();
  for (const position of data.positions) {
    if (!position || !validText(position.id) || !validText(position.type) ||
        !validText(position.name) || !validNumber(position.quantity) ||
        !Number.isSafeInteger(position.quantity) ||
        !(position.cost === null || validNumber(position.cost)) ||
        !(position.target === null || validNumber(position.target)) ||
        !['above', 'below'].includes(position.direction)) return null;
    const key = positionKey(position);
    if (keys.has(key)) return null;
    keys.add(key);
    positions.push({
      id: position.id, type: position.type, name: position.name, quantity: position.quantity,
      cost: position.cost, target: position.target, direction: position.direction,
    });
  }
  return { version: 1, league, quote: data.quote, positions };
}

export function positionFromItem(item: Item): Position {
  return {
    id: item.id,
    type: item.type,
    name: [item.name, item.variant, item.corrupted ? 'Corrupted' : ''].filter(Boolean).join(' · '),
    quantity: 0,
    cost: null,
    target: null,
    direction: 'above',
  };
}

export function parseAmount(value: string, integer = false): number | null {
  if (!value.trim()) return null;
  const amount = Number(value);
  if (!validNumber(amount) || (integer && !Number.isSafeInteger(amount))) return null;
  return amount;
}

export function measurePosition(position: Position, item: Item | null | undefined, quote: string, now = Date.now()) {
  const matched = item?.id === position.id && item.type === position.type && item.primary === quote;
  const price = matched && typeof item.price === 'number' && Number.isFinite(item.price) && item.price > 0 &&
    Number.isFinite(item.time) && item.time > 0 ? item.price : null;
  const rawValue = price == null ? null : position.quantity * price;
  const value = rawValue != null && Number.isFinite(rawValue) ? rawValue : null;
  const cost = position.cost == null ? null : position.quantity * position.cost;
  const pnl = value == null || cost == null ? null : value - cost;
  const stale = price != null && !!item && now - item.time > 2 * 60 * 60 * 1000;
  const targetMet = price != null && position.target != null &&
    (position.direction === 'above' ? price >= position.target : price <= position.target);
  return { price, value, cost, pnl, stale, targetMet };
}

export function summarizePortfolio(positions: Position[], quotes: ReadonlyMap<string, Item | null>, quote: string, now = Date.now()) {
  const rows = positions.map((position) => {
    const item = quotes.get(positionKey(position));
    return { position, item, ...measurePosition(position, item, quote, now) };
  });
  const held = rows.filter((row) => row.position.quantity > 0);
  const priced = held.filter((row) => row.value != null);
  const realizedBasis = priced.filter((row) => row.pnl != null);
  const value = priced.reduce((sum, row) => sum + (row.value ?? 0), 0);
  const basis = realizedBasis.reduce((sum, row) => sum + (row.cost ?? 0), 0);
  const pnl = realizedBasis.reduce((sum, row) => sum + (row.pnl ?? 0), 0);
  return {
    rows, held: held.length, priced: priced.length, comparable: realizedBasis.length,
    alerts: rows.filter((row) => row.targetMet),
    stale: priced.filter((row) => row.stale).length,
    value: priced.length && Number.isFinite(value) ? value : null,
    basis: realizedBasis.length && Number.isFinite(basis) ? basis : null,
    pnl: realizedBasis.length && Number.isFinite(pnl) ? pnl : null,
    allocation: priced.sort((a, b) => (b.value ?? 0) - (a.value ?? 0)),
  };
}
