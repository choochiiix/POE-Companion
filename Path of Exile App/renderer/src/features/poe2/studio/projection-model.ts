import type { Poe2ItemRequirementInput, Poe2RequirementResult } from '../../../../../calculation-engine/poe2/model.ts';
import type { Build } from '../platform.ts';
import { validateBuild } from '../platform.ts';
import { summarizeMilestoneTransitions } from '../intelligence/milestone-transition.ts';

export type ProjectionOptions = { gear: boolean; skills: boolean };

export function projectedBuild(base: Build, level: number, donor?: Build, options: ProjectionOptions = { gear: false, skills: false }) {
  if (!Number.isInteger(level) || level < 1 || level > 100) throw new TypeError('Projection level must be 1–100.');
  const next: Build = { ...base, level };
  const keys = [...(options.gear ? ['equipment', 'weaponSets'] : []), ...(options.skills ? ['poe2Skills'] : [])];
  if (donor) for (const key of keys) {
    if (Object.hasOwn(donor, key)) next[key] = donor[key];
    else delete next[key];
  }
  return validateBuild(next);
}

export function projectionTransition(before: Build, after: Build, current: number, target: number) {
  return summarizeMilestoneTransitions([
    { id: 'current', name: 'Current', level: current, build: before },
    { id: 'target', name: 'Projection', level: target, build: after },
  ])[0];
}

export function projectionRequirements(inputs: readonly Poe2ItemRequirementInput[], results: readonly Poe2RequirementResult[], level: number) {
  const rows = inputs.map(input => {
    const requiredLevel = typeof input.requiredLevel === 'number' && Number.isInteger(input.requiredLevel) && input.requiredLevel >= 0 ? input.requiredLevel : null;
    const result = results.find(result => result.sourceId === input.sourceId);
    return { input, result, requiredLevel, levelState: requiredLevel === null ? 'unknown' as const : requiredLevel > level ? 'future' as const : 'reached' as const };
  });
  const levels = [...new Set(rows.flatMap(row => row.requiredLevel !== null && row.requiredLevel >= 1 && row.requiredLevel <= 100 ? [row.requiredLevel] : []))].sort((a, b) => a - b);
  return { rows, markers: levels.map(requiredLevel => ({ level: requiredLevel, rows: rows.filter(row => row.requiredLevel === requiredLevel) })),
    reached: rows.filter(row => row.levelState === 'reached').length, future: rows.filter(row => row.levelState === 'future').length, unknown: rows.filter(row => row.levelState === 'unknown').length };
}
