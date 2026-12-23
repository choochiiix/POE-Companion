import { fetchJson } from '@/adapters/api';
import { createEngine, parseCatalog, withWorkshopTargets } from '../../../../../crafting-engine/poe2/engine.ts';
import { sampleLab, type LabRequest } from './model.ts';

self.onmessage = async ({ data }: MessageEvent<LabRequest>) => {
  try {
    const [items, targets] = await Promise.all([
      fetchJson<unknown>('/poe2/items/items.json'), fetchJson<unknown>('/poe2/crafting/targets.json'),
    ]);
    const catalog = withWorkshopTargets(parseCatalog(items), targets);
    const base = catalog.bases.find(row => row.id === data.item.base.id);
    if (!base) throw Error('The starting item base is unavailable.');
    const run = sampleLab(createEngine(catalog, base), { ...data, item: { ...data.item, base } });
    while (run.completed < data.trials) {
      const end = Math.min(data.trials, run.completed + 50);
      while (run.completed < end) run.next();
      self.postMessage({ completed: run.completed });
    }
    self.postMessage({ result: run.finish() });
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : 'Simulation failed.' });
  }
};
