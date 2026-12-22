import { resolveQualityHitEffect } from './support-quality-effects.ts';
import { resolveQualityReservationEfficiency } from './support-quality-effects.ts';
import { resolveActiveQualityGainAsClauses } from './phase33-active-quality-rules.ts';

type HitEffect = NonNullable<ReturnType<typeof resolveQualityHitEffect>>;
type GainEffect = Omit<NonNullable<ReturnType<typeof resolveActiveQualityGainAsClauses>>[number], 'sourceId'>;
type AdditionalEffect =
  | { sourceId: string; kind: 'hit'; effect: HitEffect }
  | { sourceId: string; kind: 'gain'; effect: GainEffect };

/**
 * Resolve additional quality lines for an independently verified allocated
 * Advanced Thaumaturgy. The caller must keep unresolved lines visible and
 * combine ordinary and additional values of the same source stat.
 */
export function resolveAdditionalActiveQuality(
  lines: unknown, quality: number, context?: { skillId?: string; targetOnFullLife?: boolean; recognizeOnly?: boolean },
): { effects: AdditionalEffect[]; unresolved: number } {
  if (!Number.isSafeInteger(quality) || quality < 0) return { effects: [], unresolved: 1 };
  if (quality === 0) return { effects: [], unresolved: 0 };
  if (!Array.isArray(lines)) return { effects: [], unresolved: 1 };
  const effects: AdditionalEffect[] = [];
  let unresolved = 0;
  for (const value of lines) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) { unresolved++; continue; }
    const line = value as { sourceIds?: unknown; text?: unknown; valuesById?: unknown };
    const ids = line.sourceIds;
    if (!Array.isArray(ids) || ids.length === 0 || ids.some(id => typeof id !== 'string')) { unresolved++; continue; }
    const flickerId = 'active_skill_damage_+%_final_against_enemies_on_full_life';
    const raw = line.valuesById && typeof line.valuesById === 'object'
      ? (line.valuesById as Record<string, unknown>)[flickerId] : undefined;
    if (context?.skillId === 'Metadata/Items/Gems/SkillGemFlickerStrike' && ids.length === 1 && ids[0] === flickerId &&
        line.text === '{active_skill_damage_+%_final_against_enemies_on_full_life}% more Damage with Hits against Enemies that are on Full Life' &&
        typeof raw === 'number' && raw >= 0 && Number.isSafeInteger(raw * quality)) {
      // Recognition checks the source without asserting an encounter state or emitting a modifier.
      if (context.recognizeOnly) continue;
      const value = Math.trunc(raw * quality / 1000);
      if (value === 0 || context.targetOnFullLife === false || context.targetOnFullLife === true) {
        effects.push({ sourceId: flickerId, kind: 'hit', effect: { stat: 'damage', kind: 'MORE',
          value: context.targetOnFullLife === true ? value : 0 } });
      } else unresolved++;
      continue;
    }
    const hit = ids.length === 1 ? resolveQualityHitEffect(line, quality) : undefined;
    if (hit) { effects.push({ sourceId: ids[0], kind: 'hit', effect: hit }); continue; }
    const gain = resolveActiveQualityGainAsClauses(line, quality);
    if (gain) { for (const { sourceId, ...effect } of gain) effects.push({ sourceId, kind: 'gain', effect }); continue; }
    unresolved++;
  }
  return { effects, unresolved };
}

/**
 * Additional reservation efficiency belongs to the reserving skill. Other
 * source lines remain unresolved because a persistent skill can affect allies
 * or the player as well as its own reservation.
 */
export function resolveAdditionalReservationQuality(
  lines: unknown, quality: number,
): { efficiency: number; spiritEfficiency: number; unresolved: number } {
  if (!Number.isSafeInteger(quality) || quality < 0) return { efficiency: 0, spiritEfficiency: 0, unresolved: 1 };
  if (quality === 0) return { efficiency: 0, spiritEfficiency: 0, unresolved: 0 };
  if (!Array.isArray(lines)) return { efficiency: 0, spiritEfficiency: 0, unresolved: 1 };
  let efficiency = 0;
  let spiritEfficiency = 0;
  let unresolved = 0;
  const spiritId = 'base_spirit_reservation_efficiency_+%';
  for (const value of lines) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) { unresolved++; continue; }
    const line = value as { sourceIds?: unknown; text?: unknown; valuesById?: unknown };
    const generic = resolveQualityReservationEfficiency(line, quality);
    if (generic !== undefined) { efficiency += generic; continue; }
    const ids = line.sourceIds;
    const values = line.valuesById;
    const raw = values && typeof values === 'object' ? (values as Record<string, unknown>)[spiritId] : undefined;
    if (Array.isArray(ids) && ids.length === 1 && ids[0] === spiritId &&
        typeof line.text === 'string' &&
        line.text.toLowerCase() === `{${spiritId}}% increased Spirit Reservation Efficiency`.toLowerCase() &&
        typeof raw === 'number' && raw >= 0 && Number.isSafeInteger(raw * quality)) {
      spiritEfficiency += Math.trunc(raw * quality / 1000);
    } else unresolved++;
  }
  return { efficiency, spiritEfficiency, unresolved };
}
