import { createItem, eligibleMods, type Engine, type Item } from '../../../../../crafting-engine/poe2/engine.ts';
import { startWorkshop, type CraftSession } from '../../../../../crafting-engine/poe2/session.ts';
import { actionIdentity, previewWorkshop } from '../../../../../crafting-engine/poe2/workshop.ts';

export const PRACTICE_ACTIONS = ['transmutation', 'augmentation', 'regal', 'alchemy', 'exalted', 'chaos', 'annulment', 'divine'] as const;
export type PracticeAction = typeof PRACTICE_ACTIONS[number];
export type PracticeGoal = { rarity: 'magic' | 'rare'; modId?: string };
export type PracticeConfig = { goal: PracticeGoal; itemLevel: number; seed: number; limit: number; budget: 'steps' | 'materials' };

export function practiceTargets(engine: Engine, itemLevel: number, rarity: PracticeGoal['rarity']) {
  try {
    const item = createItem(engine.base, itemLevel, rarity);
    return eligibleMods(engine, item).map(row => row.mod)
      .filter(mod => mod.stats.every(stat => Number.isSafeInteger(stat.min) && Number.isSafeInteger(stat.max)));
  } catch { return []; }
}

function materialCount(costs: Readonly<Record<string, number>>) {
  return Object.values(costs).reduce((sum, amount) => sum + amount, 0);
}

export function practiceGoalMet(item: Item, goal: PracticeGoal) {
  return !item.special?.destroyed && item.rarity === goal.rarity &&
    (!goal.modId || item.modifiers.some(row => row.id === goal.modId));
}

export interface Practice {
  config: PracticeConfig;
  session: CraftSession;
  status: () => 'Goal reached' | 'Budget used' | 'In progress';
  used: () => number;
  preview: (action: PracticeAction) => ReturnType<typeof previewWorkshop> & { cost: number };
  apply: (action: PracticeAction) => ReturnType<CraftSession['apply']>;
  undo: () => boolean;
  retry: () => Practice;
  evidence: () => Record<string, unknown>;
}

export function beginPractice(engine: Engine, requested: PracticeConfig): Practice {
  const config = structuredClone(requested);
  if (!Number.isSafeInteger(config.limit) || config.limit < 1 || config.limit > 50)
    throw Error('Choose a budget of 1–50.');
  if (!Number.isSafeInteger(config.seed) || config.seed < 0 || config.seed > 0xffffffff)
    throw Error('Choose a seed from 0 to 4294967295.');
  if (!['magic','rare'].includes(config.goal.rarity) || !['steps','materials'].includes(config.budget))
    throw Error('Choose a supported goal and budget.');
  const session = startWorkshop(engine, config.itemLevel, config.seed);
  const initial = previewWorkshop(engine, session.item, config.goal.rarity === 'rare' ? 'alchemy' : 'transmutation');
  if (initial.reason) throw Error('Practice from a normal item is unavailable: ' + initial.reason);
  if (config.goal.modId && !practiceTargets(engine, config.itemLevel, config.goal.rarity).some(mod => mod.id === config.goal.modId))
    throw Error('The selected exact tier is outside the ordinary eligible pool.');
  function used() { return config.budget === 'steps' ? session.step : materialCount(session.spentById); }
  function status() { return practiceGoalMet(session.item, config.goal) ? 'Goal reached' : used() >= config.limit ? 'Budget used' : 'In progress'; }
  function preview(action: PracticeAction) {
    const result = previewWorkshop(session.engine, session.item, action);
    const cost = config.budget === 'steps' ? 1 : result.costs.reduce((sum, id) => sum + (result.amounts?.[id] ?? 1), 0);
    const reason = !PRACTICE_ACTIONS.includes(action) ? 'Action unavailable in practice.' :
      status() !== 'In progress' ? status() + '. Undo or retry to continue.' : result.reason ??
      (used() + cost > config.limit ? 'Exceeds remaining budget.' : null);
    return { ...result, reason, cost };
  }
  function apply(action: PracticeAction) {
    const next = preview(action);
    if (next.reason) return { ok: false as const, reason: next.reason };
    return session.apply(action);
  }
  return { config, session, status, used, preview, apply, undo: () => session.undo(),
    retry: () => beginPractice(engine, config),
    evidence: () => ({
      format: 'poe2-practice-bench-v1', patch: engine.patch, baseId: engine.base.id, config,
      status: status(), used: used(), materials: session.spentById,
      actions: session.history.map(row => ({
        kind: row.kind, action: row.kind === 'currency' ? actionIdentity(row.id) ?? row.id : row.augment.id,
        costs: row.costs, amounts: row.amounts, after: { ...row.after, base: row.after.base.id },
      })),
      output: { ...session.item, base: session.item.base.id },
    }) };
}
