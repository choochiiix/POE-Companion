import type { Poe2Modifier } from './model.ts';

/** The caller checks that the equipped Body Armour is Normal rarity.
 * PoB2's ArmourAppliesTo modifiers are additive percentages of Armour.
 */
export function mapBodyArmourApplication(text: string, id: string): Poe2Modifier[] | undefined {
  const line = text.trim().replace(/\[([^\]|]+)(?:\|([^\]]+))?\]/g,
    (_match, key: string, display: string | undefined) => display ?? key)
    .replace(/[.,;]+$/, '').replace(/\s+/g, ' ');
  const match = /^Body Armour grants \+(\d+(?:\.\d+)?)% of Armour also applies to (Elemental Damage|Chaos Damage)$/i.exec(line);
  if (!match || Number(match[1]) > 1000) return undefined;
  return [{ id, stat: match[2]!.toLowerCase() === 'elemental damage' ? 'armourAppliesToElemental' : 'armourAppliesToChaos',
    kind: 'BASE', value: Number(match[1]), scope: 'global' }];
}
