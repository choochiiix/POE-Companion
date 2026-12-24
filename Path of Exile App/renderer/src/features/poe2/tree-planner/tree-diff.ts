import type { IndexedTreeNode } from '../tree-model.ts';
import type { TreeSnapshot } from '../tree-types.ts';

export type TreeDiffStatus = 'shared' | 'current' | 'reference' | 'changed';
export const treeDiffLabels: Record<TreeDiffStatus, string> = {
  shared: 'Shared',
  current: 'Only here',
  reference: 'Only there',
  changed: 'Changed choices',
};

export interface TreeDiffRow {
  id: string;
  status: TreeDiffStatus;
  choices: { label: string; current: string; reference: string }[];
}

export interface TreeDiff {
  limitation?: string;
  rows: TreeDiffRow[];
  statuses: Map<string, TreeDiffStatus>;
  referenceAllocated: Set<string>;
  counts: Record<TreeDiffStatus, number>;
}

function choicesFor(node: IndexedTreeNode, snapshot: TreeSnapshot) {
  const sets = snapshot.nodeWeaponSets[node.id];
  const values: Record<string, string> = {
    'Allocation': sets?.length ? 'Weapon set ' + [...new Set(sets)].sort().join(', ') : 'All sets',
  };
  if (node.isGenericAttribute || node.type === 'attribute') {
    const attribute = snapshot.attributeSelections[node.id] ?? 'strength';
    values.Attribute = attribute === 'costEfficiency' ? 'Cost efficiency' : attribute[0].toUpperCase() + attribute.slice(1);
  }
  if (node.type === 'variant') {
    const id = snapshot.variantSelections[node.id] ?? node.variantEffects?.[0]?.effectId;
    const effect = node.variantEffects?.find(row => row.effectId === id);
    values.Effect = effect ? [effect.skillName, ...effect.stats].filter(Boolean).join(' · ') || 'Effect ' + id
      : id === undefined ? 'No effect selected' : 'Effect ' + id;
  }
  const mastery = snapshot.masterySelections[node.id];
  if (mastery !== undefined) values.Mastery = mastery;
  return values;
}

export function comparePassiveTrees(
  nodes: Map<string, IndexedTreeNode>,
  roots: string[],
  current: TreeSnapshot,
  reference: TreeSnapshot,
): TreeDiff {
  const counts: TreeDiff['counts'] = { current: 0, reference: 0, shared: 0, changed: 0 };
  const result: TreeDiff = { counts, rows: [], statuses: new Map(), referenceAllocated: new Set() };
  if (current.className !== reference.className || current.ascendancy !== reference.ascendancy) {
    result.limitation = 'Choose a snapshot with the same class and ascendancy to compare on this tree.';
    return result;
  }
  const here = new Set(current.allocatedNodeIds);
  const there = new Set(reference.allocatedNodeIds);
  const rootSet = new Set(roots);
  result.referenceAllocated = new Set([...there, ...roots]);
  for (const id of new Set([...here, ...there])) {
    if (rootSet.has(id)) continue;
    const node = nodes.get(id);
    if (!node) {
      result.limitation = 'The reference contains nodes missing from the current tree data.';
      return result;
    }
    if (node.type === 'masteryMarker') continue;
    const choices: TreeDiffRow['choices'] = [];
    let status: TreeDiffStatus = here.has(id) ? 'current' : 'reference';
    if (here.has(id) && there.has(id)) {
      const from = choicesFor(node, current), to = choicesFor(node, reference);
      for (const label of new Set([...Object.keys(from), ...Object.keys(to)])) {
        const left = from[label] ?? 'No selection', right = to[label] ?? 'No selection';
        const leftEffect = current.variantSelections[id] ?? node.variantEffects?.[0]?.effectId;
        const rightEffect = reference.variantSelections[id] ?? node.variantEffects?.[0]?.effectId;
        const differentEffect = label === 'Effect' && leftEffect !== rightEffect;
        if (left !== right || differentEffect) choices.push({
          label,
          current: differentEffect && left === right ? left + ' (effect ' + leftEffect + ')' : left,
          reference: differentEffect && left === right ? right + ' (effect ' + rightEffect + ')' : right,
        });
      }
      status = choices.length ? 'changed' : 'shared';
    }
    counts[status]++;
    result.statuses.set(id, status);
    result.rows.push({ id, status, choices });
  }
  return result;
}
