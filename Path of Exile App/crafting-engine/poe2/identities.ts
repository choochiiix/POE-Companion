import { currencyRows } from './currency-ids.generated.ts';

export const WORKSHOP_RULES = 'poe2-1.0.0-hotfix9/workshop-2' as const;
export const currencyNames: ReadonlyMap<string, string> = new Map(
  currencyRows.map(([id, name]) => [id, name]),
);
export const currencyCategories: ReadonlyMap<string, string> = new Map(
  currencyRows.map(([id, , category]) => [id, category]),
);
const byName = new Map<string, string | null>();
for (const [id, name] of currencyRows) byName.set(name, byName.has(name) ? null : id);

/** Legacy recipes may use display names. Ambiguous names never select a variant. */
export function currencyIdentity(key: string): string | undefined {
  return currencyNames.has(key) ? key : byName.get(key) ?? undefined;
}
