import { sanctifiedValues } from './incursion.ts';
import { scaleQualityValues } from './quality.ts';
import { siphonedValues } from './siphoner.ts';
import type { Engine, Item } from './engine.ts';

export interface Target {
  readonly statId: string;
  readonly minimum: number;
  readonly modId?: string;
}

/** Numeric values used by objective checks and item displays for one explicit modifier. */
export function effectiveModifierValues(engine: Engine, item: Item, index: number): Readonly<Record<string, number>> {
  const mod = item.modifiers[index];
  if (!mod) return {};
  const definition = engine.byId.get(mod.id);
  const sanctified = sanctifiedValues(item, 'explicit', index);
  const base = sanctified ?? mod.values;
  const quality = definition ? scaleQualityValues(item, definition, base) : base;
  return siphonedValues(item, index) ?? quality;
}

/** All groups must match; each group accepts any one of its targets. */
export function meets(engine: Engine, item: Item, groups: readonly (readonly Target[])[], original?: Item): boolean {
  if (item.pending || item.forgemark || item.siphon?.stage === 'incubating' || item.special?.destroyed) return false;
  if (groups.some(group => group.length === 0 || !group.some(target =>
      item.modifiers.some((mod, i) => (!target.modId || mod.id === target.modId) &&
        (effectiveModifierValues(engine, item, i)[target.statId] ?? -Infinity) >= target.minimum)))) return false;

  if (original?.fracturedId) {
    if (item.fracturedId !== original.fracturedId) return false;
    const originalFracture = original.modifiers.find(mod => mod.id === original.fracturedId);
    const currentFracture = item.modifiers.find(mod => mod.id === original.fracturedId);
    if (!originalFracture || !currentFracture) return false;
    const keys = Object.keys(originalFracture.values);
    if (keys.length !== Object.keys(currentFracture.values).length ||
        keys.some(key => originalFracture.values[key] !== currentFracture.values[key])) return false;
  }

  return true;
}
