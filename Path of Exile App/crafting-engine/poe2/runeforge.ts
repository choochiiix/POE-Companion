import { withGrantedSkills } from './granted-skills.ts';
import { createItem, mutationBlock, rollModifier, rollImplicits, siblingEngine, validRoll, validateItem,
  type ApplyResult, type Engine, type Item, type Rng } from './engine.ts';
import { forgeRows } from './runeforging.generated.ts';
import { nativeSockets } from './augments.ts';
import { rollModifierText, validRolledModifier } from './special.ts';

import { adorned, validateCultivation } from './cultivation.ts';
import type { UniqueTemplate } from './unique-template.ts';
export { uniqueTemplates, type UniqueTemplate } from './unique-template.ts';

export interface RuneforgeRecipe {
  readonly id: string;
  readonly from: string;
  readonly to: string;
  readonly uniqueId: string;
  readonly costs: readonly (readonly [string, number])[];
}

// Recipe identity follows input, output and unique IDs instead of the source's row order.
export const runeforgeRecipes: readonly RuneforgeRecipe[] = Object.freeze(forgeRows.map(
  ([, from, to, uniqueId, costs]) => Object.freeze({
    id: 'forge/' + [from.split('/').at(-1), to.split('/').at(-1), uniqueId].join('/'),
    from, to, uniqueId, costs: Object.freeze(costs.map(pair => Object.freeze(pair))),
  })));
const byRecipe = new Map(runeforgeRecipes.map(r => [r.id, r]));
if (byRecipe.size !== runeforgeRecipes.length) throw Error('Duplicate Runeforging recipe identity.');
const byMaterial = new Map<string, RuneforgeRecipe[]>();
for (const r of runeforgeRecipes) for (const [id] of r.costs) {
  if (!byMaterial.has(id)) byMaterial.set(id, []);
  byMaterial.get(id)!.push(r);
}
for (const list of byMaterial.values()) Object.freeze(list);
export const runeforgingIds: ReadonlySet<string> = new Set(byMaterial.keys());
export function recipesForMaterial(id: string): readonly RuneforgeRecipe[] {
  return byMaterial.get(id) ?? [];
}
export function getRuneforgeRecipe(id: string, selection: unknown): RuneforgeRecipe | undefined {
  const row = typeof selection === 'string' ? byRecipe.get(selection) : undefined;
  return row?.costs.some(([key]) => key === id) ? row : undefined;
}

export function uniqueTemplate(engine: Engine, id: string) {
  return engine.uniques?.find(u => u.id === id);
}

export function validateUnique(engine: Engine, item: Item): string | null {
  const source = item.special;
  const unique = source?.uniqueId && uniqueTemplate(engine, source.uniqueId);
  if (!unique || item.rarity !== 'unique' || item.modifiers?.length || source.chanceOutcome)
    return 'The unique item has no verified source or contains ordinary affixes.';
  const recipe = source.uniqueRecipe && byRecipe.get(source.uniqueRecipe);
  if (source.uniqueRecipe !== undefined
    ? (!recipe || recipe.uniqueId !== unique.id || recipe.to !== item.base.id)
    : unique.baseId !== item.base.id)
    return 'The selected unique is not linked to this base and recipe.';
  if (item.cultivation) return validateCultivation(item);
  const lines = source.uniqueModifiers;
  if (!lines || lines.length !== unique.modifiers.length ||
      !lines.every((line, i) => validRolledModifier(unique.modifiers[i]!, line)))
    return 'Unique modifiers differ from the pinned identity or ranges.';
  return null;
}

/** A named source copy for a bench input, never added to the Chance pool. */
export function createUniqueInput(engine: Engine, id: string, level: number, rng: Rng): Item {
  const unique = uniqueTemplate(engine, id);
  if (!unique || unique.baseId !== engine.base.id) throw Error('No verified unique input on this base.');
  const base = rollImplicits(createItem(engine.base, level), rng, rng);
  const item = withGrantedSkills({ ...base, rarity: 'unique', sockets: Array(Math.max(unique.sockets, nativeSockets(engine.base))).fill(null), special: {
    uniqueId: id, ...(id === adorned.uniqueId && { corrupted: true }),
    uniqueModifiers: unique.modifiers.map(m => rollModifierText(m, rng)),
  } }, rng);
  const issue = validateItem(engine, item);
  if (issue) throw Error(issue);
  return item;
}

export function availableRecipes(item: Item, material: string): readonly RuneforgeRecipe[] {
  return recipesForMaterial(material).filter(r => !r.from ||
    (r.from === item.base.id && r.uniqueId === (item.special?.uniqueId ?? '')));
}
export function canRuneforge(engine: Engine, item: Item, id: string, selection: unknown): string | null {
  if (item.special?.hinekoraLock) return 'Use or remove the Lock before working at the Runeforge.';
  const blocked = mutationBlock(item.rarity === 'unique' ? { ...item, rarity: 'normal' } : item);
  if (blocked) return blocked;
  const options = availableRecipes(item, id);
  const recipe = getRuneforgeRecipe(id, selection);
  if (!options.length) return 'No matching recipe for this exact base and rarity. Choose a listed source copy.';
  if (!recipe || !options.includes(recipe)) return 'Select a recipe for these inputs and this material.';
  const target = siblingEngine(engine, recipe.to);
  if (!target) return 'The output is missing from the selected catalog.';
  if (item.itemLevel < (target.base.dropLevel ?? 1))
    return 'The output requires an item level of at least ' + target.base.dropLevel + '.';
  if (recipe.uniqueId && !uniqueTemplate(engine, recipe.uniqueId))
    return 'The unique description and base are unavailable.';
  if (!recipe.from) return null;
  // Check all retained rolls and sockets with the output's own engine before spending.
  const result = convertedItem(item, recipe, target);
  const issue = validateItem(target, result);
  return issue ? 'Cannot preserve this item on the new base. ' + issue : null;
}

function convertedItem(item: Item, recipe: RuneforgeRecipe, target: Engine, rng?: Rng): Item {
  const implicitRolls = target.base.implicit.map(line => {
    const old = item.implicitRolls?.find(r => r.id === line.id && validRoll(line, r));
    if (old) return old;
    if (rng) return rollModifier(line, rng);
    // Eligibility only needs a valid range boundary. Never sample a result during preview.
    return { id: line.id, values: Object.fromEntries(line.stats.flatMap(s =>
      s.min === null || s.max === null ? [] : [[s.id, Math.ceil(Math.min(s.min, s.max))]])) };
  });
  const missing = Math.max(0, nativeSockets(target.base) - item.sockets.length);
  return { ...item, base: target.base, implicitRolls,
    ...(missing && { sockets: [...item.sockets, ...Array<null>(missing).fill(null)] }),
    ...(recipe.uniqueId && { special: { uniqueId: recipe.uniqueId, uniqueRecipe: recipe.id,
      uniqueModifiers: item.special!.uniqueModifiers! } }) };
}

export function applyRuneforge(engine: Engine, item: Item, id: string, selection: unknown, rng: Rng): ApplyResult {
  const issue = canRuneforge(engine, item, id, selection);
  if (issue) return { ok: false, reason: issue };
  const recipe = getRuneforgeRecipe(id, selection)!;
  const output = siblingEngine(engine, recipe.to)!;
  if (!recipe.from) {
    const unique = createUniqueInput(output, recipe.uniqueId, item.itemLevel, rng);
    return { ok: true, item, secondary: [{ ...unique,
      special: { ...unique.special, uniqueRecipe: recipe.id } }] };
  }
  return { ok: true, item: convertedItem(item, recipe, output, rng) };
}
