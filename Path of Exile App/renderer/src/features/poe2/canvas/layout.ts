import { cardHeight, cardWidth } from './types.ts';
import type { Diagram } from './types.ts';

const columnGap = 84;
const rowGap = 38;
const componentGap = 92;

type Point = { x: number; y: number };
type ComponentLayout = { positions: Map<string, Point>; width: number; height: number };

const byId = (a: string, b: string) => a.localeCompare(b, 'en');

function layoutComponent(component: string[], outgoing: Map<string, string[]>): ComponentLayout {
  // Collapse strongly connected nodes before assigning directed layers.
  const indexes = new Map<string, number>();
  const low = new Map<string, number>();
  const stack: string[] = [];
  const stacked = new Set<string>();
  const groups: string[][] = [];
  const visit = (id: string) => {
    indexes.set(id, indexes.size);
    low.set(id, indexes.get(id)!);
    stack.push(id);
    stacked.add(id);
    for (const next of outgoing.get(id) ?? []) {
      if (!indexes.has(next)) {
        visit(next);
        low.set(id, Math.min(low.get(id)!, low.get(next)!));
      } else if (stacked.has(next)) {
        low.set(id, Math.min(low.get(id)!, indexes.get(next)!));
      }
    }
    if (low.get(id) !== indexes.get(id)) return;
    const group: string[] = [];
    let next: string;
    do {
      next = stack.pop()!;
      stacked.delete(next);
      group.push(next);
    } while (next !== id);
    groups.push(group.sort(byId));
  };
  for (const id of component) if (!indexes.has(id)) visit(id);
  groups.sort((a, b) => byId(a[0], b[0]));

  const groupOf = new Map<string, number>();
  groups.forEach((group, index) => group.forEach(id => groupOf.set(id, index)));
  const links = groups.map(() => new Set<number>());
  const parents = groups.map(() => new Set<number>());
  for (const id of component) {
    const from = groupOf.get(id)!;
    for (const target of outgoing.get(id) ?? []) {
      const to = groupOf.get(target)!;
      if (from === to) continue;
      links[from].add(to);
      parents[to].add(from);
    }
  }
  const indegrees = parents.map(row => row.size);
  const layers = groups.map(() => 0);
  const ready = indegrees.flatMap((count, index) => count === 0 ? [index] : []);
  for (let cursor = 0; cursor < ready.length; cursor++) {
    const current = ready[cursor];
    for (const next of links[current]) {
      layers[next] = Math.max(layers[next], layers[current] + 1);
      indegrees[next]--;
      if (!indegrees[next]) ready.push(next);
    }
  }
  const columns: number[][] = Array.from({ length: Math.max(...layers) + 1 }, () => []);
  layers.forEach((layer, index) => columns[layer].push(index));
  const columnHeights = columns.map(column =>
    column.reduce((height, group) => height + groups[group].length * (cardHeight + rowGap), -rowGap));
  const height = Math.max(...columnHeights);
  const width = columns.length * (cardWidth + columnGap) - columnGap;
  const rank = new Map<number, number>();
  const positions = new Map<string, Point>();
  columns.forEach((column, level) => {
    // Align each group with its predecessors where possible.
    const center = (group: number) => parents[group].size
      ? [...parents[group]].reduce((sum, parent) => sum + (rank.get(parent) ?? 0), 0) / parents[group].size : 0;
    column.sort((a, b) => center(a) - center(b) || byId(groups[a][0], groups[b][0]));
    let y = (height - columnHeights[level]) / 2;
    for (const group of column) {
      rank.set(group, y + (groups[group].length * (cardHeight + rowGap) - rowGap) / 2);
      for (const id of groups[group]) {
        positions.set(id, { x: level * (cardWidth + columnGap), y });
        y += cardHeight + rowGap;
      }
    }
  });
  return { positions, width, height };
}

/** Deterministic left-to-right layout, preserving nodes, edges and their metadata. */
export function arrange(diagram: Diagram): Diagram {
  if (!diagram.nodes.length) return diagram;
  const ids = [...new Set(diagram.nodes.map(node => node.id))].sort(byId);
  const outgoing = new Map(ids.map(id => [id, [] as string[]]));
  const neighbors = new Map(ids.map(id => [id, new Set<string>()]));
  for (const edge of diagram.edges) {
    const from = outgoing.get(edge.from);
    if (!from || !outgoing.has(edge.to)) continue;
    from.push(edge.to);
    neighbors.get(edge.from)!.add(edge.to);
    neighbors.get(edge.to)!.add(edge.from);
  }
  for (const row of outgoing.values()) row.sort(byId);
  const visited = new Set<string>();
  const components: string[][] = [];
  for (const id of ids) {
    if (visited.has(id)) continue;
    const group = [id];
    visited.add(id);
    for (let cursor = 0; cursor < group.length; cursor++) {
      for (const next of neighbors.get(group[cursor]) ?? []) {
        if (visited.has(next)) continue;
        visited.add(next);
        group.push(next);
      }
    }
    components.push(group.sort(byId));
  }
  components.sort((a, b) => b.length - a.length || byId(a[0], b[0]));
  const layouts = components.map(component => layoutComponent(component, outgoing));
  const area = layouts.reduce((sum, component) => sum +
    (component.width + componentGap) * (component.height + componentGap), 0);
  const shelfWidth = Math.max(...layouts.map(component => component.width), Math.sqrt(area) * 1.25);
  const positions = new Map<string, Point>();
  let x = 0, y = 0, shelfHeight = 0;
  for (const component of layouts) {
    if (x > 0 && x + component.width > shelfWidth) {
      x = 0;
      y += shelfHeight + componentGap;
      shelfHeight = 0;
    }
    for (const [id, point] of component.positions) positions.set(id, { x: x + point.x, y: y + point.y });
    shelfHeight = Math.max(shelfHeight, component.height);
    x += component.width + componentGap;
  }
  return { ...diagram, nodes: diagram.nodes.map(node => ({ ...node, ...positions.get(node.id) })) };
}
