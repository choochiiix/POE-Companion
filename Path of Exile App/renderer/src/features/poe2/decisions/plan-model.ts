import type { Goals } from './goals.ts';
import type { Encounter } from './compare.ts';

export type PlanContext = {
  encounter: Encounter;
  goals: Goals;
  protectInteractions?: boolean;
};

export function decisionPlanContextIsStale(
  plan: PlanContext, baseline: string, build: Record<string, unknown>, encounter: Encounter,
  goals: Goals, protectedNow: boolean,
) {
  return baseline !== JSON.stringify(build) || JSON.stringify(plan.encounter) !== JSON.stringify(encounter) ||
    JSON.stringify(plan.goals) !== JSON.stringify(goals) ||
    (plan.protectInteractions ?? false) !== protectedNow;
}
