import type { Poe2DefenceItemClass, Poe2Modifier } from './model.ts';

export interface SlotDefenceMultiplier {
  readonly stat: 'evasion';
  readonly slots: readonly Poe2DefenceItemClass[];
  readonly multiplier: number;
}

function plain(text: string): string {
  return text.trim().replace(/\[([^\]|]+)(?:\|([^\]]+))?\]/g,
    (_match, key: string, display: string | undefined) => display ?? key)
    .replace(/[.,;]+$/, '').replace(/\s+/g, ' ');
}

/** PoB treats these as slot-scoped MORE modifiers, after local item values. */
export function mapSlotDefenceMultiplier(text: string): SlotDefenceMultiplier | undefined {
  switch (plain(text).toLowerCase()) {
    case 'evasion rating from equipped helmet, gloves and boots is doubled':
      return { stat: 'evasion', slots: ['Helmet', 'Gloves', 'Boots'], multiplier: 2 };
    case 'evasion rating from equipped body armour is halved':
      return { stat: 'evasion', slots: ['Body Armour'], multiplier: 0.5 };
    default: return undefined;
  }
}

/** Calculate one slot's contribution. Slot INC joins global INC; MORE factors
 * multiply. Apply the slot multiplier only to the matching item contribution.
 */
export function slotDefenceContribution(
  base: number, globalIncreased: number, slotIncreased: number,
  globalMore: number, slotMore: number, slot: Poe2DefenceItemClass,
  rules: readonly SlotDefenceMultiplier[],
): number {
  const multiplier = rules.filter(rule => rule.slots.includes(slot))
    .reduce((product, rule) => product * rule.multiplier, 1);
  return base * (1 + (globalIncreased + slotIncreased) / 100) * globalMore * slotMore * multiplier;
}

/** ArmourDefense is a mitigation multiplier, leaving the displayed Armour
 * rating unchanged. The reference stores the excess over 100 as a MAX mod.
 */
export function mapArmourDefensePercent(text: string): number | undefined {
  const match = /^Defend with (\d+)% of Armour$/i.exec(plain(text));
  return match && Number(match[1]) <= 1000 ? Number(match[1]) : undefined;
}

/** Convert the reference's slot MORE and ArmourDefense MAX entries. */
export function mapSlotDefenceModifiers(text: string, id: string): Poe2Modifier[] | undefined {
  const rule = mapSlotDefenceMultiplier(text);
  if (rule) return rule.slots.map(slot => ({
    id: `${id}:${slot}`, stat: rule.stat, kind: 'MORE',
    value: (rule.multiplier - 1) * 100, equippedDefenceClass: slot,
  }));
  const percent = mapArmourDefensePercent(text);
  return percent === undefined ? undefined : [
    { id, stat: 'armourDefense', kind: 'BASE', value: percent - 100 },
  ];
}
