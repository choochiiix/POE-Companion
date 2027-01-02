import { isRecord, normalizeItemInstance, type Poe2ItemRecord } from '../character-model.ts';
import type { ItemCatalogData } from '../items-types.ts';
import { parsePob2Item } from './pob2-items.ts';
import { pobDisplay } from './pob-rolls.ts';
import { sameRecord } from './reimport.ts';

export type ImportedRoll = { property: number; line: number; label: string; fraction: string; source: string };

function readItem(raw: string, item: Poe2ItemRecord, catalog: ItemCatalogData) {
  try {
    const parsed = parsePob2Item(raw, catalog);
    if (parsed.unknown.length || parsed.instance.baseId !== item.baseId) return;
    return normalizeItemInstance({ ...parsed.instance, pobItemId: item.pobItemId });
  } catch { return; }
}

/** Only allow changes to a uniquely paired single-range property. Reparse the
 * complete source so protected affixes and socket occupants stay intact. */
export function importedRolls(item: Poe2ItemRecord, catalog: ItemCatalogData) {
  const ref = item.pobReference;
  if (!isRecord(ref) || typeof ref.raw !== 'string' || typeof item.pobItemId !== 'string' ||
      !Array.isArray(item.rawExplicitRolls) || !Array.isArray(item.explicit) || item.corrupted) return;
  const current = readItem(ref.raw, item, catalog);
  const { priorRollSource, ...saved } = item;
  if (!current || !sameRecord(JSON.parse(JSON.stringify(current)), JSON.parse(JSON.stringify(saved)))) return;
  const lines = ref.raw.trim().split(/\r?\n/);
  const start = lines.findIndex(l => /^Implicits: \d+$/.test(l));
  if (start < 0 || lines[0] !== 'Rarity: RARE' || lines.includes('Corrupted')) return;
  const explicitStart = start + 1 + Number(lines[start].slice(11));
  const rolls: ImportedRoll[] = [];
  for (let property = 3; property < start; property++) {
    const match = /^(Prefix|Suffix): \{range:(0(?:\.\d+)?|1(?:\.0+)?)\}(\w+)$/.exec(lines[property]);
    if (!match) continue;
    const [, side, fraction, id] = match;
    const rows = item.explicit.filter(row => isRecord(row) && row.id === id);
    if (rows.length !== 1 || typeof rows[0].text !== 'string' || rows[0].text.includes('\n')) continue;
    const indexes = lines.flatMap((source, i) => i >= explicitStart &&
      source.includes('{' + side.toLowerCase() + '}') && source.includes('{range:' + fraction + '}') &&
      !/\{(?:fractured|desecrated|custom|crafted)\}/.test(source) &&
      /\(-?\d+--?\d+\)/.test(source) && pobDisplay(source) === rows[0].text ? [i] : []);
    if (indexes.length === 1) rolls.push({ property, line: indexes[0], label: rows[0].text, fraction, source: lines[indexes[0]] });
  }
  const undo = typeof priorRollSource === 'string' ? readItem(priorRollSource, item, catalog) : undefined;
  return { rolls, undo, apply(roll: ImportedRoll, percent: number): Poe2ItemRecord | undefined {
    if (!rolls.includes(roll) || !Number.isInteger(percent) || percent < 0 || percent > 100) return;
    const next = [...lines];
    for (const i of [roll.property, roll.line])
      next[i] = next[i].replace('{range:' + roll.fraction + '}', '{range:' + percent / 100 + '}');
    if (pobDisplay(next[roll.line]) === roll.label) return;
    const changed = readItem(next.join('\n'), item, catalog);
    if (!changed || !Array.isArray(changed.rawExplicitRolls) ||
        !Array.isArray(current.rawExplicitRolls) || changed.rawExplicitRolls.length !== current.rawExplicitRolls.length) return;
    return { ...changed, priorRollSource: ref.raw };
  }};
}

export function validatedRollSource(item: Poe2ItemRecord, catalog: ItemCatalogData) {
  if (typeof item.priorRollSource !== 'string' || !isRecord(item.pobReference)) return;
  const editor = importedRolls(item, catalog);
  if (!editor?.undo) return;
  return item.pobReference.raw as string;
}
