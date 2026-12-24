import { itemImplicits } from '../../../../../crafting-engine/poe2/belt.ts';
import { workshopItemTotals } from '../workshop-totals.ts';
import { buildItemInstance, displayModText, resolveDraft, structuredSnapshot, type ItemData, type ExactDraft } from './item-bridge.ts';
import { forgeAffixes, forgeValue, type ForgeAffix } from './forge-model.ts';
import type { RollPreset } from './draft-lab-model.ts';

export function stageRange(data: ItemData, raw: ExactDraft, mode: RollPreset, key?: string) {
  const rows = forgeAffixes(data, raw);
  const next = structuredClone(raw);
  const chosen = rows.filter(row => !key || row.key === key);
  if (key && !chosen.length) throw Error('Staged affix is unavailable.');
  for (const row of chosen) {
    if (row.locked) continue;
    const roll = next[row.field]![row.index]!;
    for (const stat of row.stats) roll.values[stat.id] = forgeValue(stat, mode);
  }
  // The exact canonical draft parser validates every copied or changed value.
  resolveDraft(data, next);
  return next;
}

export function rangeLine(data: ItemData, raw: ExactDraft, row: ForgeAffix) {
  const { item, engine } = resolveDraft(data, raw);
  const roll = raw[row.field]![row.index]!;
  const line = row.field === 'implicitRolls'
    ? { ...itemImplicits(item)[row.index]!, name: null }
    : engine.byId.get(roll.id)!;
  return displayModText(line, roll.values);
}

export function rangeScenario(data: ItemData, raw: ExactDraft) {
  const rows = forgeAffixes(data, raw);
  const low = stageRange(data, raw, 'minimum');
  const high = stageRange(data, raw, 'maximum');
  const totals = (draft: ExactDraft) => {
    const { engine, item } = resolveDraft(data, draft);
    return workshopItemTotals(buildItemInstance(item, engine, 'range', 0));
  };
  const a = totals(low), b = totals(high), c = totals(raw);
  const labels = {
    fire: 'Fire resistance', cold: 'Cold resistance', lightning: 'Lightning resistance', chaos: 'Chaos resistance',
    life: 'Flat Life', mana: 'Flat Mana', energyShield: 'Flat Energy Shield (includes local)', strength: 'Strength',
    dexterity: 'Dexterity', intelligence: 'Intelligence',
  } as const;
  const totalRanges = Object.entries(labels).map(([key,label]) => {
    const id = key as keyof typeof labels;
    return { id, label, low: a[id], high: b[id], current: c[id], delta: b[id] - a[id] };
  }).filter(row => row.low !== row.high || row.low !== 0 || row.current !== 0);
  const lines = rows.map(row => {
    const one = low[row.field]![row.index]!, two = high[row.field]![row.index]!;
    const changed = row.stats.filter(stat => one.values[stat.id] !== two.values[stat.id]);
    return { row, low: rangeLine(data, low, row), high: rangeLine(data, high, row), changed };
  });
  return { low, high, lowCard: structuredSnapshot(data, low), highCard: structuredSnapshot(data, high), lines,
    totalRanges, variable: lines.filter(line => line.changed.length).length, locked: rows.filter(row => row.locked).length };
}
