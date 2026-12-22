import { equipmentPatch, getEquippedItem, isRecord, itemEligibleForSlot, itemStableId, type Poe2ItemRecord } from '../character-model.ts';
import { comparisonGate, evaluateBuild, evaluateBuildMetricEligibility } from '../evaluation.ts';
import type { Build } from '../platform.ts';
import type { Poe2CalculationData } from '../calculations-adapter.ts';

/** Maximum number of independent replacements evaluated in one request. */
export const MAX_RING_CANDIDATES = 100;
const METRIC = 'resources.life';
type Encounter = {
  penalty?: Parameters<typeof evaluateBuild>[2];
  enemy?: Parameters<typeof evaluateBuild>[3];
  incomingHit?: Parameters<typeof evaluateBuild>[4];
  enemyContext?: Parameters<typeof evaluateBuild>[5];
};
export type RingCandidate = { id: string; slot: 'ring-one' | 'ring-two'; item: Poe2ItemRecord };
export type RingRank =
  | { id: string; index: number; status: 'ranked'; rank: number; life: number; delta: number }
  | { id: string; index: number; status: 'denied'; reasons: string[] };

function hasNonfinite(value: unknown, seen = new WeakSet<object>()): boolean {
  if (typeof value === 'number') return !Number.isFinite(value);
  if (!value || typeof value !== 'object') return false;
  if (seen.has(value)) return false;
  seen.add(value);
  return Object.values(value).some(entry => hasNonfinite(entry, seen));
}

/** Rank explicit ring replacements by canonical Life. No candidate is applied to another.
 * A request over MAX_RING_CANDIDATES is rejected before evaluation, never truncated.
 * The optional encounter is shared by baseline and every candidate.
 */
export function rankEquipmentLife(build: Build, data: Poe2CalculationData,
  candidates: readonly RingCandidate[], encounter: Encounter = {}): RingRank[] {
  if (candidates.length > MAX_RING_CANDIDATES) throw new RangeError(`At most ${MAX_RING_CANDIDATES} ring candidates are allowed.`);
  const denyAll = (reason: string): RingRank[] => candidates.map((candidate, index) =>
    ({ id: candidate.id, index, status: 'denied', reasons: [reason] }));
  if (hasNonfinite(build) || hasNonfinite(encounter)) return denyAll('Baseline or encounter contains a nonfinite value.');
  let before: ReturnType<typeof evaluateBuild>;
  try {
    before = evaluateBuild(build, data, encounter.penalty, encounter.enemy, encounter.incomingHit, encounter.enemyContext);
  } catch (error) {
    return denyAll(`Baseline evaluation failed: ${String(error)}`);
  }
  const baselineEligibility = evaluateBuildMetricEligibility(before, METRIC);
  const baselineLife = before.result.resources.life.value;
  const rows: RingRank[] = candidates.map((candidate, index) => {
    const denied = (reasons: readonly string[]): RingRank => ({ id: candidate.id, index, status: 'denied', reasons: [...reasons] });
    if (hasNonfinite(candidate)) return denied(['Candidate contains a nonfinite value.']);
    if ((candidate.slot !== 'ring-one' && candidate.slot !== 'ring-two') || !candidate.item || typeof candidate.item !== 'object' || !itemEligibleForSlot(candidate.item, candidate.slot))
      return denied(['Candidate is not legal for the requested ring slot.']);
    const stableId = itemStableId(candidate.item);
    const baseId = candidate.item.baseId ?? stableId;
    const catalog = isRecord(data.items) ? data.items : {};
    const bases = Array.isArray(catalog.bases) ? catalog.bases.filter(isRecord) : [];
    const uniques = Array.isArray(catalog.uniques) ? catalog.uniques.filter(isRecord) : [];
    const matches = bases.filter(row => row.id === baseId);
    if (!stableId || typeof baseId !== 'string' || !baseId || matches.length !== 1 ||
        !Array.isArray(matches[0].allowedSlots) || !matches[0].allowedSlots.includes(candidate.slot))
      return denied(['Candidate identity or pinned catalog slot legality is not established.']);
    const canonicalBase = matches[0];
    if (candidate.item.itemClass !== undefined &&
        (typeof canonicalBase.itemClass !== 'string' || candidate.item.itemClass !== canonicalBase.itemClass))
      return denied(['Candidate item class does not match its pinned catalog base.']);
    const uniqueMatches = uniques.filter(row => row.id === stableId);
    const uniqueRarity = typeof candidate.item.rarity === 'string' && candidate.item.rarity.toLowerCase() === 'unique';
    if (uniqueRarity || uniqueMatches.length) {
      const unique = uniqueMatches[0];
      if (!uniqueRarity || uniqueMatches.length !== 1 || unique.baseId !== baseId ||
          unique.itemClass !== canonicalBase.itemClass || !Array.isArray(unique.allowedSlots) ||
          !unique.allowedSlots.includes(candidate.slot))
        return denied(['Unique identity or its pinned catalog base and slot pairing is not established.']);
    }
    if (baselineEligibility.status !== 'eligible') return denied(baselineEligibility.reasons);
    if (typeof baselineLife !== 'number' || !Number.isFinite(baselineLife)) return denied(['Baseline Life is nonfinite or unavailable.']);
    try {
      const next = { ...build, ...equipmentPatch(build, candidate.slot, 1, candidate.item) };
      const equipped = getEquippedItem(next, candidate.slot, 1);
      if (!equipped || itemStableId(equipped) !== stableId || equipped.baseId !== baseId)
        return denied(['Candidate replacement was not applied to the requested slot.']);
      const after = evaluateBuild(next, data, encounter.penalty, encounter.enemy, encounter.incomingHit, encounter.enemyContext);
      const eligibility = evaluateBuildMetricEligibility(after, METRIC);
      if (eligibility.status !== 'eligible') return denied(eligibility.reasons);
      if (!comparisonGate(build, next, before, after).canCompareMetric(METRIC))
        return denied(['Life comparison context or encounter does not match.']);
      const life = after.result.resources.life.value;
      if (typeof life !== 'number' || !Number.isFinite(life) || !Number.isFinite(life - baselineLife))
        return denied(['Candidate Life or delta is nonfinite or unavailable.']);
      return { id: candidate.id, index, status: 'ranked', rank: 0, life, delta: life - baselineLife };
    } catch (error) {
      return denied([`Candidate evaluation failed: ${String(error)}`]);
    }
  });
  const ranked = rows.filter((row): row is Extract<RingRank, { status: 'ranked' }> => row.status === 'ranked')
    .sort((a, b) => a.life === b.life ? a.index - b.index : a.life > b.life ? -1 : 1);
  ranked.forEach((row, index) => { row.rank = index + 1; });
  return [...ranked, ...rows.filter(row => row.status === 'denied')];
}
