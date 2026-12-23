import { SeededRng, siblingEngine, type Catalog, type Item } from '../../../../../crafting-engine/poe2/engine.ts';
import { CraftSession } from '../../../../../crafting-engine/poe2/session.ts';
import { meets, type Target } from '../../../../../crafting-engine/poe2/objective.ts';
import {
  MAX_RECIPE_BYTES, parseRecipe, prepareRecipe, recipeFromSession, validateRecipe,
  type RecipeRun, type RecipeStep, type SavedRecipe,
} from '../../../../../crafting-engine/poe2/recipe.ts';
import type { SessionState } from '../workshop-model.ts';

export const MAX_DESIGN_STEPS = 24;
export const DESIGN_KEY = 'poe-companion.poe2.crafting-design.v1';

export interface RecipeDesign {
  readonly format: 'poe2-crafting-design-v1';
  readonly stopOnTarget: boolean;
  readonly requiredModIds?: readonly string[];
  readonly recipe: SavedRecipe;
}

export interface DesignResult {
  readonly run: RecipeRun;
  readonly hitStep?: number;
  readonly stoppedForTarget: boolean;
  readonly targetMet: boolean;
  readonly requiredModIds?: readonly string[];
}

export function parseDesign(catalog: Catalog, raw: string): RecipeDesign {
  if (new TextEncoder().encode(raw).byteLength > MAX_RECIPE_BYTES) throw Error('Design exceeds 100 KB.');
  const value = JSON.parse(raw, (key, data) => {
    if (['__proto__', 'constructor', 'prototype'].includes(key)) throw Error('Unsafe design property.');
    return data;
  }) as RecipeDesign;
  if (!value || typeof value !== 'object' || value.format !== 'poe2-crafting-design-v1' ||
      typeof value.stopOnTarget !== 'boolean' || Object.keys(value).some(key => !['format', 'stopOnTarget', 'requiredModIds', 'recipe'].includes(key)))
    throw Error('Invalid crafting design file.');
  const recipe = parseRecipe(JSON.stringify(value.recipe));
  if (recipe.version !== 2 || !recipe.name?.trim() || recipe.steps.length > MAX_DESIGN_STEPS ||
      recipe.reference?.special?.hinekoraLock)
    throw Error('A named current-version design supports up to 24 steps and an unlocked starting item.');
  const required = value.requiredModIds;
  if (required !== undefined && (!Array.isArray(required) || required.length > 12 ||
      required.some(id => typeof id !== 'string' || !id.trim()) || new Set(required).size !== required.length))
    throw Error('Invalid exact modifier target set.');
  if (value.stopOnTarget && !required?.length && !recipe.targets.some(row => row.priority === 'Required'))
    throw Error('Add a required target before enabling target-stop.');
  const engine = validateRecipe(catalog, recipe);
  if (required?.some(id => !engine.byId.has(id))) throw Error('A required exact modifier tier is unavailable on the starting base.');
  return { format: value.format, stopOnTarget: value.stopOnTarget, recipe, ...(required?.length && { requiredModIds: required }) };
}

export function updateDesign(catalog: Catalog, design: RecipeDesign, recipe: Partial<SavedRecipe>,
  stopOnTarget = design.stopOnTarget): RecipeDesign {
  return parseDesign(catalog, JSON.stringify({
    ...design, stopOnTarget, recipe: { ...design.recipe, ...recipe },
  }));
}

export function createDesign(catalog: Catalog, current: SessionState): RecipeDesign {
  const item = current.session.item;
  if (item.pending || item.forgemark || item.siphon?.stage === 'incubating' ||
      item.special?.destroyed || item.special?.hinekoraLock)
    throw Error('Finish the current action or unlock the item before using it as a design starting copy.');
  const engine = current.session.engine;
  const session = new CraftSession(engine, item, new SeededRng(current.seed));
  const recipe = recipeFromSession({ session, engine, seed: current.seed, initialRarity: item.rarity, reference: item }, {
    name: current.label + ' design', anyTier: true, anyTarget: false, targets: [],
  });
  return parseDesign(catalog, JSON.stringify({ format: 'poe2-crafting-design-v1', stopOnTarget: false, recipe }));
}

export function setExactDesignTargets(catalog: Catalog, design: RecipeDesign, requiredModIds: readonly string[]) {
  return parseDesign(catalog, JSON.stringify({
    ...design, requiredModIds, stopOnTarget: requiredModIds.length > 0 ||
      design.stopOnTarget && design.recipe.targets.some(target => target.priority === 'Required'),
  }));
}

export function editDesignStep(catalog: Catalog, design: RecipeDesign, step: RecipeStep, count = 1): RecipeDesign {
  if (!Number.isInteger(count) || count < 1 || design.recipe.steps.length + count > MAX_DESIGN_STEPS)
    throw Error('The repeat count exceeds the 24-step design limit.');
  const repeated = Array.from({ length: count }, () => step);
  return updateDesign(catalog, design, { steps: [...design.recipe.steps, ...repeated] });
}

function targetGroups(recipe: SavedRecipe): readonly (readonly Target[])[] {
  const required = recipe.targets.filter(row => row.priority === 'Required')
    .map(row => recipe.anyTier ? { statId: row.statId, minimum: row.minimum } : row);
  return recipe.anyTarget && required.length ? [required] : required.map(row => [row]);
}

export function runDesign(catalog: Catalog, design: RecipeDesign): DesignResult {
  const { recipe, requiredModIds } = parseDesign(catalog, JSON.stringify(design));
  let run = prepareRecipe(catalog, recipe)();
  const groups = targetGroups(recipe);
  const initial = run.session.checkpoint(0).item;
  const targetMet = (item: Item) => {
    const engine = siblingEngine(run.engine, item.base.id);
    return !!engine && (groups.length > 0 || !!requiredModIds?.length) && meets(engine, item, groups, run.reference) &&
      (requiredModIds ?? []).every(id => item.modifiers.some(row => row.id === id));
  };
  // A complete engine replay gives us the earliest matching historical outcome.
  // Replaying a shortened recipe preserves the exact final checkpoint RNG and avoids
  // including later steps or Omens that were only intended for those later actions.
  const hit = [initial, ...run.session.history.map(entry => entry.after)].findIndex(targetMet);
  const hitStep = hit < 0 ? undefined : hit;
  const stoppedForTarget = design.stopOnTarget && hitStep !== undefined && hitStep < recipe.steps.length;
  if (stoppedForTarget) {
    run = prepareRecipe(catalog, {
      ...recipe, steps: recipe.steps.slice(0, hitStep), targets: [], activeOmens: [],
    })();
  }
  return { run, hitStep, stoppedForTarget, targetMet: targetMet(run.session.item), requiredModIds };
}
