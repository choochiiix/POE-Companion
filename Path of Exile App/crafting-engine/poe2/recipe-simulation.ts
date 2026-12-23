import type { Catalog } from './engine.ts';
import { meets, type Target } from './objective.ts';
import { WorkshopStartError } from './session.ts';
import { prepareRecipe, recipeCosts, recipeSampling, type RecipeRun, type RecipeStop, type SimulationRecipe } from './recipe.ts';

export { MAX_RECIPE_STEPS, MAX_RECIPE_TARGETS, type SimulationRecipe, type SimulationTarget } from './recipe.ts';
export const MAX_RECIPE_TRIALS = 5000;
export type RecipeTrial = {
  readonly seed: number;
  readonly success: boolean;
  readonly preferred: boolean;
  readonly stop?: RecipeStop;
  /** Kept for v1 consumers. Interactive pauses and paid failure outcomes are separate. */
  readonly rejection?: { readonly step: number; readonly reason: string };
  readonly spent: Readonly<Record<string, number>>;
};
export type RecipeSimulation = {
  readonly model: 'uniform-eligible-id' | 'workshop';
  readonly trials: readonly RecipeTrial[];
  readonly successes: number;
  readonly completed: number;
  readonly rejected: number;
  readonly failed: number;
  readonly unavailable: number;
  readonly preferred: number;
  readonly sampling: readonly string[];
  readonly meanSpend: Readonly<Record<string, number>>;
  readonly spend: readonly {
    readonly id: string; readonly minimum: number; readonly maximum: number;
    readonly median: number; readonly mean: number; readonly total: number;
  }[];
};

export function recipeTrialSeed(seed: number, index: number): number {
  return (seed + Math.imul(index, 0x9e3779b1)) >>> 0;
}

export function summarizeTrials(recipe: SimulationRecipe, trials: readonly RecipeTrial[]): RecipeSimulation {
  if (!trials.length) throw Error('At least one trial is required for a summary.');
  const totals = new Map<string, number>();
  for (const id of recipe.steps.flatMap(recipeCosts)) totals.set(id, 0);
  for (const { spent } of trials) {
    for (const [id, n] of Object.entries(spent)) totals.set(id, (totals.get(id) ?? 0) + n);
  }
  return {
    model: recipe.version === 2 ? 'workshop' : 'uniform-eligible-id',
    trials,
    successes: trials.filter(t => t.success).length,
    completed: trials.filter(t => !t.stop).length,
    rejected: trials.filter(t => t.stop?.kind === 'rejected').length,
    failed: trials.filter(t => t.stop?.kind === 'failed').length,
    unavailable: trials.filter(t => t.stop?.kind === 'choice').length,
    preferred: trials.filter(t => t.preferred).length,
    sampling: recipeSampling(recipe),
    spend: [...totals].map(([id, total]) => {
      const values = trials.map(row => row.spent[id] ?? 0).sort((a, b) => a - b);
      const middle = Math.floor(values.length / 2);
      const median = values.length % 2 === 1 ? values[middle]! : (values[middle - 1]! + values[middle]!) / 2;
      return { id, minimum: values[0]!, maximum: values.at(-1)!, median, mean: total / values.length, total };
    }),
    meanSpend: Object.fromEntries([...totals].map(([id, count]) => [id, count / trials.length])),
  };
}

/** The UI and worker use the same seeded session. Prepare indexes and validate once per batch. */
export function prepareTrials(catalog: Catalog, recipe: SimulationRecipe) {
  const run = prepareRecipe(catalog, recipe);
  const targets = (priority: string): Target[] => recipe.targets.filter(t => t.priority === priority)
    .map(t => recipe.anyTier ? { statId: t.statId, minimum: t.minimum } : t);
  const required = targets('Required');
  if (!required.length && (recipe.version !== 2 || !recipe.steps.length))
    throw new Error('A recorded operation or at least one required target is needed.');
  const groups = recipe.anyTarget && required.length ? [required] : required.map(t => [t]);
  const preferred = targets('Preferred').map(t => [t]);
  return (index: number): RecipeTrial => {
    if (!Number.isSafeInteger(index) || index < 0 || index >= MAX_RECIPE_TRIALS)
      throw new RangeError('Trial index is outside the batch limit.');
    const seed = recipeTrialSeed(recipe.seed, index);
    let started: RecipeRun;
    try {
      started = run(seed);
    } catch (error) {
      // A starting roll can exhaust a pool for this seed. Only this specific
      // rejection is counted. Catalog, rule and implementation errors still escape.
      if (!(error instanceof WorkshopStartError)) throw error;
      const rejection = { step: -1, reason: error.message };
      return { seed, success: false, preferred: false, spent: {}, rejection,
        stop: { ...rejection, kind: 'rejected' } };
    }
    const { session, reference, stop } = started;
    const spent = recipe.version === 2 ? session.spentById : Object.fromEntries(
      Object.entries(session.spent).filter((entry): entry is [string, number] => entry[1] !== undefined));
    return {
      seed, spent,
      success: !stop && (!required.length || meets(session.engine, session.item, groups, reference)),
      preferred: !stop && !!preferred.length && meets(session.engine, session.item, preferred, reference),
      ...(stop && { stop }),
      ...(stop?.kind === 'rejected' && { rejection: { step: stop.step, reason: stop.reason } }),
    };
  };
}

export function simulateRecipe(catalog: Catalog, recipe: SimulationRecipe, trialCount: number): RecipeSimulation {
  if (!Number.isSafeInteger(trialCount) || trialCount < 1 || trialCount > MAX_RECIPE_TRIALS)
    throw new RangeError('Trial count must be between 1 and ' + MAX_RECIPE_TRIALS + '.');
  const trial = prepareTrials(catalog, recipe);
  return summarizeTrials(recipe, Array.from({ length: trialCount }, (_, i) => trial(i)));
}
