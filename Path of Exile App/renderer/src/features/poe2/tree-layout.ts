import { offsets, arcs } from './tree-positions.generated.ts';
import type { IndexedTreeNode } from './tree-model';
import type { Camera } from './tree-canvas';
import type { Poe2TreeData } from './tree-types';

export type Branch = { id: string; name: string; className: string; x: number; y: number };
export const branchRadius = 1470;
export const branchOverview = 0.048;
const distance = 15700;
const spacing = 4240;
const sideOrder = [0, 2, 1, 3];

// Reuse the exported portrait origins, relative positions and arc geometry.
// Only the display coordinates change. The underlying node IDs and links stay intact.
export function positionBranches(
  source: Map<string, IndexedTreeNode>,
  positions: Pick<Branch, 'id' | 'x' | 'y'>[],
) {
  const groups = new Map<string, IndexedTreeNode[]>();
  for (const node of source.values()) {
    if (!node.ascendancyId) continue;
    const group = groups.get(node.ascendancyId) ?? [];
    group.push(node);
    groups.set(node.ascendancyId, group);
  }
  const nodes = new Map(source);
  for (const { id, x, y } of positions) {
    const members = groups.get(id);
    const root = members?.find((n) => n.type === 'ascendancyStart');
    const offset = offsets[id];
    if (!root || !offset || !members) continue;
    const cx = root.x + offset[0],
      cy = root.y + offset[1];
    for (const node of members) {
      const arcCenters = new Map<string, [number, number]>();
      for (const next of node.links) {
        const arc = arcs[[node.id, next].sort().join(':')];
        if (arc) arcCenters.set(next, [x + (arc[0] - cx) * 0.82, y + (arc[1] - cy) * 0.82]);
      }
      nodes.set(node.id, {
        ...node,
        arcCenters,
        x: x + (node.x - cx) * 0.82,
        y: y + (node.y - cy) * 0.82,
      });
    }
  }
  return nodes;
}

export function layoutTree(
  source: Map<string, IndexedTreeNode>,
  catalog: Poe2TreeData['ascendancies'],
  include?: ReadonlySet<string>,
  centerId?: string,
) {
  const roots = [...source.values()].filter(
    (node) =>
      node.type === 'ascendancyStart' &&
      node.ascendancyId &&
      catalog[node.ascendancyId] &&
      offsets[node.ascendancyId] &&
      (!include || include.has(node.ascendancyId)),
  );
  // Read clockwise from the top-left corner. Opposite sides get equal counts first.
  const angle = (n: IndexedTreeNode) => (Math.atan2(n.y, n.x) + Math.PI * 2.75) % (Math.PI * 2);
  roots.sort((a, b) => angle(a) - angle(b) || a.id.localeCompare(b.id));
  const branches: Branch[] = [];
  for (let side = 0; side < 4; side++) {
    const count = Math.floor(roots.length / 4) + Number(sideOrder.indexOf(side) < roots.length % 4);
    for (let i = 0; i < count; i++) {
      const id = roots[branches.length].ascendancyId!;
      const step = (i - (count - 1) / 2) * spacing;
      const x = [step, distance, -step, -distance][side];
      const y = [-distance, step, distance, -step][side];
      // Keep the remaining portraits stable when the active branch moves to the origin.
      branches.push({ ...catalog[id], ...(id === centerId ? { x: 0, y: 0 } : { x, y }) });
    }
  }
  return { nodes: positionBranches(source, branches), branches };
}

type Viewport = Pick<HTMLCanvasElement, 'clientWidth' | 'clientHeight'>;
export function focusBranch(canvas: Viewport, branch: Branch): Camera {
  const { clientWidth: w, clientHeight: h } = canvas;
  const scale = Math.min(0.45, Math.min(w, h) / 3450);
  return { scale, x: w / 2 - branch.x * scale, y: h / 2 - branch.y * scale };
}
export function fitWheel(canvas: Viewport): Camera {
  const { clientWidth: w, clientHeight: h } = canvas;
  return { scale: Math.min(w, h) / 36100, x: w / 2, y: h / 2 };
}
export function branchAt(branches: Branch[], camera: Camera, x: number, y: number) {
  if (camera.scale >= branchOverview) return;
  return branches.find(
    (b) =>
      Math.hypot(b.x * camera.scale + camera.x - x, b.y * camera.scale + camera.y - y) <=
      branchRadius * camera.scale + 2,
  );
}
