import { allowedForBuild, countPoints, reachable, shortestPath, validateTreeSnapshot } from '../tree-model.ts';
import type { IndexedTreeNode } from '../tree-model.ts';
import type { TreeSnapshot } from '../tree-types.ts';

export interface RouteGoal {
  id: string;
  path: string[];
  passive: number;
  ascendancy: number;
  error?: string;
}

export function planRoute(
  nodes: Map<string, IndexedTreeNode>,
  roots: string[],
  snapshot: TreeSnapshot,
  classIndex: number,
  ascendancyId: string,
  goals: string[],
  avoidNodes: ReadonlySet<string> = new Set(),
) {
  const next: TreeSnapshot = {
    ...snapshot,
    allocatedNodeIds: [...snapshot.allocatedNodeIds],
    attributeSelections: { ...snapshot.attributeSelections },
    variantSelections: { ...snapshot.variantSelections },
  };
  const selected = new Set([...roots, ...next.allocatedNodeIds]);
  const shared = new Set([...selected].filter(id => !snapshot.nodeWeaponSets[id]?.length));
  const rows: RouteGoal[] = [];
  const routes: string[][] = [];
  const before = countPoints(nodes, roots, snapshot, 1);
  for (const id of goals) {
    const row: RouteGoal = { id, path: [], passive: 0, ascendancy: 0 };
    rows.push(row);
    const target = nodes.get(id);
    if (!target || !allowedForBuild(target, classIndex, ascendancyId) ||
        target.type === 'masteryMarker' || target.unlockConstraint) {
      row.error = 'This goal requires a different class, ascendancy or manual unlock.';
      continue;
    }
    if (avoidNodes.has(id)) { row.error = 'A goal is marked as avoided.'; continue; }
    if (shared.has(id)) continue;
    const starts = [...reachable(nodes, roots, shared)];
    const hasChoice = (node: IndexedTreeNode) => node.type === 'choiceOption' && node.multipleChoiceParent &&
      [...selected].some(other => other !== node.id &&
        nodes.get(other)?.multipleChoiceParent === node.multipleChoiceParent);
    const route = shortestPath(nodes, starts, id, node =>
      allowedForBuild(node, classIndex, ascendancyId) && node.type !== 'masteryMarker' &&
      !snapshot.nodeWeaponSets[node.id]?.length && !node.unlockConstraint && !hasChoice(node) && !avoidNodes.has(node.id));
    if (!route) {
      row.error = 'No available shared path reaches this goal.';
      continue;
    }
    const additions = route.filter(node => !selected.has(node));
    const candidate: TreeSnapshot = { ...next, allocatedNodeIds: [...next.allocatedNodeIds, ...additions] };
    const errors = validateTreeSnapshot(candidate, nodes, roots, classIndex, ascendancyId)
      .filter(error => !error.includes('exceeds its point budget'));
    if (errors.length) {
      row.error = errors[0];
      continue;
    }
    const previous = countPoints(nodes, roots, next, 1);
    next.allocatedNodeIds = candidate.allocatedNodeIds;
    for (const nodeId of additions) {
      shared.add(nodeId);
      selected.add(nodeId);
      const node = nodes.get(nodeId)!;
      if (node.isGenericAttribute) next.attributeSelections[nodeId] ??= 'strength';
      if (node.type === 'variant' && node.variantEffects?.length) next.variantSelections[nodeId] ??= node.variantEffects[0].effectId;
    }
    row.path = additions;
    const totals = countPoints(nodes, roots, next, 1);
    row.passive = totals.passive - previous.passive;
    row.ascendancy = totals.ascendancy - previous.ascendancy;
    routes.push(route);
  }
  const after = countPoints(nodes, roots, next, 1);
  const errors = validateTreeSnapshot(next, nodes, roots, classIndex, ascendancyId);
  return { next, before, after, rows, routes, errors,
    canApply: snapshot.pointBudgetProvenance !== 'unverified' &&
      next.allocatedNodeIds.length > snapshot.allocatedNodeIds.length &&
      !errors.length && rows.every(row => !row.error) };
}
