import { useSyncExternalStore } from 'react';
import { openTool } from '../tools';

export type ScoutCraftTarget = {
  id: string;
  family: string;
  side: 'prefix' | 'suffix';
};
export type ScoutCraftPlan = {
  baseId: string;
  baseName: string;
  itemLevel: number;
  targets: ScoutCraftTarget[];
};

let pending: ScoutCraftPlan | undefined;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
function notify() {
  for (const listener of listeners) listener();
}
const snapshot = () => pending;

/** Transfer a plan without replacing any Workshop item or touching its history. */
export function stageScoutCraftPlan(plan: ScoutCraftPlan) {
  if (!plan.baseId || !plan.baseName || !Number.isSafeInteger(plan.itemLevel) ||
    plan.itemLevel < 1 || plan.itemLevel > 100 || !plan.targets.length || plan.targets.length > 12 ||
    plan.targets.some(target => !target.id || !['prefix', 'suffix'].includes(target.side)) ||
    new Set(plan.targets.map(target => target.id)).size !== plan.targets.length) {
    throw Error('The Scout plan has invalid base, level or exact modifier identities.');
  }
  pending = {
    baseId: plan.baseId,
    baseName: plan.baseName,
    itemLevel: plan.itemLevel,
    targets: plan.targets.map(target => ({ ...target })),
  };
  notify();
  openTool('simulate');
}

/** The pending request remains available across lazy route loads until acknowledged. */
export function useScoutCraftPlan() {
  return useSyncExternalStore(subscribe, snapshot);
}

/** A stale receiver must not clear a newer Scout request. */
export function consumeScoutCraftPlan(expected?: ScoutCraftPlan) {
  if (!pending || (expected && pending !== expected)) return false;
  pending = undefined;
  notify();
  return true;
}
