import type { Poe2Modifier } from './model.ts';

/** Penetrate uses the selected weapon's local BASE Accuracy, not player Accuracy. */
export function mapWeaponAccuracyScaling(text: string, id: string): Poe2Modifier[] | undefined {
  const line = text.trim().replace(/\[([^\]|]+)(?:\|([^\]]+))?\]/g,
    (_match, key: string, display: string | undefined) => display ?? key)
    .replace(/[.,;]+$/, '').replace(/\s+/g, ' ');
  const match = /^Attacks using your Weapons have Added Physical Damage equal to (\d+)% of the Accuracy Rating on the Weapon$/i.exec(line);
  if (!match) return undefined;
  return [{ id, stat: 'physicalDamage', kind: 'BASE', value: 0, scope: 'global',
    skillKind: 'attack', weaponAccuracyPercent: Number(match[1]) }];
}
