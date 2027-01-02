import { isRecord, normalizeItemInstance, type Poe2ItemRecord } from '../character-model.ts';
import type { ItemCatalogData } from '../items-types.ts';
import { formatRolledModifierText } from '../../../../../crafting-engine/poe2/roll-text.ts';
import { importCatalog, parsePob2Item } from './pob2-items.ts';
import { pobDisplay } from './pob-rolls.ts';
import { sameRecord } from './reimport.ts';

export type ImportedRoll = { property: number; component: number; position: number; line: number; label: string; fraction: string; source: string; literal?: (fraction: string) => string };

function readItem(raw: string, item: Poe2ItemRecord, catalog: ItemCatalogData) {
  try {
    const parsed = parsePob2Item(raw, catalog);
    if (parsed.unknown.length || parsed.instance.baseId !== item.baseId) return;
    return normalizeItemInstance({ ...parsed.instance, pobItemId: item.pobItemId });
  } catch { return; }
}

/** Only allow changes to a uniquely paired range within a property. Reparse the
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
    const match = /^(Prefix|Suffix): \{range:([\d.,]+)\}(\w+)$/.exec(lines[property]);
    if (!match) continue;
    const [, side, range, id] = match;
    const fractions = range.split(',');
    const rows = item.explicit.filter(row => isRecord(row) && row.id === id);
    if (rows.length !== 1 || typeof rows[0].text !== 'string') continue;
    const labels = rows[0].text.split('\n') as string[];
    // Many exports put the fractions on the affix header only. Identify the
    // line changed by each stat through the same formatter as the item bridge.
    const def = importCatalog(catalog).mods.find(mod => mod.id === id);
    const variable = def?.stats.filter(stat => stat.min !== stat.max) ?? [];
    const native = item.rawExplicitRolls.find(row => isRecord(row) && row.id === id);
    if (def && isRecord(native) && isRecord(native.values) && variable.length === fractions.length) {
      const values = native.values as Record<string, number>;
      for (const [component, stat] of variable.entries()) {
        const { min, max } = stat;
        if (min === null || max === null) continue;
        const render = (f: string) => formatRolledModifierText(def, {
          ...values, [stat.id]: Math.round(Math.round((min + (max - min) * Number(f)) * 1e6) / 1e6),
        }).split('\n');
        const low = render('0'), high = render('1');
        const affected = labels.flatMap((_, i) => low[i] !== high[i] ? [i] : []);
        if (affected.length !== 1) continue;
        const index = affected[0], label = labels[index];
        const indexes = lines.flatMap((source, i) => i >= explicitStart &&
          source.includes('{' + side.toLowerCase() + '}') && !/\{(?:range:|fractured|desecrated|custom|crafted)/.test(source)
          && pobDisplay(source) === label ? [i] : []);
        if (indexes.length !== 1 || render(fractions[component])[index] !== label) continue;
        const line = indexes[0], source = lines[line];
        const tags = source.slice(0, source.length - label.length);
        rolls.push({ property, component, position: component, line, label, fraction: fractions[component],
          source, literal: f => tags + render(f)[index] });
      }
    }
    const candidates: ImportedRoll[] = [];
    for (const label of labels) {
      const indexes = lines.flatMap((source, i) => i >= explicitStart &&
        source.includes('{' + side.toLowerCase() + '}') &&
        !/\{(?:fractured|desecrated|custom|crafted)\}/.test(source) &&
        pobDisplay(source) === label ? [i] : []);
      if (indexes.length !== 1 || labels.indexOf(label) !== labels.lastIndexOf(label)) break;
      const line = indexes[0], source = lines[line];
      const ranges = source.match(/\{range:([\d.,]+)\}/)?.[1].split(',') ?? [];
      const count = source.match(/\(-?\d+(?:\.\d+)?--?\d+(?:\.\d+)?\)/g)?.length ?? 0;
      if (count !== ranges.length || ranges.some((f, i) => f !== fractions[candidates.length + i])) break;
      for (const [position, fraction] of ranges.entries())
        candidates.push({ property, component: candidates.length, position, line, label, fraction, source });
    }
    if (candidates.length === fractions.length) rolls.push(...candidates);
  }
  function replaceFraction(line: string, index: number, value: string) {
    return line.replace(/\{range:([\d.,]+)\}/, (_, raw: string) => {
      const values = raw.split(',');
      values[index] = value;
      return '{range:' + values.join(',') + '}';
    });
  }
  function update(roll: ImportedRoll, value: string) {
    const next = [...lines];
    next[roll.property] = replaceFraction(next[roll.property], roll.component, value);
    next[roll.line] = roll.literal?.(value) ?? replaceFraction(next[roll.line], roll.position, value);
    return next;
  }
  // Undo must describe the same item with just one verified range changed.
  const previous = typeof priorRollSource === 'string' ? priorRollSource.trim().split(/\r?\n/) : [];
  const validUndo = previous.length === lines.length && rolls.some(roll => {
    const old = previous[roll.property].match(/\{range:([\d.,]+)\}/)?.[1].split(',')[roll.component];
    return !!old && /^(?:0(?:\.\d+)?|1(?:\.0+)?)$/.test(old) && old !== roll.fraction && sameRecord(previous, update(roll, old));
  });
  const undo = validUndo ? readItem(previous.join('\n'), item, catalog) : undefined;
  return { rolls, undo,
    preview: (roll: ImportedRoll, percent: number) =>
      pobDisplay(update(roll, String(percent / 100))[roll.line]),
    apply(roll: ImportedRoll, percent: number): Poe2ItemRecord | undefined {
    if (!rolls.includes(roll) || !Number.isInteger(percent) || percent < 0 || percent > 100) return;
    const next = update(roll, String(percent / 100));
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
