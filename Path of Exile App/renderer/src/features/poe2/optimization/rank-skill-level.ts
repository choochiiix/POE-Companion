import { comparisonGate, evaluateBuild, evaluateBuildMetricEligibility } from '../evaluation.ts';
import { resolveSelectedSkillGroup, resolveSkillGroupDefinition, skillGroupPersistent } from '../selected-skill-group.ts';
import type { Build } from '../platform.ts';
import type { Poe2CalculationData } from '../calculations-adapter.ts';

type Encounter = { penalty?: Parameters<typeof evaluateBuild>[2]; enemy?: Parameters<typeof evaluateBuild>[3];
  incomingHit?: Parameters<typeof evaluateBuild>[4]; enemyContext?: Parameters<typeof evaluateBuild>[5] };
export type SkillLevelResult =
  | { increase: number; level: number; status: 'ranked'; rank: number; dps: number; delta: number }
  | { increase: number; status: 'denied'; reasons: string[] };
const record = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const records = (x: unknown): Record<string, unknown>[] => Array.isArray(x) ? x.filter(record) : [];

/** Compare the selected socketed gem at its current level and up to three added levels. */
export function rankSkillLevels(build: Build, data: Poe2CalculationData, budget: number,
  encounter: Encounter = {}): SkillLevelResult[] {
  if (!Number.isSafeInteger(budget) || budget < 0 || budget > 3) throw new RangeError('Skill level budget must be an integer from 0 to 3.');
  const increments = Array.from({ length: budget + 1 }, (_, i) => i);
  const denyAll = (reason: string): SkillLevelResult[] => increments.map(increase => ({ increase, status: 'denied', reasons: [reason] }));
  const validSet = (value: unknown) => value === 1 || value === 2 || value === 3;
  if (build.weaponSet !== undefined && !validSet(build.weaponSet)) return denyAll('Invalid explicit character weapon set.');
  const weaponSet = build.weaponSet === 2 || build.weaponSet === 3 ? build.weaponSet : 1;
  if (!Array.isArray(build.poe2Skills)) return denyAll('Selected skill group is missing.');
  if (build.poe2Skills.some(row => record(row) && row.weaponSet !== undefined && !validSet(row.weaponSet)))
    return denyAll('Invalid explicit skill group weapon set.');
  const group = resolveSelectedSkillGroup(build.poe2Skills, weaponSet);
  if (!group) return denyAll('Selected active skill group is missing or ambiguous.');
  const index = build.poe2Skills.indexOf(group);
  const { gem, definition } = resolveSkillGroupDefinition(group, data.skills);
  if (!gem || gem.kind !== 'active' || gem.gemType !== 'active' || gem.selectable !== true ||
      !definition || definition.manuallyCasted !== true || skillGroupPersistent(group, data.skills))
    return denyAll('A selectable, manually cast, nonpersistent socketed active gem is required.');
  const level = group.level;
  if (typeof level !== 'number' || !Number.isSafeInteger(level) || level < 1 ||
      typeof gem.maxLevel !== 'number' || !Number.isSafeInteger(gem.maxLevel) || gem.maxLevel < level)
    return denyAll('Gem level or pinned maximum is unavailable.');
  const sets = records(definition.statSets);
  const part = group.skillPart;
  if (part !== undefined && (typeof part !== 'number' || !Number.isSafeInteger(part) || part < 1)) return denyAll('Skill part is invalid.');
  if (group.statSetId !== undefined && (typeof group.statSetId !== 'string' || !group.statSetId)) return denyAll('Pinned stat set is invalid.');
  const matches = typeof group.statSetId === 'string' ? sets.filter(row => row.id === group.statSetId) : [];
  if (group.statSetId !== undefined && matches.length !== 1) return denyAll('Pinned stat set is unavailable or ambiguous.');
  const statSet = group.statSetId !== undefined ? matches[0] : sets[(part as number | undefined ?? 1) - 1];
  if (!statSet || typeof statSet.id !== 'string' || (part !== undefined && sets[(part as number) - 1] !== statSet))
    return denyAll('Pinned stat set or part is unavailable or inconsistent.');
  const levels = records(statSet.levels);
  if (levels.filter(row => row.level === level).length !== 1) return denyAll('Pinned baseline level row is unavailable or ambiguous.');
  let before: ReturnType<typeof evaluateBuild>;
  try { before = evaluateBuild(build, data, encounter.penalty, encounter.enemy, encounter.incomingHit, encounter.enemyContext); }
  catch (e) { return denyAll(`Baseline evaluation failed: ${String(e)}`); }
  const baseEligibility = evaluateBuildMetricEligibility(before, 'offence.dps');
  const baseDps = before.result.offence?.dps;
  const results: SkillLevelResult[] = increments.map(increase => {
    const denied = (reasons: readonly string[]): SkillLevelResult => ({ increase, status: 'denied', reasons: [...reasons] });
    const candidateLevel = level + increase;
    if (candidateLevel > (gem.maxLevel as number) || levels.filter(row => row.level === candidateLevel).length !== 1)
      return denied(['Pinned level row or gem cap does not permit this increase.']);
    if (baseEligibility.status !== 'eligible') return denied(baseEligibility.reasons);
    if (typeof baseDps !== 'number' || !Number.isFinite(baseDps)) return denied(['Baseline DPS is unavailable or nonfinite.']);
    try {
      const skills = [...build.poe2Skills as unknown[]];
      skills[index] = { ...group, level: candidateLevel };
      const next = { ...build, poe2Skills: skills };
      const after = increase === 0 ? before : evaluateBuild(next, data, encounter.penalty, encounter.enemy, encounter.incomingHit, encounter.enemyContext);
      const eligibility = evaluateBuildMetricEligibility(after, 'offence.dps');
      if (eligibility.status !== 'eligible') return denied(eligibility.reasons);
      if (!comparisonGate(build, next, before, after).canCompareMetric('offence.dps')) return denied(['DPS comparison context is not comparable.']);
      const dps = after.result.offence?.dps;
      if (typeof dps !== 'number' || !Number.isFinite(dps) || !Number.isFinite(dps - baseDps)) return denied(['DPS or delta is unavailable or nonfinite.']);
      return { increase, level: candidateLevel, status: 'ranked', rank: 0, dps, delta: dps - baseDps };
    } catch (e) { return denied([`Candidate evaluation failed: ${String(e)}`]); }
  });
  const ranked = results.filter((x): x is Extract<SkillLevelResult, { status: 'ranked' }> => x.status === 'ranked')
    .sort((a, b) => a.dps === b.dps ? a.increase - b.increase : a.dps > b.dps ? -1 : 1);
  ranked.forEach((row, i) => { row.rank = i + 1; });
  return [...ranked, ...results.filter(row => row.status === 'denied')];
}
