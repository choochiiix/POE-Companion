import type { SupportCompatibility } from '../skills-model';
import type { ItemRecord, SkillRecord, SourceInfo, TheoryRelation, TreeNode } from '../theory-data';

export const branches = [
  { id: 'support', title: 'Supports', description: 'Source recommendations and saved sockets' },
  { id: 'item', title: 'Uniques', description: 'Matching modifier scopes' },
  { id: 'passive', title: 'Passives', description: 'Notables and keystones' },
  { id: 'ascendancy', title: 'Ascendancies', description: 'Class-specific effects' },
] as const;

export type Branch = (typeof branches)[number]['id'];

export type MapSupport = {
  support: SkillRecord;
  result: SupportCompatibility;
};

export type MapConnection = {
  id: string;
  name: string;
  branch: Branch;
  explanation: string;
  conditions: string[];
  evidence: string[];
  sources: SourceInfo[];
  status: string;
  linked: boolean;
  sourceRecommended: boolean;
  target: SkillRecord | ItemRecord | TreeNode;
};

export function buildConnectionMap(
  skill: SkillRecord,
  supports: MapSupport[],
  relations: TheoryRelation[],
  items: ItemRecord[],
  nodes: TreeNode[],
  linkedIds: ReadonlySet<string>,
): MapConnection[] {
  const itemsById = new Map(items.map(item => [item.id, item]));
  const nodesById = new Map(nodes.map(node => [node.id, node]));
  const connections: MapConnection[] = supports.map(({ support, result }) => ({
    id: 'support:' + support.id,
    name: support.name,
    branch: 'support',
    explanation: result.message,
    conditions: support.supportEligibility?.conditions ?? [],
    evidence: [support.description, ...result.evidence].filter(Boolean),
    sources: [skill.source ?? { dataset: 'RePoE', recordId: skill.id },
      support.source ?? { dataset: 'RePoE', recordId: support.id }],
    status: result.state,
    linked: linkedIds.has(support.id),
    sourceRecommended: skill.recommendedSupportIds?.includes(support.id) ?? false,
    target: support,
  }));

  for (const relation of relations) {
    if (relation.sourceId !== skill.id) continue;
    const branch = relation.kind === 'skill-item' ? 'item'
      : relation.kind === 'skill-passive' ? 'passive'
      : relation.kind === 'skill-ascendancy' ? 'ascendancy' : undefined;
    if (!branch) continue;
    const target = branch === 'item' ? itemsById.get(relation.targetId) : nodesById.get(relation.targetId);
    if (!target) continue;
    connections.push({
      id: relation.id,
      name: target.name || target.id,
      branch,
      explanation: relation.explanation,
      conditions: relation.conditions,
      evidence: [],
      sources: relation.sourceRefs,
      status: relation.status ?? 'reviewed',
      linked: false,
      sourceRecommended: false,
      target,
    });
  }
  return connections.sort((a, b) => Number(b.linked) - Number(a.linked)
    || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}

export function filterConnections(connections: MapConnection[], branch: Branch | 'all', query: string) {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return connections.filter(connection => {
    if (branch !== 'all' && branch !== connection.branch) return false;
    if (!words.length) return true;
    const text = [
      connection.name, connection.explanation, connection.status, connection.target.id,
      ...connection.conditions, ...connection.evidence,
    ].join(' ').toLowerCase();
    return words.every(word => text.includes(word));
  });
}
