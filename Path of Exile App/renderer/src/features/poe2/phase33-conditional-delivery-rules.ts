import type { Poe2Modifier } from '../../../../calculation-engine/poe2/model.ts';

export interface ConditionalDeliveryContext {
  projectileAttackHitPast8s?: boolean;
  projectileAttackHitRecently?: boolean;
  meleeHitPast8s?: boolean;
  meleeHitRecently?: boolean;
  enemyIsolated?: boolean;
}

/** Resolve selected-hit damage only when the source's historical or target
 * condition is explicitly supplied. Recently refers to the last four seconds.
 */
export function resolveConditionalDeliveryDamage(
  line: { text?: unknown; sourceIds?: unknown; valuesById?: unknown },
  id: string,
  types: readonly string[],
  context: ConditionalDeliveryContext,
): Poe2Modifier[] | undefined {
  if (!Array.isArray(line.sourceIds) || line.sourceIds.length !== 1 ||
      typeof line.sourceIds[0] !== 'string' || typeof line.text !== 'string' ||
      !line.valuesById || typeof line.valuesById !== 'object') return undefined;
  const source = line.sourceIds[0];
  const value = (line.valuesById as Record<string, unknown>)[source];
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) return undefined;
  const rules: Record<string, {
    text: string; condition: keyof ConditionalDeliveryContext; delivery?: 'Melee' | 'Projectile';
  }> = {
    'support_advancing_assault_melee_damage_+%_final_if_projectile_attack_damage_hit_in_past_8_seconds': {
      text: 'Supported Skills deal {n}% more Melee Damage if you have Damaged an Enemy with a Projectile Attack Hit in the past 8 seconds',
      condition: 'projectileAttackHitPast8s', delivery: 'Melee',
    },
    'support_advancing_assault_melee_damage_+%_final_if_projectile_attack_damage_hit_in_past_4_seconds': {
      text: 'Supported Skills deal {n}% more Melee Damage if you have Damaged an Enemy with a Projectile Attack Hit Recently',
      condition: 'projectileAttackHitRecently', delivery: 'Melee',
    },
    'support_retreating_assault_projectile_damage_+%_final_if_melee_hit_in_past_8_seconds': {
      text: 'Supported Skills deal {n}% more Projectile Damage if you have Damaged an Enemy with a Melee Hit in the past 8 seconds',
      condition: 'meleeHitPast8s', delivery: 'Projectile',
    },
    'support_retreating_assault_projectile_damage_+%_final_if_melee_hit_in_past_4_seconds': {
      text: 'Supported Skills deal {n}% more Projectile Damage if you have Damaged an Enemy with a Melee Hit Recently',
      condition: 'meleeHitRecently', delivery: 'Projectile',
    },
    'support_voranas_siege_hit_damage_+%_final_vs_isolated_enemies': {
      text: 'Supported Skills deal {n}% more Damage with Hits against Isolated targets',
      condition: 'enemyIsolated',
    },
  };
  if (!Object.hasOwn(rules, source)) return undefined;
  const rule = rules[source]!;
  if (line.text !== rule.text.replace('{n}', String(value)) ||
      typeof context[rule.condition] !== 'boolean' ||
      types.some(type => ['Minion', 'Totem', 'Proxy', 'DamageOverTime'].includes(type))) return undefined;
  if (rule.delivery && (!types.some(type => type === 'Attack' || type === 'Spell') ||
      types.includes('Travel') || (types.includes('Melee') && types.includes('Projectile')))) return undefined;
  if (!context[rule.condition] || (rule.delivery && !types.includes(rule.delivery))) return [];
  return [{ id, stat: 'damage', kind: 'MORE', value }];
}
