import type { BoardEdge, BoardNode, Diagram } from './types.ts';

export type WalkGraph = {
  nodes: Map<string, BoardNode>;
  outgoing: Map<string, BoardEdge[]>;
  order: string[];
  root?: string;
};

export function walkthroughGraph(diagram: Diagram): WalkGraph {
  const ordered = [...diagram.nodes].sort((a, b) => a.x - b.x || a.y - b.y || a.id.localeCompare(b.id));
  const nodes = new Map(ordered.map(node => [node.id, node]));
  const incoming = new Set<string>();
  const outgoing = new Map(ordered.map(node => [node.id, [] as BoardEdge[]]));
  for (const edge of diagram.edges) {
    if (!nodes.has(edge.from) || !nodes.has(edge.to)) continue;
    outgoing.get(edge.from)!.push(edge);
    if (edge.from !== edge.to) incoming.add(edge.to);
  }
  const ranks = new Map(ordered.map((node, index) => [node.id, index]));
  for (const links of outgoing.values()) links.sort((a, b) =>
    (ranks.get(a.to) ?? 0) - (ranks.get(b.to) ?? 0) || (a.label ?? '').localeCompare(b.label ?? ''));
  const roots = ordered.filter(node => !incoming.has(node.id)).map(node => node.id);
  const order: string[] = [];
  const seen = new Set<string>();
  const visit = (id: string) => {
    if (seen.has(id)) return;
    seen.add(id);
    order.push(id);
    for (const edge of outgoing.get(id) ?? []) visit(edge.to);
  };
  const connected = (id: string) => !!outgoing.get(id)?.some(edge => edge.to !== id);
  for (const id of roots.filter(connected)) visit(id);
  for (const node of ordered) if (connected(node.id)) visit(node.id);
  for (const id of roots) visit(id);
  for (const node of ordered) visit(node.id);
  return { nodes, outgoing, order, root: order[0] };
}

export function nextWalkthroughCard(graph: WalkGraph, current: string, seen: ReadonlySet<string>) {
  const edge = graph.outgoing.get(current)?.find(edge => !seen.has(edge.to));
  if (edge) return { id: edge.to, edge };
  const next = graph.order.find(id => !seen.has(id));
  return next ? { id: next, edge: undefined } : undefined;
}
