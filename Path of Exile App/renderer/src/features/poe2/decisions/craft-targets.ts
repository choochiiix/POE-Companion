import type { Engine } from '../../../../../crafting-engine/poe2/engine.ts';
import { goalKeys, isResistance, type Goals } from './goals.ts';

/** A target is a minimum stat roll, even when several values share a tier.
 * Keep the full character goals separate from the search hints. */
export function craftTargets(engine: Engine, level: number, rolls: Goals) {
  const unsupported: string[] = [];
  const targets = goalKeys.flatMap(key => {
    const minimum = rolls[key];
    if (!isResistance(key) || !minimum) return [];
    const statId = 'base_' + key + '_damage_resistance_%';
    const options = engine.mods.flatMap(mod => {
      const stat = mod.stats.find(stat => stat.id === statId);
      if (!stat || stat.max == null || stat.max < minimum ||
          (engine.requiredItemLevelById.get(mod.id) ?? Infinity) > level) return [];
      return [{ mod, ceiling: stat.max }];
    }).sort((a, b) => a.ceiling - b.ceiling || a.mod.id.localeCompare(b.mod.id));
    if (!options.length) { unsupported.push(key); return []; }
    return [{ id: statId, modId: options[0].mod.id, statId, minimum, priority: 'Required' as const }];
  });
  return { targets, unsupported };
}
