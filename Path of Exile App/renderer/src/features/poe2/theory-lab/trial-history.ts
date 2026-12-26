import type { Build } from '../platform.ts';

import type { IsolatedTriggerPlan } from '../discovery/trigger-plan.ts';

export type Step = { label: string; build: Build; trigger?: IsolatedTriggerPlan };
export type TrialHistory = { base: Build; steps: Step[]; cursor: number };

/** Preserve step zero as the immutable comparison baseline. Appending after an
 * undo branches the session and discards only the abandoned future steps. */
export function appendTrialStep<T extends TrialHistory>(previous: T, step: Step): T {
  const last = previous.steps[previous.cursor]!;
  if (
    JSON.stringify(step.build) === JSON.stringify(last.build) &&
    JSON.stringify(step.trigger) === JSON.stringify(last.trigger)
  )
    return previous;
  const steps = [...previous.steps.slice(0, previous.cursor + 1), step];
  if (steps.length > 30) steps.splice(1, steps.length - 30);
  return { ...previous, steps, cursor: steps.length - 1 };
}

export function moveTrial<T extends TrialHistory>(trial: T, by: 1 | -1): T {
  return { ...trial, cursor: Math.min(trial.steps.length - 1, Math.max(0, trial.cursor + by)) };
}
