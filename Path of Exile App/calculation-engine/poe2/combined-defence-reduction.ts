import type { Poe2Modifier } from './model.ts';

/** PoB adds Evasion as a separate defence contribution to physical hit
 * mitigation. ArmourDefense applies only to the Armour contribution.
 */
export function mapCombinedDefenceReduction(text: string, id: string): Poe2Modifier[] | undefined {
  const line = text.trim().replace(/\[([^\]|]+)(?:\|([^\]]+))?\]/g,
    (_match, key: string, display: string | undefined) => display ?? key)
    .replace(/[.,;]+$/, '').replace(/\s+/g, ' ');
  return /^Physical Damage Reduction from Armour is based on your combined Armour and Evasion Rating$/i.test(line)
    ? [{ id, stat: 'evasionAppliesToPhysical', kind: 'BASE', value: 100 }] : undefined;
}
