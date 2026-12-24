import type { BoardNode, Sources } from './types.ts';
import { analyzeSupports } from '../theory-lab/support-analysis.ts';
import { interactions } from '../interactions.ts';
import { mechanics, shortestMechanicTrail } from '../mechanics-model.ts';
import type { SourceInfo, TheoryTerm, TreeNode } from '../theory-data.ts';

export type EvidenceState = {
  state: 'linked' | 'blocked' | 'unknown';
  explanation: string;
  conditions?: string[];
  details?: string[];
  sources?: SourceInfo[];
};

const unknown = (explanation: string): EvidenceState => ({ state: 'unknown', explanation });
const term = (data: Sources, id: string) => data.theory?.terms?.find(row => row.id === id);

function passiveById(data: Sources, id: string): TreeNode | undefined {
  const nodes = data.tree?.nodes;
  if (Array.isArray(nodes)) return nodes.find(node => node.id === id);
  if (nodes && Object.hasOwn(nodes, id)) return { ...nodes[id], id };
}

function mechanicId(id: string, data: Sources) {
  const record = term(data, id);
  const equivalent = (value: string) => value.trim().toLowerCase();
  const name = record?.name ?? id;
  return mechanics.find(row => row.id === id) ?? mechanics.find(row => row.aliases.some(alias => equivalent(alias) === equivalent(name)));
}

function termSources(first: TheoryTerm | undefined, second: TheoryTerm | undefined): SourceInfo[] {
  return [...(first?.sourceRefs ?? []), ...(second?.sourceRefs ?? [])];
}

export function inspectEvidence(from: BoardNode, to: BoardNode, data: Sources): EvidenceState {
  if (from.kind === to.kind && from.sourceId === to.sourceId) return unknown('Both nodes reference the same source. No independent relationship is established.');
  const pair = [from, to];
  const skillRef = pair.find(node => node.kind === 'skill');
  const supportRef = pair.find(node => node.kind === 'support');
  const itemRef = pair.find(node => node.kind === 'unique' || node.kind === 'base');
  const passiveRef = pair.find(node => node.kind === 'passive');
  const gems = data.skills?.gems ?? [];
  if (skillRef && supportRef) {
    const skill = gems.find(row => row.id === skillRef.sourceId && row.kind === 'active');
    const support = gems.find(row => row.id === supportRef.sourceId && row.kind === 'support');
    if (!skill || !support) return unknown('One or both exact skill/support records are unavailable in the pinned catalog.');
    const analysis = analyzeSupports(skill, [support], data.skills?.skillTypes ?? [], [])[0];
    if (!analysis) return unknown('No source type-rule assessment is available for this pair.');
    return {
      state: analysis.state === 'eligible' ? 'linked' : analysis.state === 'ineligible' ? 'blocked' : 'unknown',
      explanation: analysis.state === 'eligible' ? 'Source type rules allow this isolated skill/support pair.' : analysis.state === 'ineligible' ?
        'The pinned source eligibility rules reject this isolated skill/support pair.' : 'The linked source grant or support eligibility remains unresolved.',
      conditions: support.supportEligibility?.conditions ?? [],
      details: [...new Set([...analysis.reasons, ...analysis.evidence])],
      sources: [skill.source ?? { dataset: 'RePoE', recordId: skill.id }, support.source ?? { dataset: 'RePoE', recordId: support.id }],
    };
  }
  if (skillRef && (itemRef || passiveRef)) {
    const skill = gems.find(row => row.id === skillRef.sourceId && row.kind === 'active');
    const items = itemRef ? (itemRef.kind === 'unique' ? data.catalog?.uniques ?? [] : data.catalog?.bases ?? [])
      .filter(row => row.id === itemRef.sourceId) : [];
    const passive = passiveRef ? passiveById(data, passiveRef.sourceId) : undefined;
    if (!skill || itemRef && !items.length || passiveRef && !passive) return unknown('The exact skill, item, or passive source record is unavailable.');
    const matches = interactions([skill], items, passive ? [passive] : [], skill.id);
    if (!matches.length) return unknown('No matching complete modifier scope is recognized by the interaction index. Treat the edge as a custom hypothesis.');
    return {
      state: 'linked',
      explanation: matches[0].explanation,
      conditions: [...new Set(matches.flatMap(row => row.conditions))],
      details: matches.slice(1).map(row => row.explanation),
      sources: matches.flatMap(row => row.sourceRefs),
    };
  }
  if (from.kind === 'mechanic' && to.kind === 'mechanic') {
    const first = mechanicId(from.sourceId, data), second = mechanicId(to.sourceId, data);
    const firstTerm = term(data, from.sourceId), secondTerm = term(data, to.sourceId);
    if (first && second && first.id !== second.id) {
      const path = shortestMechanicTrail(first.id, second.id);
      if (path?.length) return {
        state: 'linked',
        explanation: 'A documented mechanic trail connects the source records. Every step retains its original direction and conditions.',
        conditions: [...new Set(path.map(step => step.edge.condition))],
        details: path.map(step => step.edge.from + ' → ' + step.edge.to + ' · ' + step.edge.kind +
          (step.forward ? '' : ' (traversed backward)') + ' · ' + step.edge.note),
        sources: path.flatMap(step => step.edge.sourceIds.flatMap(id => {
          const record = term(data, id);
          return record?.sourceRefs?.length ? record.sourceRefs : [{ dataset: 'Pinned keyword index', recordId: id }];
        })),
      };
    }
    if (firstTerm?.relatedIds?.includes(to.sourceId) || secondTerm?.relatedIds?.includes(from.sourceId)) return {
      state: 'linked',
      explanation: 'The pinned keyword index directly references the other source term. This documents a relationship without establishing numerical synergy.',
      conditions: [...(firstTerm?.conditions ?? []), ...(secondTerm?.conditions ?? [])],
      details: [firstTerm?.definition ?? '', secondTerm?.definition ?? ''].filter(Boolean),
      sources: termSources(firstTerm, secondTerm),
    };
    return unknown('No documented mechanic trail or direct keyword relationship was found for this pair.');
  }
  if (from.kind === 'build' && to.kind === 'build') return unknown('Select the edge to compare these live build references with the shared encounter and metric-specific calculation gates.');
  return unknown('This connection is a custom hypothesis. The pinned evidence index does not establish this source pairing.');
}

export function evidenceFor(from: BoardNode, to: BoardNode, data: Sources): { state: 'linked' | 'blocked' | 'unknown'; explanation: string } {
  const evidence = inspectEvidence(from, to, data);
  return { state: evidence.state, explanation: evidence.explanation };
}
