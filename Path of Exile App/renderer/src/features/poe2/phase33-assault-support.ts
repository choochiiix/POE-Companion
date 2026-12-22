import type { Poe2Modifier } from '../../../../calculation-engine/poe2/model.ts';

export interface AssaultDamageContext {
  projectileAttackHitInPast8Seconds?: boolean;
  projectileAttackHitInPast4Seconds?: boolean;
  meleeHitInPast8Seconds?: boolean;
  meleeHitInPast4Seconds?: boolean;
}

/** Pursuit and Retreat apply to distinct delivery components. The caller must
 * establish the selected hit's delivery and the corresponding recent event.
 * An ambiguous mixed melee/projectile hit must not be assigned a delivery. */
export function resolveAssaultSupportDamage(
  line: { text?: unknown; sourceIds?: unknown; valuesById?: unknown },
  id: string, delivery: 'melee' | 'projectile' | 'other' | undefined,
  context: AssaultDamageContext,
): Poe2Modifier[] | undefined {
  if (!delivery || typeof line.text !== 'string' || !Array.isArray(line.sourceIds) ||
      line.sourceIds.length !== 1 || typeof line.sourceIds[0] !== 'string' ||
      !line.valuesById || typeof line.valuesById !== 'object') return undefined;
  const source = line.sourceIds[0];
  const value = (line.valuesById as Record<string, unknown>)[source];
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) return undefined;
  const prohibition: Record<string, { text: string; delivery: 'melee' | 'projectile' }> = {
    'support_advancing_assault_projectile_damage_+%_final': {
      text: 'Supported Skills deal no Projectile damage', delivery: 'projectile' },
    'support_retreating_assault_melee_damage_+%_final': {
      text: 'Supported Skills deal no Melee damage', delivery: 'melee' },
  };
  if (Object.hasOwn(prohibition, source)) {
    const rule = prohibition[source]!;
    if (value !== -100 || line.text !== rule.text) return undefined;
    return delivery === rule.delivery ? [{ id, stat: 'damage', kind: 'MORE', value: -100 }] : [];
  }
  const match = /^support_(advancing_assault_melee|retreating_assault_projectile)_damage_\+%_final_if_(projectile_attack_damage_hit|melee_hit)_in_past_(4|8)_seconds$/.exec(source);
  if (!match || value < 0) return undefined;
  const pursuit = match[1] === 'advancing_assault_melee';
  if (match[2] !== (pursuit ? 'projectile_attack_damage_hit' : 'melee_hit')) return undefined;
  const seconds = Number(match[3]);
  const target = pursuit ? 'melee' : 'projectile';
  const recent = seconds === 4 ? 'Recently' : 'in the past 8 seconds';
  const expected = 'Supported Skills deal ' + value + '% more ' + (pursuit ? 'Melee' : 'Projectile') +
    ' Damage if you have Damaged an Enemy with a ' + (pursuit ? 'Projectile Attack Hit ' : 'Melee Hit ') + recent;
  if (line.text !== expected) return undefined;
  if (delivery !== target) return [];
  const key: keyof AssaultDamageContext = pursuit
    ? seconds === 4 ? 'projectileAttackHitInPast4Seconds' : 'projectileAttackHitInPast8Seconds'
    : seconds === 4 ? 'meleeHitInPast4Seconds' : 'meleeHitInPast8Seconds';
  if (typeof context[key] !== 'boolean') return undefined;
  return context[key] ? [{ id, stat: 'damage', kind: 'MORE', value }] : [];
}
