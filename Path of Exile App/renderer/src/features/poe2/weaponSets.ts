import type { Build } from './platform';

/** Manifold Master is the only third-set grant in the official 1.0 tree. */
export function weaponSetsFor(build: Build): (1 | 2 | 3)[] {
  const tree = build.tree as { allocatedNodeIds?: unknown; className?: string; ascendancy?: string } | undefined;
  return build.className === 'Duelist' && build.ascendancy === 'Master at Arms' &&
    (!tree?.className || tree.className === build.className) &&
    (!tree?.ascendancy || ['Master at Arms', 'Duelist1'].includes(tree.ascendancy)) &&
    Array.isArray(tree?.allocatedNodeIds) && tree.allocatedNodeIds.includes('50042')
    ? [1, 2, 3] : [1, 2];
}
