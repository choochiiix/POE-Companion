import { destabiliser } from './cores.ts';
import { getRuneforgeRecipe, runeforgingIds } from './runeforge.ts';
import { createEngine, createItem, siblingEngine, previewSocket, SeededRng, validateItem, type Catalog, type Engine, type Item, type Rarity } from './engine.ts';
import { CraftSession, startWorkshop } from './session.ts';
import { actionAssumption, actionIdentity, actionKey, SAMPLING_NOTE, choose, instill, matchesOmen, omenReason, omenTargets,
  orbName, recombine, type WorkshopSelection } from './workshop.ts';
import { canonicalAugment } from './augments.ts';
import { currencyCategories, currencyNames, WORKSHOP_RULES } from './identities.ts';
import type { RecombinationSelection } from './benches.ts';
import type { Target } from './objective.ts';

export const MAX_RECIPE_STEPS = 100;
export const MAX_RECIPE_TARGETS = 30;
export const MAX_RECIPE_BYTES = 100_000;
export type SimulationTarget = Target & {
  readonly modId: string;
  readonly priority: 'Required' | 'Preferred' | 'Optional';
};
type ItemCopy = Omit<Item, 'base'> & { readonly baseId: string };
export interface RecipeStep {
  readonly currency: string;
  /** v1 records held one matching, triggered Omen per step. */
  readonly omen?: string;
  /** v2 snapshots include armed but unrelated Omens too. */
  readonly armed?: readonly string[];
  readonly socketIndex?: number;
  readonly selection?: WorkshopSelection;
  readonly choice?: { readonly kind: 'priority'; readonly modIds: readonly string[] };
  readonly input?: ItemCopy;
  readonly selected?: RecombinationSelection;
}
export interface SimulationRecipe {
  readonly version?: 1 | 2;
  readonly game?: 'poe2';
  readonly rules?: string;
  /** Derived from step identities on import. User-provided text cannot control simulation. */
  readonly sampling?: readonly string[];
  readonly patch: string;
  readonly baseId: string;
  readonly itemLevel: number;
  readonly seed: number;
  readonly initialRarity?: Rarity;
  readonly reference?: ItemCopy;
  readonly steps: readonly RecipeStep[];
  readonly activeOmens?: readonly string[];
  readonly targets: readonly SimulationTarget[];
  readonly anyTier?: boolean;
  readonly anyTarget?: boolean;
}
export interface SavedRecipe extends SimulationRecipe {
  readonly version: 1 | 2;
  readonly game: 'poe2';
  readonly name?: string;
  readonly summarySpend: Readonly<Record<string, number>>;
}
export interface RecipeStop {
  readonly kind: 'rejected' | 'choice' | 'failed';
  readonly step: number;
  readonly reason: string;
}
export interface RecipeRun {
  readonly session: CraftSession;
  readonly engine: Engine;
  readonly reference?: Item;
  readonly stop?: RecipeStop;
}

function copyOf({ base, ...state }: Item): ItemCopy {
  return { ...state, baseId: base.id };
}
function idOf(key: string): string {
  const id = actionIdentity(key);
  if (!id) throw Error('Unknown or ambiguous action identity.');
  return id;
}

function record(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}
function key(v: unknown): v is string {
  return typeof v === 'string' && v.length > 0 && v.length <= 500;
}
function keysAllowed(v: object, keys: readonly string[]) {
  return Object.keys(v).every(k => keys.includes(k));
}
function wellFormedCopy(v: ItemCopy) {
  return record(v) && key(v.baseId) && keysAllowed(v, [
    'baseId', 'itemLevel', 'rarity', 'modifiers', 'sockets', 'quality', 'qualityType', 'implicitRolls',
    'fracturedId', 'craftedId', 'retainedCrafts', 'grantedSkills', 'special', 'corruption', 'infusion', 'sanctification', 'siphon', 'cultivation', 'socketTopology', 'perfectFlux', 'skillGemLevel', 'supportSockets', 'instilledNotable',
  ]) && !v.special?.destroyed && v.siphon?.stage !== 'incubating';
}
function validArmed(ids: readonly string[] | undefined) {
  if (!ids) return ids === undefined;
  if (!Array.isArray(ids) || ids.length > omenTargets.size) return false;
  const held: string[] = [];
  for (const id of ids) {
    if (!key(id) || !currencyNames.has(id) || omenReason(id, held)) return false;
    held.push(orbName(id));
  }
  return true;
}
function validIndices(indices: readonly number[]) {
  return Array.isArray(indices) && indices.length > 0 && indices.length <= 6 &&
    indices.every(i => Number.isInteger(i) && i >= 0 && i < 6) && indices.length === new Set(indices).size;
}
function validStep(step: RecipeStep, modern: boolean): boolean {
  if (!record(step) || !key(step.currency)) return false;
  const id = actionIdentity(step.currency);
  if (!modern) return !!id && currencyNames.has(id) && !omenTargets.has(orbName(id)) &&
    keysAllowed(step, ['currency', 'omen']) && (step.omen === undefined ||
      (key(step.omen) && !omenReason(step.omen) && matchesOmen(step.currency, step.omen)));
  const fields = ['currency', 'armed'];
  if (!validArmed(step.armed)) return false;
  if (canonicalAugment(step.currency))
    return keysAllowed(step, [...fields, 'socketIndex']) && Number.isSafeInteger(step.socketIndex) &&
      step.socketIndex! >= 0 && step.socketIndex! < 6;
  if (!id || step.currency !== id || omenTargets.has(orbName(id))) return false;
  if (id === choose) {
    const policy = step.choice;
    return keysAllowed(step, [...fields, 'choice']) && (policy === undefined ||
      (record(policy) && keysAllowed(policy, ['kind', 'modIds']) && policy.kind === 'priority' &&
        Array.isArray(policy.modIds) && policy.modIds.length > 0 && policy.modIds.length <= MAX_RECIPE_TARGETS &&
        policy.modIds.every(key) && new Set(policy.modIds).size === policy.modIds.length));
  }
  if (id === recombine) {
    const selected = step.selected;
    return keysAllowed(step, [...fields, 'input', 'selected']) && !!step.input && wellFormedCopy(step.input) &&
      !!selected && record(selected) && keysAllowed(selected, ['primary', 'secondary']) &&
      validIndices(selected.primary) && validIndices(selected.secondary);
  }
  if (id === instill) return keysAllowed(step, [...fields, 'selection']) && Array.isArray(step.selection) &&
    step.selection.length === 3 && step.selection.every(s => currencyCategories.get(s) === 'Distilled emotions');
  if (id === destabiliser) return keysAllowed(step, [...fields, 'selection']) && key(step.selection) &&
    !!canonicalAugment(step.selection)?.coreTier;
  if (runeforgingIds.has(id)) return keysAllowed(step, [...fields, 'selection']) &&
    key(step.selection) && !!getRuneforgeRecipe(id, step.selection);
  if (currencyCategories.get(id) === 'Forgemarks')
    return keysAllowed(step, [...fields, 'selection']) && key(step.selection);
  return keysAllowed(step, fields);
}

function checkShape(recipe: SimulationRecipe) {
  const modern = recipe?.version === 2;
  if (!record(recipe) || (recipe.version !== undefined && ![1, 2].includes(recipe.version)) ||
      (recipe.game !== undefined && recipe.game !== 'poe2') ||
      !keysAllowed(recipe, ['version', 'game', 'rules', 'sampling', 'name', 'anyTier', 'anyTarget', 'patch', 'baseId',
        'itemLevel', 'seed', 'initialRarity', 'reference', 'steps', 'activeOmens', 'targets', 'summarySpend']) ||
      (recipe.sampling !== undefined && (!Array.isArray(recipe.sampling) ||
        recipe.sampling.length > MAX_RECIPE_STEPS + 1 || !recipe.sampling.every(key))) ||
      (modern ? recipe.rules !== WORKSHOP_RULES || recipe.game !== 'poe2' ||
        !['normal', 'magic', 'rare', 'unique'].includes(recipe.initialRarity ?? '') ||
        (recipe.initialRarity === 'unique' && !recipe.reference) ||
        (recipe.reference !== undefined && !wellFormedCopy(recipe.reference)) || !validArmed(recipe.activeOmens)
        : ['rules', 'initialRarity', 'reference', 'activeOmens'].some(k => Object.hasOwn(recipe, k))) ||
      !key(recipe.patch) || !key(recipe.baseId) || !Number.isInteger(recipe.itemLevel) ||
      recipe.itemLevel < 1 || recipe.itemLevel > 100 || !Number.isSafeInteger(recipe.seed) ||
      recipe.seed < 0 || recipe.seed > 0xffffffff ||
      !Array.isArray(recipe.steps) || recipe.steps.length > MAX_RECIPE_STEPS ||
      !Array.isArray(recipe.targets) || recipe.targets.length > MAX_RECIPE_TARGETS ||
      (recipe.anyTier !== undefined && typeof recipe.anyTier !== 'boolean') ||
      (recipe.anyTarget !== undefined && typeof recipe.anyTarget !== 'boolean'))
    throw Error('Invalid or incompatible recipe. Check the rule version, base, level, seed and size limits.');
  for (const [index, step] of recipe.steps.entries()) {
    if (!validStep(step, modern)) throw Error('Step ' + (index + 1) + ' has an invalid choice, action or Omen.');
  }
  for (const t of recipe.targets) {
    if (!record(t) || !keysAllowed(t, ['modId', 'statId', 'minimum', 'priority']) ||
        !key(t.modId) || !key(t.statId) || !Number.isFinite(t.minimum) ||
        !key(t.priority) || !['Required', 'Preferred', 'Optional'].includes(t.priority))
      throw Error('Recipe contains an invalid target.');
  }
}

/** Costs are always derived. An imported summary is never authority for spending. */
export function recipeCosts(step: RecipeStep): readonly string[] {
  if (step.omen) return [actionKey(step.currency), orbName(step.omen)];
  const id = actionIdentity(step.currency);
  if (id === destabiliser && typeof step.selection === 'string') return [id, step.selection];
  const forge = id && getRuneforgeRecipe(id, step.selection);
  if (forge) return forge.costs.map(([key]) => key);
  const inputs = id === instill && Array.isArray(step.selection) ? step.selection :
    (!id || currencyNames.has(id)) ? [step.currency] : [];
  return [...inputs, ...(step.armed ?? []).filter(o => matchesOmen(step.currency, o))];
}
export function recipeSampling(recipe: SimulationRecipe): readonly string[] {
  const assumptions = new Set([SAMPLING_NOTE]);
  for (const step of recipe.steps) {
    if (canonicalAugment(step.currency)) continue;
    const active = (step.armed ?? (step.omen ? [step.omen] : []))
      .filter(id => matchesOmen(step.currency, id)).map(orbName);
    const note = actionAssumption(idOf(step.currency), active, step.selection);
    if (note !== 'The selected action has a fixed result.') assumptions.add(note);
  }
  return [...assumptions];
}

export function parseRecipe(raw: string): SavedRecipe {
  if (typeof raw !== 'string' || new TextEncoder().encode(raw).byteLength > MAX_RECIPE_BYTES)
    throw Error('Recipe exceeds 100 KB.');
  const recipe = JSON.parse(raw, (k, v) => {
    if (['__proto__', 'constructor', 'prototype'].includes(k)) throw Error('Unsafe recipe property.');
    return v;
  }) as SavedRecipe;
  checkShape(recipe);
  if (![1, 2].includes(recipe.version) || recipe.game !== 'poe2' ||
      (recipe.name !== undefined && (typeof recipe.name !== 'string' || recipe.name.length > 80)) ||
      !record(recipe.summarySpend) || Object.values(recipe.summarySpend).some(n => !Number.isSafeInteger(n) || n < 0))
    throw Error('Invalid saved recipe.');
  const totals = new Map<string, number>();
  for (const step of recipe.steps) {
    const recipe = getRuneforgeRecipe(step.currency, step.selection);
    for (const [id, count] of recipe?.costs ?? recipeCosts(step).map(id => [id, 1] as const))
      totals.set(id, (totals.get(id) ?? 0) + count);
  }
  const canonical = { ...recipe, sampling: recipeSampling(recipe), summarySpend: Object.fromEntries(totals) };
  if (new TextEncoder().encode(JSON.stringify(canonical)).byteLength > MAX_RECIPE_BYTES)
    throw Error('Recipe exceeds 100 KB after resolving the inputs.');
  return canonical;
}

export function recipeFromSession(current: {
  session: CraftSession; engine: Engine; seed: number; initialRarity: Rarity; reference?: Item;
}, settings: { name: string; anyTier: boolean; anyTarget: boolean; targets: readonly SimulationTarget[] }): SavedRecipe {
  const { session, engine, initialRarity, seed, reference } = current;
  if (session.step > MAX_RECIPE_STEPS || settings.targets.length > MAX_RECIPE_TARGETS)
    throw Error('Recipes support up to 100 steps and 30 targets.');
  const steps = session.history.map((entry, index): RecipeStep => {
    const armed = session.checkpoint(index).activeOmens.map(idOf);
    if (entry.kind === 'augment') return { currency: entry.augment.id, socketIndex: entry.index, armed };
    const step = { currency: entry.id, armed };
    if (entry.id === choose) {
      const chosen = entry.before.pending?.options.find(option => option.id === entry.selection);
      if (!chosen) throw Error('The chosen Well modifier is absent from its original offer.');
      return { ...step, choice: { kind: 'priority', modIds: [chosen.modId] } };
    }
    if (entry.id === recombine && entry.input && entry.selected)
      return { ...step, input: copyOf(entry.input), selected: entry.selected };
    return { ...step, ...(entry.selection !== undefined && { selection: entry.selection }) };
  });
  return parseRecipe(JSON.stringify({ ...settings, name: settings.name.trim().slice(0, 80) || 'Experiment',
    version: 2, game: 'poe2', rules: WORKSHOP_RULES, baseId: session.checkpoint(0).item.base.id, patch: engine.patch,
    seed, initialRarity, itemLevel: session.checkpoint(0).item.itemLevel, steps,
    ...(reference && { reference: copyOf(reference) }), activeOmens: session.activeOmens.map(idOf),
    summarySpend: session.spentById }));
}

function restore(engine: Engine, copy: ItemCopy): Item {
  const { baseId, ...state } = copy;
  if (baseId !== engine.base.id) throw Error('The copied input belongs to a different base.');
  const item = { ...state, base: engine.base };
  const reason = validateItem(engine, item);
  if (reason) throw Error(reason);
  return item;
}

/** Validate identities against the worker's own pinned catalog before drawing anything. */
export function validateRecipe(catalog: Catalog, recipe: SimulationRecipe): Engine {
  checkShape(recipe);
  if (recipe.patch !== catalog.patch) throw Error('Recipe snapshot does not match the loaded catalog.');
  const base = catalog.bases.find(b => b.id === recipe.baseId);
  if (!base || recipe.itemLevel < (base.dropLevel ?? 1)) throw Error('Recipe base or item level is unavailable.');
  const engine = createEngine(catalog, base);
  if (recipe.reference) {
    const item = restore(engine, recipe.reference);
    if (item.itemLevel !== recipe.itemLevel || item.rarity !== recipe.initialRarity)
      throw Error('The reference item level or rarity differs from the recipe.');
  }
  if (!recipe.reference && recipe.initialRarity) createItem(base, recipe.itemLevel, recipe.initialRarity);
  let current = engine;
  for (const step of recipe.steps) {
    const transformation = getRuneforgeRecipe(step.currency, step.selection);
    if (transformation?.from) {
      const next = siblingEngine(engine, transformation.to);
      if (!next || current.base.id !== transformation.from)
        throw Error('The Runeforging recipe does not match the current base.');
      current = next;
    }
    if (step.input) restore(current, step.input);
    if (step.choice?.modIds.some(id => !current.byId.has(id)))
      throw Error('The Well priority names a modifier unavailable for this base.');
  }
  for (const t of recipe.targets) {
    if (!current.byId.get(t.modId)?.stats.some(stat => stat.id === t.statId))
      throw Error('Recipe contains a target unavailable on the selected base.');
  }
  return engine;
}

function alignOmens(session: CraftSession, ids: readonly string[]): string | null {
  const wanted = ids.map(orbName);
  for (const held of session.activeOmens) if (!wanted.includes(held)) session.toggleOmen(held);
  for (const name of wanted) {
    if (session.activeOmens.includes(name)) continue;
    const reason = omenReason(name, session.activeOmens, session.item);
    if (reason) return reason;
    session.toggleOmen(name);
  }
  return null;
}

/** Shared, single-step execution. No choice values or unchosen cards are serialized. */
function perform(session: CraftSession, engine: Engine, step: RecipeStep, index: number): RecipeStop | undefined {
  const reject = (reason: string): RecipeStop => ({ kind: 'rejected', step: index, reason });
  const reason = alignOmens(session, step.armed ?? (step.omen ? [step.omen] : []));
  if (reason) return reject(reason);
  if (step.socketIndex !== undefined) {
    const valid = previewSocket(engine, session.item, step.currency, step.socketIndex);
    if (!valid.ok) return reject(valid.reason);
    session.socket(step.currency, step.socketIndex);
    return;
  }
  let selection = step.selection;
  if (step.currency === choose) {
    const options = session.item.pending?.options;
    if (!options?.length) return reject('There is no active Well offer.');
    selection = step.choice?.modIds.map(id => options.find(o => o.modId === id)?.id).find(Boolean);
    if (!selection) return { kind: 'choice', step: index, reason: step.choice
      ? 'No modifier in the saved priority is offered. Choose manually.'
      : 'A Well choice requires an explicit modifier priority.' };
  }
  const result = step.input && step.selected
    ? session.recombine(restore(engine, step.input), step.selected)
    : session.apply(step.currency, selection);
  if (!result.ok) return reject(result.reason);
  if (step.currency === destabiliser) return result.outcome === 'failure'
    ? { kind: 'failed', step: index, reason: 'The Soul Core was destroyed.' } : undefined;
  if (result.item.special?.chanceOutcome === 'protected-failure' ||
      (result.item.special?.destroyed && !result.secondaryAugments?.length))
    return { kind: 'failed', step: index, reason: result.item.special?.destroyed
      ? 'This outcome destroyed the item.' : 'Chance failed and its Omen preserved the base.' };
}

export function prepareRecipe(catalog: Catalog, recipe: SimulationRecipe) {
  const engine = validateRecipe(catalog, recipe);
  const reference = recipe.reference && restore(engine, recipe.reference);
  return (seed = recipe.seed): RecipeRun => {
    const session = reference ? new CraftSession(engine, reference, new SeededRng(seed)) :
      startWorkshop(engine, recipe.itemLevel, seed, recipe.initialRarity);
    const run = { engine, session, ...(reference && { reference }) };
    for (const [index, step] of recipe.steps.entries()) {
      const stop = perform(session, session.engine, step, index);
      run.engine = session.engine;
      if (stop?.kind === 'failed' && index < recipe.steps.length - 1 &&
          (session.item.special?.chanceOutcome === 'protected-failure' ||
            (step.currency === destabiliser && stop.reason === 'The Soul Core was destroyed.'))) continue;
      if (stop) return { ...run, stop };
    }
    const reason = alignOmens(session, recipe.activeOmens ?? []);
    if (reason) return { ...run, stop: { kind: 'rejected', step: session.step, reason } };
    if (session.item.pending || session.item.forgemark || session.item.siphon?.stage === 'incubating') return { ...run, stop: {
      kind: 'choice', step: session.step, reason: 'This recipe ends at an unfinished Workshop decision.',
    } };
    return run;
  };
}
