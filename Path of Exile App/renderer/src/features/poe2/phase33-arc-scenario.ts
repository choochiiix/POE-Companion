type Row = Record<string, unknown>;
const record = (value: unknown): Row | undefined =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Row : undefined;

/** First Arc hit against an isolated target. No other enemy exists to
 * receive a chain. The source's infusion modifier is more hit damage. */
export function reviewedArcFirstHit(
  definition: Row, selected: Row, level: Row,
  context?: { isolatedTarget?: boolean; lightningInfusion?: boolean },
): { moreDamageMultiplier: number } | undefined {
  if (context?.isolatedTarget !== true || typeof context.lightningInfusion !== 'boolean' ||
      definition.id !== 'projectile_arc' || selected.id !== 'ArcPlayer' ||
      definition.description !== 'An arc of Lightning stretches from the caster to a targeted enemy and Chains on to other nearby enemies. Consumes a Lightning Infusion if possible to deal more damage and Chain further.' ||
      !Array.isArray(definition.statSets) || definition.statSets.length !== 1 ||
      record(definition.statSets[0])?.id !== selected.id) return undefined;
  const types = definition.types;
  const allowed = new Set(['Spell','Projectile','Hit','Totemable','Chains','Multicastable',
    'Triggerable','Lightning','Unleashable','Invokable','UsableWhileMoving','ConsumesInfusion']);
  if (!Array.isArray(types) || !['Spell','Hit','Chains','ConsumesInfusion'].every(t => types.includes(t)) ||
      types.some(t => typeof t !== 'string' || !allowed.has(t)) || !Array.isArray(selected.levels))
    return undefined;
  const rows = selected.levels.map(record).filter(row => row?.level === level.level);
  if (!Number.isInteger(level.level) || rows.length !== 1) return undefined;
  const lines = [...(Array.isArray(selected.staticLines) ? selected.staticLines : []),
    ...(Array.isArray(rows[0]?.statLines) ? rows[0].statLines : [])];
  if (lines.some(line => !Array.isArray(record(line)?.sourceIds))) return undefined;
  const ids = lines.flatMap(line => record(line)!.sourceIds as unknown[]);
  const expected = ['arc_chains_gained_from_infusion_consumption',
    'arc_damage_+%_final_from_infusion_consumption','shock_effect_+%','number_of_chains',
    'spell_minimum_base_lightning_damage','spell_maximum_base_lightning_damage'];
  if (ids.length !== expected.length || !expected.every(id => ids.includes(id))) return undefined;
  const bonus = lines.map(record).find(line =>
    (line?.sourceIds as unknown[]).includes('arc_damage_+%_final_from_infusion_consumption'));
  const value = record(bonus?.valuesById)?.['arc_damage_+%_final_from_infusion_consumption'];
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return undefined;
  return { moreDamageMultiplier: context.lightningInfusion ? 1 + value / 100 : 1 };
}
