import type { Build } from '../platform.ts';
import type { SkillsSnapshot } from '../skills-types.ts';
import { evaluateBuild } from '../evaluation.ts';

export function reservation(build: Build, data: SkillsSnapshot): { used: number | null; unknown: string[] } {
  const result = evaluateBuild(build, { skills: data }).result.reservation;
  return {
    used: result.used.value,
    unknown: result.groups.filter(group => group.cost === null)
      .map(group => `${group.name ?? group.skillId}: ${group.reason ?? 'reservation is unresolved'}`),
  };
}
