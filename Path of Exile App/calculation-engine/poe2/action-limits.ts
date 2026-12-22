/** Single-component, unmodified windows. The selected source determines
 * the operation. Text is used only to identify the event for the reader. */
const groups = {
  interval: [
    'sand_disk_hit_frequency_ms', 'fire_storm_fireball_delay_ms', 'tornado_base_damage_interval_ms',
    'blade_pillar_beam_frequency_ms', 'volcano_fires_projectiles_every_x_ms',
    'solar_orb_base_pulse_frequency_ms', 'overcharged_spear_base_frequency_ms',
    'lightning_storm_hit_frequency_ms', 'sandstorm_waltz_stage_gain_delay_ms',
    'ice_volcano_fires_projectiles_every_x_ms', 'active_skill_damage_tick_interval_ms',
    'ball_lightning_base_hit_frequency_ms', 'base_galvanic_field_beam_delay_ms',
    'perforate_drill_hit_frequency_ms', 'unleash_the_elements_base_trigger_frequency_ms',
    'walking_calamity_spawn_meteor_every_ms', 'batwing_brume_batstorm_hit_interval_ms',
    'orb_of_storms_base_bolt_frequency_ms', 'archon_of_chayula_spawn_chaos_tornado_interval_ms',
    'incinerate_gain_stage_every_x_ms', 'ball_lightning_infused_burning_ground_interval_ms',
    'voltaic_barrier_damage_interval_ms', 'world_cutter_sand_hit_frequency_ms',
    'entangle_apply_vines_every_X_ms',
  ],
  lockout: [
    'rain_hit_delay_ms', 'bell_shockwave_cooldown_ms', 'lightning_storm_hit_prevention_duration_ms',
    'briarpatch_ground_creation_delay_ms', 'twister_hit_interval_ms',
    'create_furious_remnant_when_hitting_bleeding_enemies_once_every_x_ms',
    'skill_grants_spawn_harbinger_of_madness_orb_on_melee_kill_once_per_timer_ms',
    'walking_calamity_large_meteor_same_target_prevention_duration_ms',
    'rip_from_time_immunity_duration_ms', 'hollow_shell_per_target_cooldown_ms',
    'anvil_shockwave_cooldown_ms', 'runic_tempering_backlash_cooldown_ms',
    'mana_remnants_spawn_remnant_on_crit_vs_elemental_ailment_enemy_every_X_ms',
    'life_remnants_spawn_remnant_on_hit_vs_enemy_every_X_ms',
    'thrashing_vines_base_retarget_frequency_ms',
  ],
  delay: [
    'curse_delay_duration_ms', 'rune_hazard_arming_time_ms', 'skill_leylines_respawn_time_ms',
    'rune_hazard_detonate_time_ms', 'skill_unscalable_fall_time_ms', 'permafrost_shard_arming_time_ms',
    'breach_hand_mine_arming_delay_ms', 'unleash_meteor_time_till_impact_ms',
    'unleash_static_field_time_till_final_strike_ms', 'shield_throw_base_flight_time_ms',
  ],
  duration: [
    'base_totem_duration', 'base_secondary_skill_effect_duration', 'skill_stealth_grace_period_override_ms',
    'mana_tempest_effects_linger_X_ms', 'bone_offering_after_shield_loss_buff_duration_ms',
    'rapidshot_requiem_active_duration_ms', 'skill_base_drench_on_hit_duration_ms',
    'cyclone_empower_duration_ms', 'skill_buff_grants_guard_on_darkness_consumed_duration_ms',
    'warcry_intimidate_for_ms', 'skill_jagged_ground_base_duration_ms',
    'skill_buff_grants_jagged_edge_base_buff_duration_ms', 'stone_ward_guard_duration_ms',
    'elemental_power_buff_base_duration_ms',
  ],
  minimum: ['skill_minimum_use_time_ms'],
  maximum: ['base_maximum_channel_time_ms','entangle_vine_duration_ms','staggering_palm_buff_max_duration_ms'],
  perCharge: ['charged_staff_buff_duration_per_stack_ms','charged_sword_buff_duration_per_stack_ms'],
  grace: ['channelled_skill_suppress_ongoing_rage_cost_for_first_X_ms'],
  glory: ['active_skill_requires_X_glory'],
  fork: ['projectiles_cannot_fork'],
  chain: ['base_projectiles_cannot_chain'],
  split: ['projectiles_cannot_split'],
  fixed: ['number_of_projectiles_cannot_be_modified'],
} as const;

type Operation = keyof typeof groups;
type Row = Record<string, unknown>;
const operations = new Map<string, Operation>();
for (const operation of Object.keys(groups) as Operation[]) {
  for (const id of groups[operation]) {
    if (operations.has(id)) throw new Error('Duplicate action limit ' + id);
    operations.set(id, operation);
  }
}

export interface ActionLimit {
  readonly id: string;
  readonly operation: Operation;
  readonly raw: number;
  readonly unit: 'ms' | 'Glory' | 'flag';
  readonly label: string;
  readonly index: number;
}

export function actionLimits(set: Row, level: Row): ActionLimit[] {
  if (!Array.isArray(set.staticLines)) return [];
  const dynamic = Array.isArray(level.statLines) ? level.statLines : [];
  const seen = new Map<string, number>();
  for (const line of [...set.staticLines, ...dynamic]) {
    if (Array.isArray(line?.sourceIds)) for (const id of line.sourceIds)
      if (operations.has(id)) seen.set(id, (seen.get(id) ?? 0) + 1);
  }
  const limits: ActionLimit[] = [];
  for (const [index, line] of set.staticLines.entries()) {
    if (!Array.isArray(line?.sourceIds) || line.sourceIds.length !== 1) continue;
    const id = line.sourceIds[0];
    const operation = operations.get(id);
    const raw = line.valuesById?.[id];
    if (!operation || seen.get(id) !== 1 || typeof line.text !== 'string' || !line.text.trim() ||
        !Number.isSafeInteger(raw) || raw <= 0) continue;
    const flag = ['fork','chain','split','fixed'].includes(operation);
    if (flag && raw !== 1) continue;
    limits.push({ id, operation, raw, index, label: line.text,
      unit: flag ? 'flag' : operation === 'glory' ? 'Glory' : 'ms' });
  }
  return limits;
}

export type LimitResult =
  | { kind: 'events'; count: number; lastMs: number | null; maximum: boolean }
  | { kind: 'duration'; ms: number }
  | { kind: 'delay'; ready: boolean; remainingMs: number }
  | { kind: 'glory'; ready: boolean; deficit: number }
  | { kind: 'blocked'; allowed: 0; prevented: number };

/** Periodic opportunities in [0, elapsed). First eligible time is an input,
 * never inferred from the interval. A lockout only gives an upper bound.
 * Durations measure time spent in the effect from its onset. */
export function evaluateActionLimit(term: ActionLimit, value: number, firstMs?: number): LimitResult | undefined {
  const { operation, raw } = term;
  if (operations.get(term.id) !== operation || !Number.isSafeInteger(raw) || raw <= 0 ||
      !Number.isSafeInteger(value) || value < 0) return;
  switch (operation) {
    case 'interval':
    case 'lockout': {
      if (firstMs === undefined || !Number.isSafeInteger(firstMs) || firstMs < 0) return;
      const count = firstMs < value ? 1 + Math.floor((value - 1 - firstMs) / raw) : 0;
      return { kind: 'events', count, lastMs: count ? firstMs + (count - 1) * raw : null,
        maximum: operation === 'lockout' };
    }
    case 'duration':
    case 'maximum':
      return { kind: 'duration', ms: Math.min(raw, value) };
    case 'minimum':
      return { kind: 'duration', ms: Math.max(raw, value) };
    case 'grace':
      return { kind: 'duration', ms: Math.max(0, value - raw) };
    case 'perCharge':
      return Number.isSafeInteger(raw * value) ? { kind: 'duration', ms: raw * value } : undefined;
    case 'delay':
      return { kind: 'delay', ready: value >= raw, remainingMs: Math.max(0, raw - value) };
    case 'glory':
      return { kind: 'glory', ready: value >= raw, deficit: Math.max(0, raw - value) };
    case 'fixed':
    case 'fork':
    case 'chain':
    case 'split':
      return raw === 1 ? { kind: 'blocked', allowed: 0, prevented: value } : undefined;
  }
}
