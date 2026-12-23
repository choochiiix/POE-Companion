import { interactions } from '../interactions.ts';
import { supportAssessment } from '../skills-model.ts';
import type { CardRef, Diagram } from '../canvas/types';
import type { ItemRecord, SkillRecord, TheoryRelation, TreeNode } from '../theory-data';
import type { MapConnection } from './model';

export type TraceVertex = CardRef & { key: string; skill?: SkillRecord; connection?: MapConnection };
export type TraceEdge = { id: string; from: string; to: string; skill: SkillRecord; connection: MapConnection; hypothesis: boolean };
export type TraceGraph = { vertices: Map<string, TraceVertex>; edges: TraceEdge[] };
export type TraceStep = { edge: TraceEdge; from: TraceVertex; to: TraceVertex; forward: boolean };
export type TracePath = { steps: TraceStep[]; hypothesis: boolean };

const identity = (kind: CardRef['kind'], sourceId: string) => JSON.stringify([kind, sourceId]);
export const traceSkillKey = (skill: SkillRecord) => identity('skill', skill.id);
export function traceConnectionKey(connection: MapConnection) {
  return identity(connection.branch === 'item' ? 'unique' : connection.branch === 'support' ? 'support' : 'passive', connection.target.id);
}

export function traceSkillVertex(skill: SkillRecord): TraceVertex {
  return { kind: 'skill', sourceId: skill.id, title: skill.name, key: traceSkillKey(skill), skill };
}
export function traceTargetVertex(connection: MapConnection): TraceVertex {
  return { kind: connection.branch === 'item' ? 'unique' : connection.branch === 'support' ? 'support' : 'passive',
    sourceId: connection.target.id, title: connection.name, key: traceConnectionKey(connection), connection };
}

function relationConnection(relation: TheoryRelation, target: MapConnection): MapConnection {
  return {
    ...target, id: relation.id, explanation: relation.explanation, status: relation.status ?? 'reviewed',
    conditions: relation.conditions, sources: relation.sourceRefs, evidence: [], linked: false, sourceRecommended: false,
  };
}

function isDocumented(connection: MapConnection) {
  return ['eligible', 'recommended', 'reviewed', 'conditional'].includes(connection.status);
}

/** Index associations with the selected visible targets against actual active source grants.
 * Every edge retains the skill-to-target direction and conditional source evidence. */
export function buildTraceGraph(
  skill: SkillRecord, targets: MapConnection[], activeSkills: SkillRecord[], knownTypes: string[],
): TraceGraph {
  const graph: TraceGraph = { vertices: new Map(), edges: [] };
  const candidates = activeSkills.filter(row => row.kind === 'active' && row.selectable && row.id !== skill.id);
  const byId = new Map(candidates.map(row => [row.id, row]));
  const seen = new Set<string>();
  graph.vertices.set(traceSkillKey(skill), traceSkillVertex(skill));
  function add(active: SkillRecord, connection: MapConnection) {
    const from = traceSkillKey(active), to = traceConnectionKey(connection);
    const id = JSON.stringify([from, to]);
    if (seen.has(id) || connection.status === 'ineligible') return;
    const documented = isDocumented(connection);
    if (!documented && !connection.sourceRecommended && !connection.linked) return;
    seen.add(id);
    graph.vertices.set(from, traceSkillVertex(active));
    if (!graph.vertices.has(to)) graph.vertices.set(to, traceTargetVertex(connection));
    graph.edges.push({ id, from, to, skill: active, connection, hypothesis: !documented });
  }
  for (const target of targets) {
    graph.vertices.set(traceConnectionKey(target), traceTargetVertex(target));
    add(skill, target);
    if (target.branch === 'support') {
      const support = target.target as SkillRecord;
      for (const other of candidates) {
        const result = supportAssessment(other, support, knownTypes);
        if (result.state === 'ineligible') continue;
        const sourceRecommended = other.recommendedSupportIds?.includes(support.id) ?? false;
        if (result.state === 'unverified' && !sourceRecommended) continue;
        add(other, {
          ...target, id: 'support:' + support.id, explanation: result.message, status: result.state,
          evidence: [support.description, ...result.evidence].filter(Boolean),
          conditions: support.supportEligibility?.conditions ?? [],
          sources: [other.source ?? { dataset: 'RePoE', recordId: other.id },
            support.source ?? { dataset: 'RePoE', recordId: support.id }],
          sourceRecommended, linked: false,
        });
      }
    } else if (target.branch === 'item') {
      const item = target.target as ItemRecord;
      for (const relation of interactions(candidates, [item], [], undefined, item.id)) {
        const other = byId.get(relation.targetId);
        if (other) add(other, relationConnection(relation, target));
      }
    } else {
      const node = target.target as TreeNode;
      for (const other of candidates) {
        const result = interactions([other], [], [node], other.id);
        if (result[0]) add(other, relationConnection(result[0], target));
      }
    }
  }
  return graph;
}

function adjacency(graph: TraceGraph, hypotheses: boolean, excluded?: string) {
  const neighbours = new Map<string, TraceEdge[]>();
  for (const edge of graph.edges) {
    if ((!hypotheses && edge.hypothesis) || edge.id === excluded) continue;
    for (const key of [edge.from, edge.to]) {
      const rows = neighbours.get(key) ?? [];
      rows.push(edge); neighbours.set(key, rows);
    }
  }
  return neighbours;
}

/** Undirected research association traversal, with directed evidence on each step.
 * The bounded enumeration returns only shortest paths under the supplied graph. */
export function shortestAssociationPaths(graph: TraceGraph, start: string, end: string, hypotheses = false, excluded?: string, limit = 5): TracePath[] {
  if (start === end || !graph.vertices.has(start) || !graph.vertices.has(end)) return [];
  const neighbours = adjacency(graph, hypotheses, excluded);
  const distance = new Map([[start, 0]]);
  const parents = new Map<string, { key: string; edge: TraceEdge }[]>();
  const queue = [start];
  for (let index = 0; index < queue.length; index++) {
    const key = queue[index]!, depth = distance.get(key)!;
    if (distance.has(end) && depth >= distance.get(end)!) break;
    for (const edge of neighbours.get(key) ?? []) {
      const next = edge.from === key ? edge.to : edge.from;
      const nextDistance = depth + 1;
      if (!distance.has(next)) {
        distance.set(next, nextDistance);
        queue.push(next);
      }
      if (distance.get(next) === nextDistance) {
        const entries = parents.get(next) ?? [];
        entries.push({ key, edge }); parents.set(next, entries);
      }
    }
  }
  const result: TracePath[] = [];
  function unwind(key: string, reverse: TraceStep[]) {
    if (result.length >= limit) return;
    if (key === start) {
      const steps = reverse.slice().reverse();
      result.push({ steps, hypothesis: steps.some(step => step.edge.hypothesis) });
      return;
    }
    for (const parent of parents.get(key) ?? []) {
      unwind(parent.key, [...reverse, {
        edge: parent.edge, from: graph.vertices.get(parent.key)!, to: graph.vertices.get(key)!,
        forward: parent.edge.from === parent.key,
      }]);
      if (result.length >= limit) break;
    }
  }
  if (distance.has(end)) unwind(end, []);
  return result;
}

export function discoverTracePaths(graph: TraceGraph, start: string, end: string) {
  const documented = shortestAssociationPaths(graph, start, end);
  const hypothesis = documented.length ? [] : shortestAssociationPaths(graph, start, end, true);
  // A direct edge may have a longer, independent route through other records.
  if (documented.length === 1 && documented[0]!.steps.length === 1) {
    const direct = documented[0]!.steps[0]!.edge.id;
    const alternate = shortestAssociationPaths(graph, start, end, false, direct, 2);
    documented.push(...alternate);
  }
  return { documented, hypothesis };
}

/** Transfer exact records and original edge directions to a new Canvas diagram. */
export function traceDiagram(path: TracePath): Diagram {
  if (!path.steps.length) return { nodes: [], edges: [] };
  const vertices = [path.steps[0]!.from, ...path.steps.map(step => step.to)];
  const ids = new Map(vertices.map((vertex, index) => [vertex.key, 'trace-' + (index + 1)]));
  const nodes = vertices.map((vertex, index) => ({
    id: ids.get(vertex.key)!, kind: vertex.kind, sourceId: vertex.sourceId, title: vertex.title,
    x: 60 + index * 260, y: index % 2 ? 180 : 65,
  }));
  const edges = path.steps.map(step => ({
    from: ids.get(step.edge.from)!, to: ids.get(step.edge.to)!,
    label: step.edge.hypothesis ? 'Hypothesis · unverified source' :
      step.edge.connection.branch === 'support' ? 'Source type eligibility' : 'Conditional modifier scope',
  }));
  return { nodes, edges };
}
