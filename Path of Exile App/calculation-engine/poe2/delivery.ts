import { effectivePoe2CooldownSeconds } from './cooldown.ts';

type Row = Record<string, unknown>;
const timingLabels = {
  base_skill_detonation_time: 'Detonation delay',
  base_remnant_duration_ms: 'Remnant lifetime',
  base_skill_seal_gain_interval_ms: 'Seal interval',
  base_cooldown_modifiable_repeat_interval_ms: 'Repeat interval',
  base_secondary_cooldown_modifiable_repeat_interval_ms: 'Secondary repeat interval',
} as const;
export interface TimingTerm {
  id: string;
  label: string;
  rawMs: number;
  seconds: number;
  quality?: number;
  coefficient?: number;
  increasedRecovery?: number;
  storedUses?: number;
}
export function baseTimingTerm(line: Row | undefined): TimingTerm | undefined {
  const ids = line?.sourceIds;
  if (!Array.isArray(ids) || ids.length !== 1 || typeof ids[0] !== 'string' ||
      !Object.hasOwn(timingLabels, ids[0])) return;
  const id = ids[0] as keyof typeof timingLabels;
  const rawMs = (line?.valuesById as Row | undefined)?.[id];
  if (typeof rawMs !== 'number' || !Number.isSafeInteger(rawMs) || rawMs <= 0) return;
  return { id, label: timingLabels[id], rawMs, seconds: rawMs / 1000 };
}

const cooldownStat = 'base_cooldown_speed_+%';
export function cooldownQuality(line: Row | undefined, quality: number): number | undefined {
  const raw = (line?.valuesById as Row | undefined)?.[cooldownStat];
  if (!Array.isArray(line?.sourceIds) || line.sourceIds.length !== 1 || line.sourceIds[0] !== cooldownStat ||
      line.text !== '{base_cooldown_speed_+%}% increased Cooldown Recovery Rate' ||
      typeof raw !== 'number' || !Number.isSafeInteger(raw) || raw < 0 ||
      !Number.isSafeInteger(quality) || quality < 0 || !Number.isSafeInteger(raw * quality)) return;
  return Math.trunc(raw * quality / 1000);
}

/** Base recharge excludes external recovery and bypass effects. Stored uses
 * affect the initial burst and tick rounding, never the sustained multiplier. */
export function rechargeTerm(line: Row | undefined, row: Row, quality: number): TimingTerm | undefined {
  const increasedRecovery = cooldownQuality(line, quality);
  const { cooldownMs: rawMs, storedUses } = row;
  if (increasedRecovery === undefined || typeof rawMs !== 'number' || !Number.isSafeInteger(rawMs) || rawMs <= 0 ||
      typeof storedUses !== 'number' || !Number.isSafeInteger(storedUses) || storedUses < 1 ||
      row.cooldownBypassType !== undefined) return;
  return { id: cooldownStat, label: 'Recharge with gem quality', rawMs, storedUses, quality,
    coefficient: (line!.valuesById as Record<string, number>)[cooldownStat]!, increasedRecovery,
    seconds: effectivePoe2CooldownSeconds(rawMs / 1000, storedUses, increasedRecovery) };
}

export function componentTiming(set: Row, row: Row, quality: number): TimingTerm[] {
  const timings: TimingTerm[] = [];
  for (const line of [...(Array.isArray(set.staticLines) ? set.staticLines : []),
    ...(Array.isArray(row.statLines) ? row.statLines : [])]) {
    const term = baseTimingTerm(line);
    if (term) timings.push(term);
  }
  const qualityLines = Array.isArray(set.qualityLines) ? set.qualityLines : [];
  for (const line of qualityLines) {
    const term = rechargeTerm(line, row, quality);
    if (term) timings.push(term);
  }
  return timings.filter(term => timings.filter(other => other.id === term.id).length === 1);
}

export interface HitDelivery {
  averageHit: number;
  hitsPerUse: number;
  damagePerUse: number;
  usesPerSecond: number | null;
  scenarioDps: number | null;
}

export function validatedHits(hits: unknown, maximum: unknown): number | undefined {
  return typeof hits === 'number' && Number.isSafeInteger(hits) && hits > 0 &&
    typeof maximum === 'number' && Number.isSafeInteger(maximum) && hits <= maximum ? hits : undefined;
}

/** Expected damage on one target for a verified component. The caller owns
 * the delivery bound and the action rate. Missing observations stay missing. */
export function hitDelivery(averageHit: number, rate: number | null, hits: number | undefined,
  maximum = Number.MAX_SAFE_INTEGER): HitDelivery | undefined {
  if (!Number.isFinite(averageHit) || averageHit < 0 ||
      hits === undefined || validatedHits(hits, maximum) === undefined ||
      (rate !== null && (!Number.isFinite(rate) || rate < 0))) return;
  const damagePerUse = averageHit * hits;
  const scenarioDps = rate === null ? null : averageHit * rate * hits;
  if (!Number.isFinite(damagePerUse) || (scenarioDps !== null && !Number.isFinite(scenarioDps))) return;
  return { averageHit, hitsPerUse: hits, damagePerUse, usesPerSecond: rate, scenarioDps };
}
