import type { Poe2Modifier, Poe2Stat } from './model.ts';

/** Exact source clauses for Chaos Inoculation. Immunity is a damage property,
 * independent of the character's displayed chaos resistance.
 */
export function mapKeystoneOverrides(text: string, id: string): Poe2Modifier[] | undefined {
  const line = text.trim().replace(/\[([^\]|]+)(?:\|([^\]]+))?\]/g,
    (_match, key: string, display: string | undefined) => display ?? key)
    .replace(/[.,;]+$/, '').replace(/\s+/g, ' ');
  let stats: Poe2Stat[] | undefined;
  if (line === 'Maximum Life is 1') stats = ['maximumLifeOverride'];
  if (line === 'Immune to Chaos Damage and Bleeding') stats = ['chaosDamageImmunity', 'bleedingImmunity'];
  return stats?.map(stat => ({ id: `${id}:${stat}`, stat, kind: 'BASE', value: 1 }));
}
