import type { Poe2Modifier } from './model.ts';

/** Traveller's Wisdom unlocks these attribute-node replacements. */
export function hasTravellersWisdom(tree: unknown, weaponSet: number): boolean {
  if (!tree || typeof tree !== 'object') return false;
  const state = tree as { allocatedNodeIds?: unknown; nodeWeaponSets?: Record<string, unknown> };
  if (!Array.isArray(state.allocatedNodeIds) || !state.allocatedNodeIds.includes('46454')) return false;
  const sets = state.nodeWeaponSets?.['46454'];
  return !Array.isArray(sets) || !sets.length || sets.includes(weaponSet);
}

/** These options replace the attribute contribution on the selected node. */
export function attributeAlternativeModifiers(
  choice: unknown, id: string, unlocked: boolean,
): Poe2Modifier[] | undefined {
  if (!unlocked) return undefined;
  if (choice === 'damage') return [{ id: `${id}:damage`, stat: 'damage', kind: 'INC', value: 5 }];
  if (choice === 'defences') return (['armour', 'evasion', 'energyShield'] as const)
    .map(stat => ({ id: `${id}:${stat}`, stat, kind: 'INC', value: 5 }));
  if (choice === 'costEfficiency') return [];
  return undefined;
}

/** The unlock description is represented by the selected attribute-node options. */
export function isTravellersWisdomDescription(text: string, nodeId: string): boolean {
  if (nodeId !== '46454') return false;
  const plain = text.replace(/\[([^\]|]+)(?:\|([^\]]+))?\]/g, (_, key: string, display?: string) => display ?? key)
    .replace(/\s+/g, ' ').trim();
  return plain === [
    'Attribute Passive Skills can instead grant 5% increased Damage',
    'Attribute Passive Skills can instead grant 5% increased Armour, Evasion and Energy Shield',
    'Attribute Passive Skills can instead grant 5% increased Cost Efficiency',
  ].join(' ');
}
