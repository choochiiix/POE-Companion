import type { Profile } from './types.ts';
import type { TheoryRelation, TreeNode } from '../theory-data.ts';
import type { Build } from '../platform.ts';
import type { Poe2TreeData, TreeSnapshot, WeaponSetId } from '../tree-types.ts';
import { allowedForBuild, allocationPath, ascendancyId, countPoints, indexTree, reachable, rootsFor, selectedForSet, validateTreeSnapshot, type IndexedTreeNode } from '../tree-model.ts';
import { passiveContext } from '../theory-lab/passive-context.ts';
import { weaponSetsFor } from '../weaponSets.ts';

export type PassiveFit = { id: string; name: string; cost?: number; explanation: string; conditions: string[]; status: 'nearby' | 'review' | 'allocated' | 'unreachable' };
const cap = 96;
const unique = (values: string[]) => [...new Set(values.filter(Boolean))];
const record = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
const text = (value: unknown) => typeof value === 'string' ? value : '';
const asc = (value: unknown) => value === 'None' ? '' : text(value);
const validBudget = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 500;

function normalizeDraft(build: Build) {
  const raw = record(build.tree);
  const className = text(build.className) || text(raw.className);
  const ascendancy = build.ascendancy !== undefined ? asc(build.ascendancy) : asc(raw.ascendancy);
  const tree = build.tree ? { ...raw, ...(raw.ascendancy !== undefined ? { ascendancy: asc(raw.ascendancy) } : {}) } : undefined;
  return { ...build, className, ascendancy, ...(tree ? { tree } : {}) } as Build;
}

function graphContext(build: Build, tree: unknown, set: WeaponSetId) {
  const raw = record(build.tree) as Partial<TreeSnapshot>;
  const data = tree as Poe2TreeData | undefined;
  if (!data || data.game !== 'poe2' || !data.nodes || Array.isArray(data.nodes) || !Array.isArray(data.classes) || !data.ascendancies || !data.classNodeOverrides || !data.classStartNodeIds || !data.ascendancyStartNodeIds) return null;
  const className = text(build.className), ascendancy = asc(build.ascendancy);
  const cls = data.classes.find(row => row.name === className);
  const ascId = ascendancyId(data, className, ascendancy);
  if (!cls || (ascendancy && !ascId) || (raw.className !== undefined && raw.className !== className) || (raw.ascendancy !== undefined && asc(raw.ascendancy) !== ascendancy)) return null;
  const nodes = indexTree(data, className, undefined, ascendancy);
  const roots = rootsFor(data, className, ascendancy);
  if (!roots.length || !nodes.has(roots[0]) || !Array.isArray(raw.allocatedNodeIds)) return null;
  const known = (raw.pointBudgetProvenance === 'verified' || raw.pointBudgetProvenance === 'manual') && validBudget(raw.passivePointBudget) && validBudget(raw.ascendancyPointBudget);
  const weaponKnown = validBudget(raw.weaponSetPointBudgets?.[String(set) as '1'|'2'|'3']);
  const snapshot: TreeSnapshot = { className, ascendancy, allocatedNodeIds: raw.allocatedNodeIds, nodeWeaponSets: raw.nodeWeaponSets ?? {}, attributeSelections: raw.attributeSelections ?? {}, variantSelections: raw.variantSelections ?? {}, masterySelections: raw.masterySelections ?? {}, passivePointBudget: validBudget(raw.passivePointBudget) ? raw.passivePointBudget : 0, ascendancyPointBudget: validBudget(raw.ascendancyPointBudget) ? raw.ascendancyPointBudget : 0, weaponSetPointBudgets: { '1': raw.weaponSetPointBudgets?.['1'] ?? 0, '2': raw.weaponSetPointBudgets?.['2'] ?? 0, '3': raw.weaponSetPointBudgets?.['3'] ?? 0 }, pointBudgetProvenance: raw.pointBudgetProvenance };
  const structural = validateTreeSnapshot(snapshot, nodes, roots, cls.treeIndex, ascId).find(error => !error.includes('exceeds its point budget'));
  const choices = new Map<string, string>();
  for (const id of snapshot.allocatedNodeIds) { const node = nodes.get(id); if (node?.type === 'choiceOption' && node.multipleChoiceParent) choices.set(node.multipleChoiceParent, id); }
  const allocated = new Set(snapshot.allocatedNodeIds);
  const active = new Set([...allocated].filter(id => selectedForSet(id, allocated, snapshot.nodeWeaponSets, set)));
  const start = reachable(nodes, roots, active);
  const permitted = (node: IndexedTreeNode) => allowedForBuild(node, cls.treeIndex, ascId) && node.type !== 'masteryMarker' && !node.unlockConstraint &&
    (!snapshot.nodeWeaponSets[node.id]?.length || snapshot.nodeWeaponSets[node.id].includes(set)) &&
    !(node.type === 'choiceOption' && node.multipleChoiceParent && choices.has(node.multipleChoiceParent) && choices.get(node.multipleChoiceParent) !== node.id);
  // Multi-source distance only bounds the candidates examined. Actual routes and budgets are validated below.
  const distance = new Map([...start].map(id => [id, 0]));
  const queue = [...start];
  for (let cursor = 0; cursor < queue.length; cursor++) for (const id of nodes.get(queue[cursor])?.links ?? []) {
    const node = nodes.get(id);
    if (!node || distance.has(id) || !permitted(node)) continue;
    distance.set(id, (distance.get(queue[cursor]) ?? 0) + 1); queue.push(id);
  }
  const before = countPoints(nodes, roots, snapshot, set);
  return { nodes, roots, cls, ascId, snapshot, allocated, active, start, permitted, structural, known, weaponKnown, before, distance, set };
}

function weaponRoute(context: NonNullable<ReturnType<typeof graphContext>>, id: string) {
  const { nodes, roots, cls, ascId, snapshot, start, permitted, set, structural, known, weaponKnown, before } = context;
  const node = nodes.get(id);
  if (structural || !node || node.ascendancyId || !permitted(node) || context.allocated.has(id)) return null;
  const path = allocationPath(nodes, roots, start, id, permitted);
  if (!path?.length) return null;
  const additions = path.filter(next => !context.allocated.has(next) && !roots.includes(next));
  if (!additions.includes(id)) return null;
  // Tree's weapon-allocation mode spends shared points on the path, and assigns the selected node to the active set.
  const candidate: TreeSnapshot = { ...snapshot, allocatedNodeIds: [...snapshot.allocatedNodeIds, ...additions], nodeWeaponSets: { ...snapshot.nodeWeaponSets, [id]: [set] } };
  const errors = validateTreeSnapshot(candidate, nodes, roots, cls.treeIndex, ascId);
  if (errors.some(error => !error.includes('exceeds its point budget'))) return null;
  const totals = countPoints(nodes, roots, candidate, set);
  const cost = totals.passive - before.passive + totals.ascendancy - before.ascendancy + totals[`weapon${set}`] - before[`weapon${set}`];
  if (!known || !weaponKnown) return { cost, ready: false, reason: `Weapon set ${set} route found. Recorded point budget is unverified.` };
  if (errors.length) return null;
  return { cost, ready: true, reason: `Connected path for weapon set ${set}: ${totals.passive - before.passive} shared and ${totals[`weapon${set}`] - before[`weapon${set}`]} weapon-set points.` };
}

function fullStats(node: TreeNode | IndexedTreeNode | undefined) {
  const stats = Array.isArray(node?.stats) ? node.stats.filter((line): line is string => typeof line === 'string') : [];
  const alternatives = Array.isArray(node?.variantEffects) ? node.variantEffects.flatMap(value => {
    const variant = record(value);
    return Array.isArray(variant.stats) ? [`Choice ${String(variant.effectId ?? 'unknown')}: ${variant.stats.filter(line => typeof line === 'string').join(' · ')}`] : [];
  }) : [];
  return unique([...stats, ...alternatives]);
}

/** Match only exact skill relationships. Path availability is independent of any claim of numerical benefit. */
export function passiveFit(profile: Profile, tree: unknown, relations: TheoryRelation[], nodes: TreeNode[]): PassiveFit[] {
  const build = normalizeDraft(profile.draft);
  const set = build.weaponSet === 2 || build.weaponSet === 3 ? build.weaponSet : 1;
  const groupSet = profile.group.weaponSet ?? set;
  const context = graphContext(build, tree, set);
  const references = new Map(nodes.map(node => [node.id, node]));
  const matching = new Map<string, TheoryRelation[]>();
  for (const row of relations) if (row.sourceId === profile.skill.id && (row.kind === 'skill-passive' || row.kind === 'skill-ascendancy')) {
    matching.set(row.targetId, [...(matching.get(row.targetId) ?? []), row]);
  }
  const name = (id: string) => context?.nodes.get(id)?.name || references.get(id)?.name || id;
  const ids = [...matching.keys()].sort((a,b) => Number(context?.active.has(b)) - Number(context?.active.has(a)) || (context?.distance.get(a) ?? Infinity) - (context?.distance.get(b) ?? Infinity) || name(a).localeCompare(name(b)) || a.localeCompare(b)).slice(0, cap);
  let shared: ReturnType<typeof passiveContext>;
  try { shared = passiveContext(build, tree, ids); } catch { shared = new Map(); }
  const availableSet = weaponSetsFor(build).includes(set) && groupSet === set;
  const rows = ids.map(id => {
    const evidence = matching.get(id) ?? [];
    const node = context?.nodes.get(id) ?? references.get(id);
    const stats = fullStats(node);
    const source = shared.get(id);
    const conditions = unique([...evidence.flatMap(row => row.conditions), ...(profile.blocked ?? []), ...(profile.unknown ?? [])]);
    let status: PassiveFit['status'] = 'review';
    let cost = source?.points !== undefined && source.ascendancyPoints !== undefined ? source.points + source.ascendancyPoints : undefined;
    let reason = source?.reason ?? 'Pinned allocation context unavailable.';
    if (!context || context.structural || !availableSet) {
      reason = !availableSet ? `Selected skill and active weapon set ${set} must agree and be available.` : context?.structural ? `Review saved tree: ${context.structural}` : reason;
    } else if (source?.status === 'weapon-set') {
      status = context.active.has(id) ? 'allocated' : 'unreachable';
      reason = context.active.has(id) ? `Allocated in active weapon set ${set}.` : `Allocated in another weapon set; not active in set ${set}.`;
    } else if (source?.status === 'allocated') status = 'allocated';
    else if (source?.status === 'reachable') status = 'nearby';
    else if (source?.status === 'wrong-ascendancy') status = 'unreachable';
    else if (source?.status === 'over-budget' || source?.status === 'disconnected' || source?.status === 'unverified') {
      const alternative = weaponRoute(context, id);
      if (alternative) { status = alternative.ready ? 'nearby' : 'review'; cost = alternative.cost; reason = alternative.reason; }
      else if (source.status !== 'unverified') status = 'unreachable';
    }
    if (status === 'nearby' && (profile.blocked?.length || profile.unknown?.length)) status = 'review';
    const explanation = unique([reason, ...evidence.map(row => row.explanation), ...(stats.length ? [`Full node effects: ${stats.join(' · ')}`] : ['Full passive stats unavailable.'])]).join(' ');
    return { id, name: name(id), ...(cost !== undefined ? { cost } : {}), explanation, conditions, status } satisfies PassiveFit;
  });
  const rank = { nearby: 0, allocated: 1, review: 2, unreachable: 3 };
  return rows.sort((a,b) => rank[a.status] - rank[b.status] || (a.cost ?? Infinity) - (b.cost ?? Infinity) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}
