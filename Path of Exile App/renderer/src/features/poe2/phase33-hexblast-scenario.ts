type Row = Record<string, unknown>;
const record = (value: unknown): Row | undefined =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Row : undefined;

/** Exact pinned quality stat, in the same units as the static conditional bonus. */
export function hexblastQualityBonus(selected: Row, quality: number): number | undefined {
  const id = 'hexblast_damage_+%_final_while_curse_is_50%_expired';
  const lines = selected.qualityLines;
  if (selected.id !== 'HexblastPlayer' || !Number.isSafeInteger(quality) || quality < 0 ||
      !Array.isArray(lines) || lines.length !== 1) return undefined;
  const line = record(lines[0]);
  const ids = line?.sourceIds;
  const raw = record(line?.valuesById)?.[id];
  if (!Array.isArray(ids) || ids.length !== 1 || ids[0] !== id ||
      line?.text !== 'Deals {hexblast_damage_+%_final_while_curse_is_50%_expired}% more damage if at least 50% of\nremoved Curse duration had expired' ||
      typeof raw !== 'number' || raw < 0 || !Number.isSafeInteger(raw * quality)) return undefined;
  return Math.trunc(raw * quality / 1000);
}

/** One curse on one target, reapplied before every cast. Hexblast removes the
 * curse, so sustained use requires explicit reapplication. */
export function reviewedHexblastHit(
  definition: Row, selected: Row, level: Row,
  context?: { isolatedTarget?: boolean; curseReappliedEachUse?: boolean;
    curseExpiredFraction?: number; quality?: number },
): { moreDamageMultiplier: number } | undefined {
  const fraction = context?.curseExpiredFraction;
  if (context?.isolatedTarget !== true || context.curseReappliedEachUse !== true ||
      typeof context.quality !== 'number' || hexblastQualityBonus(selected, context.quality) === undefined || typeof fraction !== 'number' || !Number.isFinite(fraction) ||
      fraction < 0 || fraction >= 1 || definition.id !== 'hexblast' || selected.id !== 'HexblastPlayer' ||
      definition.description !== 'Detonate a Curse on every enemy in an area, causing explosions of Chaos damage but removing the Curse. The explosions are larger and more damaging from Curses for which at least half of the duration has expired.' ||
      !Array.isArray(definition.statSets) || definition.statSets.length !== 1 ||
      record(definition.statSets[0])?.id !== selected.id || !Array.isArray(selected.levels)) return undefined;
  const allowed = new Set(['Spell','Hit','Area','Chaos','Totemable','Multicastable','Triggerable',
    'Unleashable','AreaSpell','Cascadable','UsableWhileMoving']);
  if (!Array.isArray(definition.types) || !['Spell','Hit','Area'].every(t => (definition.types as unknown[]).includes(t)) ||
      definition.types.some(t => typeof t !== 'string' || !allowed.has(t))) return undefined;
  const rows = selected.levels.map(record).filter(row => row?.level === level.level);
  if (!Number.isInteger(level.level) || rows.length !== 1) return undefined;
  const lines = [...(Array.isArray(selected.staticLines) ? selected.staticLines : []),
    ...(Array.isArray(rows[0]?.statLines) ? rows[0].statLines : [])];
  if (lines.some(line => !Array.isArray(record(line)?.sourceIds))) return undefined;
  const ids = lines.flatMap(line => record(line)!.sourceIds as unknown[]);
  const bonusId = 'hexblast_damage_+%_final_while_curse_is_50%_expired';
  const expected = ['active_skill_base_area_of_effect_radius','active_skill_base_secondary_area_of_effect_radius',
    'hexblast_area_of_effect_+%_final_while_curse_is_50%_expired', bonusId,
    'hexblast_maximum_number_of_explosions','spell_minimum_base_chaos_damage','spell_maximum_base_chaos_damage'];
  if (ids.length !== expected.length || !expected.every(id => ids.includes(id))) return undefined;
  const bonus = lines.map(record).find(line => (line?.sourceIds as unknown[]).includes(bonusId));
  const value = record(bonus?.valuesById)?.[bonusId];
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return undefined;
  return { moreDamageMultiplier: fraction >= 0.5 ? 1 + (value + hexblastQualityBonus(selected, context.quality)!) / 100 : 1 };
}
