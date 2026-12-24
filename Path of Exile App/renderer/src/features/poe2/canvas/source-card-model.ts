import { mechanics, readableMechanicText, type Mechanic } from '../mechanics-model';
import { type ItemRecord, type SkillRecord, type TheoryTerm, type TreeNode } from '../theory-data';
import type { Build } from '../platform';
import type { BoardNode, Sources } from './types';

export type BuildEntry = { id: string; name: string; build: Build };
export type ResolvedCard = {
  title: string;
  category: string;
  detail: string;
  art?: string;
  skill?: SkillRecord;
  item?: ItemRecord;
  passive?: TreeNode;
  mechanic?: Mechanic;
  term?: TheoryTerm;
  build?: BuildEntry;
  unavailable?: boolean;
};

const string = (value: unknown) => typeof value === 'string' ? value : '';
export function localArt(src: unknown) {
  return typeof src === 'string' && /^\/poe2\/[A-Za-z0-9_./% -]+$/.test(src) && !src.includes('..') ? src : undefined;
}
export function textLines(value: unknown): string[] {
  return Array.isArray(value) ? value.flatMap(line => typeof line === 'string' ? [line] :
    line && typeof line === 'object' && typeof (line as Record<string, unknown>).text === 'string'
      ? [(line as { text: string }).text] : []) : [];
}

export function resolveCard(node: BoardNode, data: Sources, builds: BuildEntry[]): ResolvedCard {
  if (node.kind === 'note') return { title: node.title || 'Note', category: 'Note', detail: node.note || 'Personal research note' };
  if (node.kind === 'skill' || node.kind === 'support') {
    const gem = data.skills?.gems?.find(gem => gem.id === node.sourceId);
    if (gem) return { title: node.title || gem.name, category: gem.kind === 'support' ? 'Support gem' : gem.gemType === 'spirit' ? 'Spirit skill' : 'Active skill',
      detail: gem.description || gem.tags?.join(' · ') || '', art: localArt(gem.icon), skill: gem };
  }
  if (node.kind === 'unique' || node.kind === 'base') {
    const item = (node.kind === 'unique' ? data.catalog?.uniques : data.catalog?.bases)?.find(item => item.id === node.sourceId);
    if (item) return { title: node.title || item.name, category: (node.kind === 'unique' ? 'Unique' : 'Base') + ' · ' + (item.category || item.itemClass || item.rarity || 'Equipment'),
      detail: textLines(item.explicit)[0] || textLines(item.implicit)[0] || item.baseType || '', art: localArt(item.icon), item };
  }
  if (node.kind === 'passive') {
    const nodes = data.tree?.nodes;
    const passive = Array.isArray(nodes) ? nodes.find(passive => passive.id === node.sourceId) :
      nodes && typeof nodes === 'object' ? nodes[node.sourceId] : undefined;
    if (passive) return { title: node.title || passive.name || 'Passive', category: passive.isKeystone ? 'Keystone' : passive.isNotable ? 'Notable' : 'Passive',
      detail: textLines(passive.stats)[0] || string(passive.className), passive };
  }
  if (node.kind === 'mechanic') {
    const mechanic = mechanics.find(mechanic => mechanic.id === node.sourceId);
    if (mechanic) return { title: node.title || mechanic.name, category: mechanic.group, detail: mechanic.summary, mechanic };
    const term = data.theory?.terms.find(term => term.id === node.sourceId);
    if (term) return { title: node.title || term.name, category: term.category || 'Mechanic', detail: term.definition, term };
  }
  if (node.kind === 'build') {
    const build = builds.find(build => build.id === node.sourceId);
    if (build) return {
      title: node.title || build.name, category: node.sourceId.startsWith('checkpoint:') ? 'Checkpoint' : 'Build',
      detail: [string(build.build.className), string(build.build.ascendancy), typeof build.build.level === 'number' ? 'Level ' + build.build.level : ''].filter(Boolean).join(' · '), build,
    };
  }
  return { title: node.title || node.kind, category: node.kind, detail: 'Source unavailable', unavailable: true };
}

export function mechanicEdgeLabel(value: string) {
  return readableMechanicText(value.replaceAll('-', ' '));
}
