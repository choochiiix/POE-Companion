import {
  createEngine, eligibleMods, modifierFamily, modifierLevel, type Affix, type Engine, type Item, type ModRecord,
} from '../../../../../crafting-engine/poe2/engine.ts';
import { itemImplicits } from '../../../../../crafting-engine/poe2/belt.ts';
import { presetRoll, type RollPreset } from '../item-editor/draft-lab-model.ts';
import { recover } from '../../../../../crafting-engine/poe2/recover.ts';
import type { Poe2ItemRecord } from '../character-model.ts';
import { createDraft, designPreview, type ExactDraft, type ItemData } from '../item-editor/item-bridge.ts';
import { sameGear } from './locker-model.ts';

export type ModFamily = { key: string; tiers: ModRecord[] };

function eligibleFamilies(engine: Engine, item: Item, side: Affix) {
  const groups = new Map<string, ModFamily>();
  for (const { mod } of eligibleMods(engine, item)) {
    if (mod.affixType !== side ||
      !mod.stats.every(stat => Number.isSafeInteger(stat.min) && Number.isSafeInteger(stat.max))) continue;
    const key = modifierFamily(engine, mod);
    const group = groups.get(key) ?? { key, tiers: [] };
    group.tiers.push(mod);
    groups.set(key, group);
  }
  for (const { tiers } of groups.values())
    tiers.sort((a, b) => modifierLevel(engine, b) - modifierLevel(engine, a) || a.id.localeCompare(b.id));
  return groups;
}

export function availableFamilies(engine: Engine, item: Item, side: Affix, query = '') {
  const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  return [...eligibleFamilies(engine, item, side).values()].filter(({ key, tiers }) =>
    !terms.length || tiers.some(mod => {
      const words = [mod.text, mod.name, key, ...mod.tags].join(' ').toLowerCase();
      return terms.every(term => words.includes(term));
    }));
}

export function rollTiers(engine: Engine, item: Item, line: ModRecord) {
  // Free this family and its affix slot before asking the engine for replacements.
  const without = { ...item, modifiers: item.modifiers.filter(roll => roll.id !== line.id) };
  return eligibleFamilies(engine, without, line.affixType as Affix)
    .get(modifierFamily(engine, line))?.tiers ?? [line];
}

/** Offer another edit only if our simple controls can reconstruct the entire saved item. */
export function editableDesign(data: ItemData, equipped: Poe2ItemRecord | null) {
  if (!equipped?.crafted || equipped.itemId !== 'poe2-crafted-design-' + equipped.baseId + '-0') return;
  const base = data.catalog.bases.find(row => row.id === equipped.baseId);
  if (!base) return;
  try {
    const previous = recover(createEngine(data.catalog, base), equipped);
    const raw: ExactDraft = {
      ...createDraft(data, base.id, previous.itemLevel),
      rarity: previous.rarity, modifiers: [...previous.modifiers],
      implicitRolls: previous.implicitRolls?.map(roll => ({ id: roll.id, values: { ...roll.values } })),
      displayName: equipped.name === equipped.rarity + ' ' + base.name ? undefined : equipped.name,
    };
    if (sameGear(equipped, designPreview(data, raw).instance)) return raw;
  } catch {
    // Imported, protected and legacy items can still be replaced with a fresh draft.
  }
}

export function rollPreset(
  draft: ExactDraft, engine: Engine, item: Item, mode: RollPreset,
): ExactDraft {
  return {
    ...draft,
    implicitRolls: itemImplicits(item).map(line => presetRoll(line, mode)),
    modifiers: draft.modifiers.map(roll => presetRoll(engine.byId.get(roll.id)!, mode)),
  };
}

export function updateValue(
  draft: ExactDraft, field: 'implicitRolls' | 'modifiers', index: number, stat: string, value: number,
): ExactDraft {
  return {
    ...draft,
    [field]: draft[field]!.map((roll, i) => i === index
      ? { ...roll, values: { ...roll.values, [stat]: value } } : roll),
  };
}
