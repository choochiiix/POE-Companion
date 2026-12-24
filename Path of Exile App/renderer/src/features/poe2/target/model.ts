/** A pairing is a reference between lab entries, never a second copy of a character. */
const key = 'poe-companion.targets.v1.poe2';
const valid = (id: unknown): id is string => typeof id === 'string' && /^(?:checkpoint:[\w-]{1,80}:)?[\w-]{1,80}$/.test(id);

export function parsePairings(raw: string | null) {
  const result = new Map<string, string>();
  if (!raw || raw.length > 90_000) return result;
  try {
    const rows: unknown = JSON.parse(raw);
    if (Array.isArray(rows)) for (const row of rows.slice(-150)) {
      if (Array.isArray(row) && row.length === 2 && row[0] !== row[1] && row.every(valid)) {
        result.set(row[0], row[1]);
      }
    }
  } catch { /* A corrupt preference cannot make the builds unavailable. */ }
  return result;
}
const read = () => {
  try { return parsePairings(localStorage.getItem(key)); }
  catch { return new Map<string, string>(); }
};
let pairings = read();
let temporary = false;
const subscribers = new Set<() => void>();
const publish = () => { for (const listener of subscribers) listener(); };
export const getTargetId = (id: string) => pairings.get(id);
export const temporaryTarget = () => temporary;
export function setTargetId(id: string, target?: string) {
  if (!valid(id) || id === target || target !== undefined && !valid(target)) return;
  pairings.delete(id);
  if (target) pairings.set(id, target);
  if (pairings.size > 150) pairings = new Map([...pairings].slice(-150));
  try { localStorage.setItem(key, JSON.stringify([...pairings])); temporary = false; }
  catch { temporary = true; }
  publish();
}
export function subscribeTarget(listener: () => void) {
  subscribers.add(listener);
  return () => { subscribers.delete(listener); };
}
if (typeof window !== 'undefined') window.addEventListener('storage', event => {
  if (temporary || (event.key !== null && event.key !== key)) return;
  pairings = read();
  publish();
});
