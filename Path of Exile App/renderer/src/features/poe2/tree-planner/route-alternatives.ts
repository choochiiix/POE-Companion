import { allowedForBuild } from '../tree-model.ts';
import type { IndexedTreeNode } from '../tree-model.ts';
import type { TreeSnapshot } from '../tree-types.ts';
import { planRoute } from './route-plan.ts';

type Plan = ReturnType<typeof planRoute>;
export type RouteConstraints = { avoid: string[]; required: string[] };
export type RouteAlternative = { plan?: Plan; limitation?: string; added: string[]; traded: string[] };

export const emptyConstraints: RouteConstraints = { avoid: [], required: [] };

export function alternativeRoute(
  nodes: Map<string, IndexedTreeNode>,
  roots: string[],
  snapshot: TreeSnapshot,
  classIndex: number,
  ascendancy: string,
  goals: string[],
  original: Plan,
  constraints: RouteConstraints,
): RouteAlternative {
  const avoid = new Set(constraints.avoid);
  const required = new Set(constraints.required);
  const allocated = new Set([...roots, ...snapshot.allocatedNodeIds]);
  const invalid = (message: string): RouteAlternative => ({ limitation: message, added: [], traded: [] });
  if (!goals.length) return invalid('Queue a route goal first.');
  for (const id of avoid) {
    if (required.has(id)) return invalid('A travel node cannot be both avoided and required.');
    if (allocated.has(id)) return invalid('Remove an avoid constraint on a node already allocated or used as a start.');
    if (goals.includes(id)) return invalid('Remove an avoid constraint on a queued goal.');
    const node = nodes.get(id);
    if (!node || !allowedForBuild(node, classIndex, ascendancy)) return invalid('An avoided node is outside the active tree.');
  }
  for (const id of required) {
    const node = nodes.get(id);
    if (!node || !allowedForBuild(node, classIndex, ascendancy) || node.type === 'masteryMarker')
      return invalid('A required node is outside the active tree.');
  }
  const waypoints = [...new Set([...required, ...goals])];
  const plan = planRoute(nodes, roots, snapshot, classIndex, ascendancy, waypoints, avoid);
  const originalIds = new Set(original.rows.flatMap(row => row.path));
  const alternateIds = new Set(plan.rows.flatMap(row => row.path));
  return {
    plan,
    added: [...alternateIds].filter(id => !originalIds.has(id)),
    traded: [...originalIds].filter(id => !alternateIds.has(id)),
  };
}
