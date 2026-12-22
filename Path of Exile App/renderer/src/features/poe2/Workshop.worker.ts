import { recipeTrialSeed, simulateRecipe, type RecipeTrial } from '../../../../crafting-engine/poe2/recipe-simulation.ts';
import type { Catalog } from '../../../../crafting-engine/poe2/engine.ts';
import type { SavedRecipe } from './Crafting';

self.onmessage = async ({ data }: { data: { catalog: Catalog; recipe: SavedRecipe } }) => {
  const { catalog, recipe } = data;
  try {
    const trials: RecipeTrial[] = [];
    const total = 500;
    while (trials.length < total) {
      const start = trials.length;
      const count = start === 0 ? 1 : Math.min(10, total - start);
      const result = simulateRecipe(catalog, { ...recipe, seed: recipeTrialSeed(recipe.seed, start) }, count);
      trials.push(...result.trials);
      if (trials.length < total) {
        self.postMessage({ message: `Uniform eligible-ID model · ${trials.length}/${total} · ${trials.filter(row => row.success).length} successes · replay seed ${trials.at(-1)!.seed}` });
        await new Promise<void>(resolve => setTimeout(resolve, 0));
      }
    }
    const ids = new Set(recipe.steps.flatMap(step => [step.currency, ...(step.omen ? [step.omen] : [])]));
    const spend = [...ids].map(id => {
      const values = trials.map(row => row.spent[id] ?? 0).sort((a, b) => a - b);
      const median = (values[249] + values[250]) / 2;
      const mean = values.reduce((sum, n) => sum + n, 0) / total;
      return `${id} ${median} (${values[0]}-${values.at(-1)}; mean ${mean})`;
    }).join(', ');
    const successes = trials.filter(row => row.success).length;
    const stopped = trials.filter(row => row.rejection).length;
    const preferred = trials.filter(row => row.preferred).length;
    const optional = recipe.targets.some(target => target.priority === 'Preferred');
    self.postMessage({ message: `Complete · ${total} trials · ${successes}/${total} required-target successes · uniform eligible-ID model, not live-game odds. Seed ${recipe.seed}. ${stopped} stopped on rejected steps. ${optional ? preferred + ' met preferred targets.' : ''} Median counts (range; mean) · ${spend || 'none'}`, done: true });
  } catch {
    self.postMessage({ message: 'Batch stopped on an unavailable action.', done: true });
  }
};
