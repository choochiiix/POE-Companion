import type { Poe2Modifier, Poe2Stat } from '../../../../calculation-engine/poe2/model.ts';

/** Resolve unconditional, source-identified support modifiers. Delivery-specific
 * effects and effects with conditions are left for their own resolvers. */
export function resolveSupportEffect(
  line: { text?: unknown; sourceIds?: unknown; valuesById?: unknown },
  id: string,
): Poe2Modifier[] | undefined {
  if (typeof line.text !== 'string' || !Array.isArray(line.sourceIds) ||
      line.sourceIds.length !== 1 || typeof line.sourceIds[0] !== 'string' ||
      !line.valuesById || typeof line.valuesById !== 'object') return undefined;
  const source = line.sourceIds[0];
  const value = (line.valuesById as Record<string, unknown>)[source];
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
  const match = line.text.match(/^Supported (Skills|Spells|Spell Skills|Attacks) (?:deal|have) (\d+(?:\.\d+)?)% (more|less|increased|reduced) (.+)$/i);
  if (!match) return undefined;
  const [, actor, amount, operation, label] = match;
  const negative = /^(less|reduced)$/i.test(operation!);
  if ((negative ? -1 : 1) * Number(amount) !== value) return undefined;
  const more = /^(more|less)$/i.test(operation!);
  const kind = more ? 'MORE' : 'INC';
  const text = label!.toLowerCase();
  const suffix = more ? '_+%_final' : '_+%';
  const isSupport = source.startsWith('support_') && source.endsWith(suffix);
  const sourceStem = isSupport ? source.slice(0, -suffix.length) : '';
  const actorKind = /^(spells|spell skills)$/i.test(actor!) ? 'spell' as const
    : /^attacks$/i.test(actor!) ? 'attack' as const : undefined;
  const make = (stat: Poe2Stat): Poe2Modifier => ({
    id: id + ':' + stat, stat, kind, value,
    ...(actorKind ? { skillKind: actorKind } : {}),
  });
  const damage: Record<string, { stat: Poe2Stat; stem: string }> = {
    damage: { stat: 'damage', stem: 'damage' },
    'hit damage': { stat: 'damage', stem: 'hit_damage' },
    'damage with hits': { stat: 'damage', stem: 'hit_damage' },
    'attack damage': { stat: 'attackDamage', stem: 'attack_damage' },
    'spell damage': { stat: 'spellDamage', stem: 'spell_damage' },
    'physical damage': { stat: 'physicalDamage', stem: 'physical_damage' },
    'fire damage': { stat: 'fireDamage', stem: 'fire_damage' },
    'cold damage': { stat: 'coldDamage', stem: 'cold_damage' },
    'lightning damage': { stat: 'lightningDamage', stem: 'lightning_damage' },
    'chaos damage': { stat: 'chaosDamage', stem: 'chaos_damage' },
    'elemental damage': { stat: 'elementalDamage', stem: 'elemental_damage' },
  };
  const mapped = damage[text];
  if (mapped && isSupport && sourceStem.endsWith('_' + mapped.stem)) return [make(mapped.stat)];
  // Hit Damage and generic Damage often share the same source ID.
  if (mapped && isSupport && mapped.stem === 'hit_damage' && sourceStem.endsWith('_damage')) return undefined;
  const speed: Record<string, Poe2Stat[]> = {
    'attack speed': ['attackSpeed'], 'cast speed': ['castSpeed'], 'skill speed': ['attackSpeed', 'castSpeed'],
  };
  if (speed[text] && ((isSupport && sourceStem.endsWith('_' + text.replaceAll(' ', '_'))) ||
      (text === 'attack speed' && source === 'attack_speed_+%' && !more) ||
      (text === 'cast speed' && source === 'base_cast_speed_+%' && !more))) return speed[text]!.map(make);
  const critical: Record<string, { stat: Poe2Stat; stem: string }> = {
    'critical hit chance': { stat: 'critChance', stem: 'critical_strike_chance' },
    'critical damage bonus': { stat: 'critMultiplier', stem: 'critical_strike_multiplier' },
    'chance to critically hit': { stat: 'critChance', stem: 'crit_chance' },
  };
  const crit = critical[text];
  if (crit && ((isSupport && sourceStem.endsWith('_' + crit.stem)) ||
      (text === 'critical damage bonus' && source === 'base_critical_strike_multiplier_+' && !more))) return [make(crit.stat)];
  if (text === 'accuracy rating' && isSupport && sourceStem.endsWith('_accurary_rating')) return [make('accuracy')];
  return undefined;
}
