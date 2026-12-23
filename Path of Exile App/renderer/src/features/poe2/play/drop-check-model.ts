import { EQUIPMENT_SLOTS, equipmentPatch, isRecord, type Poe2EquipmentSlot } from '../character-model.ts';
import { weaponSetsFor } from '../weaponSets.ts';
import { validateBuild, type Build } from '../platform.ts';
import { reviewEntry, splitClipboardBatch, type ReviewedEntry } from '../paste-inbox/model.ts';
import type { ItemData } from '../item-editor/item-bridge.ts';
import type { ItemCatalogData } from '../items-types.ts';

export function parseSingleDrop(raw: string, catalog: ItemCatalogData): ReviewedEntry | undefined {
  if (!raw.trim()) return;
  try {
    if (splitClipboardBatch(raw).length !== 1) throw Error('Check one item at a time. Open the batch clipboard inbox for multiple items.');
    return reviewEntry({ id: 'single-drop', raw }, catalog);
  } catch (error) {
    return { id: 'single-drop', raw, error: error instanceof Error ? error.message : String(error) };
  }
}

export function dropSlots(row: ReviewedEntry | undefined, data: ItemData | undefined) {
  const parsed = row?.parsed;
  if (!parsed || !data) return [];
  const item = parsed.instance;
  const unique = data.uniques?.find(source => source.id === parsed.record.id && source.baseId === item.baseId);
  const base = data.catalog.bases.find(source => source.id === item.baseId &&
    (item.rarity === 'Unique' ? unique?.itemClass === parsed.record.itemClass : source.itemClass === parsed.record.itemClass));
  return EQUIPMENT_SLOTS.filter(slot => parsed.slots.includes(slot.key) && base?.allowedSlots.includes(slot.key) &&
    (!unique || unique.allowedSlots.includes(slot.key)));
}

export function dropCandidate(build: Build, row: ReviewedEntry, slot: Poe2EquipmentSlot, data: ItemData) {
  const destination = dropSlots(row, data).find(option => option.key === slot);
  if (!destination || !row.parsed) throw Error('No verified equipment destination for this source item.');
  const set = weaponSetsFor(build).find(set => set === build.weaponSet) ?? 1;
  if (build.weaponSet !== undefined && build.weaponSet !== set)
    throw Error('Choose an available active weapon set in Character before checking a replacement.');
  if (destination.weapon && isRecord(build.equipment)) {
    const other = slot === 'main-hand' ? 'off-hand' : 'main-hand';
    const currentSet = isRecord(build.weaponSets) ? build.weaponSets[String(set)] : undefined;
    if (isRecord(build.equipment[other]) && (!isRecord(currentSet) || !(other in currentSet)))
      throw Error('Resolve legacy hand equipment in Character before comparing a weapon.');
  }
  return validateBuild({ ...build, ...equipmentPatch(build, slot, set, structuredClone(row.parsed.instance)) });
}
