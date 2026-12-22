import assert from 'node:assert/strict';
import { hash, keyOf } from './poe2-phase34-evidence.mjs';

// Use the exact component when the same marker has several different meanings.
const observations = {
  "base_cooldown_modifiable_repeat_interval_ms": "Ravenous Swarm has a 500 ms base interval and a −2,000 ms additional term at quality 20. Compare spawn timestamps at qualities 4, 5 and 20 to establish the floor or alternate scaling.",
  "base_reservation_efficiency_+%": "Bind Spectre needs the selected spectre and its base cost before efficiency can be applied. Compare otherwise identical summons at zero and 20 additional quality.",
  "viper_strike_on_first_hit_from_stealth_empower_the_next_X_melee_attacks_to_trigger_poison_nova": "Viper Strike empowers three follow-up attacks after an Ambush. Record a stealth opener, the next four attacks and Virulent Burst activations to test refresh, child timing and overlap.",
  "triggered_blood_moon_crystals_physical_damage_equal_to_x_permilliage_of_remaining_bleed_damage": "At level 30 the value 100 per thousand suggests 10%, while the rendered variant omits a percentage. Compare unscaled damage from the same remaining bleed at levels 29–31.",
  "cannot_heavy_stun": "Boneshatter cannot build Stun but can Heavy Stun a primed target. Measure primed and unprimed sequences including the shockwave and recovery.",
  "number_of_additional_poison_stacks_while_dual_wielding": "The extra dual-wield Poison slot changes capacity. Measure applications per hand and expiration over repeated Viper Strikes before computing sustained damage.",
  "skill_grant_X_endurance_charges_against_normal_and_magic_monsters|skill_grant_X_endurance_charges_against_rare_monsters|skill_grant_X_endurance_charges_against_unique_monsters": "Boneshatter grants Endurance Charges by rarity. Compare two successive primed hits against each rarity and track charge gain, cap and spending.",
  "skill_minimum_use_time_ms": "Thunderous Leap has a 700 ms minimum. Compare successive legal landings below and above the speed threshold to place the floor relative to movement and attack time.",
  "viper_bite_expected_ailment_threshold_%_poison_damage_to_create_serpent": "Test Viper’s Bite just below and at 10% predicted Poison damage relative to Ailment Threshold. Record the serpent’s spawn, target and attack times.",
  "breach_flame_spawn_radius": "The stored radius is 35 while the reveal description says 5 m. Compare visibility at 3.5 m and 5 m and distinguish spawning from revealing.",
  "display_fake_attack_hit_chill": "Dark Tempest is labelled DNT-UNUSED. Verify a released instance and its virtual Cold damage before deriving Chill without a hit.",
  "AcidicConcoctionCloudPlayer": "Gas clouds inflict Necrotic Poison as if hitting. Establish the virtual damage pool and replacement timing for two overlapping clouds on one target.",
  "PestilentVolleyGasDegenPlayer": "Pestilent Volley references the strongest existing Poison. Observe a target with two unequal stacks and compare magnitude and duration on a new target as the cloud expires.",
  "TearThroughRealityFakeIgnitePlayer": "Tear Through Reality uses a simulated hit. Isolate the secondary effect and measure Fire basis, application interval and Ignite refresh without a direct hit.",
  "ExplosiveSpearInfusedExplodePlayer": "For Explosive Spear compare one direct explosion and the same explosion with only its ground effect touching a target. Verify inherited Fire and application timing.",
  "display_fake_attack_hit_poison": "Poisonburst Arrow’s applied-poison window needs a supplied magnitude. Compare the cloud alone with a direct arrow hit to establish its Physical and Chaos basis.",
  "display_skill_reserves_in_all_weapon_sets": "Verify the reservation across a weapon swap, with one or both sets active. A cross-set requirement alone cannot assign the payer or duplicate a cost.",
  "first_X_minions_have_0_base_spirit_reservation": "Compare the first, second and third Skeletal Warrior with and without other grant sources. Identify which two receive the base-cost waiver before efficiency.",
  "quality_display_mana_tempest_is_gem": "The Dark Tempest description is DNT-UNUSED and its marker renders 0%. Require a released variant with an actual damage term before treating it as active or inert.",
  "shattering_spite_%_of_presence_radius": "The stat names radius but the label names area. For a 4 m Presence, test a target between 5.66 m and 8 m. Doubling the area and doubling the radius give different results.",
  "base_knockback_distance": "The banner exports 250 with no displayed distance. Measure unobstructed displacement at zero and one added stage before choosing a distance unit.",
  "blasphemy_base_spirit_reservation_per_socketed_curse": "The raw per-Curse term is 60. Verify eligible socket counts, disabled sockets and rounding against the existing parent cost before applying a separate adjustment.",
  "enduring_legacy_base_spirit_reservation_per_socketed_banner": "The raw per-Banner term is 60. Compare two eligible Banners with one disabled and check parent charging before applying a separate adjustment.",
  "added_cooldown_count_if_not_instant": "Compare the opening burst and subsequent recharge of a non-instant skill with the two added cooldown uses. Stored uses alone cannot establish a sustained rate.",
  "base_cooldown_speed_+%_final": "Time a second recharge after depleting stored uses, with and without the recovery modifier. Verify how other recovery modifiers combine.",
  "lose_%_of_maximum_rage_on_dealing_critical_strike": "Record Rage immediately before and after a critical hit and a subsequent use. Verify other Rage gains and the order of the reset.",
  "rage_skip_consume_chance_%": "Log consecutive Rageforged uses with known Rage supply. Verify successful skips, actual spending and whether benefits persist below the spend threshold.",
  "skill_consume_corpse_within_X_units_on_use|skill_consume_up_to_X_corpses_on_use": "Use one then several corpses inside and outside 5 m. Record consumption, replenishment and linked damage over repeated uses.",
  "skill_maximum_number_of_combo_stacks": "Start below cap, reach cap, then use the skill twice. Verify Combo gain, reset, expenditure and any subsequent support interaction.",
  "support_active_skill_consume_enemy_freeze_to_gain_damage_+%_final": "Compare two hits after one Freeze with two hits separated by a renewed Freeze. Verify when the damage bonus can recur.",
  "support_combo_finisher_damage_+%_final": "Compare two consecutive uses after one Combo build-up. Verify the modifier on each legal activation and the time required to rebuild Combo.",
  "support_combo_finisher_required_number_of_combo_stacks": "Try one use below and one at each support’s Combo requirement. Measure Combo regeneration time before assuming another legal use.",
  "support_culmination_damage_+%_final_per_combo_stack": "Record actual Combo spent on two consecutive uses starting at cap. Apply each tier’s damage term only to the observed expenditure.",
  "support_gem_consume_enemy_fully_broken_armour_to_gain_damage_+%_final": "Measure reapplication time after consuming Fully Broken Armour. A single qualified hit cannot establish persistent bonus uptime.",
  "support_hourglass_display_cooldown_time_ms": "Test a skill with its own cooldown and one without. Measure which cooldown and stored-use rules govern repeated uses for each support.",
  "support_inevitable_criticals_critical_strike_chance_+%_per_second|support_inevitable_criticals_critical_strike_chance_+%_cap": "Measure the critical chance ramp at the cap and immediately after a supported critical hit. Verify the reset across linked skills.",
  "support_inevitable_criticals_critical_strike_multiplier_+%_final_per_second|support_inevitable_criticals_critical_strike_multiplier_+%_final_cap": "Record the Critical Damage Bonus ramp and its reset alongside the chance ramp. Sustained expectation depends on their joint distribution.",
  "support_rageforged_consumes_X_rage_to_enrage_skill_use|support_rageforged_enraged_damage_+%_final": "Track consecutive uses with 9, 10 and 20 starting Rage. Include refunds and recovery before extending the single-hit benefit to a rate.",
  "support_slower_projectiles_projectile_speed_+%_final": "Compare launch and impact times at fixed distances with each slower-projectile tier. Verify travel, overlap and whether a new use waits for delivery.",
  "cannot_cause_stun_but_allow_stun_buildup": "The text forbids reaching 100% Stun buildup without specifying the exact sub-threshold cap. Observe a hit crossing the limit and a subsequent unsupported hit.",
  "create_mini_bell_on_expending_combo_per_X_combo_expended": "The two-Combo Bell entry is explicitly DNT-UNUSED. Require a released version or a confirmed Bell creation event before computing counts.",
  "skill_reserves_X_life_permyriad_per_spirit_instead_of_spirit": "Atziri’s Communion substitutes Life for Spirit. Verify the parent base, efficiency order, maximum Life basis and rounding at two capacities.",
};
const reservation = new Set(["base_reservation_efficiency_+%","display_skill_reserves_in_all_weapon_sets","first_X_minions_have_0_base_spirit_reservation","blasphemy_base_spirit_reservation_per_socketed_curse","enduring_legacy_base_spirit_reservation_per_socketed_banner","skill_reserves_X_life_permyriad_per_spirit_instead_of_spirit"]);

export function remainingReview(worklist, counts) {
  const sections = new Map([
    ['Conflicting values, flags and advanced interactions', []],
    ['Hit available, sustained DPS unresolved', []],
    ['Reservation modifiers parked by the owner', []],
  ]);
  for (const group of worklist) {
    const [,kind,section,status,ids,shape] = group.key;
    const sets = group.selectedSets.map(s => s[2]);
    const reason = observations[ids.join('|')] ?? observations[sets[0]];
    assert.ok(reason, 'Missing follow-up for ' + ids.join(', ') + ' on ' + sets[0]);
    const id = hash(keyOf(kind,section,ids,shape)).slice(0,24);
    const bucket = reservation.has(ids[0]) ? 2 : status.endsWith('dps-unresolved') ? 1 : 0;
    const groupLabel = sets.map(s => '`' + s + '`').join(', ');
    const statLabel = ids.map(s => '`' + s + '`').join(', ');
    [...sections.values()][bucket].push('| ' + groupLabel + ' | ' + section + ' · ' + group.members +
      ' | ' + statLabel + ' | ' + reason + ' | `' + id + '` |');
  }
  const md = ['# Remaining Phase 3.4 source groups', '',
    'Generated by `npm run poe2:component-scenarios -- --write` from the pinned [worklist](phase33-skill-worklist.json).',
    '', '**' + counts.openGroups + ' of 2,329 groups remain** across ' + counts.openOccurrences.toLocaleString('en-US') +
      ' level occurrences. The owner requested 100 or fewer and asked to defer the hardest cases and Spirit. All entries below still count toward strict completion.',
    '', 'Each row is one original key. The last column links it by ID to exact owners and levels in the [inventory](phase34-inventory.json). ' +
      'The [scenario report](phase34-component-scenarios.json) keeps the earlier disposition and current result for every starting group.',
    '', 'Review used the frozen RePoE export, matching keyword definitions, local skill descriptions and the existing hit and reservation adapters. ' +
      'The observations below describe follow-up tests. They have no measured game results yet. See the [source notes](PHASE34-CONTINUATION.md) for comparison sources.',
    '', 'The separate ' + counts.deliveryGroups + ' delivery-context groups and the [Spirit grant table](PHASE34-INVENTORY.md) use different denominators. ' +
      'Keep missing costs and unsupported sustained results unavailable. A supported hit can still be useful for a single-hit comparison.', ''];
  for (const [title,rows] of sections) if (rows.length) md.push('## ' + title + ' (' + rows.length + ')', '',
    '| Stat sets | Section and rows | Exact stat tuple | Missing fact and smallest useful test | Inventory ID |',
    '| --- | --- | --- | --- | --- |', ...rows, '');
  return md.join('\n');
}
