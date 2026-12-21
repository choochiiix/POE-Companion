import type { Poe2Modifier } from './model.ts';
import type { Poe2LineContext } from './scoped-stat-lines.ts';

function plain(text: string): string {
  return text.trim().replace(/\[([^\]|]+)(?:\|([^\]]+))?\]/g,
    (_match, key: string, display: string | undefined) => display ?? key)
    .replace(/[.,;]+$/, '').replace(/\s+/g, ' ');
}

/** Recognize the mastery flag. Its presence is resolved across active sources. */
export function isBowProjectileSpeedConversion(text: string): boolean {
  return /^Increases and Reductions to Projectile Speed also apply to Damage with Bows$/i.test(plain(text));
}

/** Normalize only the unconditional source forms supported by the conversion. */
export function mapProjectileSpeedSource(text: string, id: string): Poe2Modifier[] | undefined {
  if (isBowProjectileSpeedConversion(text)) {
    return [{ id, stat: 'bowProjectileSpeedConversion', kind: 'BASE', value: 1 }];
  }
  const match = /^(\d+(?:\.\d+)?)% (increased|reduced) Projectile Speed$/i.exec(plain(text));
  if (!match) return undefined;
  return [{ id, stat: 'projectileSpeed', kind: 'INC',
    value: Number(match[1]) * (match[2]!.toLowerCase() === 'reduced' ? -1 : 1), scope: 'global' }];
}

/** Convert a simple projectile-speed INC/REDUCED source to bow hit damage.
 * PoB's CalcOffence 1101 tabulates INC modifiers with Bow flags and copies
 * their values to Damage with Bow | Hit flags. MORE modifiers are excluded.
 * The caller must independently retain the original projectile-speed effect.
 */
export function mapBowProjectileSpeedDamage(
  text: string, id: string, conversionActive: boolean | undefined, context?: Poe2LineContext,
): Poe2Modifier[] | undefined {
  const match = /^(\d+(?:\.\d+)?)% (increased|reduced) Projectile Speed$/i.exec(plain(text));
  if (!match) return undefined;
  if (conversionActive === false) return [];
  if (conversionActive === undefined || !context?.kind) return undefined;
  if (context.kind !== 'attack') return [];
  if (context.weaponClass === undefined) return undefined;
  if (context.weaponClass.toLowerCase() !== 'bow') return [];
  return [{ id: `${id}:bow-projectile-speed`, stat: 'damage', kind: 'INC',
    value: Number(match[1]) * (match[2]!.toLowerCase() === 'reduced' ? -1 : 1),
    scope: 'global', skillId: context.skillId, skillKind: 'attack' }];
}
