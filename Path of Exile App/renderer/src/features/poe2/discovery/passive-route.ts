import type { Poe2TreeData, TreeSnapshot } from '../tree-types.ts';
import { countPoints, rootsFor, ascendancyId, type IndexedTreeNode } from '../tree-model.ts';
import { planRoute, type RouteFrontiers } from '../tree-planner/route-plan.ts';

export const alternateAccessNode = '16433';

function alternate(tree: Poe2TreeData, nodes: Map<string, IndexedTreeNode>, start: TreeSnapshot) {
  const effect = start.variantSelections[alternateAccessNode];
  const choice = nodes
    .get(alternateAccessNode)
    ?.variantEffects?.find((entry) => entry.effectId === effect);
  const label = choice?.stats.find((stat) =>
    /^Can Allocate Passive Skills from the [A-Za-z ]+'s starting point$/i.test(stat),
  );
  const name = label?.match(/the ([A-Za-z ]+)'s starting point$/i)?.[1];
  return name ? { name, root: tree.classStartNodeIds[name] } : undefined;
}

export function activeRoots(
  tree: Poe2TreeData,
  nodes: Map<string, IndexedTreeNode>,
  start: TreeSnapshot,
) {
  const roots = rootsFor(tree, start.className, start.ascendancy);
  if (start.allocatedNodeIds.includes(alternateAccessNode)) {
    const extra = alternate(tree, nodes, start)?.root;
    if (extra && !roots.includes(extra)) roots.push(extra);
  }
  return roots;
}

/** The alternate start is available only after the exact enabling allocation
 * has succeeded. The real planner checks every connection and all point pools. */
export function planPassiveRoute(
  tree: Poe2TreeData,
  nodes: Map<string, IndexedTreeNode>,
  start: TreeSnapshot,
  classIndex: number,
  goals: string[],
  frontiers?: RouteFrontiers,
  masterySet: 1 | 2 | 3 = 1,
) {
  const asc = ascendancyId(tree, start.className, start.ascendancy);
  const initial = activeRoots(tree, nodes, start);
  const access = goals.includes(alternateAccessNode);
  const first = access
    ? planRoute(nodes, initial, start, classIndex, asc, [alternateAccessNode], undefined, frontiers)
    : undefined;
  const partial = first?.next ?? start;
  const hasSeeker = partial.allocatedNodeIds.includes(alternateAccessNode);
  const extra = hasSeeker ? alternate(tree, nodes, partial) : undefined;
  const routeRoots = activeRoots(tree, nodes, partial);
  const remaining = goals.filter((id) => id !== alternateAccessNode);
  const rest = planRoute(
    nodes,
    routeRoots,
    partial,
    classIndex,
    asc,
    remaining,
    undefined,
    frontiers,
    masterySet,
  );
  const rows = [...(first?.rows ?? []), ...rest.rows];
  const before = countPoints(nodes, initial, start, 1);
  const errors = [...new Set([...(first?.errors ?? []), ...rest.errors])];
  if (hasSeeker && !extra?.root) errors.push('Select the exact alternate start for Path Seeker.');
  return {
    ...rest,
    rows,
    errors,
    before,
    routeRoots,
    hasSeeker,
    alternateRoot: extra?.root,
    alternateClass: extra?.name,
  };
}
