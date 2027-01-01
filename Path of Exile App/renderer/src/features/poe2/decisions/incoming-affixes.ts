import { createEngine, modifierLevel, type Engine, type Item } from '../../../../../crafting-engine/poe2/engine.ts';
import { tierLabel } from '../../../../../crafting-engine/poe2/pool-inspection.ts';
import { scaleQualityValues } from '../../../../../crafting-engine/poe2/quality.ts';
import { recover } from '../../../../../crafting-engine/poe2/recover.ts';
import { formatEffectiveModifierText, formatRolledModifierText } from '../../../../../crafting-engine/poe2/roll-text.ts';
import { validRolledModifier } from '../../../../../crafting-engine/poe2/special.ts';
import { isRecord, type Poe2ItemRecord } from '../character-model.ts';
import { socketLines } from '../gear-board/swap-model.ts';
import type { ItemData } from '../item-editor/item-bridge.ts';

export type IncomingAffix = {
  band: 'Implicit' | 'Explicit' | 'Socket';
  text: string;
  affixType?: 'prefix' | 'suffix';
  tier?: number;
  poolRank?: number;
};

// Workshop caches tier descriptions by engine. Keep only the last base per
// catalog so editing a draft reuses that index without retaining every pool.
const latest = new WeakMap<ItemData['catalog'], Engine>();

function workshop(item: Poe2ItemRecord, catalog?: ItemData['catalog']) {
  if (!catalog || !item.baseId || item.clipboardText || item.pobReference || item.pending || item.forgemark ||
      (item.rarity != null && item.rarity !== 'Magic' && item.rarity !== 'Rare')) return;
  let engine = latest.get(catalog);
  const base = engine?.base.id === item.baseId ? engine.base : catalog.bases.find(row => row.id === item.baseId);
  if (!base || (item.itemClass != null && item.itemClass !== base.itemClass) ||
      (item.baseType != null && item.baseType !== base.baseType)) return;
  if (engine?.base !== base) {
    engine = createEngine(catalog, base);
    latest.set(catalog, engine);
  }
  // Exact clipboard matches and structured Vault copies carry the Workshop
  // bridge. Never downgrade a failed recovery to the text-only path.
  let recovered: Item | undefined;
  if (item.crafted || item.rawExplicitRolls) {
    try { recovered = recover(engine, item); } catch { return; }
  }
  return { engine, recovered, level: item.itemLevel };
}

function metadata(pool: ReturnType<typeof workshop>, line: unknown, index: number) {
  if (!pool || !isRecord(line) || typeof line.id !== 'string' || typeof line.text !== 'string' ||
      line.crafted || line.convertedFrom || (line.origin != null && line.origin !== 'natural')) return;
  const { engine, recovered, level } = pool;
  const link = engine.base.modPoolLinks?.find(row => row.id === line.id);
  const mod = engine.byId.get(line.id);
  if (!link?.affixType || !mod || mod.affixType !== link.affixType ||
      (line.affixType != null && line.affixType !== link.affixType) ||
      (typeof level === 'number' && level < modifierLevel(engine, mod))) return;
  if (recovered) {
    const roll = recovered.modifiers[index];
    if (!roll || roll.id !== mod.id) return;
    const effective = scaleQualityValues(recovered, mod, roll.values);
    const text = formatEffectiveModifierText(mod, effective, roll.values);
    if (text.startsWith('Unresolved · ') || text !== line.text) return;
  } else {
    if (line.sourceId != null || !mod.text || !validRolledModifier(mod.text, line.text)) return;
    if (line.stats != null) {
      if (!Array.isArray(line.stats) || line.stats.length !== mod.stats.length) return;
      const values: Record<string, number> = {};
      for (const [i, stat] of line.stats.entries()) {
        if (!isRecord(stat) || stat.id !== mod.stats[i]?.id || typeof stat.min !== 'number' ||
            stat.min !== stat.max) return;
        values[mod.stats[i]!.id] = stat.min;
      }
      if (formatRolledModifierText(mod, values) !== line.text) return;
    }
  }
  const affixType = link.affixType;
  if (mod.tier != null && /^\d+$/.test(mod.tier))
    return Number.isSafeInteger(Number(mod.tier)) ? { affixType, tier: Number(mod.tier) } : { affixType };
  // Workshop ranks the full family by distinct required levels when the source omits tiers.
  const rank = /^T(\d+)$/.exec(tierLabel(engine, mod));
  return rank ? { affixType, poolRank: Number(rank[1]) } : { affixType };
}

export function incomingAffixes(item: Poe2ItemRecord, catalog: ItemData['catalog'] | undefined): IncomingAffix[] {
  const pool = workshop(item, catalog);
  function group(raw: unknown, band: 'Implicit' | 'Explicit'): IncomingAffix[] {
    const rows = typeof raw === 'string' ? raw.split(/\r?\n/) : raw;
    if (!Array.isArray(rows)) return [];
    return rows.flatMap((line, index) => {
      const text = typeof line === 'string' ? line : isRecord(line) ? line.text : undefined;
      if (typeof text !== 'string' || !text.trim()) return [];
      return [{ band, text, ...(band === 'Explicit' && metadata(pool, line, index)) }];
    });
  }
  const rows = [...group(item.implicit, 'Implicit'), ...group(item.explicit, 'Explicit')];
  return [...(rows.length ? rows : group(item.modifiers, 'Explicit')), ...socketLines(item)];
}
