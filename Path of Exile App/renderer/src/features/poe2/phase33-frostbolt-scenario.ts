type Row = Record<string, unknown>;
const record = (value: unknown): Row | undefined =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Row : undefined;

/** Direct first projectile hit in open terrain. The separately sourced terrain
 * explosion must miss the target. The quality bonus applies after piercing an
 * enemy, so it is inapplicable to the first enemy hit. */
export function reviewedFirstFrostboltHit(
  definition: Row, selected: Row, level: Row,
  context?: { firstEnemyHit?: boolean; terrainExplosionHitsTarget?: boolean },
): boolean {
  if (context?.firstEnemyHit !== true || context.terrainExplosionHitsTarget !== false ||
      definition.id !== 'frost_bolt' || selected.id !== 'FrostboltPlayer' ||
      definition.description !== 'Fire a slow-moving Piercing Projectile that is effective at Chilling enemies and explodes on colliding with terrain.' ||
      !Array.isArray(definition.statSets) || definition.statSets.length !== 2 ||
      !definition.statSets.some(set => record(set)?.id === 'FrostboltExplosionPlayer') ||
      !definition.statSets.some(set => record(set)?.id === selected.id)) return false;
  const allowed = new Set(['Spell','Projectile','ProjectilesFromUser','Hit','Totemable',
    'Multicastable','Cold','Triggerable','Unleashable','Area','UsableWhileMoving']);
  if (!Array.isArray(definition.types) ||
      !['Spell','Projectile','Hit','Area'].every(type => (definition.types as unknown[]).includes(type)) ||
      definition.types.some(type => typeof type !== 'string' || !allowed.has(type))) return false;
  if (!Array.isArray(selected.levels)) return false;
  const levels = selected.levels.map(record).filter(row => row?.level === level.level);
  if (levels.length !== 1 || !Number.isInteger(level.level)) return false;
  const lines = [...(Array.isArray(selected.staticLines) ? selected.staticLines : []),
    ...(Array.isArray(levels[0]?.statLines) ? levels[0].statLines : [])];
  if (lines.some(line => !Array.isArray(record(line)?.sourceIds))) return false;
  const ids = lines.flatMap(line => record(line)!.sourceIds as unknown[]);
  const expected = ['always_pierce','active_skill_chill_effect_+%_final',
    'spell_minimum_base_cold_damage','spell_maximum_base_cold_damage'];
  return ids.length === expected.length && expected.every(id => ids.includes(id));
}
