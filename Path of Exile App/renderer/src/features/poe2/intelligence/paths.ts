import type { Build } from '../platform.ts';
import type { Poe2TreeData, TreeSnapshot } from '../tree-types.ts';
import { recommendTreePaths } from '../mechanics-model.ts';
import { indexTree, rootsFor, validateTreeSnapshot } from '../tree-model.ts';

/** Builds bounded, validated tree path variants without mutating the supplied build. */
export function pathEdits(build: Build, data: Poe2TreeData): Array<{ build: Build; path: string[]; cost: number }> {
  const raw = build.tree;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return [];
  const snapshot = raw as TreeSnapshot;
  if (typeof snapshot.className !== 'string' || typeof snapshot.ascendancy !== 'string' || !Array.isArray(snapshot.allocatedNodeIds)) return [];
  const recommendations = recommendTreePaths(data, snapshot, 5, 20);
  if (recommendations.errors.length) return [];
  const nodes = indexTree(data, snapshot.className, undefined, snapshot.ascendancy);
  const cls = data.classes.find(row => row.name === snapshot.className);
  if (!cls) return [];
  const roots = rootsFor(data, snapshot.className, snapshot.ascendancy);
  const ascId = cls.ascendancies.find(row => row.name === snapshot.ascendancy)?.id ?? '';
  return recommendations.paths.flatMap(candidate => {
    const next = structuredClone(snapshot);
    next.allocatedNodeIds = [...new Set([...next.allocatedNodeIds, ...candidate.path])];
    for (const id of candidate.path) {
      const node = nodes.get(id);
      if (node?.isGenericAttribute) next.attributeSelections[id] ??= 'strength';
      if (node?.type === 'variant' && node.variantEffects?.length) next.variantSelections[id] ??= node.variantEffects[0].effectId;
    }
    if (validateTreeSnapshot(next, nodes, roots, cls.treeIndex, ascId).length) return [];
    const updated = { ...build, tree: { ...next, schemaVersion: 1 } };
    return [{ build: updated, path: candidate.path, cost: candidate.cost }];
  });
}
