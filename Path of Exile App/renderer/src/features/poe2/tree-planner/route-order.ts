import type { IndexedTreeNode } from '../tree-model.ts';
import type { TreeSnapshot } from '../tree-types.ts';
import { planRoute } from './route-plan.ts';

type Plan = ReturnType<typeof planRoute>;
type RouteCost = { passive: number; ascendancy: number; nodes: number };

export interface RouteOrderPreview {
  evaluated: number;
  before: RouteCost;
  after?: RouteCost;
  goals?: string[];
  message: string;
}

function cost(plan: Plan): RouteCost {
  return {
    passive: plan.after.passive - plan.before.passive,
    ascendancy: plan.after.ascendancy - plan.before.ascendancy,
    nodes: plan.rows.reduce((sum, row) => sum + row.path.length, 0),
  };
}

function admissible(candidate: Plan, original: Plan) {
  return candidate.rows.every(row => !row.error) &&
    candidate.errors.every(error => error.includes('exceeds its point budget')) &&
    Math.max(0, candidate.after.passive - candidate.after.passiveBudget) <=
      Math.max(0, original.after.passive - original.after.passiveBudget) &&
    Math.max(0, candidate.after.ascendancy - candidate.after.ascendancyBudget) <=
      Math.max(0, original.after.ascendancy - original.after.ascendancyBudget) &&
    candidate.errors.every(error => original.errors.includes(error));
}

/** Test a bounded deterministic set of orders using the existing legal route planner. */
export function shorterRouteOrder(
  nodes: Map<string, IndexedTreeNode>,
  roots: string[],
  snapshot: TreeSnapshot,
  classIndex: number,
  ascendancyId: string,
  goals: string[],
  baseline: Plan,
): RouteOrderPreview {
  const before = cost(baseline);
  if (goals.length < 2) return { evaluated: 0, before, message: 'Queue two or more goals to compare route orders.' };
  if (baseline.rows.some(row => row.error) || baseline.errors.some(error => !error.includes('exceeds its point budget'))) {
    return { evaluated: 0, before, message: 'Resolve unavailable goals before comparing their order.' };
  }
  const limit = Math.max(1, Math.min(24, Math.floor(96 / goals.length)));
  let evaluated = 0;
  const found: { best?: { goals: string[]; cost: RouteCost } } = {};
  const seen = new Set([JSON.stringify(goals)]);
  const consider = (order: string[]) => {
    const key = JSON.stringify(order);
    if (evaluated >= limit || seen.has(key)) return;
    seen.add(key);
    evaluated++;
    const candidate = planRoute(nodes, roots, snapshot, classIndex, ascendancyId, order);
    if (!admissible(candidate, baseline)) return;
    const next = cost(candidate);
    const total = next.passive + next.ascendancy;
    if (next.passive > before.passive || next.ascendancy > before.ascendancy ||
        total >= before.passive + before.ascendancy ||
        (found.best && total >= found.best.cost.passive + found.best.cost.ascendancy)) return;
    found.best = { goals: order, cost: next };
  };

  // A distant goal can establish the shared trunk sooner. Test both directions
  // before making local reorderings of the original sequence.
  const legCosts = new Map(baseline.rows.map(row => [row.id, row.passive + row.ascendancy]));
  const sorted = [...goals].sort((a, b) => (legCosts.get(b) ?? 0) - (legCosts.get(a) ?? 0));
  consider(sorted);
  consider([...sorted].reverse());
  consider([...goals].reverse());
  for (let index = 1; index < goals.length && evaluated < limit; index++) {
    consider([goals[index], ...goals.slice(0, index), ...goals.slice(index + 1)]);
  }
  for (let first = 0; first < goals.length && evaluated < limit; first++) {
    for (let second = first + 1; second < goals.length && evaluated < limit; second++) {
      const order = [...goals];
      [order[first], order[second]] = [order[second], order[first]];
      consider(order);
    }
  }
  const best = found.best;
  if (!best) {
    return { before, evaluated, message: 'No shorter legal order found among the checked alternatives.' };
  }
  return { before, evaluated, after: best.cost, goals: best.goals, message: 'A shorter connected route is available.' };
}
