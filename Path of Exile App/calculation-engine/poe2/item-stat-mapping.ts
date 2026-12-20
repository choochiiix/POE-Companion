import type { Poe2Stat, Poe2Modifier } from './model.ts';

/** Context must be resolved against the selected hit and weapon before applying. */
export type ItemOffenceScope =
  | { readonly delivery: 'melee' | 'projectile' }
  | { readonly weapon: 'bow' | 'crossbow' | 'dagger' | 'mace' | 'quarterstaff' | 'spear' | 'sword' };

export interface ContextualItemStat {
  readonly stats: Poe2Stat[];
  readonly kind: 'INC';
  readonly scope: ItemOffenceScope;
}

/** These IDs describe scope, not generic player damage. */
export function contextualItemStat(id: string): ContextualItemStat | undefined {
  if (id === 'melee_damage_+%') return { stats: ['damage'], kind: 'INC', scope: { delivery: 'melee' } };
  if (id === 'projectile_damage_+%') return { stats: ['damage'], kind: 'INC', scope: { delivery: 'projectile' } };
  if (id === 'bow_accuracy_rating_+%') return { stats: ['accuracy'], kind: 'INC', scope: { weapon: 'bow' } };
  const weapons = ['bow', 'crossbow', 'dagger', 'mace', 'quarterstaff', 'spear', 'sword'] as const;
  for (const weapon of weapons) {
    if (id === `${weapon}_damage_+%`) return { stats: ['damage'], kind: 'INC', scope: { weapon } };
  }
  return undefined;
}

export function globalItemStat(id: string): { stats: Poe2Stat[]; kind: Poe2Modifier['kind']; skillKind?: 'attack' | 'spell' } | undefined {
  const pairedAttributes: Record<string, Poe2Stat[]> = {
    additional_strength_and_dexterity: ['strength', 'dexterity'],
    additional_strength_and_intelligence: ['strength', 'intelligence'],
    additional_dexterity_and_intelligence: ['dexterity', 'intelligence'],
  };
  if (Object.hasOwn(pairedAttributes, id)) return { stats: pairedAttributes[id]!, kind: 'BASE' };
  const attributePercent: Record<string, Poe2Stat[]> = {
    'strength_+%': ['strength'], 'dexterity_+%': ['dexterity'],
    'intelligence_+%': ['intelligence'],
    'all_attributes_+%': ['strength', 'dexterity', 'intelligence'],
  };
  if (Object.hasOwn(attributePercent, id)) return { stats: attributePercent[id]!, kind: 'INC' };
  const pairedResistance = /^(fire|cold|lightning|chaos)_and_(fire|cold|lightning|chaos)_damage_resistance_%$/.exec(id);
  if (pairedResistance && pairedResistance[1] !== pairedResistance[2]) return {
    stats: [pairedResistance[1], pairedResistance[2]].map(element => `${element}Resistance` as Poe2Stat),
    kind: 'BASE',
  };
  const scoped: Record<string, { stat: Poe2Stat; kind: Poe2Modifier['kind']; skillKind: 'attack' | 'spell' }> = {
    'elemental_damage_with_attack_skills_+%': { stat: 'elementalDamage', kind: 'INC', skillKind: 'attack' },
    'spell_critical_strike_chance_+%': { stat: 'critChance', kind: 'INC', skillKind: 'spell' },
    'base_spell_critical_strike_multiplier_+': { stat: 'critMultiplier', kind: 'INC', skillKind: 'spell' },
    'attack_critical_strike_chance_+%': { stat: 'critChance', kind: 'INC', skillKind: 'attack' },
    'attack_critical_strike_multiplier_+': { stat: 'critMultiplier', kind: 'INC', skillKind: 'attack' },
  };
  if (Object.hasOwn(scoped, id)) {
    const effect = scoped[id]!;
    return { stats: [effect.stat], kind: effect.kind, skillKind: effect.skillKind };
  }
  if (['wand_mod_all_spell_damage_+%_final', 'staff_mod_all_spell_damage_+%_final',
    'foci_mod_all_spell_damage_+%_final'].includes(id)) {
    return { stats: ['spellDamage'], kind: 'MORE', skillKind: 'spell' };
  }
  const flat: Record<string, Poe2Stat[]> = {
    additional_strength: ['strength'], additional_dexterity: ['dexterity'],
    additional_intelligence: ['intelligence'], additional_all_attributes: ['strength', 'dexterity', 'intelligence'],
    base_maximum_life: ['life'], base_maximum_mana: ['mana'],
    base_maximum_energy_shield: ['energyShield'], base_spirit_from_equipment: ['spirit'], base_spirit: ['spirit'],
    base_physical_damage_reduction_rating: ['armour'], base_evasion_rating: ['evasion'],
    accuracy_rating: ['accuracy'],
    'base_resist_all_elements_%': ['fireResistance', 'coldResistance', 'lightningResistance'],
    'additional_maximum_all_elemental_resistances_%': ['fireMaximumResistance', 'coldMaximumResistance', 'lightningMaximumResistance'],
    'additional_maximum_all_resistances_%': ['fireMaximumResistance', 'coldMaximumResistance', 'lightningMaximumResistance', 'chaosMaximumResistance'],
  };
  if (Object.hasOwn(flat, id)) return { stats: flat[id]!, kind: 'BASE' };
  const resistance = id.match(/^base_(maximum_)?(fire|cold|lightning|chaos)_damage_resistance_%$/);
  if (resistance) return {
    stats: [(`${resistance[2]}${resistance[1] ? 'Maximum' : ''}Resistance`) as Poe2Stat], kind: 'BASE',
  };
  const increased: Record<string, Poe2Stat> = {
    'damage_+%': 'damage',
    'base_cast_speed_+%': 'castSpeed', 'attack_speed_+%': 'attackSpeed',
    'accuracy_rating_+%': 'accuracy', 'spirit_+%': 'spirit', 'physical_damage_reduction_rating_+%': 'armour',
    'evasion_rating_+%': 'evasion', 'energy_shield_+%': 'energyShield',
    'maximum_energy_shield_+%': 'energyShield', 'maximum_life_+%': 'life', 'maximum_mana_+%': 'mana',
    'attack_damage_+%': 'attackDamage', 'spell_damage_+%': 'spellDamage',
    'elemental_damage_+%': 'elementalDamage', 'physical_damage_+%': 'physicalDamage',
    'fire_damage_+%': 'fireDamage', 'cold_damage_+%': 'coldDamage',
    'lightning_damage_+%': 'lightningDamage', 'chaos_damage_+%': 'chaosDamage',
    'base_critical_strike_multiplier_+': 'critMultiplier', 'critical_strike_chance_+%': 'critChance',
  };
  if (id === 'attack_and_cast_speed_+%' || id === 'skill_speed_+%') {
    return { stats: ['attackSpeed', 'castSpeed'], kind: 'INC' };
  }
  return Object.hasOwn(increased, id) ? { stats: [increased[id]!], kind: 'INC' } : undefined;
}
