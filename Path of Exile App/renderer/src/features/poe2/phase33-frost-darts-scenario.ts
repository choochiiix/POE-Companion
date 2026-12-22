type Row = Record<string, unknown>;

function row(value: unknown): Row | undefined {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Row : undefined;
}

/** Uninfused darts hitting an unchilled, unfrozen target cannot create ice chunks. */
export function reviewedFrostDartsHits(definition: Row, selected: Row, level: Row,
  context: { skillInfusion?: unknown; projectileHits?: unknown; quality?: unknown; targetChilled?: unknown; targetFrozen?: unknown },
): number | undefined {
  if (definition.id !== 'frost_darts' || selected.id !== 'FrostDartsPlayer' ||
      definition.description !== 'Conjures a number of icy Projectiles that launch towards the target. Projectiles that Hit a Chilled or Frozen target create chunks of ice that deal additional damage on impacting the ground. Consumes a Cold Infusion if possible to cause each Projectile to lodge into the enemy then explode.' ||
      context.skillInfusion !== 'none' || context.quality !== 0 ||
      context.targetChilled !== false || context.targetFrozen !== false) return undefined;
  const flags = ['Spell','Hit','Cold','Projectile','Unleashable','UsableWhileMoving','Triggerable','Area','Totemable','ConsumesInfusion'];
  if (!Array.isArray(definition.types) || definition.types.length !== flags.length ||
      !flags.every(flag => (definition.types as unknown[]).includes(flag)) ||
      !Array.isArray(definition.statSets) || definition.statSets.length !== 3 ||
      !['FrostDartsPlayer','FrostDartsExplodePlayer','FrostDartsIceMortarPlayer'].every(id =>
        (definition.statSets as Row[]).some(set => set.id === id)) ||
      !Array.isArray(selected.staticLines) || selected.staticLines.length !== 2 ||
      !Array.isArray(level.statLines) || level.statLines.length !== 1) return undefined;
  const count = selected.staticLines.map(row).find(line =>
    Array.isArray(line?.sourceIds) && line.sourceIds.length === 1 && line.sourceIds[0] === 'base_number_of_projectiles');
  const maximum = row(count?.valuesById)?.base_number_of_projectiles;
  const prevent = selected.staticLines.map(row).find(line =>
    Array.isArray(line?.sourceIds) && line.sourceIds.length === 1 && line.sourceIds[0] === 'never_freeze_or_chill');
  const range = row(level.statLines[0])?.sourceIds;
  const hits = context.projectileHits;
  return typeof maximum === 'number' && Number.isSafeInteger(maximum) && maximum >= 1 &&
    row(prevent?.valuesById)?.never_freeze_or_chill === 1 &&
    Array.isArray(range) && range.length === 2 &&
    range.includes('spell_minimum_base_cold_damage') && range.includes('spell_maximum_base_cold_damage') &&
    typeof hits === 'number' && Number.isSafeInteger(hits) && hits >= 1 && hits <= maximum ? hits : undefined;
}
