import type { ItemFilters, ItemRecord, ItemVariant } from './items-types';

export const initialItemFilters: ItemFilters = {
  mode: 'unique',
  search: '',
  category: '',
  itemClass: '',
  rarity: '',
  tag: '',
  attribute: '',
  maxLevel: '',
};

export const equipmentSlotLabels: Record<string, string> = {
  helmet: 'Helmet',
  'body-armour': 'Body armour',
  gloves: 'Gloves',
  boots: 'Boots',
  belt: 'Belt',
  amulet: 'Amulet',
  'ring-one': 'Ring one',
  'ring-two': 'Ring two',
  'ring-three': 'Ring three',
  'main-hand': 'Main hand',
  'off-hand': 'Off hand',
};

export function matchesItemType(item: ItemRecord, type: string): boolean {
  if (type === 'One-handed' || type === 'Two-handed') {
    const one = type === 'One-handed';
    return item.tags.includes(one ? 'onehand' : 'twohand') ||
      item.tags.includes(one ? 'one_hand_weapon' : 'two_hand_weapon') ||
      item.itemClass.startsWith(one ? 'One Hand ' : 'Two Hand ') ||
      (one ? ['Wand', 'Sceptre', 'Dagger', 'Spear', 'Claw', 'Flail'] :
        ['Bow', 'Crossbow', 'Staff', 'Quarterstaff']).includes(item.category);
  }
  return !type || item.category === type;
}

export function filterItems(items: ItemRecord[], filters: ItemFilters): ItemRecord[] {
  const words = filters.search.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const maximumLevel = filters.maxLevel === '' ? null : Number(filters.maxLevel);
  return items
    .filter(item => {
      const text = item.search || [
        item.name,
        item.baseType,
        item.itemClass,
        item.category,
        item.variant,
        item.flavorText,
        ...item.tags,
        ...item.modifiers.map(modifier => modifier.text),
        ...item.variants.flatMap(variant => [
          ...variant.implicit.map(modifier => modifier.text),
          ...variant.explicit.map(modifier => modifier.text),
        ]),
      ].filter(Boolean).join(' ').toLowerCase();
      return matchesItemType(item, filters.category)
        && (!filters.itemClass || item.itemClass === filters.itemClass)
        && (!filters.rarity || item.rarity === filters.rarity)
        && (!filters.tag || item.tags.includes(filters.tag))
        && (!filters.attribute || item.requirements[filters.attribute] > 0)
        && (maximumLevel === null || item.level <= maximumLevel)
        && words.every(word => text.includes(word));
    })
    .sort((left, right) => left.category.localeCompare(right.category)
      || left.itemClass.localeCompare(right.itemClass)
      || left.level - right.level
      || left.name.localeCompare(right.name)
      || (left.variant || '').localeCompare(right.variant || ''));
}

export function selectedVariant(item: ItemRecord, variantId: string): ItemVariant | undefined {
  return item.variants.find(variant => variant.id === variantId);
}

export function makeItemInstance(item: ItemRecord, variant?: ItemVariant): Record<string, unknown> {
  const implicit = variant?.implicit ?? item.implicit;
  const explicit = variant?.explicit ?? item.explicit;
  return {
    itemId: item.id,
    baseId: item.baseId ?? item.id,
    name: item.name,
    baseType: item.baseType,
    itemClass: item.itemClass,
    rarity: item.rarity,
    requirements: { ...item.requirements },
    implicit: implicit.map(modifier => ({ ...modifier, stats: [...modifier.stats] })),
    explicit: explicit.map(modifier => ({ ...modifier, stats: [...modifier.stats] })),
    modifiers: [...implicit, ...explicit].map(modifier => ({
      ...modifier,
      stats: [...modifier.stats],
    })),
    tags: [...item.tags],
    level: item.level,
    baseStats: { ...item.baseStats },
    properties: [...item.properties],
    variant: variant?.label ?? item.variant ?? 'Current',
    variantId: variant?.id ?? item.variantId ?? '',
  };
}

export function itemSearchText(item: ItemRecord): string {
  return [
    item.name,
    item.baseType,
    item.itemClass,
    item.category,
    item.variant,
    item.flavorText,
    ...item.tags,
    ...item.modifiers.map(modifier => modifier.text),
    ...item.variants.flatMap(variant => [
      ...variant.implicit.map(modifier => modifier.text),
      ...variant.explicit.map(modifier => modifier.text),
    ]),
  ].filter(Boolean).join(' ').toLowerCase();
}

export function requirementSummary(item: ItemRecord): string {
  const entries = [
    item.requirements.level > 0 ? `Level ${item.requirements.level}` : '',
    item.requirements.strength > 0 ? `${item.requirements.strength} Str` : '',
    item.requirements.dexterity > 0 ? `${item.requirements.dexterity} Dex` : '',
    item.requirements.intelligence > 0 ? `${item.requirements.intelligence} Int` : '',
  ].filter(Boolean);
  return entries.length ? entries.join(' · ') : 'No attribute requirements listed';
}

export function labelForSlot(slot: string): string {
  return equipmentSlotLabels[slot] ?? slot.replaceAll('-', ' ');
}

export function isWeaponSlot(slot: string): boolean {
  return slot === 'main-hand' || slot === 'off-hand';
}

export function safeWeaponSet(value: unknown, thirdSetUnlocked = false): '1' | '2' | '3' {
  if (thirdSetUnlocked && (value === 3 || value === '3')) return '3';
  return value === 2 || value === '2' ? '2' : '1';
}
