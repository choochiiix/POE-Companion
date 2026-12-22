type Row = Record<string, unknown>;
const row = (value: unknown): Row | undefined =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Row : undefined;

/**
 * A source-described single projectile that explodes on impact has one
 * explosion. Require separate projectile and explosion source rows and
 * reject additional effects. Other delivery profiles need their own rules.
 */
export function reviewedSpellDelivery(definition: Row, selected: Row, level: Row): boolean {
  if (typeof definition.description !== 'string' ||
      !/^Launch a (?:fiery |freezing |shocking )?Projectile towards a target\. The Projectile explodes on impact, damaging foes in a small area\.$/i.test(definition.description) ||
      selected.label !== 'Explosion · Explosion') return false;
  const sets = Array.isArray(definition.statSets) ? definition.statSets.map(row) : [];
  if (sets.length !== 2 || !sets.some(set => set?.label === 'Projectile · Projectile' && set.id !== selected.id) ||
      sets.filter(set => set?.id === selected.id).length !== 1) return false;
  const types = Array.isArray(definition.types) ? definition.types : [];
  const allowed = new Set(['Projectile','ProjectilesFromUser','Spell','Hit','Area','Totemable',
    'Multicastable','Triggerable','Fire','Unleashable','AreaSpell','Invokable','UsableWhileMoving']);
  if (!['Projectile','Spell','Hit','Area'].every(type => types.includes(type)) ||
      types.some(type => typeof type !== 'string' || !allowed.has(type))) return false;
  const lines = [...(Array.isArray(selected.staticLines) ? selected.staticLines : []),
    ...(Array.isArray(level.statLines) ? level.statLines : [])];
  const ids = lines.flatMap(line => {
    const source = row(line)?.sourceIds;
    return Array.isArray(source) ? source : [];
  });
  const projectile = sets.find(set => set?.label === 'Projectile · Projectile');
  const projectileLevels = Array.isArray(projectile?.levels) ? projectile.levels.map(row) : [];
  const projectileRows = projectileLevels.filter(entry => entry?.level === level.level);
  if (projectileRows.length !== 1) return false;
  const projectileLines = [...(Array.isArray(projectile?.staticLines) ? projectile.staticLines : []),
    ...(Array.isArray(projectileRows[0]?.statLines) ? projectileRows[0].statLines : [])];
  const projectileIds = projectileLines.flatMap(line => {
    const source = row(line)?.sourceIds;
    return Array.isArray(source) ? source : [];
  });
  const element = ['physical','fire','cold','lightning','chaos'].find(type =>
    ids.includes('spell_minimum_base_' + type + '_damage') &&
    ids.includes('spell_maximum_base_' + type + '_damage'));
  if (!element) return false;
  const minimum = 'spell_minimum_base_' + element + '_damage';
  const maximum = 'spell_maximum_base_' + element + '_damage';
  if (projectileIds.length !== 2 ||
      ![minimum, maximum].every(id => projectileIds.includes(id)))
    return false;
  return ids.includes('active_skill_base_area_of_effect_radius') &&
    ids.filter(id => id === minimum).length === 1 &&
    ids.filter(id => id === maximum).length === 1 &&
    ids.every(id => ['active_skill_base_area_of_effect_radius', minimum, maximum].includes(String(id))) &&
    lines.every(line => Array.isArray(row(line)?.sourceIds) && (row(line)!.sourceIds as unknown[]).length > 0);
}

/** Effects on separate damage-over-time or utility mechanics, never on the
 * magnitude of the landed hit. These do not establish whole-skill DPS. */
export function spellSecondaryEffect(ids: readonly string[]): boolean {
  return ids.length > 0 && ids.every(id =>
    ['base_secondary_skill_effect_duration', 'base_skill_effect_duration',
      'number_of_projectiles_cannot_be_modified', 'spark_min_time_between_target_clearing_ms',
      'frost_darts_explode_creates_X_mortars', 'spell_damage_modifiers_apply_to_skill_dot',
      'cast_speed_modifiers_apply_to_over_time_cost', 'infusions_have_infinite_pickup_range',
      'inflict_impale_X_times_on_hit', 'impale_magnitude_+%', 'cover_in_ash_on_hit_%',
      'spells_have_culling_strike'].includes(id) ||
    /^base_(?:physical|fire|cold|lightning|chaos)_damage_to_deal_per_minute$/.test(id));
}

/**
 * The pinned base_spell_cast_time_ms stat adds milliseconds to the gem's
 * cast time (the source translation displays +0.5 seconds for value 500).
 * Resolve only a single exact source value. Undefined means absent or invalid.
 */
export function additiveSpellCastTimeSeconds(selected: Row, level: Row): number | undefined {
  const lines = [...(Array.isArray(selected.staticLines) ? selected.staticLines : []),
    ...(Array.isArray(level.statLines) ? level.statLines : [])];
  const matches = lines.map(row).filter(line =>
    Array.isArray(line?.sourceIds) && line.sourceIds.includes('base_spell_cast_time_ms'));
  if (matches.length !== 1) return undefined;
  const line = matches[0]!;
  if (!Array.isArray(line.sourceIds) || line.sourceIds.length !== 1) return undefined;
  const value = row(line.valuesById)?.base_spell_cast_time_ms;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return undefined;
  return value / 1000;
}

/** Source flags that describe separate effects or presentation and leave the
 * base damage of a landed player hit unchanged. They cannot establish DPS. */
export function spellSeparateEffectFlag(flag: string): boolean {
  return ['Sustained', 'CreatesGroundRune', 'DamageOverTime', 'AppliesDecay',
    'GeneratesInfusion', 'GeneratesRemnants', 'Movement', 'GamepadDoNotForceSkillAtLocation'].includes(flag);
}

/**
 * Exsanguinate's tendrils chain to other targets. The initial target has
 * zero prior chains; the chain-count damage modifier applies only later.
 * Corrupted Blood is a separate damage-over-time effect.
 */
export function directChainingSpell(
  definition: Row, types: readonly string[], sourceIds: readonly string[],
): boolean {
  if (definition.id !== 'exsanguinate' ||
      definition.description !== 'Expel your own blood as Chaining blood tendrils in a cone in front of you. Enemies Hit by the tendrils take Physical damage and are inflicted with Corrupted Blood.') return false;
  const allowedTypes = new Set(['Spell','Hit','Totemable','Chains','Multicastable','Triggerable',
    'Physical','Unleashable','UsableWhileMoving']);
  const allowedStats = new Set(['active_skill_damage_+%_final_per_time_chained',
    'blood_tendrils_beam_count','quality_display_exsanguinate_beam_targets_is_gem',
    'inflict_%_of_damage_as_corrupted_blood_on_hit','number_of_chains',
    'spell_minimum_base_physical_damage','spell_maximum_base_physical_damage']);
  return types.includes('Chains') && types.every(type => allowedTypes.has(type)) &&
    sourceIds.includes('spell_minimum_base_physical_damage') && sourceIds.every(id => allowedStats.has(id));
}
