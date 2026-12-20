import type { Poe2CalculationInput } from '../../../../calculation-engine/poe2/index.ts';
import { defaultProjectileAttack, isDefaultMeleeStrike } from './attack-profile.ts';

type JsonRecord = Record<string, unknown>;

function record(value: unknown): JsonRecord | undefined {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as JsonRecord : undefined;
}

function finite(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function stringValue(value: unknown): string | undefined {
  return typeof value === 'string' && value.length ? value : undefined;
}
/** Effects that leave the modeled damage of one landed hit unchanged. */
export function independentActiveHitEffects(ids: readonly string[]): boolean {
  return ids.length > 0 && ids.every(id =>
    ['melee_range_+', 'active_skill_hit_damage_stun_multiplier_+%_final'].includes(id) ||
    /^(?:active_skill_(?:base_(?:(?:secondary_|tertiary_)?area_of_effect)_radius|chill_effect_\+%_final|hit_damage_freeze_multiplier_\+%_final|shock_chance_\+%_final|ignite_chance_\+%_final|withered_base_duration_ms|electrocutes_as_though_dealt_damage_\+%_final|projectile_speed_\+%_final)|global_knockback|shock_effect_\+%|apply_x_wither_on_hit|never_freeze_or_chill|never_shock|base_lightning_damage_can_electrocute)$/.test(id));
}
export function skillMechanicProfile(
  definition: JsonRecord | undefined, statSet: JsonRecord | undefined,
  levelRow: JsonRecord | undefined, level: number, kind: 'attack' | 'spell', singleWeapon?: boolean,
  gemSourceId?: string,
): NonNullable<Poe2CalculationInput['skill']>['mechanicProfile'] {
  const definitionId = stringValue(definition?.id);
  const statSetId = stringValue(statSet?.id);
  if (!definitionId || !statSetId || !levelRow) return undefined;
  const types = Array.isArray(definition?.types) ? definition.types.filter((t): t is string => typeof t === 'string') : [];
  const hitReasons: string[] = [];
  const dpsReasons: string[] = [];
  const definitionSets = Array.isArray(definition?.statSets) ? definition.statSets.map(record).filter(Boolean) : [];
  const matchingSets = definitionSets.filter(set => set?.id === statSetId);
  const setLevels = Array.isArray(statSet?.levels) ? statSet.levels.map(record).filter(Boolean) : [];
  if (matchingSets.length !== 1 || !Number.isInteger(level) || level < 1 ||
      levelRow.level !== level || setLevels.filter(row => row?.level === level).length !== 1)
    hitReasons.push('The selected definition, stat set and level do not identify one source row.');
  if (kind === 'attack' && singleWeapon === false) {
    hitReasons.push('Dual-wield hit selection is unresolved.');
    dpsReasons.push('Dual-wield attack timing is unresolved.');
  }
  if (!types.includes('Hit') || !types.includes(kind === 'attack' ? 'Attack' : 'Spell'))
    hitReasons.push('Source does not establish a player hit of the selected actor type.');
  if (types.includes('Attack') && types.includes('Spell'))
    hitReasons.push('Source identifies both attack and spell actors.');
  const knownTypes = new Set(['Attack','Spell','Hit','Melee','Strike','Slam','Travel','Physical','Fire','Cold','Lightning','Chaos',
    'Area','AreaSpell','Projectile','ProjectilesFromUser','Duration','Totemable','Multicastable','Triggerable',
    'Unleashable','Invokable','UsableWhileMoving','ConsumesInfusion','GeneratesCharges','CannotSpiritStrike','AttackInPlace',
    'RangedAttack','Bow','Spear','DoesNotBreakStealth','CanCancelActions','UsableWhileShapeshifted',
    'ProjectileSpeed','ProjectileNumber','GroundTargetedProjectile','Cascadable','Nova','CreatesGroundEffect','Cooldown',
    'Chains','ProjectileNoCollision','SingleMainProjectile','ProjectilesNumberModifiersNotApplied']);
  const lines = [...(Array.isArray(statSet?.staticLines) ? statSet.staticLines : []),
    ...(Array.isArray(levelRow.statLines) ? levelRow.statLines : [])];
  const sourceIds = lines.flatMap(value => {
    const ids = record(value)?.sourceIds;
    return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : [];
  });
  const alwaysHits = kind === 'attack' && lines.some(value => {
    const line = record(value);
    const ids = line?.sourceIds;
    return Array.isArray(ids) && ids.length === 1 && ids[0] === 'global_always_hit' &&
      record(line?.valuesById)?.global_always_hit === 1;
  });
  const defaultStrike = kind === 'attack' && isDefaultMeleeStrike(gemSourceId, types, sourceIds, singleWeapon);
  const defaultShot = kind === 'attack' ? defaultProjectileAttack(gemSourceId, types, sourceIds) : undefined;
  if (kind === 'attack' && finite(levelRow.additionalAttackTime) === undefined && !defaultStrike && !defaultShot)
    dpsReasons.push('Pinned per-level additional attack timing is unavailable for this skill definition.');
  if (defaultShot === 'crossbow') dpsReasons.push('Crossbow reload timing is unresolved.');
  for (const element of ['physical','fire','cold','lightning','chaos']) {
    const minimum = 'spell_minimum_base_' + element + '_damage';
    const maximum = 'spell_maximum_base_' + element + '_damage';
    if (sourceIds.filter(id => id === minimum).length > 1 || sourceIds.filter(id => id === maximum).length > 1)
      hitReasons.push('Multiple source damage ranges for ' + element + ' are unresolved.');
  }
  // The uninfused, non-Frostbolt nova is one cold hit. The other source
  // sets change its origin or create chilled ground, which has no hit.
  const baseNova = kind === 'spell' && types.includes('Nova') &&
    sourceIds.length > 0 && sourceIds.every(id => ['active_skill_base_area_of_effect_radius', 'global_knockback',
      'active_skill_chill_effect_+%_final', 'active_skill_hit_damage_freeze_multiplier_+%_final',
      'spell_minimum_base_cold_damage', 'spell_maximum_base_cold_damage'].includes(id)) &&
    sourceIds.includes('active_skill_base_area_of_effect_radius') &&
    sourceIds.includes('spell_minimum_base_cold_damage') && sourceIds.includes('spell_maximum_base_cold_damage');
  // Cascadable describes support eligibility. A direct area impact with
  // separate source sets for its infusion variants has no inherent repeat
  // operation when every set contains only a radius and base damage ranges.
  const directAreaTypes = new Set(['Spell','Hit','Area','AreaSpell','Cascadable','ConsumesInfusion',
    'Totemable','Multicastable','Triggerable','Unleashable','Invokable','UsableWhileMoving',
    'Physical','Fire','Cold','Lightning','Chaos']);
  const rangeOrRadius = (id: string) =>
    /^spell_(?:minimum|maximum)_base_(?:physical|fire|cold|lightning|chaos)_damage$/.test(id) ||
    id === 'active_skill_base_area_of_effect_radius';
  const directArea = kind === 'spell' && types.includes('Area') &&
    types.every(type => directAreaTypes.has(type)) &&
    sourceIds.some(id => /^spell_minimum_base_/.test(id)) &&
    sourceIds.every(rangeOrRadius) &&
    definitionSets.every(set => {
      if (!set) return false;
      const staticLines = Array.isArray(set.staticLines) ? set.staticLines : [];
      const levels = Array.isArray(set.levels) ? set.levels : [];
      return staticLines.concat(levels.flatMap(row => {
        const entry = record(row);
        return Array.isArray(entry?.statLines) ? entry.statLines : [];
      })).every(line => {
        const ids = record(line)?.sourceIds;
        return Array.isArray(ids) && ids.length > 0 &&
          ids.every(id => typeof id === 'string' && rangeOrRadius(id));
      });
    });
  // A projectile-only spell with one source set and no count, chaining,
  // explosion or repeat effects contributes one hit to a target per cast.
  const directProjectileTypes = new Set(['Spell','Hit','Projectile','ProjectilesFromUser',
    'Totemable','Multicastable','Triggerable','Unleashable','Invokable','UsableWhileMoving',
    'Physical','Fire','Cold','Lightning','Chaos']);
  const directProjectile = kind === 'spell' && types.includes('Projectile') &&
    types.every(type => directProjectileTypes.has(type)) && definitionSets.length === 1 &&
    sourceIds.some(id => /^spell_minimum_base_/.test(id)) &&
    sourceIds.every(id => /^spell_(?:minimum|maximum)_base_(?:physical|fire|cold|lightning|chaos)_damage$/.test(id) ||
      ['active_skill_withered_base_duration_ms','apply_x_wither_on_hit','base_projectile_speed_+%'].includes(id));
  const unknownTypes = types.filter(t => !knownTypes.has(t) &&
    !(defaultShot && ['MirageArcherCanUse','Barrageable','CrossbowSkill'].includes(t)));
  if (unknownTypes.length) hitReasons.push('Unreviewed skill flags: ' + unknownTypes.join(', ') + '.');
  // A melee strike with only knockback, on-hit armour break, and a
  // dual-wield-only speed modifier has one direct hit per activation when
  // using one weapon. Armour break changes subsequent target state.
  const singleArmourBreakStrike = kind === 'attack' && singleWeapon === true &&
    types.includes('Strike') && types.includes('Melee') &&
    types.every(type => ['Attack','Hit','Strike','Melee','Area','Physical','AttackInPlace','Totemable'].includes(type)) &&
    sourceIds.includes('apply_X_armour_break_on_hit') &&
    sourceIds.every(id => ['apply_X_armour_break_on_hit','global_knockback',
      'active_skill_attack_speed_+%_final_while_dual_wielding'].includes(id));
  const deliveryDeferred = types.filter(t => (['Projectile','ProjectilesFromUser','Duration','Area','ConsumesInfusion',
    'Chains','ProjectileNoCollision','Cascadable','CreatesGroundEffect'].includes(t) &&
    !(directProjectile && ['Projectile','ProjectilesFromUser'].includes(t)) &&
    !(defaultShot && ['Projectile','ProjectilesFromUser'].includes(t)) &&
    !(t === 'Area' && (singleArmourBreakStrike || defaultStrike || directArea)) &&
    !(directArea && ['ConsumesInfusion','Cascadable'].includes(t)) &&
    !(baseNova && ['Duration','Area','ConsumesInfusion','Cascadable','CreatesGroundEffect'].includes(t))) ||
    (t === 'Travel' && !(types.includes('Strike') && singleWeapon === true)));
  if (deliveryDeferred.length) dpsReasons.push('Whole-skill hit multiplicity or timing is unresolved for ' + deliveryDeferred.join(', ') + '.');
  if (types.includes('Cooldown')) dpsReasons.push('Cooldown-limited activation timing is unresolved.');
  for (const value of lines) {
    const line = record(value);
    const ids = Array.isArray(line?.sourceIds) ? line.sourceIds.filter((id): id is string => typeof id === 'string') : [];
    // Translation-only quality display IDs accompany some radius/duration
    // lines. They carry no damage operation of their own.
    const effectIds = ids.filter(id => !/^quality_display_[a-z0-9_+%]+_is_gem$/.test(id));
    if (ids.length && !effectIds.length) continue;
    if (defaultStrike && ids.length === 1 && ids[0] === 'melee_range_+') continue;
    if (singleArmourBreakStrike && ids.length === 1 &&
        ['apply_X_armour_break_on_hit','active_skill_attack_speed_+%_final_while_dual_wielding'].includes(ids[0]!)) continue;
    // Weakness and its immunity affect the target's subsequent state. The
    // dual-wield modifier applies only when both weapons hit separately.
    if (ids.length === 1 && ['apply_weakness_for_%_of_max_health_on_hit', 'skill_specific_stat_description_mode'].includes(ids[0]!)) continue;
    // Charge generation follows the hit; the current charge count is not a
    // multiplier in the modeled hit formula.
    if (ids.length === 1 && ids[0] === 'chance_to_gain_1_more_charge_%') continue;
    if (kind === 'attack' && ids.length === 1 && ids[0] === 'global_always_hit' &&
        record(line?.valuesById)?.global_always_hit === 1) continue;
    if (ids.length === 1 && ['kill_enemy_on_hit_if_under_10%_life', 'active_skill_life_gained_on_cull'].includes(ids[0]!)) {
      dpsReasons.push('Culling and recovery are excluded from whole-skill damage.');
      continue;
    }
    if (ids.length === 2 && ids.includes('display_skill_hits_with_both_weapons_when_dual_wielding') &&
        ids.includes('active_skill_damage_+%_final_while_dual_wielding')) {
      if (singleWeapon !== true) {
        hitReasons.push('Dual-wield hit scaling is unresolved.');
        dpsReasons.push('Dual-wield hit multiplicity is unresolved.');
      }
      continue;
    }
    const isSpellRange = kind === 'spell' && ids.length === 2 && ['physical','fire','cold','lightning','chaos'].some(element =>
      ids.includes('spell_minimum_base_' + element + '_damage') && ids.includes('spell_maximum_base_' + element + '_damage'));
    // Radius, ailment magnitude and knockback do not change one hit's damage.
    const independent = independentActiveHitEffects(effectIds);
    if (isSpellRange || independent) continue;
    const deferred = ids.length > 0 && ids.every(id => /^(?:base_number_of_projectiles|base_skill_effect_duration|always_pierce|number_of_chains)$/.test(id));
    if (deferred) { dpsReasons.push('Deferred delivery effect: ' + ids.join(', ') + '.'); continue; }
    hitReasons.push('Unreviewed active skill effect: ' + (ids.join(', ') || stringValue(line?.text) || 'missing source identity') + '.');
  }
  return { definitionId, statSetId, level, actor: 'player', ...(alwaysHits ? { alwaysHits: true } : {}),
    delivery: types.includes('Projectile') ? 'projectile' : types.includes('Strike') ? 'strike' : kind === 'spell' ? 'spell' : 'other',
    formula: kind === 'attack' ? 'weapon' : 'spell-base', hitReasons, dpsReasons };
}
