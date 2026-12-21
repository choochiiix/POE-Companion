type Row = Record<string, unknown>;
const record = (value: unknown): Row | undefined =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Row : undefined;

/** Freezing Shards explicitly allows multiple projectiles to hit one
 * enemy. Count only hits supplied by the scenario. Additional projectiles
 * from support or quality require a separately verified count. */
export function reviewedFreezingShardsHits(
  definition: Row, selected: Row, level: Row, context?: { projectileHits?: number },
): number | undefined {
  if (definition.id !== 'freezing_shards' || selected.id !== 'FreezingShardsPlayer' ||
      definition.description !== 'Launch icy Projectiles in a sweeping arc. Multiple Projectiles can hit the same enemy.' ||
      !Array.isArray(definition.statSets) || definition.statSets.length !== 1 ||
      record(definition.statSets[0])?.id !== selected.id || !Array.isArray(selected.levels)) return undefined;
  const types = definition.types;
  const allowed = new Set(['Projectile','ProjectilesFromUser','Spell','Hit','Totemable','Multicastable',
    'Triggerable','AreaSpell','Invokable','Cold','Unleashable','UsableWhileMoving']);
  if (!Array.isArray(types) || !['Projectile','Spell','Hit'].every(t => types.includes(t)) ||
      types.some(t => typeof t !== 'string' || !allowed.has(t))) return undefined;
  const rows = selected.levels.map(record).filter(row => row?.level === level.level);
  if (!Number.isInteger(level.level) || rows.length !== 1) return undefined;
  const lines = [...(Array.isArray(selected.staticLines) ? selected.staticLines : []),
    ...(Array.isArray(rows[0]?.statLines) ? rows[0].statLines : [])];
  if (lines.some(line => !Array.isArray(record(line)?.sourceIds))) return undefined;
  const ids = lines.flatMap(line => record(line)!.sourceIds as unknown[]);
  const expected = ['active_skill_hit_damage_freeze_multiplier_+%_final','base_number_of_projectiles',
    'spell_minimum_base_cold_damage','spell_maximum_base_cold_damage'];
  if (ids.length !== expected.length || !expected.every(id => ids.includes(id))) return undefined;
  const countLine = lines.map(record).find(line =>
    (line?.sourceIds as unknown[]).includes('base_number_of_projectiles'));
  const base = record(countLine?.valuesById)?.base_number_of_projectiles;
  const hits = context?.projectileHits;
  if (typeof base !== 'number' || !Number.isInteger(base) || typeof hits !== 'number' ||
      !Number.isInteger(hits) || hits < 1 || hits > base) return undefined;
  return hits;
}
