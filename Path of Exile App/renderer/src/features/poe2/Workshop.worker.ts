import { fetchJson } from '@/adapters/api';
import { parseCatalog, withWorkshopTargets, type Catalog } from '../../../../crafting-engine/poe2/engine.ts';
import { parseRecipe } from '../../../../crafting-engine/poe2/recipe.ts';
import { prepareTrials, summarizeTrials, type RecipeTrial } from '../../../../crafting-engine/poe2/recipe-simulation.ts';
let catalog: Catalog | undefined;
const total = 500;
let running = false;
self.onmessage = async ({ data }: MessageEvent<unknown>) => {
  if (running) return;
  running = true;
  try {
    if (typeof data !== 'string') throw Error('Expected a saved Workshop recipe.');
    const recipe = parseRecipe(data);
    if (!catalog) {
      const [items, targets] = await Promise.all([
        fetchJson<unknown>('/poe2/items/items.json'), fetchJson<unknown>('/poe2/crafting/targets.json'),
      ]);
      catalog = withWorkshopTargets(parseCatalog(items), targets);
    }
    const run = prepareTrials(catalog, recipe);
    const trials: RecipeTrial[] = [];
    while (trials.length < total) {
      const end = Math.min(total, trials.length + (trials.length ? 10 : 1));
      while (trials.length < end) trials.push(run(trials.length));
      if (trials.length < total) {
        self.postMessage({ message: 'Uniform eligible-ID model for ordinary rolls · ' + trials.length + '/' +
          total + ' · ' + trials.filter(t => t.success).length + ' successes · seed ' + trials.at(-1)!.seed });
        await new Promise<void>(resolve => setTimeout(resolve, 0));
      }
    }
    const result = summarizeTrials(recipe, trials);
    self.postMessage({ message: 'Complete · ' + total + ' trials', result, done: true });
  } catch (e) {
    self.postMessage({ message: 'Batch unavailable. ' + (e instanceof Error ? e.message : 'Invalid recipe.'), done: true });
  } finally {
    running = false;
  }
};
