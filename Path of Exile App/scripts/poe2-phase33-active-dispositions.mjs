import { reviewedTriggeredStrike, reviewedRepeatedStrike, reviewedSeparateMeleeImpact,
  reviewedLeapSlam, reviewedMeleeImpact, reviewedComboOpening, reviewedCullingStrike,
  reviewedChayulaStrike } from '../renderer/src/features/poe2/phase33-melee-rules.ts';
import { skillMechanicProfile } from '../renderer/src/features/poe2/active-mechanic-profile.ts';
import { selectedDualWieldDamageMore } from '../renderer/src/features/poe2/dual-wield-profile.ts';

const cache = new WeakMap();
const timing = new Set(['skill_minimum_use_time_ms', 'skill_added_attack_time_by_distance_ms',
  'base_skill_detonation_time']);
const followup = new Set(['cannot_heavy_stun', 'skill_grant_X_endurance_charges_against_normal_and_magic_monsters',
  'skill_grant_X_endurance_charges_against_rare_monsters', 'skill_grant_X_endurance_charges_against_unique_monsters',
  'viper_bite_expected_ailment_threshold_%_poison_damage_to_create_serpent',
  'viper_strike_on_first_hit_from_stealth_empower_the_next_X_melee_attacks_to_trigger_poison_nova',
  'number_of_additional_poison_stacks_while_dual_wielding', 'global_poison_on_hit',
  'active_skill_poison_effect_+%_final']);
const pairedDual = ['display_skill_hits_with_both_weapons_when_dual_wielding',
  'active_skill_damage_+%_final_while_dual_wielding'];
const modeledDualDefinitions = new Set(['boneshatter', 'viper_strike', 'vipers_bite', 'engage', 'Skewer']);

/** Audit only the exact selected source context accepted by a runtime melee
 * rule. These dispositions describe hit scope and preserve unresolved DPS.
 */
export function activeMeleeDisposition(gem, definition, set, level, line) {
  const ids = line.sourceIds;
  if (gem.gemType !== 'active' || !Array.isArray(ids) || !ids.length ||
      !gem.skillDefinitions?.includes(definition) || !definition.statSets?.includes(set) ||
      !set.levels?.includes(level) || !(set.staticLines?.includes(line) || level.statLines?.includes(line)) ||
      !definition.types?.includes('Attack')) return undefined;
  const isTiming = ids.length === 1 && timing.has(ids[0]);
  const isFollowup = ids.every(id => followup.has(id));
  const isDual = ids.length === 2 && pairedDual.every(id => ids.includes(id));
  if (!isTiming && !isFollowup && !isDual) return undefined;
  let entry = cache.get(level);
  if (!entry) {
    const reviewed = reviewedTriggeredStrike(definition, set, level, true) ||
      reviewedRepeatedStrike(definition, set, level, true) ||
      reviewedSeparateMeleeImpact(definition, set, level, true) ||
      reviewedLeapSlam(definition, set, level, true) ||
      reviewedMeleeImpact(definition, set, level, true) ||
      reviewedComboOpening(definition, set, level, true) ||
      reviewedCullingStrike(definition, set, level, true) ||
      reviewedChayulaStrike(definition, set, level, true);
    const profile = reviewed ? skillMechanicProfile(definition, set, level, level.level, 'attack', true, gem.id) : undefined;
    entry = { reviewed, clean: !!profile && !profile.hitReasons.length, dps: !!profile?.dpsReasons.length };
    cache.set(level, entry);
  }
  if (!entry.reviewed || !entry.clean) return undefined;
  if (isDual && modeledDualDefinitions.has(definition.id) &&
      selectedDualWieldDamageMore(set, level) !== undefined)
    return 'supported-dual-wield-hit-context';
  if ((isTiming || isFollowup) && entry.dps) return 'supported-hit-context-dps-unresolved';
  return undefined;
}
