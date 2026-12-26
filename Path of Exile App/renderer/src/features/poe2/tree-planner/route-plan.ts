import { allowedForBuild, countPoints, isWeaponMastery, reachable, shortestPaths, validateTreeSnapshot } from '../tree-model.ts';
import type { IndexedTreeNode } from '../tree-model.ts';
import type { TreeSnapshot, WeaponSetId } from '../tree-types.ts';

export interface RouteGoal {
  id: string;
  path: string[];
  passive: number;
  ascendancy: number;
  error?: string;
}

/** A small query-local cache. Only traversal is reused. Every proposed path
 * still runs the normal allocation checks and counts all point pools. */
export type RouteFrontiers = Map<string, {
  nodes: Map<string, IndexedTreeNode>;
  pathTo: ReturnType<typeof shortestPaths>;
}>;

export function planRoute(
  nodes: Map<string, IndexedTreeNode>,
  roots: string[],
  snapshot: TreeSnapshot,
  classIndex: number,
  ascendancyId: string,
  goals: string[],
  avoidNodes: ReadonlySet<string> = new Set(),
  frontiers?: RouteFrontiers,
  masterySet?: WeaponSetId,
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
    const mastery = masterySet && isWeaponMastery(target) ? masterySet : undefined;
    if (mastery && selected.has(id)) {
      const assigned = next.nodeWeaponSets[id] ?? [];
      if (assigned.includes(mastery)) continue;
      const candidate = { ...next, nodeWeaponSets: { ...next.nodeWeaponSets, [id]: [...assigned, mastery] } };
      const conflict = validateTreeSnapshot(candidate, nodes, roots, classIndex, ascendancyId)
        .find(error => !error.includes('exceeds its point budget'));
      if (conflict) row.error = conflict;
      else next.nodeWeaponSets = candidate.nodeWeaponSets;
      continue;
    }
    const starts = [...reachable(nodes, roots, shared)];
    const excluded = new Set(avoidNodes);
    for (const [node, sets] of Object.entries(snapshot.nodeWeaponSets)) if (sets?.length) excluded.add(node);
    // Freeze choice membership before the next goal modifies the allocation.
    const chosen = [...selected];
    const key = frontiers ? JSON.stringify([classIndex, ascendancyId, starts, chosen, [...excluded]]) : '';
    const cached = frontiers?.get(key);
    let pathTo = cached?.nodes === nodes ? cached.pathTo : undefined;
    if (!pathTo) {
      const hasChoice = (node: IndexedTreeNode) => node.type === 'choiceOption' && node.multipleChoiceParent &&
        chosen.some(other => other !== node.id &&
          nodes.get(other)?.multipleChoiceParent === node.multipleChoiceParent);
      pathTo = shortestPaths(nodes, starts, node =>
        allowedForBuild(node, classIndex, ascendancyId) && node.type !== 'masteryMarker' &&
        !excluded.has(node.id) && !node.unlockConstraint && !hasChoice(node));
      if (frontiers) {
        if (frontiers.size >= 16) frontiers.delete(frontiers.keys().next().value!);
        frontiers.set(key, { nodes, pathTo });
      }
    }
    const route = pathTo(id);
    if (!route) {
      row.error = 'No available shared path reaches this goal.';
      continue;
    }
    const additions = route.filter(node => !selected.has(node));
    const candidate: TreeSnapshot = { ...next,
      nodeWeaponSets: mastery ? { ...next.nodeWeaponSets, [id]: [mastery] } : next.nodeWeaponSets,
      allocatedNodeIds: [...next.allocatedNodeIds, ...additions] };
    const errors = validateTreeSnapshot(candidate, nodes, roots, classIndex, ascendancyId)
      .filter(error => !error.includes('exceeds its point budget'));
    if (errors.length) {
      row.error = errors[0];
      continue;
    }
    const previous = countPoints(nodes, roots, next, 1);
    next.allocatedNodeIds = candidate.allocatedNodeIds;
    next.nodeWeaponSets = candidate.nodeWeaponSets;
    for (const nodeId of additions) {
      if (!next.nodeWeaponSets[nodeId]?.length) shared.add(nodeId);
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
      (next.allocatedNodeIds.length > snapshot.allocatedNodeIds.length || next.nodeWeaponSets !== snapshot.nodeWeaponSets) &&
      !errors.length && rows.every(row => !row.error) };
}
