type Row = Record<string, unknown>;
const record = (value: unknown): Row | undefined =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Row : undefined;

function sourceIds(set: Row, level: unknown): unknown[] | undefined {
  if (!Array.isArray(set.levels) || !Number.isInteger(level)) return undefined;
  const matches = set.levels.map(record).filter(entry => entry?.level === level);
  if (matches.length !== 1) return undefined;
  const lines = [...(Array.isArray(set.staticLines) ? set.staticLines : []),
    ...(Array.isArray(matches[0]?.statLines) ? matches[0].statLines : [])];
  if (!lines.length || lines.some(line => !Array.isArray(record(line)?.sourceIds) ||
      !(record(line)!.sourceIds as unknown[]).length)) return undefined;
  return lines.flatMap(line => record(line)!.sourceIds as unknown[]);
}

/** Fireball's base explosion is one impact. Firebolt release requires a Fire
 * Infusion and is a separate projectile set. The caller must select the
 * uninfused explosion and exclude infusion modifications to the base hit. */
export function reviewedBaseFireballExplosion(definition: Row, selected: Row, level: Row): boolean {
  if (definition.id !== 'fireball' || selected.id !== 'FireballExplosionPlayer' ||
      selected.label !== 'Explosion · Explosion' ||
      definition.description !== 'Launch a large ball of Fire which explodes on impact. The explosion Consumes a Fire Infusion if possible to launch a ring of smaller firebolts.') return false;
  const types = definition.types;
  const allowed = new Set(['Spell','Projectile','ProjectilesFromUser','Hit','Area','Totemable',
    'Multicastable','Triggerable','Fire','Unleashable','AreaSpell','Invokable','UsableWhileMoving','ConsumesInfusion']);
  if (!Array.isArray(types) || !['Spell','Projectile','Hit','Area','ConsumesInfusion'].every(t => types.includes(t)) ||
      types.some(t => typeof t !== 'string' || !allowed.has(t))) return false;
  if (!Array.isArray(definition.statSets) || definition.statSets.length !== 3) return false;
  const sets = definition.statSets.map(record);
  if (sets.some(set => !set) || new Set(sets.map(set => set!.id)).size !== 3 ||
      !sets.some(set => set!.id === selected.id) ||
      !sets.some(set => set!.label === 'Projectile · Projectile') ||
      !sets.some(set => set!.label === 'Firebolts · Firebolts')) return false;
  const range = ['spell_minimum_base_fire_damage', 'spell_maximum_base_fire_damage'];
  const exact = (ids: unknown[] | undefined, expected: string[]) =>
    !!ids && ids.length === expected.length && expected.every(id => ids.includes(id));
  const selectedIds = sourceIds(selected, level.level);
  const projectile = sets.find(set => set!.label === 'Projectile · Projectile')!;
  const bolts = sets.find(set => set!.label === 'Firebolts · Firebolts')!;
  return exact(selectedIds, [...range, 'active_skill_base_area_of_effect_radius']) &&
    exact(sourceIds(projectile, level.level), range) &&
    exact(sourceIds(bolts, level.level), [...range, 'active_skill_ignite_chance_+%_final',
      'base_number_of_projectiles','number_of_projectiles_cannot_be_modified']);
}

/** Reap sweeps the target area once. The duration belongs to Critical
 * Weakness; culling and recovery occur after the hit. */
export function reviewedReapSweep(definition: Row, selected: Row, level: Row): boolean {
  if (definition.id !== 'reap' || selected.id !== 'ReapPlayer' ||
      definition.description !== 'Conjure a bloody scythe that sweeps across the targeted area, dealing Physical damage to enemies and applying Critical Weakness. Cannot be Triggered.' ||
      !Array.isArray(definition.statSets) || definition.statSets.length !== 1 ||
      record(definition.statSets[0])?.id !== selected.id) return false;
  const types = definition.types;
  const allowed = new Set(['Spell','Hit','Physical','Area','AreaSpell','Duration',
    'Totemable','Multicastable','UsableWhileMoving']);
  if (!Array.isArray(types) || !['Spell','Hit','Area','Duration'].every(t => types.includes(t)) ||
      types.some(t => typeof t !== 'string' || !allowed.has(t))) return false;
  const ids = sourceIds(selected, level.level);
  const expected = ['base_skill_effect_duration','kill_enemy_on_hit_if_under_10%_life',
    'active_skill_life_gained_on_cull','spell_minimum_base_physical_damage',
    'spell_maximum_base_physical_damage'];
  return !!ids && ids.length === expected.length && expected.every(id => ids.includes(id));
}

/** Arc first strike against an isolated target, with no infusion consumed.
 * Chains need another target. The infusion-only bonus is inapplicable. */
export function reviewedUninfusedArc(definition: Row, selected: Row, level: Row): boolean {
  if (definition.id !== 'projectile_arc' || selected.id !== 'ArcPlayer' ||
      typeof definition.description !== 'string' ||
      !/^An arc of Lightning stretches from the caster to a targeted enemy and Chains on to other nearby enemies\./.test(definition.description) ||
      !Array.isArray(definition.statSets) || definition.statSets.length !== 1 ||
      record(definition.statSets[0])?.id !== selected.id) return false;
  const types = definition.types;
  const allowed = new Set(['Spell','Projectile','Hit','Totemable','Chains','Multicastable',
    'Triggerable','Lightning','Unleashable','Invokable','UsableWhileMoving','ConsumesInfusion']);
  if (!Array.isArray(types) || !['Spell','Hit','Chains','ConsumesInfusion'].every(t => types.includes(t)) ||
      types.some(t => typeof t !== 'string' || !allowed.has(t))) return false;
  const ids = sourceIds(selected, level.level);
  const expected = ['arc_chains_gained_from_infusion_consumption',
    'arc_damage_+%_final_from_infusion_consumption','shock_effect_+%','number_of_chains',
    'spell_minimum_base_lightning_damage','spell_maximum_base_lightning_damage'];
  return !!ids && ids.length === expected.length && expected.every(id => ids.includes(id));
}

/** Bone Blast's rune detonates once at the end of its duration. For
 * steady-state hit DPS the delay shifts the hit in time. Bleeding is a
 * separate ailment. This rule excludes cascades and other added repeats. */
export function reviewedBoneBlastRune(definition: Row, selected: Row, level: Row): boolean {
  if (definition.id !== 'bone_blast' || selected.id !== 'BoneBlastPlayer' ||
      definition.description !== 'Conjure a circle of ritual inscriptions that last for a short duration. When the duration ends, spikes of bone erupt from enemies in the area, damaging them and potentially causing Bleeding.' ||
      !Array.isArray(definition.statSets) || definition.statSets.length !== 1 ||
      record(definition.statSets[0])?.id !== selected.id) return false;
  const types = definition.types;
  const allowed = new Set(['Spell','Duration','Area','Physical','Unleashable','UsableWhileMoving',
    'Hit','Cascadable','CreatesGroundRune','Necrotic','Bone']);
  if (!Array.isArray(types) || !['Spell','Hit','Area','Duration','CreatesGroundRune'].every(t => types.includes(t)) ||
      types.some(t => typeof t !== 'string' || !allowed.has(t))) return false;
  const ids = sourceIds(selected, level.level);
  const expected = ['active_skill_base_area_of_effect_radius','base_chance_to_inflict_bleeding_%',
    'base_skill_effect_duration','spell_minimum_base_physical_damage','spell_maximum_base_physical_damage'];
  return !!ids && ids.length === expected.length && expected.every(id => ids.includes(id));
}

/** Arc's pinned infusion modifier is conditional on consuming Lightning
 * Infusion. Its additional chains do not change a hit on an isolated target. */
export function arcInfusionMoreDamage(selected: Row, level: Row, infusion: unknown): number | undefined {
  if (infusion !== 'none' && infusion !== 'lightning') return undefined;
  const lines = [...(Array.isArray(selected.staticLines) ? selected.staticLines : []),
    ...(Array.isArray(level.statLines) ? level.statLines : [])];
  const id = 'arc_damage_+%_final_from_infusion_consumption';
  const matches = lines.map(record).filter(line => Array.isArray(line?.sourceIds) && line.sourceIds.includes(id));
  const line = matches[0];
  const value = record(line?.valuesById)?.[id];
  if (matches.length !== 1 || !Array.isArray(line?.sourceIds) || line.sourceIds.length !== 1 ||
      typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0 ||
      line.text !== value + '% more damage when Lightning Infused') return undefined;
  return infusion === 'lightning' ? value : 0;
}
