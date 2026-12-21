import type { Poe2Modifier, Poe2Stat } from './model.ts';

/**
 * The pinned PoB2 ModParser's "Body Armour grants" prefix requires
 * ItemCondition Body Armour with rarity NORMAL. The caller must check it.
 */
export function mapNormalBodyArmourBonus(text: string, id: string): Poe2Modifier | undefined {
  const plain = text.replace(/\[([^\]|]+)(?:\|([^\]]+))?\]/g,
    (_, key: string, display: string | undefined) => display ?? key).trim().replace(/[.,;]+$/, '');
  const increased = /^Body Armour grants (\d+(?:\.\d+)?)% increased (Spirit|Strength|maximum Life)$/i.exec(plain);
  if (increased) {
    const stats: Record<string, Poe2Stat> = { spirit: 'spirit', strength: 'strength', 'maximum life': 'life' };
    return { id, stat: stats[increased[2]!.toLowerCase()]!, kind: 'INC', value: Number(increased[1]), scope: 'global' };
  }
  const resistance = /^Body Armour grants \+(\d+(?:\.\d+)?)% to Fire Resistance$/i.exec(plain);
  return resistance ? { id, stat: 'fireResistance', kind: 'BASE', value: Number(resistance[1]), scope: 'global' } : undefined;
}
