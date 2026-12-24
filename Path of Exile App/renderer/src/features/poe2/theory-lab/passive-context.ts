import type { Build } from '../platform.ts';
import type { Poe2TreeBuildState, Poe2TreeData, TreeSnapshot } from '../tree-types.ts';
import { allowedForBuild, countPoints, indexTree, reachable, rootsFor, validateTreeSnapshot } from '../tree-model.ts';
import type { IndexedTreeNode } from '../tree-model.ts';

export interface PassiveContext {
  status: string;
  reason: string;
  points?: number;
  ascendancyPoints?: number;
  path?: string[];
}

type NodeMap = Map<string, IndexedTreeNode>;

function searchGraph(nodes: NodeMap, starts: string[], allowed: (node: IndexedTreeNode) => boolean) {
  const queue = [...starts];
  const previous = new Map<string, string | null>(starts.map(id => [id, null]));
  for (let cursor = 0; cursor < queue.length; cursor++) {
    const id = queue[cursor];
    for (const nextId of nodes.get(id)?.links ?? []) {
      const node = nodes.get(nextId);
      if (!node || previous.has(nextId) || !allowed(node)) continue;
      previous.set(nextId, id);
      queue.push(nextId);
    }
  }
  return previous;
}

function pathFor(previous: Map<string, string | null>, id: string) {
  if (!previous.has(id)) return undefined;
  const path: string[] = [];
  for (let current = id; previous.get(current) != null; current = previous.get(current)!) path.push(current);
  return path.reverse();
}

function finiteBudget(value: unknown, fallback: number) {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(0, Math.floor(value)) : fallback;
}

function snapshotForBuild(build: Build, className: string, ascendancy: string, raw?: Partial<TreeSnapshot>): TreeSnapshot {
  const level = finiteBudget(build.level, 1);
  return {
    className, ascendancy,
    ...(raw?.pointBudgetProvenance ? { pointBudgetProvenance: raw.pointBudgetProvenance } : {}),
    allocatedNodeIds: Array.isArray(raw?.allocatedNodeIds) ? raw.allocatedNodeIds : [],
    nodeWeaponSets: raw?.nodeWeaponSets ?? {},
    attributeSelections: raw?.attributeSelections ?? {},
    variantSelections: raw?.variantSelections ?? {},
    masterySelections: raw?.masterySelections ?? {},
    passivePointBudget: finiteBudget(raw?.passivePointBudget, Math.max(0, level - 1)),
    ascendancyPointBudget: finiteBudget(raw?.ascendancyPointBudget, 8),
    weaponSetPointBudgets: {
      '1': finiteBudget(raw?.weaponSetPointBudgets?.['1'], 0),
      '2': finiteBudget(raw?.weaponSetPointBudgets?.['2'], 0),
      '3': finiteBudget(raw?.weaponSetPointBudgets?.['3'], 0),
    },
  };
}

/** Read-only path context for individual goals, each measured from the active allocation. */
export function passiveContext(build: Build, tree: unknown, ids: string[]): Map<string, PassiveContext> {
  const unavailable = (reason: string) => new Map(ids.map(id => [id, { status: 'unavailable', reason }]));
  if (!ids.length) return new Map();
  const data = tree as Poe2TreeData | undefined;
  if (!data || data.game !== 'poe2' || !data.nodes || Array.isArray(data.nodes) ||
      !Array.isArray(data.classes) || !data.ascendancies || !data.classNodeOverrides || !data.classStartNodeIds || !data.ascendancyStartNodeIds) {
    return unavailable('Pinned passive graph is unavailable.');
  }
  const className = String(build.className ?? 'Warrior'), ascendancy = String(build.ascendancy ?? '');
  const cls = data.classes.find(row => row.name === className);
  if (!cls) return unavailable('The active class is absent from the pinned tree.');
  const chosenAscendancy = cls.ascendancies.find(row => row.name === ascendancy);
  if (ascendancy && !chosenAscendancy) return unavailable('The active ascendancy is absent from the pinned tree.');
  const ascId = chosenAscendancy?.id ?? '';
  const nodes = indexTree(data, className, undefined, ascendancy);
  const roots = rootsFor(data, className, ascendancy);
  if (!roots.length || !nodes.has(roots[0])) return unavailable('No valid class starting node exists in the pinned tree.');

  const raw = build.tree as Partial<TreeSnapshot> | undefined;
  if (raw && ((raw.className !== undefined && raw.className !== className) ||
      (raw.ascendancy !== undefined && raw.ascendancy !== ascendancy))) {
    return unavailable('Saved tree identity differs from the active character.');
  }
  const budgetKnown = !!raw && (raw.pointBudgetProvenance === 'verified' || raw.pointBudgetProvenance === 'manual') &&
    typeof raw.passivePointBudget === 'number' && typeof raw.ascendancyPointBudget === 'number';
  const snapshot = snapshotForBuild(build, className, ascendancy, raw);
  const initialErrors = validateTreeSnapshot(snapshot, nodes, roots, cls.treeIndex, ascId);
  const structuralError = initialErrors.find(error => !error.includes('exceeds its point budget'));
  if (structuralError) return unavailable('Active tree needs review: ' + structuralError);
  const selected = new Set([...roots, ...snapshot.allocatedNodeIds]);
  const shared = new Set([...selected].filter(id => !snapshot.nodeWeaponSets[id]?.length));
  const unconditional = new Set([...shared].filter(id => !nodes.get(id)?.unlockConstraint));
  const choices = new Map<string, string>();
  for (const id of selected) {
    const node = nodes.get(id);
    if (node?.type === 'choiceOption' && node.multipleChoiceParent) choices.set(node.multipleChoiceParent, id);
  }
  const permitted = (node: IndexedTreeNode) => {
    const choice = node.multipleChoiceParent && choices.get(node.multipleChoiceParent);
    return allowedForBuild(node, cls.treeIndex, ascId) && node.type !== 'masteryMarker' &&
      !snapshot.nodeWeaponSets[node.id]?.length && !(node.type === 'choiceOption' && choice && choice !== node.id);
  };
  // Build one multi-source traversal from the connected shared allocation. Each
  // candidate receives its own route; candidates never change subsequent starts.
  const previous = searchGraph(nodes, [...reachable(nodes, roots, unconditional)], node => permitted(node) && !node.unlockConstraint);
  let conditionalPrevious: ReturnType<typeof searchGraph> | undefined;
  const before = countPoints(nodes, roots, snapshot, 1);
  const result = new Map<string, PassiveContext>();
  for (const id of new Set(ids)) {
    const node = nodes.get(id);
    if (!node) {
      result.set(id, { status: 'unavailable', reason: 'No matching node in the pinned passive graph.' });
      continue;
    }
    if (!allowedForBuild(node, cls.treeIndex, ascId) ||
        (node.unlockConstraint?.ascendancy && node.unlockConstraint.ascendancy !== ascId)) {
      const required = node.ascendancyName ?? data.ascendancies[node.unlockConstraint?.ascendancy ?? '']?.name;
      result.set(id, { status: 'wrong-ascendancy', reason: required ? 'Requires ' + required + '.' : 'Outside the active class or ascendancy.' });
      continue;
    }
    if (node.type === 'masteryMarker') {
      result.set(id, { status: 'unavailable', reason: 'Source marker has no selectable effect in the passive export.' });
      continue;
    }
    if (node.unlockConstraint) {
      result.set(id, { status: 'conditional', reason: 'Requires a special passive unlock; availability must be confirmed in the tree.' });
      continue;
    }
    if (selected.has(id)) {
      const sets = snapshot.nodeWeaponSets[id];
      result.set(id, {
        status: sets?.length ? 'weapon-set' : 'allocated',
        reason: sets?.length ? 'Allocated in weapon set ' + sets.join(', ') + '.' : 'Allocated in the shared tree.',
        points: 0, ascendancyPoints: 0, path: [],
      });
      continue;
    }
    const path = pathFor(previous, id);
    if (!path) {
      conditionalPrevious ??= searchGraph(nodes, [...reachable(nodes, roots, shared)], permitted);
      const conditionalPath = pathFor(conditionalPrevious, id);
      result.set(id, conditionalPath
        ? { status: 'conditional', reason: 'A connected route depends on an unresolved passive unlock.' }
        : { status: 'disconnected', reason: 'No legal shared route from the current allocation; check weapon sets and ascendancy choices.' });
      continue;
    }
    const additions = path.filter(nodeId => !selected.has(nodeId));
    const candidate = { ...snapshot, allocatedNodeIds: [...snapshot.allocatedNodeIds, ...additions] };
    const totals = countPoints(nodes, roots, candidate, 1);
    const info = { points: totals.passive - before.passive, ascendancyPoints: totals.ascendancy - before.ascendancy, path: additions };
    const errors = validateTreeSnapshot(candidate, nodes, roots, cls.treeIndex, ascId);
    const error = errors.find(message => !message.includes('exceeds its point budget'));
    if (error) result.set(id, { ...info, status: 'disconnected', reason: error });
    else if (!budgetKnown) result.set(id, { ...info, status: 'unverified', reason: 'Connected shared route. Enter manual trial point budgets to stage it.' });
    else if (errors.length) result.set(id, { ...info, status: 'over-budget', reason: errors[0] + '.' });
    else result.set(id, { ...info, status: 'reachable', reason:
      'Connected shared route within ' + (raw?.pointBudgetProvenance === 'manual' ? 'manual planning' : 'verified') + ' budgets: ' +
      totals.passive + '/' + totals.passiveBudget + ' passive and ' + totals.ascendancy + '/' + totals.ascendancyBudget + ' ascendancy points after allocation.' });
  }
  return result;
}

/** Recheck and stage an individual route from the supplied draft. */
export function stagePassiveTrial(build: Build, tree: unknown, id: string): Build | undefined {
  const context = passiveContext(build, tree, [id]).get(id);
  if (context?.status !== 'reachable' || !context.path?.length) return undefined;
  const data = tree as Poe2TreeData;
  const className = String(build.className ?? 'Warrior'), ascendancy = String(build.ascendancy ?? '');
  const cls = data.classes.find(row => row.name === className);
  if (!cls) return undefined;
  const raw = build.tree as Partial<Poe2TreeBuildState> | undefined;
  const snapshot = snapshotForBuild(build, className, ascendancy, raw);
  const nodes = indexTree(data, className, undefined, ascendancy);
  const roots = rootsFor(data, className, ascendancy);
  const next: TreeSnapshot = {
    ...snapshot,
    allocatedNodeIds: [...new Set([...roots, ...snapshot.allocatedNodeIds, ...context.path])],
    attributeSelections: { ...snapshot.attributeSelections },
    variantSelections: { ...snapshot.variantSelections },
  };
  for (const nodeId of context.path) {
    const node = nodes.get(nodeId);
    if (node?.isGenericAttribute) next.attributeSelections[nodeId] ??= 'strength';
    if (node?.type === 'variant' && node.variantEffects?.length) next.variantSelections[nodeId] ??= node.variantEffects[0].effectId;
  }
  const ascId = cls.ascendancies.find(row => row.name === ascendancy)?.id ?? '';
  if (validateTreeSnapshot(next, nodes, roots, cls.treeIndex, ascId).length) return undefined;
  const treeState: Poe2TreeBuildState = {
    ...next, schemaVersion: 1,
    allocationMode: raw?.allocationMode ?? 0,
    savedStates: { ...raw?.savedStates, [className + '|' + ascendancy]: next },
  };
  return { tree: treeState };
}
/** Explicit user-supplied trial budget, saved only to the proposal draft. */
export function stagePassiveBudget(
  build: Build, tree: unknown, passive: number, ascendancyPoints: number,
): { changes?: Build; error?: string } {
  if (!Number.isInteger(passive) || passive < 0 || passive > 500 ||
      !Number.isInteger(ascendancyPoints) || ascendancyPoints < 0 || ascendancyPoints > 8) {
    return { error: 'Enter a whole passive budget from 0 to 500 and an ascendancy budget from 0 to 8.' };
  }
  const data = tree as Poe2TreeData | undefined;
  if (!data || data.game !== 'poe2' || !data.nodes || Array.isArray(data.nodes) ||
      !Array.isArray(data.classes) || !data.classNodeOverrides || !data.classStartNodeIds || !data.ascendancyStartNodeIds) {
    return { error: 'Pinned passive graph is unavailable.' };
  }
  const className = String(build.className ?? 'Warrior'), ascendancy = String(build.ascendancy ?? '');
  const cls = data.classes.find(row => row.name === className);
  if (!cls) return { error: 'The active class is absent from the pinned tree.' };
  const ascId = cls.ascendancies.find(row => row.name === ascendancy)?.id ?? '';
  if (ascendancy && !ascId) return { error: 'The active ascendancy is absent from the pinned tree.' };
  const raw = build.tree as Partial<Poe2TreeBuildState> | undefined;
  if (raw && ((raw.className !== undefined && raw.className !== className) ||
      (raw.ascendancy !== undefined && raw.ascendancy !== ascendancy))) {
    return { error: 'The saved tree does not match the active character.' };
  }
  const nodes = indexTree(data, className, undefined, ascendancy);
  const roots = rootsFor(data, className, ascendancy);
  if (!roots.length || !nodes.has(roots[0])) return { error: 'The active class has no valid starting node.' };
  const snapshot = snapshotForBuild(build, className, ascendancy, raw);
  const next: TreeSnapshot = {
    ...snapshot,
    allocatedNodeIds: [...new Set([...roots, ...snapshot.allocatedNodeIds])],
    passivePointBudget: passive,
    ascendancyPointBudget: ascendancyPoints,
    pointBudgetProvenance: 'manual',
  };
  const errors = validateTreeSnapshot(next, nodes, roots, cls.treeIndex, ascId);
  if (errors.length) return { error: 'Cannot stage this budget: ' + errors[0] + '.' };
  const treeState: Poe2TreeBuildState = {
    ...next, schemaVersion: 1, allocationMode: raw?.allocationMode ?? 0,
    savedStates: { ...raw?.savedStates, [className + '|' + ascendancy]: next },
  };
  return { changes: { tree: treeState } };
}