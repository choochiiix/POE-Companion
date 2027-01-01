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

type Resistance = {
  effective: number | null;
  uncapped: number | null;
  maximum: number | null;
};

// Each row uses the same axis. A negative result extends to the left of zero.
export function resistanceMeters(rows: (Resistance | undefined)[]) {
  const valid = rows.map(row =>
    row && row.effective != null && row.uncapped != null && row.maximum != null &&
    [row.effective, row.uncapped, row.maximum].every(Number.isFinite)
      ? { effective: row.effective, uncapped: row.uncapped, cap: row.maximum } : undefined);
  const points = valid.flatMap(row => row ? [row.effective, row.uncapped, row.cap] : []);
  const min = Math.min(0, ...points);
  const max = Math.max(1, ...points);
  const position = (value: number) => (value - min) / (max - min) * 100;
  const interval = (value: number) => ({
    left: position(Math.min(0, value)) + '%',
    width: Math.abs(position(value) - position(0)) + '%',
  });
  return valid.map(row => row && ({
    total: interval(row.uncapped), effective: interval(row.effective),
    cap: position(row.cap) + '%', zero: position(0) + '%', margin: row.uncapped - row.cap,
  }));
}
