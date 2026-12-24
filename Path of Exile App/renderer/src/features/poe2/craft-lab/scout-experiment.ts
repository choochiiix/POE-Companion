import { affixCapacity, createEngine, createItem, eligibleMods, modifierFamily, modifierLevel, type Catalog, type Item } from '../../../../../crafting-engine/poe2/engine.ts';
import type { ScoutCraftPlan } from './scout-plan';

export interface ScoutExperimentTarget {
  readonly id: string;
  readonly label: string;
  readonly side: 'prefix' | 'suffix';
  readonly family: string;
  readonly issue?: string;
  readonly statId?: string;
  readonly minimum?: number;
}

export interface ScoutExperiment {
  readonly plan: ScoutCraftPlan;
  readonly targets: readonly ScoutExperimentTarget[];
  readonly issue?: string;
}

export function resolveScoutExperiment(catalog: Catalog, plan: ScoutCraftPlan): ScoutExperiment {
  const base = catalog.bases.find(row => row.id === plan.baseId);
  if (!base) return {
    plan, issue: 'The requested base is missing from the pinned Workshop catalog.',
    targets: plan.targets.map(target => ({ ...target, label: target.id, issue: 'Base unavailable' })),
  };
  const engine = createEngine(catalog, base);
  const capacity = affixCapacity(base, 'rare');
  const prefixes = plan.targets.filter(target => target.side === 'prefix').length;
  const suffixes = plan.targets.filter(target => target.side === 'suffix').length;
  const issue = !Number.isInteger(plan.itemLevel) || plan.itemLevel < (base.dropLevel ?? 1) || plan.itemLevel > 100
    ? 'The requested item level is outside this base’s supported range.'
    : prefixes > capacity || suffixes > capacity ? 'The target set exceeds this base’s ordinary Rare affix capacity.'
    : undefined;
  const natural = issue ? new Set<string>() : new Set(eligibleMods(engine, createItem(base, plan.itemLevel, 'rare')).map(row => row.mod.id));
  const targets = plan.targets.map(target => {
    const mod = engine.mods.find(row => row.id === target.id);
    const reason = !mod ? 'Exact modifier tier is absent from this base’s natural pool.'
      : mod.affixType !== target.side ? 'Modifier side differs from the pinned source.'
      : modifierFamily(engine, mod) !== target.family ? 'Modifier family differs from the pinned source.'
      : modifierLevel(engine, mod) > plan.itemLevel ? 'Requires item level ' + modifierLevel(engine, mod) + '.'
      : !issue && !natural.has(mod.id) ? 'Conditional eligibility on this clean base is unresolved in the Workshop engine.'
      : undefined;
    const stat = mod?.stats.find(stat => stat.min !== null && stat.max !== null);
    return {
      ...target, label: mod?.name || mod?.text || target.id,
      ...(reason && { issue: reason }),
      ...(stat && { statId: stat.id, minimum: Math.min(stat.min!, stat.max!) }),
    };
  });
  return { plan, targets, ...(issue && { issue }) };
}

export function scoutReady(experiment: ScoutExperiment) {
  return !experiment.issue && experiment.targets.length > 0 && experiment.targets.every(target => !target.issue);
}

export function scoutMatches(experiment: ScoutExperiment, item: Item) {
  return item.base.id === experiment.plan.baseId && item.itemLevel === experiment.plan.itemLevel;
}
