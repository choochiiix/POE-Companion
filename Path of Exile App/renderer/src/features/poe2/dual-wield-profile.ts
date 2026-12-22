import type { Poe2DualWieldHandInput, Poe2SkillInput } from '../../../../calculation-engine/poe2/model.ts';
import { dualWieldModeFromSource } from '../../../../calculation-engine/poe2/dual-wield-aggregation.ts';
import { resolveAttackTiming } from './attack-profile.ts';
import { combineAttackSpeedFactors, selectedSupplementaryAttackSpeed } from './selected-attack-speed.ts';

type Row = Record<string, unknown>;
const row = (value: unknown): Row | undefined =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Row : undefined;
const finite = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) ? value : undefined;

export interface DualWeaponProfile {
  readonly itemClass: string;
  readonly damage?: Poe2DualWieldHandInput['weaponDamage'];
  readonly baseTime?: number;
  readonly baseCritChance?: number;
  readonly accuracy?: number;
  readonly weaponBaseAccuracy?: number;
}

/** PoB2 maps the paired display and damage stat to separate hits and a
 * conditional MORE damage modifier. The caller must apply this modifier once
 * to all skill damage, including added damage, for the modeled dual wield.
 */
export function selectedDualWieldDamageMore(selected: Row, level: Row): number | undefined {
  const lines = [...(Array.isArray(selected.staticLines) ? selected.staticLines : []),
    ...(Array.isArray(level.statLines) ? level.statLines : [])];
  const display = 'display_skill_hits_with_both_weapons_when_dual_wielding';
  const damage = 'active_skill_damage_+%_final_while_dual_wielding';
  const matches = lines.map(row).filter(line => Array.isArray(line?.sourceIds) && line.sourceIds.includes(damage));
  if (matches.length !== 1) return undefined;
  const line = matches[0]!;
  const ids = line.sourceIds;
  if (!Array.isArray(ids) || ids.length !== 2 || !ids.includes(display) || !ids.includes(damage)) return undefined;
  const values = row(line.valuesById);
  const value = finite(values?.[damage]);
  const displayValue = finite(values?.[display]);
  const compoundKey = ids.join('\n');
  const hasCompoundValue = !!values && Object.prototype.hasOwnProperty.call(values, compoundKey);
  const compoundValue = finite(values?.[compoundKey]);
  if (value === undefined || value < -100 || displayValue !== 1 ||
      (hasCompoundValue && (compoundValue === undefined || compoundValue !== value))) return undefined;
  return value;
}

/** Resolve a conservative subset of two-weapon melee attacks. The caller
 * supplies the pinned card's weapon requirements and resolved equipped items.
 * Unreviewed delivery, alternate sets and unresolved timing remain unavailable.
 */
export function selectedDualWieldProfile(
  definition: Row, selected: Row, level: Row,
  main: DualWeaponProfile, off: DualWeaponProfile,
  weaponRequirements: readonly string[], gemSourceId?: string,
): NonNullable<Poe2SkillInput['dualWield']> | undefined {
  const types = Array.isArray(definition.types) ? definition.types : [];
  const separateCases: Record<string, { set: string; other: string; itemClass: string; flags: string[]; ids: string[] }> = {
    Skewer: { set: 'SkewerPlayer', other: 'SkewerPlayer', itemClass: 'One Hand Sword',
      flags: ['Attack','Hit','Travel','Melee','CannotSpiritStrike','Strike','Physical'],
      ids: ['apply_weakness_for_%_of_max_health_on_hit','skill_specific_stat_description_mode'] },
    boneshatter: { set: 'BoneshatterPlayer', other: 'BoneshatterShockwavePlayer', itemClass: 'One Hand Mace',
      flags: ['Attack','Hit','Strike','Melee','Area','Totemable','GeneratesCharges'],
      ids: ['cannot_heavy_stun', ...['normal_and_magic_monsters','rare_monsters','unique_monsters']
        .map(rarity => 'skill_grant_X_endurance_charges_against_' + rarity)] },
    viper_strike: { set: 'ViperStrikePlayer', other: 'ViperStrikeStealthPlayer', itemClass: 'Dagger',
      flags: ['Attack','Hit','Area','Melee','Strike','Chaos','AttackInPlace','EmpowersOtherSkill'],
      ids: ['active_skill_poison_effect_+%_final','global_poison_on_hit','melee_range_+',
        'number_of_additional_poison_stacks_while_dual_wielding',
        'viper_strike_on_first_hit_from_stealth_empower_the_next_X_melee_attacks_to_trigger_poison_nova'] },
    vipers_bite: { set: 'VipersBitePlayer', other: 'VipersBiteSerpentPlayer', itemClass: 'Dagger',
      flags: ['Attack','Hit','Area','Melee','Strike','Chaos','AttackInPlace'],
      ids: ['viper_bite_expected_ailment_threshold_%_poison_damage_to_create_serpent'] },
    engage: { set: 'EngagePlayer', other: 'EngageShockwavePlayer', itemClass: 'One Hand Sword',
      flags: ['Attack','Hit','Area','Melee','GeneratesCharges','CanCancelActions','SkillConsumesParried','Strike','CanCancelActions'],
      ids: ['active_skill_hit_damage_stun_multiplier_+%_final','active_skill_knockback_distance_+%_final',
        'global_knockback','melee_range_+','consume_parry_debuff_on_hit_to_gain_X_frenzy_charges'] },
  };
  const separate = typeof definition.id === 'string' ? separateCases[definition.id] : undefined;
  const isSeparate = !!separate && selected.id === separate.set &&
    Array.isArray(definition.statSets) &&
    definition.statSets.length === (separate.set === separate.other ? 1 : 2) &&
    definition.statSets.filter(set => row(set)?.id === separate.set).length === 1 &&
    definition.statSets.filter(set => row(set)?.id === separate.other).length === 1 &&
    main.itemClass === separate.itemClass && off.itemClass === separate.itemClass &&
    types.length === separate.flags.length && separate.flags.every(flag => types.includes(flag));
  if (!['Attack','Hit','Melee','Strike'].every(type => types.includes(type)) ||
      (!isSeparate && types.some(type => !['Attack','Hit','Melee','Strike','Area','Physical','AttackInPlace','Totemable'].includes(String(type)))) ||
      !Array.isArray(definition.statSets) || (!isSeparate && definition.statSets.length !== 1) ||
      (!isSeparate && row(definition.statSets[0])?.id !== selected.id) ||
      !Array.isArray(selected.levels) || selected.levels.filter(v => row(v)?.level === level.level).length !== 1)
    return undefined;

  const requirements = new Set(weaponRequirements);
  const oneHanded = new Set(['One Hand Axe','One Hand Mace','One Hand Sword','Claw','Dagger','Flail','Spear']);
  if (![main, off].every(hand => oneHanded.has(hand.itemClass) && requirements.has(hand.itemClass)))
    return undefined;
  const defaultClasses: Record<string, { itemClass: string; source: string }> = {
    player_melee_1haxe: { itemClass: 'One Hand Axe', source: '1HAxe' },
    player_melee_1hmace: { itemClass: 'One Hand Mace', source: '1HMace' },
    player_melee_dagger: { itemClass: 'Dagger', source: 'Dagger' },
    player_melee_claw: { itemClass: 'Claw', source: 'Claw' },
    player_melee_flail: { itemClass: 'Flail', source: 'Flail' },
  };
  const defaultClass = typeof definition.id === 'string' ? defaultClasses[definition.id] : undefined;
  const isDefault = !!defaultClass && gemSourceId === 'Metadata/Items/Gem/SkillGemPlayerDefault' + defaultClass.source &&
    main.itemClass === defaultClass.itemClass && off.itemClass === defaultClass.itemClass;
  const isArmourBreaker = definition.id === 'armour_breaker' && selected.id === 'ArmourBreakerPlayer' &&
    main.itemClass === 'One Hand Mace' && off.itemClass === 'One Hand Mace';
  if (!isDefault && !isArmourBreaker && !isSeparate) return undefined;

  const lines = [...(Array.isArray(selected.staticLines) ? selected.staticLines : []),
    ...(Array.isArray(level.statLines) ? level.statLines : [])];
  const ids = lines.flatMap(line => {
    const source = row(line)?.sourceIds;
    return Array.isArray(source) ? source : [];
  });
  const allowed = new Set(isSeparate ? [...separate!.ids,
    'display_skill_hits_with_both_weapons_when_dual_wielding','active_skill_damage_+%_final_while_dual_wielding']
    : isDefault ? ['melee_range_+'] : [
    'active_skill_attack_speed_+%_final_while_dual_wielding','global_knockback','apply_X_armour_break_on_hit',
  ]);
  if (!lines.every(line => {
    const source = row(line)?.sourceIds;
    return Array.isArray(source) && source.length > 0 && source.every(id => typeof id === 'string' && allowed.has(id));
  })) return undefined;
  const mode = dualWieldModeFromSource(ids as string[], true);
  if (!mode) return undefined;
  if (isSeparate && (mode !== 'separate-hits' || selectedDualWieldDamageMore(selected, level) === undefined))
    return undefined;
  const dualSpeedId = 'active_skill_attack_speed_+%_final_while_dual_wielding';
  const matches = lines.filter(line => Array.isArray(row(line)?.sourceIds) &&
    (row(line)!.sourceIds as unknown[]).includes(dualSpeedId));
  if (matches.length > 1) return undefined;
  const dualSpeed = matches.length ? finite(row(row(matches[0])?.valuesById)?.[dualSpeedId]) : 0;
  const supplementary = selectedSupplementaryAttackSpeed(selected, level);
  if (dualSpeed === undefined || supplementary === null) return undefined;
  const sourceSpeed = finite(level.attackSpeedModifier) ?? 0;
  const speed = combineAttackSpeedFactors(sourceSpeed, dualSpeed);
  const combinedSpeed = speed === undefined ? undefined : combineAttackSpeedFactors(speed, supplementary ?? 0);
  const additional = finite(level.additionalAttackTime) ?? (isDefault ? 0 : undefined);
  if (combinedSpeed === undefined || additional === undefined) return undefined;
  const resolve = (hand: DualWeaponProfile): Poe2DualWieldHandInput | undefined => {
    if (!hand.damage || !Object.keys(hand.damage).length) return undefined;
    const timing = resolveAttackTiming(hand.baseTime, additional, combinedSpeed);
    if (!timing) return undefined;
    return { weaponDamage: hand.damage, weaponClass: hand.itemClass, baseTime: timing.baseTime,
      baseSpeedModifier: timing.baseSpeedModifier,
      ...(hand.baseCritChance !== undefined ? { baseCritChance: hand.baseCritChance } : {}),
      ...(hand.accuracy !== undefined ? { accuracy: hand.accuracy } : {}),
      ...(hand.weaponBaseAccuracy !== undefined ? { weaponBaseAccuracy: hand.weaponBaseAccuracy } : {}) };
  };
  const mainHand = resolve(main);
  const offHand = resolve(off);
  return mainHand && offHand ? { mode, mainHand, offHand } : undefined;
}
