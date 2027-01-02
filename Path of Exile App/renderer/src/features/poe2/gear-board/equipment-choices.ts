import { itemEligibleForSlot, isRecord, type Poe2CharacterClass, type Poe2EquipmentSlot, type Poe2ItemRecord } from '../character-model.ts';
import { exactVaultItem } from '../decisions/exact.ts';
import type { ItemData, VaultEntry } from '../item-vault/model.ts';
import { equipmentBlock } from '../item-vault/equipment-block.ts';
import { makeItemInstance, selectedVariant } from '../items-model.ts';
import { classStarterWeapon } from '../studio/model.ts';
import { itemProperties } from '../item-card-model.ts';
import type { ItemRecord } from '../items-types.ts';
import { readableMechanicText } from '../mechanics-model.ts';
import type { WorkshopEquipment } from './workshop-equipment.ts';

export type Source = 'Bases' | 'Uniques' | 'Workshop' | 'Vault';
export type Choice = {
  id: string;
  name: string;
  detail: string;
  level: number;
  icon?: string | null;
  base?: ItemRecord;
  record?: ItemRecord;
  item?: Poe2ItemRecord;
  reason?: string;
  starterClass?: string;
};

const statLabels: Record<string, string> = {
  'Physical Damage': 'physical', 'Evasion Rating': 'evasion', 'Block Chance': 'block',
  'Energy Shield': 'ES', 'Armour': 'armour',
};

export function baseDetail(base: ItemRecord) {
  const stats = itemProperties(base.baseStats).flatMap(({ label, value }) =>
    statLabels[label] ? [value + ' ' + statLabels[label]] : []);
  if (stats.length) return stats.join(' · ');
  return readableMechanicText(base.implicit[0]?.text || base.category);
}

export function sourceRows(
  slot: Poe2EquipmentSlot, bases: readonly ItemRecord[], uniques: readonly ItemRecord[],
  workshop: readonly WorkshopEquipment[], vault: readonly VaultEntry[], bow: boolean, starterClass?: Poe2CharacterClass,
): Record<Source, Choice[]> {
  const position = slot === 'ring-three' ? 'ring-two' : slot;
  const allowed = (row: ItemRecord) => row.allowedSlots.includes(position);
  const starter = slot === 'main-hand' && starterClass ? classStarterWeapon(starterClass, bases) : undefined;
  const priority = (row: ItemRecord) => {
    if (slot === 'main-hand') {
      if (row === starter) return -1;
      // Preserve the full catalog, but keep Heist tools behind player weapons.
      if (row.itemClass.startsWith('HeistEquipment')) return 1;
    }
    if (slot !== 'off-hand') return 0;
    if (row.itemClass === 'Quiver') return bow ? -1 : 2;
    return row.allowedSlots.includes('main-hand') ? 1 : 0;
  };
  const level = (item: ItemRecord) => slot === 'main-hand' ? Math.max(1, item.requirements.level) : item.requirements.level;
  const normal = bases.filter(allowed).sort((a, b) =>
    priority(a) - priority(b) || level(a) - level(b) ||
    (slot === 'main-hand' ? (a.dropLevel ?? Infinity) - (b.dropLevel ?? Infinity) : 0) ||
    Number(!a.icon) - Number(!b.icon));
  const byId = new Map(normal.map(base => [base.id, base]));
  return {
    Bases: normal.map(base => ({
      id: base.id, name: base.name, base, record: base, icon: base.icon,
      level: base.requirements.level, detail: baseDetail(base),
      starterClass: base === starter ? starterClass?.name : undefined,
    })),
    Uniques: uniques.filter(allowed).flatMap(record => {
      const base = record.baseId ? byId.get(record.baseId) : undefined;
      if (record.baseId && !base) return [];
      return [{
        id: record.id, name: record.name, base, record, level: record.requirements.level,
        icon: record.icon ?? base?.icon, detail: record.baseType,
        reason: base ? undefined : 'The Item Library has no verified base for this unique.',
      }];
    }).sort((a, b) => Number(!a.base) - Number(!b.base) || a.level - b.level || a.name.localeCompare(b.name)),
    Workshop: workshop.flatMap((row, index) => {
      const base = byId.get(row.baseId);
      if (!base) return [];
      return [{
        id: row.id, name: row.label, base, level: base.requirements.level,
        detail: 'Session ' + (index + 1) + ' · Step ' + row.step +
          (row.item ? ' · ' + row.item.rarity : ' · Unavailable'),
        item: row.item, icon: base.icon, reason: row.reason,
      }];
    }),
    Vault: vault.flatMap(entry => {
      const item = entry.snapshot.item;
      const base = byId.get(String(item.baseId));
      if (!base || (Array.isArray(item.allowedSlots) && !itemEligibleForSlot(item, slot))) return [];
      const unique = item.rarity === 'Unique' && uniques.find(u => u.id === item.itemId && u.baseId === base.id);
      if (item.rarity === 'Unique' && (!unique || !allowed(unique))) return [];
      return [{
        id: entry.id, name: entry.label, base, level: isRecord(item.requirements) && typeof item.requirements.level === 'number'
          ? item.requirements.level : base.requirements.level,
        detail: String(item.rarity) + ' · ' + base.name, icon: (unique && unique.icon) || base.icon,
        item, reason: equipmentBlock(entry.snapshot) ?? undefined,
      }];
    }),
  };
}

export type LevelScope = 'all' | 'current' | 'next';

/** Required level only. Attributes and slot restrictions are checked on the selected item. */
export function levelGroups(all: Choice[], level: number) {
  const current = all.filter(row => row.level <= level);
  const nextLevel = all.reduce<number | undefined>((next, row) =>
    row.level > level && (next === undefined || row.level < next) ? row.level : next, undefined);
  const next = nextLevel === undefined ? [] : all.filter(row => row.level === nextLevel);
  return { all, current, next, nextLevel };
}

/** The next level is relative to the chosen equipment type, just as it is in the list. */
export function equipmentTypes(matches: Choice[], level: number) {
  const groups = new Map<string, Choice[]>();
  for (const row of matches) {
    const name = row.base?.category ?? row.record?.category;
    if (!name) continue;
    const group = groups.get(name);
    if (group) group.push(row);
    else groups.set(name, [row]);
  }
  return [{ name: '', levels: levelGroups(matches, level) }, ...[...groups]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, rows]) => ({ name, levels: levelGroups(rows, level) }))];
}

export function filterChoices(
  rows: Choice[], query: string, category: string, maxLevel?: number, baseId?: string,
) {
  const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  return rows.filter(row => {
    if ((baseId && row.base?.id !== baseId) || (category && (row.base?.category ?? row.record?.category) !== category) ||
      (maxLevel !== undefined && row.level > maxLevel)) return false;
    if (!words.length) return true;
    const haystack = [row.name, row.detail, row.base?.name, row.base?.category, row.base?.itemClass,
      ...(row.base?.tags ?? []), ...(row.record?.modifiers.map(line => line.text) ?? [])].join(' ').toLowerCase();
    return words.every(word => haystack.includes(word));
  });
}

/** Create a detached equipment instance. Keep the source ID and selected variant, never the catalog pool. */
export function choiceItem(row: Choice, variantId = ''): Poe2ItemRecord | undefined {
  if (row.record) {
    const record = row.record;
    const variant = selectedVariant(record, variantId);
    return { ...makeItemInstance(record, variant), icon: row.icon, allowedSlots: [...record.allowedSlots] };
  }
  return row.item;
}

export function vaultCopy(entry: VaultEntry, data: ItemData) {
  const { snapshot } = entry;
  const exact = data.sourceCatalog && exactVaultItem(snapshot, data, data.sourceCatalog);
  const item = exact || snapshot.item;
  const reason = equipmentBlock(snapshot, item) || (!exact && (item.clipboardText || item.pobReference)
    ? 'Finish resolving the rolls in the Item Library before equipping this copy.' : undefined);
  return { item, reason };
}

export function effectLines(item: Poe2ItemRecord) {
  const lines = (value: unknown) => Array.isArray(value) ? value.flatMap(line => {
    const text = typeof line === 'string' ? line : isRecord(line) && typeof line.text === 'string' ? line.text : '';
    return text ? [readableMechanicText(text)] : [];
  }) : [];
  let implicit = lines(item.implicit);
  let explicit = lines(item.explicit);
  // Historical unique variants can repeat the implicit in a combined, counted list.
  const count = /^Implicits: (\d+)$/.exec(explicit[0] ?? '');
  if (item.rarity === 'Unique' && count) {
    const included = explicit.slice(1, 1 + Number(count[1]));
    if (included.length === Number(count[1])) {
      implicit = [...new Set([...implicit, ...included])];
      explicit = explicit.slice(1 + included.length);
    }
  }
  return { implicit, explicit };
}
