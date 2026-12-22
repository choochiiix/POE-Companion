import { CURRENCIES, createEngine, createItem, SeededRng, type Catalog } from './engine.ts';
import { essenceNames } from './essences.ts';
import { qualityNames } from './quality.ts';
import { meets, type Target } from './objective.ts';
import { CraftSession } from './session.ts';
import { fracture, matchesOmen, omenTargets } from './workshop.ts';

export const MAX_RECIPE_TRIALS = 5000;
export const MAX_RECIPE_STEPS = 100;
export const MAX_RECIPE_TARGETS = 30;
export type SimulationTarget = Target & { readonly modId: string; readonly priority: 'Required' | 'Preferred' | 'Optional' };
export type SimulationRecipe = {
  readonly patch: string; readonly baseId: string; readonly itemLevel: number; readonly seed: number;
  readonly steps: readonly { readonly currency: string; readonly omen?: string }[];
  readonly targets: readonly SimulationTarget[];
  readonly anyTier?: boolean; readonly anyTarget?: boolean;
};
export type RecipeTrial = {
  readonly seed: number; readonly success: boolean; readonly preferred: boolean;
  readonly rejection?: { readonly step: number; readonly reason: string };
  readonly spent: Readonly<Record<string, number>>;
};
export type RecipeSimulation = {
  readonly model: 'uniform-eligible-id'; readonly trials: readonly RecipeTrial[];
  readonly successes: number; readonly rejected: number; readonly preferred: number;
  readonly meanSpend: Readonly<Record<string, number>>;
};

export function recipeTrialSeed(seed: number, index: number): number {
  return (seed + Math.imul(index, 0x9e3779b1)) >>> 0;
}

/** Replays the Workshop sampled recipe model. Eligible modifier IDs are sampled uniformly;
 * these samples are neither live-game odds nor market costs. Rejected actions stop that
 * trial, consume no currency or omen, and remain in every aggregate's denominator.
 */
export function simulateRecipe(catalog: Catalog, recipe: SimulationRecipe, trialCount: number): RecipeSimulation {
  if (!Number.isSafeInteger(trialCount) || trialCount < 1 || trialCount > MAX_RECIPE_TRIALS)
    throw new RangeError(`Trial count must be between 1 and ${MAX_RECIPE_TRIALS}.`);
  if (!recipe || recipe.patch !== catalog.patch || typeof recipe.baseId !== 'string' ||
      !Number.isInteger(recipe.itemLevel) || recipe.itemLevel < 1 || recipe.itemLevel > 100 ||
      !Number.isSafeInteger(recipe.seed) || recipe.seed < 0 || recipe.seed > 0xffffffff ||
      !Array.isArray(recipe.steps) || recipe.steps.length > MAX_RECIPE_STEPS ||
      !Array.isArray(recipe.targets) || recipe.targets.length > MAX_RECIPE_TARGETS ||
      (recipe.anyTier !== undefined && typeof recipe.anyTier !== 'boolean') ||
      (recipe.anyTarget !== undefined && typeof recipe.anyTarget !== 'boolean'))
    throw new Error('Invalid or incompatible recipe.');
  const base = catalog.bases.find(row => row.id === recipe.baseId);
  if (!base) throw new Error('Recipe base is unavailable.');
  const engine = createEngine(catalog, base);
  const available = new Set<string>([...CURRENCIES.map(row => row.id), ...essenceNames, ...qualityNames, fracture]);
  for (const step of recipe.steps) {
    if (!step || !available.has(step.currency) || (step.omen !== undefined &&
        (typeof step.omen !== 'string' || !omenTargets.has(step.omen) || !matchesOmen(step.currency, step.omen))))
      throw new Error('Recipe contains an unavailable action or mismatched omen.');
  }
  for (const target of recipe.targets) {
    if (!target || typeof target.modId !== 'string' || typeof target.statId !== 'string' ||
        !Number.isFinite(target.minimum) || !['Required', 'Preferred', 'Optional'].includes(target.priority) ||
        !engine.mods.some(mod => mod.id === target.modId && mod.stats.some(stat => stat.id === target.statId)))
      throw new Error('Recipe contains an unavailable target.');
  }
  const required = recipe.targets.filter(target => target.priority === 'Required');
  if (!required.length) throw new Error('At least one required target is needed.');
  const predicates = required.map(target => recipe.anyTier
    ? { statId: target.statId, minimum: target.minimum } : target);
  const groups = recipe.anyTarget ? [predicates] : predicates.map(target => [target]);
  const preferred = recipe.targets.filter(target => target.priority === 'Preferred')
    .map(target => recipe.anyTier ? { statId: target.statId, minimum: target.minimum } : target);
  const trials: RecipeTrial[] = [];
  // Include planned currencies and omens even if every trial stops before spending them.
  const totals = new Map<string, number>();
  for (const step of recipe.steps) {
    totals.set(step.currency, 0);
    if (step.omen) totals.set(step.omen, 0);
  }
  for (let i = 0; i < trialCount; i++) {
    const seed = recipeTrialSeed(recipe.seed, i);
    const session = new CraftSession(engine, createItem(base, recipe.itemLevel), new SeededRng(seed));
    let rejection: RecipeTrial['rejection'];
    for (const [index, step] of recipe.steps.entries()) {
      if (step.omen) session.toggleOmen(step.omen);
      try {
        const result = session.apply(step.currency);
        if (!result.ok) { rejection = { step: index, reason: result.reason }; break; }
      } catch (error) {
        // The current Alchemy implementation throws this exact error when its
        // four-roll pool is exhausted. CraftSession has already rolled back RNG
        // and spend. Do not convert other exceptions into recipe rejections.
        if (step.currency !== 'alchemy' || step.omen || !(error instanceof Error) ||
            error.message !== 'The selected base could not complete four eligible affixes.') throw error;
        rejection = { step: index, reason: error.message };
        break;
      }
    }
    const spent = Object.fromEntries(Object.entries(session.spent).filter((entry): entry is [string, number] => entry[1] !== undefined));
    for (const [id, count] of Object.entries(spent)) totals.set(id, (totals.get(id) ?? 0) + count);
    trials.push({ seed, success: !rejection && meets(session.item, groups),
      preferred: !rejection && preferred.length > 0 && meets(session.item, preferred.map(target => [target])),
      ...(rejection ? { rejection } : {}), spent });
  }
  return { model: 'uniform-eligible-id', trials,
    successes: trials.filter(trial => trial.success).length,
    rejected: trials.filter(trial => trial.rejection).length,
    preferred: trials.filter(trial => trial.preferred).length,
    meanSpend: Object.fromEntries([...totals].map(([id, count]) => [id, count / trialCount])) };
}
