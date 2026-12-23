import type { Build } from '../platform.ts';
import { indexTree, rootsFor, validateTreeSnapshot } from '../tree-model.ts';
import type { Poe2TreeBuildState, Poe2TreeData, TreeSnapshot } from '../tree-types.ts';
import { planRoute } from '../tree-planner/route-plan.ts';
import { usedLinks } from './indexing.ts';
import type { LinkChoice, Note } from './types.ts';

type Context = { snapshot: TreeSnapshot; nodes: ReturnType<typeof indexTree>; roots: string[]; classIndex: number; ascendancyId: string; budgetKnown: boolean };
const finite = (value: unknown, fallback: number, max = 500) =>
  typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.min(max, Math.floor(value))) : fallback;

export function linkedPassiveGoals(note: Note): LinkChoice[] {
  return [...new Map(usedLinks(note).filter(link => link.kind === 'passive')
    .map(link => [link.sourceId, { kind: link.kind, sourceId: link.sourceId, title: link.title }])).values()];
}

export function prepareNoteTree(build: Build, tree: unknown): { context?: Context; error?: string } {
  const data = tree as Poe2TreeData | undefined;
  if (!data || data.game !== 'poe2' || !data.nodes || Array.isArray(data.nodes) || !Array.isArray(data.classes) ||
      !data.classNodeOverrides || !data.classStartNodeIds || !data.ascendancyStartNodeIds) {
    return { error: 'Pinned passive tree data is unavailable.' };
  }
  const className = String(build.className ?? 'Warrior'), ascendancy = String(build.ascendancy ?? '');
  const cls = data.classes.find(row => row.name === className);
  const ascendancyId = cls?.ascendancies.find(row => row.name === ascendancy)?.id ?? '';
  if (!cls || ascendancy && !ascendancyId) return { error: 'This build identity is unavailable in the pinned passive tree.' };
  const raw = build.tree as Partial<Poe2TreeBuildState> | undefined;
  if (raw && ((raw.className !== undefined && raw.className !== className) ||
      (raw.ascendancy !== undefined && raw.ascendancy !== ascendancy))) {
    return { error: 'Saved passive allocation does not match the selected build identity.' };
  }
  const nodes = indexTree(data, className, undefined, ascendancy);
  const roots = rootsFor(data, className, ascendancy);
  if (!roots.length || !nodes.has(roots[0])) return { error: 'The build has no matching passive start.' };
  const budgetKnown = !!raw && (raw.pointBudgetProvenance === 'verified' || raw.pointBudgetProvenance === 'manual') &&
    typeof raw.passivePointBudget === 'number' && Number.isFinite(raw.passivePointBudget) &&
    typeof raw.ascendancyPointBudget === 'number' && Number.isFinite(raw.ascendancyPointBudget);
  const snapshot: TreeSnapshot = {
    className, ascendancy,
    allocatedNodeIds: Array.isArray(raw?.allocatedNodeIds) ? [...new Set(raw.allocatedNodeIds.filter(id => typeof id === 'string'))] : [],
    nodeWeaponSets: raw?.nodeWeaponSets ?? {},
    attributeSelections: raw?.attributeSelections ?? {},
    variantSelections: raw?.variantSelections ?? {},
    masterySelections: raw?.masterySelections ?? {},
    passivePointBudget: finite(raw?.passivePointBudget, Math.max(0, finite(build.level, 1) - 1)),
    ascendancyPointBudget: finite(raw?.ascendancyPointBudget, 8, 8),
    weaponSetPointBudgets: {
      '1': finite(raw?.weaponSetPointBudgets?.['1'], 0),
      '2': finite(raw?.weaponSetPointBudgets?.['2'], 0),
      '3': finite(raw?.weaponSetPointBudgets?.['3'], 0),
    },
    pointBudgetProvenance: budgetKnown ? raw?.pointBudgetProvenance : 'unverified',
  };
  const structural = validateTreeSnapshot(snapshot, nodes, roots, cls.treeIndex, ascendancyId)
    .filter(error => !error.includes('exceeds its point budget'));
  if (structural.length) return { error: 'Review the saved tree before making a variant. ' + structural[0] + '.' };
  return { context: { snapshot, nodes, roots, classIndex: cls.treeIndex, ascendancyId, budgetKnown } };
}

export function notePassivePlan(context: Context, goals: string[]) {
  return planRoute(context.nodes, context.roots, context.snapshot, context.classIndex, context.ascendancyId, goals);
}

/** Revalidate the reviewed route, returning a distinct build snapshot for Lab creation only. */
export function noteRouteVariant(build: Build, data: unknown, goals: string[]): Build | undefined {
  const { context } = prepareNoteTree(build, data);
  if (!context?.budgetKnown || !goals.length) return undefined;
  const plan = notePassivePlan(context, goals);
  if (!plan.canApply || plan.rows.some(row => row.error)) return undefined;
  const next: TreeSnapshot = { ...plan.next, allocatedNodeIds: [...new Set([...context.roots, ...plan.next.allocatedNodeIds])] };
  if (validateTreeSnapshot(next, context.nodes, context.roots, context.classIndex, context.ascendancyId).length) return undefined;
  const raw = build.tree as Partial<Poe2TreeBuildState> | undefined;
  const treeState: Poe2TreeBuildState = {
    ...next, schemaVersion: 1, allocationMode: 0,
    savedStates: { ...raw?.savedStates, [next.className + '|' + next.ascendancy]: next },
  };
  return { ...build, tree: treeState };
}
