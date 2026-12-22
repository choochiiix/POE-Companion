import {
  amount,
  count,
  equation,
  more,
  increased,
  type ComponentSource,
  type Equation,
} from './rule.ts';

const finalAreaIds = new Set([
  'active_skill_area_of_effect_+%_final',
  'machinations_area_of_effect_+%_final',
  'branching_fissure_area_of_effect_+%_final',
  'sand_disk_final_area_of_effect_+%_final',
]);
const increasedAreaIds = new Set([
  'base_skill_area_of_effect_+%',
  'presence_area_+%',
  'support_next_skill_used_from_readied_gains_area_of_effect_+%',
]);
const increasedEffectIds = new Set([
  'curse_effect_+%',
  'aura_effect_+%',
  'consecrated_ground_effect_+%',
  'skill_mysticism_effect_+%',
  'mark_effect_+%',
]);
const increasedAngleIds = new Set(['blight_cone_angle_+%']);
const finalLessAreaIds = new Set(['support_corrupting_cry_area_of_effect_+%_final']);
const radiusIds = new Set([
  'active_skill_base_area_of_effect_radius',
  'active_skill_base_secondary_area_of_effect_radius',
]);
const distanceIds = new Set([
  'blink_travel_distance',
  'wall_maximum_length',
  'bastion_of_light_consecrated_ground_radius',
  'eviscerate_base_zone_radius',
  'ice_chunk_refire_search_radius',
  'support_holy_descent_consecrated_ground_on_landing_radius',
  'support_sacrificial_lamb_base_radius',
  'toxic_pustule_max_additional_burst_base_radius_+',
]);
const limitModifiers = new Set([
  'base_limit_+',
  'support_storm_skill_limit_+',
  'dummy_+_maximum_number_of_blade_pillars_allowed',
  'skill_buff_grants_maximum_ordnance_+',
  'base_number_of_additional_fissures',
  'base_number_of_additional_traps_to_attempt_to_throw',
  'contingency_plan_additional_max_number_of_active_traps',
  'contingency_plan_additional_traps_to_attempt_to_throw',
  'number_of_allowed_maligaros_perfection_stacks',
  'sand_disk_base_number_of_disks_to_create',
  'eviscerate_additional_flickers_from_normal_kills',
  'eviscerate_additional_flickers_from_magic_kills',
  'eviscerate_additional_flickers_from_rare_and_unique_kills',
]);
const caps = new Set([
  'base_number_of_entangle_roots_allowed',
  'base_number_of_tornado_shots_allowed',
  'base_number_of_skeletal_constructs_allowed',
  'base_number_of_tempest_bells_allowed',
  'base_number_of_anvils_allowed',
  'base_number_of_awakened_forests_allowed',
  'base_number_of_bone_offerings_allowed',
  'base_number_of_grim_pillars_allowed',
  'base_number_of_ice_volcanos_allowed',
  'base_number_of_living_lightning_allowed',
  'base_number_of_pain_offerings_allowed',
  'base_maximum_number_of_blade_pillars_allowed',
  'base_maximum_phantasmal_eye_allowed',
  'base_maximum_seals_for_skill',
  'base_mirror_of_refraction_limit',
  'base_briarpatch_ground_limit',
  'base_number_of_fissures',
  'base_number_of_branching_fissures',
  'number_of_lightning_rods_allowed',
  'number_of_tornados_allowed',
  'spear_wall_maximum_active_spears',
  'bonespear_field_maximum_active_spears',
  'spectral_bells_maximum_active_bells',
  'stormhunt_maximum_number_of_storms_allowed',
  'batstorm_maximum_number_of_storms_allowed',
  'firestorm_max_number_of_storms',
  'icestorm_max_number_of_storms',
  'lightning_storm_max_number_of_storms',
  'windstorm_base_maximum_number_of_storms',
  'solar_orb_base_maximum_number_of_orbs',
  'galvanic_field_maximum_number_of_spheres',
  'living_bomb_base_number_of_bombs_allowed',
  'maximum_caltrops_allowed',
  'max_azmerian_swarms',
  'maximum_dangerous_resolve_stacks',
  'temporal_rift_maximum_snapshots',
  'rapid_assault_attached_spear_limit',
  'number_of_marks_allowed_per_type',
  'base_breach_hand_mine_limit',
  'fury_of_the_mountain_base_maximum_number_of_fissures',
  'fungal_terrain_maximum_mushrooms',
  'ravenous_swarm_maximum_swarm_count',
  'base_number_of_husks_allowed',
  'brinerot_conduit_maximum_durability',
  'redblade_forge_maximum_durability',
  'ghost_dance_max_stacks',
  'active_skill_global_maximum_fragments_limit',
  'scavenged_plating_maximum_stacks_display',
  'sunder_shockwave_limit_per_cascade',
  'molten_crash_max_number_of_fissures',
  'forge_hammer_base_maximum_number_of_fissures',
  'volcanic_fissure_base_maximum_number_of_fissures',
  'blade_vortex_number_of_segments',
  'sandstorm_waltz_max_stages',
  'wall_maximum_length',
  'sandstorm_swipe_max_stages',
  'incinerate_maximum_stages',
  'incinerate_maximum_fuel',
  'volcano_maximum_number_of_stages',
  'winter_fusillade_maximum_number_of_stages',
  'wind_dancer_maximum_number_of_stages',
  'arctic_tomb_maximum_number_of_stages',
  'spear_wall_maximum_active_spears',
  'base_maximum_seals_for_skill',
  'base_maximum_number_of_blade_pillars_allowed',
  'maximum_caltrops_allowed',
  'base_number_of_tornado_shots_allowed',
  'base_number_of_fissures',
  'base_number_of_branching_fissures',
  'base_number_of_skeletal_constructs_allowed',
  'base_number_of_tempest_bells_allowed',
  'base_number_of_entangle_roots_allowed',
  'base_maximum_phantasmal_eye_allowed',
  'number_of_tornados_allowed',
  'number_of_lightning_rods_allowed',
  'max_azmerian_swarms',
]);
const countTotals = new Set([
  'blade_pillar_number_of_beams_to_create',
  'number_of_branching_fissures',
  'grim_pillars_number_of_pillars_to_create',
  'upheaval_number_of_spikes',
  'sand_disk_base_number_of_disks_to_create',
  'skill_rapid_fire_repeats_per_broken_seal',
  'verisium_infusion_skill_number_of_verisium_infusion_to_grant',
  'fungal_terrain_number_of_mushrooms_per_use',
  'rapidshot_requiem_base_buff_count_requirement',
  'gain_x_tailwind_stacks_on_skill_use',
  'number_of_marks_allowed_per_type',
  'active_skill_base_number_of_rapid_fire_repeats',
  'staff_unleash_number_of_seals_for_next_skill',
  'unleash_static_field_number_of_pluses',
  'vivid_stag_cascade_number_of_damaging_areas',
]);
const extraEventChanceIds = new Set([
  'additional_infusion_gain_chance_%',
  'skill_additional_fissure_chance_%',
  'disengage_%_chance_for_additional_shockwave',
  'lightning_rod_%_chance_for_additional_burst_on_landing',
  'rapid_assault_%_chance_to_attach_additional_spear',
  'twister_%_chance_for_additional_twister',
]);
function exactValue(source: ComponentSource): number | undefined {
  if (
    source.ids.length !== source.values.length ||
    source.ids.length !== source.raw.length ||
    source.ids.some((id) => !id)
  )
    return;
  if (source.ids.length !== 1) return;
  const value = source.values[0];
  if (value === undefined || !Number.isFinite(value)) return;
  return value;
}
function capRule(cap: number, operation: string): Equation | undefined {
  if (!Number.isSafeInteger(cap) || cap < 0) return;
  return equation(
    operation,
    'For the selected object type, compute remaining capacity under this gem-provided cap.',
    'Remaining = max(0, source cap + applicable limit modifiers − current active count).',
    [
      count('Current active count (objects)'),
      amount('Other applicable limit modifiers (objects)', -1000000, 1000000),
    ],
    ['Remaining capacity (objects)'],
    (used, mod) => [Math.max(0, cap + mod - used)],
  );
}
export function resolveComponent(source: ComponentSource): Equation | undefined {
  if (
    !source.ids.length ||
    source.ids.some((id) => !id) ||
    source.ids.length !== source.values.length ||
    source.values.length !== source.raw.length
  )
    return;
  if (
    source.ids.length === 2 &&
    (source.ids.includes('active_skill_base_area_of_effect_radius') ||
      source.ids.includes('active_skill_base_secondary_area_of_effect_radius'))
  ) {
    const radiusId = source.ids.find(
      (id) =>
        id === 'active_skill_base_area_of_effect_radius' ||
        id === 'active_skill_base_secondary_area_of_effect_radius',
    )!;
    const flagId = source.ids.find((id) => id.startsWith('quality_display_active_skill_base_'));
    if (!flagId) return;
    const radius = source.values[source.ids.indexOf(radiusId)]!,
      flag = source.values[source.ids.indexOf(flagId)]!;
    if (!Number.isFinite(radius) || radius <= 0 || flag !== 1) return;
    return equation(
      'radius-range',
      'For the selected skill, test distance against the explicitly enabled gem radius.',
      'Radius in metres = source decimetres / 10; the boundary is included.',
      [amount('Distance from centre (m)', 0, 100000)],
      ['Radius (m)', 'Inside radius (0 or 1)'],
      (distance) => [radius / 10, distance <= radius / 10 ? 1 : 0],
    );
  }
  if (
    source.ids.length === 3 &&
    source.ids.includes('eviscerate_additional_flickers_from_normal_kills') &&
    source.ids.includes('eviscerate_additional_flickers_from_magic_kills') &&
    source.ids.includes('eviscerate_additional_flickers_from_rare_and_unique_kills')
  ) {
    const n =
        source.values[source.ids.indexOf('eviscerate_additional_flickers_from_normal_kills')]!,
      m = source.values[source.ids.indexOf('eviscerate_additional_flickers_from_magic_kills')]!,
      r =
        source.values[
          source.ids.indexOf('eviscerate_additional_flickers_from_rare_and_unique_kills')
        ]!;
    if (![n, m, r].every(Number.isSafeInteger) || Math.min(n, m, r) < 0) return;
    return equation(
      'eviscerate-kill-strikes',
      'For one Eviscerate use, calculate added strikes from each killed monster rarity.',
      'Added strikes = normal kills × grant + magic kills × grant + rare/unique kills × grant.',
      [count('Normal kills'), count('Magic kills'), count('Rare or unique kills')],
      ['Added strikes (count)'],
      (a, b, c) => [a * n + b * m + c * r],
    );
  }
  if (
    source.ids.length === 2 &&
    source.ids.includes('eviscerate_radius_+%_per_kill') &&
    source.ids.includes('eviscerate_radius_+%_per_kill_maximum')
  ) {
    const perKill = source.values[source.ids.indexOf('eviscerate_radius_+%_per_kill')]!,
      cap = source.values[source.ids.indexOf('eviscerate_radius_+%_per_kill_maximum')]!;
    if (![perKill, cap].every(Number.isFinite) || perKill < 0 || cap < 0) return;
    return equation(
      'kill-radius-increase',
      'For Eviscerate during one use, calculate radius increase from qualifying killing blows.',
      'Increase = min(kills × per-kill percentage, source maximum); radius multiplier = 1 + increase / 100.',
      [count('Qualifying killing blows')],
      ['Increase (%)', 'Radius multiplier'],
      (kills) => {
        const inc = Math.min(kills * perKill, cap);
        return [inc, 1 + inc / 100];
      },
    );
  }
  if (
    source.ids.length === 2 &&
    source.ids.includes('active_skill_area_of_effect_+%_final') &&
    source.ids.includes('sand_disk_base_number_of_disks_to_create')
  ) {
    const area = source.values[source.ids.indexOf('active_skill_area_of_effect_+%_final')]!;
    const disks = source.values[source.ids.indexOf('sand_disk_base_number_of_disks_to_create')]!;
    if (!Number.isFinite(area) || area < -100 || !Number.isSafeInteger(disks) || disks < 0) return;
    return equation(
      'area-and-count',
      'For this skill use, apply the alternate-quality area modifier and add its stated disk count.',
      'Eligible area subtotal × (1 + area modifier / 100); added disks = source count.',
      [amount('Eligible area subtotal (m²)'), count('Existing disks emitted')],
      ['Modified area subtotal (m²)', 'Disks emitted after addition'],
      (base, prior) => [(base * (100 + area)) / 100, prior + disks],
    );
  }
  const id = source.ids[0]!,
    value = exactValue(source);
  if (value === undefined) return;
  if (finalAreaIds.has(id))
    return more(
      'Apply this source as a more area multiplier to the eligible selected skill area.',
      value,
      'm²',
    );
  if (finalLessAreaIds.has(id))
    return more(
      'Apply this source as less area to the eligible selected skill area.',
      -Math.abs(value),
      'm²',
    );
  if (id === 'support_buffed_heralds_buff_effect_+%_final')
    return more(
      'Apply this support modifier to the eligible Herald buff effect subtotal.',
      value,
      '% buff effect',
    );
  if (id === 'support_blasphemy_curse_effect_+%_final')
    return more(
      'Apply this support modifier to the eligible curse magnitude subtotal.',
      value,
      '% curse magnitude',
    );
  if (extraEventChanceIds.has(id)) {
    const chance = value;
    if (!Number.isFinite(chance) || chance < 0 || chance > 100) return;
    return equation(
      'expected-extra-events',
      'For repeated eligible events with this source chance, calculate the expected added occurrences.',
      'Expected additional occurrences = eligible event count × (source chance / 100); this is an expectation, not a guaranteed discrete roll.',
      [count('Eligible event count')],
      ['Expected additional occurrences'],
      (events) => [(events * chance) / 100],
    );
  }
  if (increasedAreaIds.has(id))
    return increased(
      'Add this percentage to the eligible area increased/reduced pool.',
      value,
      'm²',
    );
  if (increasedEffectIds.has(id))
    return increased(
      'Add this percentage to the matching effect increased/reduced pool.',
      value,
      '% effect',
    );
  if (increasedAngleIds.has(id))
    return increased(
      'Add this percentage to the cone-angle increased/reduced pool.',
      value,
      '% angle',
    );
  if (id === 'skill_area_of_effect_+%_per_broken_seal') {
    return equation(
      'area-per-broken-seal',
      'For this supported skill, apply its increased area per seal broken during the current use.',
      'Net increased area contribution = source percentage per seal × seals broken; area = base × (1 + (other increased area + contribution) / 100).',
      [
        amount('Base area subtotal (m²)', 0),
        count('Seals broken during this use'),
        amount('Other net increased area (%)', -100, Number.MAX_SAFE_INTEGER),
      ],
      ['Added increased area (%)', 'Modified area subtotal (m²)'],
      (base, seals, other) => {
        const inc = value * seals;
        return other + inc >= -100 ? [inc, (base * (100 + other + inc)) / 100] : undefined;
      },
    );
  }
  if (
    id === 'arctic_tomb_area_of_effect_+%_final_per_stage' ||
    id === 'wind_dancer_area_of_effect_+%_final_per_stage'
  ) {
    return equation(
      'more-area-per-stage',
      'For this skill after losing stages, apply its source more-area amount per stage lost.',
      'Total more area = source more percentage per stage × stages lost; modified area = eligible area × (1 + total / 100).',
      [amount('Eligible area subtotal (m²)', 0), count('Stages lost')],
      ['Total more area (%)', 'Modified area subtotal (m²)'],
      (base, stages) => {
        const pct = value * stages;
        return [pct, (base * (100 + pct)) / 100];
      },
    );
  }
  if (
    id === 'skill_area_of_effect_+%_final_if_sprinted_recently' ||
    id === 'awakened_forest_area_of_effect_+%_final_when_wet' ||
    id === 'triskelion_cascade_next_skill_area_of_effect_+%_final' ||
    id === 'hexblast_area_of_effect_+%_final_while_curse_is_50%_expired'
  ) {
    return equation(
      'conditional-more-area',
      'For the selected skill, apply this more-area modifier only when its named condition is true.',
      'If condition=1, area = eligible area × (1 + source percent / 100); otherwise area is unchanged.',
      [amount('Eligible area subtotal (m²)', 0), count('Named condition applies (0 or 1)', 0, 1)],
      ['Modified area subtotal (m²)'],
      (base, applies) => [base * (1 + (value * applies) / 100)],
    );
  }
  if (id === 'plague_bearer_nova_area_+%_final_per_incubation_%') {
    return equation(
      'stored-poison-area',
      'For this Plague Bearer nova, scale more area with stored incubation percentage.',
      'More area = source percentage per stored-percent × incubation percentage; cap is 600% more area.',
      [amount('Stored incubation (%)', 0, 100), amount('Eligible base area subtotal (m²)', 0)],
      ['More area (%)', 'Modified area subtotal (m²)'],
      (stored, base) => {
        const pct = Math.min(value * stored, 600);
        return [pct, (base * (100 + pct)) / 100];
      },
    );
  }
  if (id === 'viper_bite_serpent_area_on_kill_+%_final_magnitude') {
    return equation(
      'serpent-area-per-kill',
      'For one Serpent area, apply its more-area bonus from enemies it killed in that area.',
      'More area = min(kills × source percent, 50%); modified area = base area × (1 + more / 100).',
      [
        amount('Eligible base area subtotal (m²)', 0),
        count('Enemies killed by this Serpent in this area'),
      ],
      ['More area (%)', 'Modified area subtotal (m²)'],
      (base, kills) => {
        const pct = Math.min(value * kills, 50);
        return [pct, (base * (100 + pct)) / 100];
      },
    );
  }
  if (
    id === 'sandstorm_swipe_storm_radius_+_per_stage' ||
    id === 'winter_fusillade_radius_+_per_stage' ||
    id === 'sunder_wave_radius_+_per_step'
  ) {
    return equation(
      'radius-per-stage',
      'For the selected skill, add the source flat radius/length gain for each applicable stage or sequence step.',
      'New radius/length = base radius/length + (source decimetres per stage/step ÷ 10 × stage/step count).',
      [amount('Base radius or length (m)', 0), count('Applicable stages or steps')],
      ['Flat increase (m)', 'New radius or length (m)'],
      (base, stages) => {
        const add = (value * stages) / 10;
        return [add, base + add];
      },
    );
  }
  if (distanceIds.has(id)) {
    if (value < 0) return;
    return equation(
      'distance-limit',
      'For the selected skill effect, test whether an object is within its source-provided maximum distance.',
      'Distance limit in metres = source value / 10; inclusion is distance ≤ limit.',
      [amount('Distance from origin (m)', 0, 100000)],
      ['Distance limit (m)', 'Inside range (0 or 1)'],
      (distance) => [value / 10, distance <= value / 10 ? 1 : 0],
    );
  }
  if (radiusIds.has(id)) {
    const quality = source.section === 'quality' || source.section === 'alternate-quality';
    const base = quality ? source.base[id] : 0;
    if (!source.raw.every(Number.isFinite) || (!quality && value < 0) ||
        (base !== undefined && (!Number.isFinite(base) || base < 0))) return;
    if (base === undefined) return equation(
      'circular-area-distance', 'Scenario using a supplied pre-quality radius; pinned base radius unavailable.',
      'Scenario radius = supplied pre-quality radius + signed quality increment in decimetres / 10; area = pi x radius squared. Point inclusion uses distance <= radius.',
      [amount('Known pre-quality radius (m)'), amount('Distance from centre (m)', 0, 100000)],
      ['Scenario radius (m)', 'Scenario circular area (m²)', 'Point is in region (0 or 1)'],
      (supplied, distance) => {
        const radius = supplied + value / 10;
        if (!Number.isFinite(radius) || radius <= 0) return undefined;
        // Bound arithmetic error from combining the supplied radius and signed increment.
        const tolerance = 2 * Number.EPSILON * Math.max(supplied, Math.abs(value / 10), radius, distance);
        return [radius, Math.PI * radius * radius, distance - radius <= tolerance ? 1 : 0];
      },
    );
    const radius = base + value;
    if (!Number.isFinite(radius) || radius <= 0) return;
    return equation(
      'circular-area-distance',
      'For a circular affected region whose base radius belongs to the selected skill.',
      quality
        ? 'Radius in metres = (verified base radius + quality increment) / 10; area = pi x radius squared. Point inclusion uses distance <= radius.'
        : 'Radius in metres = source decimetres / 10; area = pi x radius squared. Point inclusion uses distance <= radius.',
      [amount('Distance from centre (m)', 0, 100000)],
      ['Radius (m)', 'Circular area (m²)', 'Point is in region (0 or 1)'],
      (distance) => {
        const r = radius / 10;
        return [r, Math.PI * r * r, distance <= r ? 1 : 0];
      },
    );
  }
  if (limitModifiers.has(id)) {
    if (!Number.isSafeInteger(value)) return;
    return equation(
      'limit-modifier',
      'For the selected object type, apply this explicit limit modifier to its known cap.',
      'Remaining = max(0, known cap + this modifier − current active count).',
      [count('Known base cap (objects)'), count('Current active count (objects)')],
      ['Final cap (objects)', 'Remaining capacity (objects)'],
      (base, used) => [Math.max(0, base + value), Math.max(0, base + value - used)],
    );
  }
  if (id === 'skill_has_double_limit' && value === 1) {
    return equation(
      'double-limit',
      'For this supported skill, apply its source flag that doubles the existing limit.',
      'Final limit = base limit × 2; remaining = max(0, final limit − active count).',
      [count('Base limit (objects)'), count('Current active count (objects)')],
      ['Final limit (objects)', 'Remaining capacity (objects)'],
      (base, used) => [base * 2, Math.max(0, base * 2 - used)],
    );
  }
  if (id === 'infusions_have_infinite_pickup_range' && value === 1) {
    return equation(
      'unbounded-pickup-range',
      'For Infusion Remnants created by this skill, evaluate pickup range.',
      'This flag makes every finite pickup distance reachable.',
      [amount('Pickup distance (m)', 0, Number.MAX_SAFE_INTEGER)],
      ['In pickup range (0 or 1)'],
      () => [1],
    );
  }
  if (id === 'base_skill_cannot_generate_midnight_star_petals' && value === 1) {
    return equation(
      'petal-generation-block',
      'For this skill, account for its explicit prohibition on generating Midnight Star petals.',
      'Petals generated by critical hits with this skill = 0 while the prohibition flag is active.',
      [count('Eligible critical hits')],
      ['Petals generated (count)'],
      () => [0],
    );
  }
  if (id === 'additive_modifiers_to_light_radius_also_apply_to_area_of_effect' && value === 1) {
    return equation(
      'light-radius-to-area',
      'For the Radiance area effect, apply the same eligible increased/reduced percentage pool as light radius.',
      'Transferred increased/reduced percentage = net eligible light-radius increased/reduced percentage.',
      [amount('Net eligible light-radius modifier (%)', -100, Number.MAX_SAFE_INTEGER)],
      ['Radiance area modifier (%)'],
      (net) => [net],
    );
  }
  if (
    id === 'gain_dangerous_resolve_stack_per_X_ms_channeling' &&
    Number.isSafeInteger(value) &&
    value > 0
  ) {
    return equation(
      'channeling-stages',
      'For this channel skill, count completed Dangerous Resolve stages.',
      'Stages = floor(channeling time in ms / source interval in ms).',
      [amount('Channeling time (ms)', 0, Number.MAX_SAFE_INTEGER)],
      ['Completed stages'],
      (ms) => [Math.floor(ms / value)],
    );
  }
  if (id === 'spear_wall_cm_per_spear' && Number.isSafeInteger(value) && value > 0) {
    return equation(
      'spears-by-radius',
      'For this spear wall, calculate spear count from available radial extent.',
      'Spears = floor(radius in metres / (source centimetres per spear / 100)).',
      [amount('Available radial extent (m)', 0, 100000)],
      ['Spears (count)'],
      (radius) => [Math.floor((radius * 100) / value)],
    );
  }
  if (id === 'skill_unusable_until_moved_X_distance' && value > 0) {
    return equation(
      'movement-distance-gate',
      'For the skill with this movement gate, test distance moved since last use.',
      'Required movement = source decimetres / 10; the skill is usable at or above threshold.',
      [amount('Distance moved since last use (m)', 0, 100000)],
      ['Required distance (m)', 'Usable (0 or 1)'],
      (distance) => [value / 10, distance >= value / 10 ? 1 : 0],
    );
  }
  if (caps.has(id) && (source.section === 'quality' || source.section === 'alternate-quality')) {
    if (!Number.isSafeInteger(value)) return;
    return equation(
      'quality-limit-modifier',
      'For the selected object type, apply the quality-derived additional limit to its known base cap.',
      'Final cap = max(0, known base cap + quality limit modifier); remaining = max(0, final cap − current active count).',
      [count('Known base cap (objects)'), count('Current active count (objects)')],
      ['Final cap (objects)', 'Remaining capacity (objects)'],
      (base, used) => [Math.max(0, base + value), Math.max(0, base + value - used)],
    );
  }
  if (caps.has(id)) return capRule(value, 'source-capacity');
  if (countTotals.has(id)) {
    if (!Number.isSafeInteger(value) || value < 0) return;
    return equation(
      'count-add',
      'For this skill use, add the source-provided number to the applicable existing count.',
      'Final count = existing count + source count.',
      [count('Existing count (objects)')],
      ['Final count (objects)'],
      (n) => [n + value],
    );
  }
  if (id === 'contagion_number_of_additional_targets') {
    if (!Number.isSafeInteger(value) || value < 0) return;
    return equation(
      'contagion-extra-targets',
      'For one Contagion cast, calculate additional target capacity from the source value.',
      'Final additional targets = existing additional target count + source additional target count.',
      [count('Existing additional targets')],
      ['Additional targets (count)'],
      (n) => [n + value],
    );
  }
  if (id === 'skill_hyena_cackle_size') {
    if (!Number.isSafeInteger(value) || value < 0) return;
    return equation(
      'hyena-summon-count',
      'Hyenas created by completed Cackles before population limits.',
      'Multiply the number summoned at this exact level by completed casts.',
      [count('Completed casts')],
      ['Hyenas summoned'],
      (casts) => [value * casts],
    );
  }
  if (id === 'display_tame_beast_mod_limit' && value === 1) {
    return equation(
      'tame-beast-modifier-cap',
      'For the active tame/summon effect with this flag, retain at most four monster modifiers.',
      'Retained modifiers = min(available monster modifiers, 4); source value 1 enables the rule and is not the cap.',
      [count('Available monster modifiers')],
      ['Retained monster modifiers (count)'],
      (available) => [Math.min(available, 4)],
    );
  }
  if (id === 'base_cannot_apply_parried' && value === 1) {
    return equation(
      'parried-application-block',
      'For a supported skill with this active prohibition, reject proposed Parried applications.',
      'Allowed Parried applications = 0 while this source flag is active.',
      [count('Proposed Parried applications')],
      ['Allowed Parried applications'],
      () => [0],
    );
  }
  return undefined;
}
