import type { Poe2Modifier, Poe2Stat } from '../../../../calculation-engine/poe2/model.ts';

/** Resolve unconditional, source-identified support modifiers. Delivery-specific
 * effects and effects with conditions are left for their own resolvers. */
export function resolveSupportEffect(
  line: { text?: unknown; sourceIds?: unknown; valuesById?: unknown },
  id: string,
  weaponSet?: number,
): Poe2Modifier[] | undefined {
  if (typeof line.text !== 'string' || !Array.isArray(line.sourceIds) ||
      line.sourceIds.length !== 1 || typeof line.sourceIds[0] !== 'string' ||
      !line.valuesById || typeof line.valuesById !== 'object') return undefined;
  const source = line.sourceIds[0];
  const value = (line.valuesById as Record<string, unknown>)[source];
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
  const rigwald = source === 'support_rigwald_attack_speed_+%_in_weapon_set_one' ? 1
    : source === 'support_rigwald_attack_speed_+%_in_weapon_set_two' ? 2 : undefined;
  if (rigwald !== undefined) {
    if (weaponSet !== 1 && weaponSet !== 2) return undefined;
    const operation = rigwald === 1 ? 'increased' : 'reduced';
    const numeral = rigwald === 1 ? 'I' : 'II';
    const expected = `Supported Skills have ${Math.abs(value)}% ${operation} Attack Speed if used in Weapon Set ${numeral}`;
    if ((rigwald === 1 ? value >= 0 : value <= 0) &&
        line.text.replace(/\s+/g, ' ').toLowerCase() === expected.toLowerCase()) {
      return weaponSet === rigwald ? [{ id: id + ':attackSpeed', stat: 'attackSpeed', kind: 'INC', value }] : [];
    }
    return undefined;
  }
  // The source stores base critical chance in hundredths of a percentage point.
  if (source === 'additional_base_critical_strike_chance' && Number.isSafeInteger(value)) {
    const match = line.text.match(/^\+(\d+(?:\.\d+)?)% to Critical Hit Chance$/);
    if (match && Number(match[1]) === value / 100) {
      return [{ id: id + ':critChance', stat: 'critChance', kind: 'BASE', value: value / 100 }];
    }
  }
  // Precision is collected only for an active supported skill.
  const precision = line.text.match(/^(\d+(?:\.\d+)?)% Increased Accuracy Rating while a Supported Skill is active$/i);
  if (precision && source === 'support_precision_accuracy_rating_+%' && Number(precision[1]) === value) {
    return [{ id: id + ':accuracy', stat: 'accuracy', kind: 'INC', value }];
  }
  // Pure Brutality prevents these damage types from being dealt. Apply the
  // restriction to the selected skill's final typed hits.
  if (value === 1 && source === 'base_deal_no_chaos_damage' &&
      line.text === 'Supported Skills deal no Chaos Damage') {
    return [{ id: id + ':chaosDamage', stat: 'chaosDamage', kind: 'MORE', value: -100 }];
  }
  if (value === 1 && source === 'deal_no_elemental_damage' &&
      line.text === 'Supported Skills deal no Elemental Damage') {
    return [{ id: id + ':elementalDamage', stat: 'elementalDamage', kind: 'MORE', value: -100 }];
  }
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
  // These source stats describe a single typed modifier over a subset of
  // hit damage. Split paired elements into disjoint damage types.
  const paired: Record<string, { source: string; stats: Poe2Stat[] }> = {
    'fire and lightning damage': { source: 'support_fire_and_lightning_damage', stats: ['fireDamage', 'lightningDamage'] },
    'cold and lightning damage': { source: 'support_cold_and_lightning_damage', stats: ['coldDamage', 'lightningDamage'] },
    'cold and fire damage': { source: 'support_cold_and_fire_damage', stats: ['coldDamage', 'fireDamage'] },
  };
  const pair = paired[text];
  if (pair && source === pair.source + suffix) return pair.stats.map(make);
  if (text === 'elemental attack damage' && source === 'support_attack_skills_elemental_damage' + suffix) {
    return [{ ...make('elementalDamage'), skillKind: 'attack' }];
  }
  // Controlled Destruction's source is spell damage; its displayed effect
  // explicitly limits it to hits. The hit engine evaluates hit damage only.
  if (text === 'hit damage' && actorKind === 'spell' &&
      source === 'support_controlled_destruction_spell_damage' + suffix) return [make('damage')];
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
