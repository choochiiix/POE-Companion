import { createEngine } from '../../../../../crafting-engine/poe2/engine.ts';
import { recoverRollDraft, structuredSnapshot, type ItemData, type StoredItemSnapshot } from '../item-editor/item-bridge.ts';
import { parseItem } from '../interop/paste.ts';
import type { ItemCatalogData, ItemRecord } from '../items-types.ts';
import type { ReviewedEntry } from '../paste-inbox/model.ts';
import { legacyHandoffBlock } from '../item-vault/legacy.ts';

/** Check unmodified weapon properties against the pinned base. Augmented values need separate evidence. */
function baseProperty(line: string, record: ItemRecord) {
  const stats = record.baseStats;
  const damage = /^Physical Damage: (\d+)\s*[-–]\s*(\d+)$/.exec(line);
  if (damage) return Number(damage[1]) === stats.physical_damage_min && Number(damage[2]) === stats.physical_damage_max;
  const crit = /^Critical (?:Hit|Strike) Chance: (\d+(?:\.\d{1,2})?)%$/.exec(line);
  if (crit) return Math.round(Number(crit[1]) * 100) === stats.critical_strike_chance;
  const speed = /^Attacks per Second: (\d+(?:\.\d{1,2})?)$/.exec(line);
  if (speed) return typeof stats.attack_time === 'number' && stats.attack_time > 0 &&
    Number(speed[1]) === Number((1000 / stats.attack_time).toFixed(2));
  return typeof stats.attack_time === 'number' && (line === record.itemClass || line === 'Quality: +0%');
}

/** The clipboard parser deliberately keeps some lines (including attack implicits) as text.
 * Promote an item only after a lossless match of every line against its exact base's mod pool. */
export function resolveClipboard(row: ReviewedEntry, data: ItemData): StoredItemSnapshot | undefined {
  const parsed = row.parsed;
  const instance = parsed?.instance;
  if (!parsed || !instance || !['Normal', 'Magic', 'Rare'].includes(instance.rarity) || !instance.itemLevel) return;
  const base = data.catalog.bases.find(b => b.id === instance.baseId);
  if (!base || base.itemClass !== row.parsed?.record.itemClass) return;
  const implicit: string[] = [], explicit: string[] = [];
  const body = row.raw.trim().split(/\r?\n-{5,}\s*(?:\r?\n|$)/).slice(1);
  for (const line of body.flatMap(part => part.split(/\r?\n/)).map(line => line.trim()).filter(Boolean)) {
    if (/^(?:Item Level: \d+|Requirements:|(?:Level|Str|Dex|Int): \d+)$/.test(line)) continue;
    if (baseProperty(line, parsed.record)) continue;
    if (line.endsWith(' (implicit)')) implicit.push(line.slice(0, -11));
    else explicit.push(line);
  }
  if ((instance.rarity === 'Normal' ? explicit.length > 0 : !explicit.length) || implicit.length !== base.implicit.length) return;
  try {
    const engine = createEngine(data.catalog, base);
    const draft = recoverRollDraft({ ...data, catalog: { ...data.catalog, mods: engine.mods } },
      { ...instance, pobReference: { properties: [], implicit, explicit } });
    if (!draft) return;
    const exact = structuredSnapshot(data, draft);
    // Never drop stricter level or attribute requirements printed on the original.
    const native = exact.item.requirements as Record<string, number>;
    exact.item.requirements = { ...native, ...Object.fromEntries(Object.entries(instance.requirements)
      .map(([key, value]) => [key, Math.max(native[key] ?? 0, value)])) };
    return exact;
  } catch { return; }
}

export function exactVaultItem(snapshot: StoredItemSnapshot, data: ItemData, catalog: ItemCatalogData) {
  if (legacyHandoffBlock(snapshot)) return;
  if (snapshot.status === 'structured' && snapshot.raw) return snapshot.item;
  const raw = snapshot.item.clipboardText;
  if (typeof raw !== 'string') return;
  try { return resolveClipboard({ id: 'vault', raw, parsed: parseItem(raw, catalog) }, data)?.item; }
  catch { return; }
}
