import type { Build } from '../platform.ts';
import { allowedForBuild, countPoints, indexTree, rootsFor, selectedForSet, validateTreeSnapshot } from '../tree-model.ts';
import type { IndexedTreeNode } from '../tree-model.ts';
import type { Poe2TreeData, TreeSnapshot, WeaponSetId } from '../tree-types.ts';

const finite = (value: unknown, fallback: number) => typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : fallback;
const weaponSets = [1, 2, 3] as const;

export type AtlasNode = { node: IndexedTreeNode; activeSet: boolean; start: boolean; landmark: boolean; stats: string[]; variant?: string };
export type AtlasEdge = { from: string; to: string; activeSet: boolean };
export type AtlasRegion = { nodes: AtlasNode[]; edges: AtlasEdge[]; context: IndexedTreeNode[]; contextEdges: AtlasEdge[] };
export type AtlasResult = {
  className: string;
  ascendancy: string;
  activeSet: WeaponSetId;
  regular: AtlasRegion;
  ascendancyRegion: AtlasRegion;
  sharedPoints: number;
  ascendancyPoints: number;
  setPoints: Record<WeaponSetId, number>;
  passiveBudget: number;
  ascendancyBudget: number;
  setBudget: number;
  budgetProvenance: TreeSnapshot['pointBudgetProvenance'];
  activeIds: string[];
  otherSetNodes: number;
  attributeChoices: Record<string, number>;
  warnings: string[];
  unavailable?: string;
};

const emptyRegion = (): AtlasRegion => ({ nodes: [], edges: [], context: [], contextEdges: [] });
export const atlasText = (value: string) => value.replace(/\[([^\]|]+)(?:\|([^\]]+))?\]/g, (_, id, label) => label || id)
  .replace(/<underline>\{([^}]+)\}/g, '$1').replace(/\s+/g, ' ').trim();

function regionOf(nodes: AtlasNode[], graph: Map<string, IndexedTreeNode>, canShow: (node: IndexedTreeNode) => boolean): AtlasRegion {
  const active = new Map(nodes.map(row => [row.node.id, row]));
  const context = new Map<string, IndexedTreeNode>();
  const edges: AtlasEdge[] = [], contextEdges: AtlasEdge[] = [];
  const seen = new Set<string>();
  for (const row of nodes) {
    for (const id of row.node.links) {
      const other = graph.get(id);
      if (!other || !canShow(other) || other.type === 'masteryMarker') continue;
      const key = [row.node.id, id].sort().join('|');
      if (seen.has(key)) continue;
      seen.add(key);
      const target = active.get(id);
      if (target) edges.push({ from: row.node.id, to: id, activeSet: row.activeSet || target.activeSet });
      else {
        context.set(id, other);
        contextEdges.push({ from: row.node.id, to: id, activeSet: false });
      }
    }
  }
  return { nodes, edges, context: [...context.values()], contextEdges };
}

/** Read the selected build's active weapon-set allocation using the pinned graph. */
export function buildPassiveAtlas(build: Build, rawGraph: unknown): AtlasResult {
  const className = String(build.className ?? 'Warrior'), ascendancy = String(build.ascendancy ?? '');
  const activeSet = build.weaponSet === 2 || build.weaponSet === 3 ? build.weaponSet : 1;
  const result: AtlasResult = {
    className, ascendancy, activeSet, regular: emptyRegion(), ascendancyRegion: emptyRegion(),
    sharedPoints: 0, ascendancyPoints: 0, setPoints: { 1: 0, 2: 0, 3: 0 },
    passiveBudget: 0, ascendancyBudget: 0, setBudget: 0, budgetProvenance: undefined,
    activeIds: [], otherSetNodes: 0, attributeChoices: {}, warnings: [],
  };
  const graph = rawGraph as Poe2TreeData | undefined;
  if (!graph || graph.game !== 'poe2' || !graph.nodes || Array.isArray(graph.nodes) ||
      !Array.isArray(graph.classes) || !graph.classNodeOverrides || !graph.classStartNodeIds || !graph.ascendancyStartNodeIds) {
    result.unavailable = 'Pinned passive tree data is unavailable.';
    return result;
  }
  const cls = graph.classes.find(row => row.name === className);
  const ascId = cls?.ascendancies.find(row => row.name === ascendancy)?.id ?? '';
  if (!cls || ascendancy && !ascId) {
    result.unavailable = 'The build identity is absent from the pinned passive tree.';
    return result;
  }
  const raw = build.tree as Partial<TreeSnapshot> | undefined;
  if (raw && ((raw.className !== undefined && raw.className !== className) ||
      (raw.ascendancy !== undefined && raw.ascendancy !== ascendancy))) {
    result.unavailable = 'The saved allocation belongs to a different build identity.';
    return result;
  }
  const nodes = indexTree(graph, className, undefined, ascendancy);
  const roots = rootsFor(graph, className, ascendancy);
  const allocatedNodeIds = Array.isArray(raw?.allocatedNodeIds) ? [...new Set(raw.allocatedNodeIds.filter(id => typeof id === 'string'))] : [];
  const budgetProvenance = (raw?.pointBudgetProvenance === 'verified' || raw?.pointBudgetProvenance === 'manual') &&
    typeof raw.passivePointBudget === 'number' && typeof raw.ascendancyPointBudget === 'number' &&
    typeof raw.weaponSetPointBudgets?.[String(activeSet) as '1' | '2' | '3'] === 'number'
    ? raw.pointBudgetProvenance : undefined;
  const snapshot: TreeSnapshot = {
    className, ascendancy, allocatedNodeIds,
    nodeWeaponSets: raw?.nodeWeaponSets ?? {},
    attributeSelections: raw?.attributeSelections ?? {},
    variantSelections: raw?.variantSelections ?? {},
    masterySelections: raw?.masterySelections ?? {},
    passivePointBudget: finite(raw?.passivePointBudget, Math.max(0, finite(build.level, 1) - 1)),
    ascendancyPointBudget: finite(raw?.ascendancyPointBudget, 8),
    weaponSetPointBudgets: {
      '1': finite(raw?.weaponSetPointBudgets?.['1'], 0),
      '2': finite(raw?.weaponSetPointBudgets?.['2'], 0),
      '3': finite(raw?.weaponSetPointBudgets?.['3'], 0),
    },
  };
  result.budgetProvenance = budgetProvenance;
  const permitted = (node: IndexedTreeNode) => allowedForBuild(node, cls.treeIndex, ascId);
  const errors = validateTreeSnapshot(snapshot, nodes, roots, cls.treeIndex, ascId);
  result.warnings = budgetProvenance ? errors : errors.filter(error => !error.includes('exceeds its point budget'));
  if (!raw || !allocatedNodeIds.length) result.warnings.push('No saved passive allocations. Class starting nodes are shown.');
  const totals = countPoints(nodes, roots, snapshot, activeSet);
  result.sharedPoints = totals.passive;
  result.ascendancyPoints = totals.ascendancy;
  for (const set of weaponSets) result.setPoints[set] = totals['weapon' + set as 'weapon1' | 'weapon2' | 'weapon3'];
  result.passiveBudget = totals.passiveBudget;
  result.ascendancyBudget = totals.ascendancyBudget;
  result.setBudget = totals.weaponSetBudget;
  const allocated = new Set([...roots, ...snapshot.allocatedNodeIds]);
  const rows: AtlasNode[] = [];
  for (const id of allocated) {
    const node = nodes.get(id);
    if (!node || !permitted(node) || node.type === 'masteryMarker') continue;
    if (!selectedForSet(id, allocated, snapshot.nodeWeaponSets, activeSet)) {
      result.otherSetNodes++;
      continue;
    }
    const start = roots.includes(id);
    if (!start) result.activeIds.push(id);
    if (node.isGenericAttribute && !start) {
      const attr = snapshot.attributeSelections[id] ?? 'strength';
      result.attributeChoices[attr] = (result.attributeChoices[attr] ?? 0) + 1;
    }
    const effect = node.type === 'variant' ? node.variantEffects?.find(row => row.effectId === snapshot.variantSelections[id]) ?? node.variantEffects?.[0] : undefined;
    const stats = [...new Set([...node.stats, ...(effect?.stats ?? [])].map(atlasText).filter(Boolean))];
    rows.push({
      node, start, activeSet: !!snapshot.nodeWeaponSets[id]?.length,
      landmark: !!(node.isKeystone || node.isNotable || node.isJewelSocket || node.type === 'variant' || node.type === 'choiceOption'),
      stats, variant: effect ? effect.skillName ?? 'Effect ' + effect.effectId : undefined,
    });
  }
  const regionContext = (node: IndexedTreeNode) => !allocated.has(node.id) || selectedForSet(node.id, allocated, snapshot.nodeWeaponSets, activeSet);
  result.regular = regionOf(rows.filter(row => !row.node.ascendancyId), nodes, node => permitted(node) && !node.ascendancyId && regionContext(node));
  result.ascendancyRegion = regionOf(rows.filter(row => !!row.node.ascendancyId), nodes, node => node.ascendancyId === ascId && regionContext(node));
  return result;
}
