import { inspectEvidence, type EvidenceState } from './evidence.ts';
import { libraryRows, type LibraryRow } from './library-model.ts';
import { interactions } from '../interactions.ts';
import { mechanics, shortestMechanicTrail } from '../mechanics-model.ts';
import { normalize } from '../discovery/search.ts';
import type { TheoryRelation } from '../theory-data.ts';
import type { Board, BoardNode, CardRef, Kind, Sources } from './types.ts';

export type ExpansionRow = LibraryRow & { evidence: EvidenceState; alreadyOnBoard: boolean };

const expandable = new Set<Kind>(['skill', 'support', 'unique', 'base', 'passive', 'mechanic']);
export const canExpand = (kind: Kind) => expandable.has(kind);
const identity = (kind: Kind, sourceId: string) => kind + ':' + sourceId;

function relationEvidence(relation: TheoryRelation): EvidenceState {
  return { state: 'linked', explanation: relation.explanation, conditions: relation.conditions,
    sources: relation.sourceRefs };
}

function nodeFor(row: CardRef): BoardNode {
  return { ...row, id: 'candidate:' + row.kind + ':' + row.sourceId, x: 0, y: 0 };
}

export function expansionRows(node: BoardNode, board: Board, data: Sources): ExpansionRow[] {
  if (!canExpand(node.kind)) return [];
  const catalog = libraryRows(data, []);
  const byKey = new Map(catalog.map(row => [row.key, row]));
  const existing = new Set(board.nodes.map(card => identity(card.kind, card.sourceId)));
  const gems = data.skills?.gems ?? [];
  const active = gems.filter(gem => gem.kind === 'active' && gem.selectable && !/DNT|UNUSED/i.test(gem.name));
  const supports = gems.filter(gem => gem.kind === 'support' && gem.selectable && !/DNT|UNUSED/i.test(gem.name));
  const uniques = data.catalog?.uniques ?? [];
  const bases = data.catalog?.bases ?? [];
  const tree = data.tree?.nodes;
  const nodes = Array.isArray(tree) ? tree : tree ? Object.entries(tree).map(([id, row]) => ({ ...row, id })) : [];
  const terms = data.theory?.terms ?? [];
  const results = new Map<string, ExpansionRow>();
  const ownKey = identity(node.kind, node.sourceId);

  function add(kind: Kind, id: string, evidence?: EvidenceState) {
    const key = identity(kind, id);
    if (key === ownKey || results.has(key)) return;
    let row = byKey.get(key);
    if (!row && kind === 'mechanic') {
      const term = terms.find(value => value.id === id);
      if (term) row = {
        kind, key, sourceId: term.id, title: term.name, summary: term.definition, tags: [term.category],
        index: normalize([term.name, term.id, term.definition, term.category].join(' ')),
      };
    }
    if (!row) return;
    const assessment = evidence ?? inspectEvidence(node, nodeFor(row), data);
    if (assessment.state !== 'linked') return;
    results.set(key, { ...row, evidence: assessment, alreadyOnBoard: existing.has(key),
      index: normalize([row.index, assessment.explanation, ...(assessment.conditions ?? []), ...(assessment.details ?? [])].join(' ')) });
  }

  if (node.kind === 'skill') {
    const skill = active.find(row => row.id === node.sourceId);
    if (skill) {
      for (const support of supports) add('support', support.id);
      for (const [kind, items] of [['unique', uniques], ['base', bases]] as const) {
        for (const relation of interactions([skill], items, [], skill.id)) add(kind, relation.targetId, relationEvidence(relation));
      }
      for (const relation of interactions([skill], [], nodes, skill.id)) add('passive', relation.targetId, relationEvidence(relation));
    }
  }
  if (node.kind === 'support' && supports.some(row => row.id === node.sourceId)) {
    for (const skill of active) add('skill', skill.id);
  }
  if (node.kind === 'unique' || node.kind === 'base') {
    const item = (node.kind === 'unique' ? uniques : bases).find(row => row.id === node.sourceId);
    if (item) for (const relation of interactions(active, [item], [], undefined, item.id)) {
      add('skill', relation.targetId, relationEvidence(relation));
    }
  }
  if (node.kind === 'passive') {
    const passive = nodes.find(row => row.id === node.sourceId);
    if (passive) for (const skill of active) {
      const relations = interactions([skill], [], [passive], skill.id);
      if (relations.length) add('skill', skill.id, relationEvidence(relations[0]!));
    }
  }
  if (node.kind === 'mechanic') {
    const term = terms.find(row => row.id === node.sourceId);
    const mechanic = mechanics.find(row => row.id === node.sourceId) ?? mechanics.find(row =>
      row.aliases.some(alias => alias.trim().toLowerCase() === term?.name.trim().toLowerCase()));
    if (mechanic) for (const candidate of mechanics) {
      if (candidate.id === mechanic.id) continue;
      // The expansion gallery contains immediate documented neighbours. Longer
      // trails remain available when inspecting a manually selected mechanic pair.
      const trail = shortestMechanicTrail(mechanic.id, candidate.id);
      if (trail?.length === 1) add('mechanic', candidate.id);
    }
    if (term) for (const other of terms) {
      if (term.relatedIds?.includes(other.id) || other.relatedIds?.includes(term.id)) add('mechanic', other.id);
    }
  }
  return [...results.values()].sort((a, b) => a.title.localeCompare(b.title) || a.key.localeCompare(b.key));
}

export function filterExpansion(rows: ExpansionRow[], query: string, kind: 'all' | Kind) {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  return rows.filter(row => (kind === 'all' || row.kind === kind) && words.every(word => row.index.includes(word)));
}

export function expansionCard(row: ExpansionRow): CardRef {
  return { kind: row.kind, sourceId: row.sourceId, title: row.title };
}
