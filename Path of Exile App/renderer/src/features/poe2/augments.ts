type Target = { category: string; effects: string[]; bonded: string[] };
export type AugmentRecord = {
  id: string;
  name: string;
  type: string;
  icon: string | null;
  level?: number;
  limit?: string;
  targets: Target[];
};

// RePoE item class IDs differ from the labels in Augment categories.
const families: Record<string, string[]> = {
  'Wand or Staff': ['Wand', 'Staff'],
  'One Hand Mace or Quarterstaff': ['One Hand Mace', 'Warstaff'],
  'Crossbow Bow or Spear': ['Crossbow', 'Bow', 'Spear'],
  'Quarterstaff or Spear': ['Warstaff', 'Spear'],
  'Maces or Talisman': ['One Hand Mace', 'Two Hand Mace', 'Talisman'],
  'Buckler or Targe': ['Buckler', 'Targe'],
  'Non-parrying Shields': ['TowerShield', 'CrestShield'],
  Sword: ['One Hand Sword', 'Two Hand Sword'],
  Quarterstaff: ['Warstaff'],
  Trap: ['TrapTool'],
  'Caster Weapon': ['Wand', 'Staff', 'Sceptre'],
};

const martialWeaponClasses = new Set([
  'Bow', 'Claw', 'Crossbow', 'Dagger', 'Flail', 'One Hand Axe', 'One Hand Mace',
  'One Hand Sword', 'Spear', 'Talisman', 'Two Hand Axe', 'Two Hand Mace', 'Two Hand Sword', 'Warstaff',
]);

export function augmentTarget(row: AugmentRecord, itemClass: string, tags: readonly string[]) {
  const martial = martialWeaponClasses.has(itemClass);
  const wandOrStaff = families['Wand or Staff'].includes(itemClass);
  const matches: Record<string, boolean> = {

    Armour: tags.includes('armour'),
    Shield: tags.includes('shield'),
    'Martial Weapon': martial,
    'Martial Weapon Wand or Staff': martial || wandOrStaff,
    'Martial Or Caster Weapon': martial || families['Caster Weapon'].includes(itemClass),
  };
  const specific = row.targets.find(({category}) => category === itemClass)
    ?? row.targets.find(({category}) => families[category]?.includes(itemClass))
    ?? row.targets.find(({category}) => matches[category]);
  const common = row.targets.find(({category}) => category === 'All');
  if (!specific) return common;
  if (!common) return specific;
  return {
    category: specific.category,
    effects: [...common.effects, ...specific.effects],
    bonded: [...common.bonded, ...specific.bonded],
  };
}

export function conflictsWithLimit(row: AugmentRecord, other: { id: string; limit?: string }) {
  return row.limit === '1' ? other.id === row.id : Boolean(row.limit && row.limit === other.limit);
}
