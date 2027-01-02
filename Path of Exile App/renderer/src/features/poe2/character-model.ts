import { makeItemInstance } from './items-model.ts';
import type { ItemRecord } from './items-types.ts';

export type Poe2CharacterClass = {
  name: string;
  treeIndex: number;
  description?: string;
  baseStats?: Record<string, unknown>;
  portraitUrl?: string;
  portraitSource?: string;
  ascendancies: Array<{ id: string; name: string; portraitUrl?: string; portraitSource?: string }>;
};

export type Poe2CharacterData = {
  game: 'poe2';
  patch: string;
  version: string;
  classes: Poe2CharacterClass[];
  excludedClasses?: Array<{ name: string; reason: string }>;
  artCoverage?: { portraits: number; classCount: number; missing: string[] };
};

export type Poe2EquipmentSlot =
  | 'helmet'
  | 'body-armour'
  | 'gloves'
  | 'boots'
  | 'belt'
  | 'amulet'
  | 'ring-one'
  | 'ring-two'
  | 'ring-three'
  | 'main-hand'
  | 'off-hand';

export type Poe2ItemRecord = Record<string, unknown> & {
  id?: string;
  itemId?: string;
  baseId?: string;
  name?: string;
  itemClass?: string;
  allowedSlots?: string[];
  requirements?: Record<string, unknown>;
};

export type CharacterIdentity = {
  className: string;
  ascendancy: string;
  level: number;
  weaponSet: 1 | 2 | 3;
};

export const EQUIPMENT_SLOTS: Array<{ key: Poe2EquipmentSlot; label: string; weapon: boolean }> = [
  { key: 'helmet', label: 'Helmet', weapon: false },
  { key: 'body-armour', label: 'Body Armour', weapon: false },
  { key: 'gloves', label: 'Gloves', weapon: false },
  { key: 'boots', label: 'Boots', weapon: false },
  { key: 'belt', label: 'Belt', weapon: false },
  { key: 'amulet', label: 'Amulet', weapon: false },
  { key: 'ring-one', label: 'Ring 1', weapon: false },
  { key: 'ring-two', label: 'Ring 2', weapon: false },
  { key: 'ring-three', label: 'Ring 3', weapon: false },
  { key: 'main-hand', label: 'Main Hand', weapon: true },
  { key: 'off-hand', label: 'Off Hand', weapon: true },
];

/** Equipment positions unlocked by a known, allocated passive grant. */
export function availableEquipmentSlots(build: Record<string, unknown>): Poe2EquipmentSlot[] {
  const slots = EQUIPMENT_SLOTS.filter(slot => slot.key !== 'ring-three').map(slot => slot.key);
  const tree = isRecord(build.tree) ? build.tree : undefined;
  const allocated = Array.isArray(tree?.allocatedNodeIds) ? tree.allocatedNodeIds : [];
  if (build.className === 'Huntress' && build.ascendancy === 'Ritualist' &&
      (!tree?.className || tree.className === build.className) &&
      (!tree?.ascendancy || ['Ritualist', 'Huntress3'].includes(String(tree.ascendancy))) &&
      (!isRecord(tree?.nodeWeaponSets) || !tree.nodeWeaponSets['34785'] ||
        (Array.isArray(tree.nodeWeaponSets['34785']) && !tree.nodeWeaponSets['34785'].length)) &&
      allocated.includes('34785')) {
    slots.splice(slots.indexOf('ring-two') + 1, 0, 'ring-three');
  }
  return slots;
}

/** Remove inactive equipment from every derived calculation, including indirect gem bonuses. */
export function activeEquipmentBuild<T extends Record<string, unknown>>(build: T): T {
  if (!isRecord(build.equipment) || !build.equipment['ring-three'] || availableEquipmentSlots(build).includes('ring-three'))
    return build;
  const { 'ring-three': inactive, ...equipment } = build.equipment;
  return { ...build, equipment };
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function itemStableId(item: Poe2ItemRecord | null | undefined): string {
  const value = item?.itemId ?? item?.id;
  return typeof value === 'string' ? value : '';
}

export function isPoe2ItemRecord(value: unknown): value is Poe2ItemRecord {
  return isRecord(value) && (typeof value.itemId === 'string' || typeof value.id === 'string');
}

export function normalizeItemInstance(item: Poe2ItemRecord | null): Poe2ItemRecord | null {
  if (!item) return null;
  const itemId = itemStableId(item);
  if (!itemId) return null;
  // Keep the crafting pool and alternate variants out of saved equipment.
  if (item.id && Array.isArray(item.implicit) && Array.isArray(item.explicit) &&
      Array.isArray(item.tags) && Array.isArray(item.properties)) {
    const instance = makeItemInstance(item as unknown as ItemRecord);
    const sourceFields = ['allowedSlots', 'icon', 'pobItemId', 'pobReference', 'priorRollSource', 'quality', 'qualityType',
      'itemLevel', 'sockets', 'unresolvedLines', 'sourceTags', 'fracturedId', 'craftedId', 'weapon'];
    return { ...instance, ...Object.fromEntries(sourceFields.filter(key => key in item).map(key => [key, item[key]])) };
  }
  return {
    ...item,
    itemId,
    baseId: typeof item.baseId === 'string' ? item.baseId : itemId,
  };
}

export function normalizeCharacterIdentity(
  build: Record<string, unknown>,
  classes: Poe2CharacterClass[],
): CharacterIdentity {
  const selectedBySave = classes.find(row => row.name === build.className);
  const selected = selectedBySave ??
    classes.find(row => row.name === 'Warrior') ?? classes[0];
  const className = selected?.name ?? 'Warrior';
  const ascendancy = selectedBySave && (selected?.ascendancies ?? []).some(row => row.name === build.ascendancy)
    ? String(build.ascendancy)
    : '';
  const rawLevel = build.level;
  const level = typeof rawLevel === 'number' && Number.isFinite(rawLevel)
    ? Math.max(1, Math.min(100, Math.floor(rawLevel)))
    : 1;
  const rawWeaponSet = build.weaponSet;
  const weaponSet = rawWeaponSet === 2 || rawWeaponSet === 3 ? rawWeaponSet : 1;
  return { className, ascendancy, level, weaponSet };
}

export function characterIdentityChanges(
  build: Record<string, unknown>,
  identity: CharacterIdentity,
): Record<string, unknown> | null {
  if (build.className === identity.className &&
      build.ascendancy === identity.ascendancy &&
      build.level === identity.level &&
      build.weaponSet === identity.weaponSet) return null;
  return identity;
}

export function itemEligibleForSlot(item: Poe2ItemRecord, slot: Poe2EquipmentSlot): boolean {
  return Array.isArray(item.allowedSlots) && (item.allowedSlots.includes(slot) ||
    (slot === 'ring-three' && item.allowedSlots.some(value => value === 'ring-one' || value === 'ring-two')));
}

export function getEquippedItem(
  build: Record<string, unknown>,
  slot: Poe2EquipmentSlot,
  weaponSet: 1 | 2 | 3,
): Poe2ItemRecord | null {
  const source: Record<string, unknown> | null = slot === 'main-hand' || slot === 'off-hand'
    ? isRecord(build.weaponSets) && isRecord(build.weaponSets[String(weaponSet)])
      ? build.weaponSets[String(weaponSet)] as Record<string, unknown>
      // The evaluator reads legacy hands only when the entire selected set is absent.
      : isRecord(build.equipment) ? build.equipment : null
    : isRecord(build.equipment) ? build.equipment : null;
  const value = source?.[slot];
  return isPoe2ItemRecord(value) ? value : null;
}

export function equipmentPatch(
  build: Record<string, unknown>,
  slot: Poe2EquipmentSlot,
  weaponSet: 1 | 2 | 3,
  item: Poe2ItemRecord | null,
): Record<string, unknown> {
  const instance = normalizeItemInstance(item);
  if (slot === 'main-hand' || slot === 'off-hand') {
    const weaponSets = isRecord(build.weaponSets) ? build.weaponSets : {};
    const existing: Record<string, unknown> = isRecord(weaponSets[String(weaponSet)])
      ? weaponSets[String(weaponSet)] as Record<string, unknown>
      : Object.fromEntries((['main-hand', 'off-hand'] as const).flatMap(hand => {
          const legacy = getEquippedItem(build, hand, weaponSet);
          return legacy ? [[hand, legacy]] : [];
        }));
    return {
      weaponSets: {
        ...weaponSets,
        [String(weaponSet)]: { ...existing, [slot]: instance },
      },
    };
  }
  const equipment = isRecord(build.equipment) ? build.equipment : {};
  return { equipment: { ...equipment, [slot]: instance } };
}

/** A quiver requires a bow. A bow is the only two-handed class with an off-hand slot. */
export function offhandIssue(main: Poe2ItemRecord | null, off: Poe2ItemRecord | null) {
  if (!off) return;
  const weapon = main?.itemClass ?? '';
  if (off.itemClass === 'Quiver') return weapon === 'Bow' ? undefined : 'A quiver requires a bow.';
  if (weapon === 'Bow') return 'Only a quiver can accompany a bow.';
  if (/^(Two Hand |Crossbow$|Staff$|Warstaff$|Quarterstaff$)/i.test(weapon))
    return 'This two-handed weapon occupies both hands.';
}

/** A hand change must produce the same proposed equipment in the columns and detail pane. */
export function replacementPatch(
  build: Record<string, unknown>, slot: Poe2EquipmentSlot, set: 1 | 2 | 3, item: Poe2ItemRecord,
) {
  const changes = equipmentPatch(build, slot, set, item);
  const off = getEquippedItem(build, 'off-hand', set);
  if (slot === 'main-hand' && off && offhandIssue(item, off)) {
    return { changes: equipmentPatch({ ...build, ...changes }, 'off-hand', set, null),
      removed: String(off.name || off.itemClass || 'Off hand') };
  }
  return { changes };
}

export function equipmentItems(data: unknown): Poe2ItemRecord[] {
  if (!isRecord(data)) return [];
  const bases = Array.isArray(data.bases) ? data.bases : [];
  const uniques = Array.isArray(data.uniques) ? data.uniques : [];
  return [...bases, ...uniques].filter(isPoe2ItemRecord);
}

export function localArtworkPath(path: unknown): string | null {
  return typeof path === 'string' && !path.includes('..') &&
    (path.startsWith('/poe2/character/') ||
      /^\/poe2\/tree\/assets\/background-[a-z]+\.webp$/.test(path))
    ? path
    : null;
}

export function portraitCell(id?: string) {
  // Ranger skips cell 2 and the alternate Lich occupies the fourth ascendancy cell.
  return id === 'Witch3b' ? 4 : Number(id?.match(/[1-3]$/)?.[0] ?? 0);
}

export function characterPortrait(source: Poe2CharacterClass | undefined, ascendancy: string) {
  const selected = source?.ascendancies.find(row => row.name === ascendancy);
  const url = localArtworkPath(selected?.portraitUrl) ?? localArtworkPath(source?.portraitUrl);
  if (!url) return null;
  const name = selected?.name ?? source?.name;
  if (!url.startsWith('/poe2/tree/assets/')) {
    return { name, url, size: 'cover', position: 'center' };
  }

  const columns = source?.name === 'Witch' ? 3 : 2;
  const cell = portraitCell(selected?.id);
  const x = (cell % columns) * 100 / (columns - 1);
  const y = Math.floor(cell / columns) * 100;
  return { name, url, size: `${columns * 100}% 200%`, position: `${x}% ${y}%` };
}

function attributeValue(build: Record<string, unknown>, key: string): number | null {
  const attributes = isRecord(build.attributes) ? build.attributes : null;
  const raw = attributes?.[key];
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (isRecord(raw) && typeof raw.value === 'number' && Number.isFinite(raw.value)) return raw.value;
  return null;
}

export function unmetItemRequirements(
  item: Poe2ItemRecord,
  build: Record<string, unknown>,
  level: number,
): string[] {
  const requirements = isRecord(item.requirements) ? item.requirements : {};
  const unmet: string[] = [];
  if (typeof requirements.level === 'number' && requirements.level > level) {
    unmet.push(`Requires level ${requirements.level}`);
  }
  for (const key of ['strength', 'dexterity', 'intelligence']) {
    const required = requirements[key];
    const current = attributeValue(build, key);
    if (typeof required === 'number' && current !== null && required > current) {
      unmet.push(`Requires ${required} ${key.slice(0, 3)}`);
    }
  }
  return unmet;
}
