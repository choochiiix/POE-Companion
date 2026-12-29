import { EQUIPMENT_SLOTS, availableEquipmentSlots, getEquippedItem, itemStableId, type Poe2EquipmentSlot, type Poe2ItemRecord } from '../character-model.ts';
import type { Build } from '../platform.ts';
import { weaponSetsFor } from '../weaponSets.ts';

function localItemIcon(value: unknown): string | undefined {
  return typeof value === 'string' && /^\/poe2\/items\/art\/[\w.-]+\.webp$/.test(value) ? value : undefined;
}

export function gearIcon(item: Poe2ItemRecord | null, slot: Poe2EquipmentSlot, catalog: Poe2ItemRecord[]) {
  if (!item) {
    return localItemIcon(catalog.find(entry => entry.rarity === 'Normal' &&
      Array.isArray(entry.allowedSlots) && entry.allowedSlots.includes(slot === 'ring-three' ? 'ring-one' : slot) && localItemIcon(entry.icon))?.icon);
  }
  const id = itemStableId(item);
  return localItemIcon(item.icon) ??
    localItemIcon(catalog.find(entry => itemStableId(entry) === id)?.icon) ??
    localItemIcon(catalog.find(entry => itemStableId(entry) === item.baseId)?.icon);
}

export function gearBoardRows(build: Build, catalog: Poe2ItemRecord[]) {
  const set = weaponSetsFor(build).find(candidate => candidate === build.weaponSet) ?? 1;
  const available = new Set(availableEquipmentSlots(build));
  return {
    set,
    capacity: available.size,
    occupied: [...available].filter(key => getEquippedItem(build, key, set)).length,
    rows: EQUIPMENT_SLOTS.filter(({ key }) => available.has(key) || getEquippedItem(build, key, set)).map(slot => {
      const { key } = slot;
      const item = getEquippedItem(build, key, set);
      const sourceId = slot.weapon ? `weapon-set-${set}:${key}` : `equipment:${key}`;
      return { ...slot, sourceId, item, available: available.has(key), icon: gearIcon(item, key, catalog) };
    }),
  };
}
