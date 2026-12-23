import { interactions } from '../interactions.ts';
import { supportAssessment } from '../skills-model.ts';
import type { ItemRecord, SkillRecord, TheoryRelation, TreeNode } from '../theory-data.ts';
import type { CardRef, Diagram, Sources } from './types.ts';

export type Deal = { skill: CardRef; support?: CardRef; unique?: CardRef; passive?: CardRef };
type Slot = 'support' | 'unique' | 'passive';
type Evidence = Partial<Record<Slot, { skillId: string; targetId: string; label: string }>>;

// Evidence belongs to an exact generated combination. A reconstructed or manually
// edited deal can still become a board, but it does not acquire inferred edges.
const evidenceByDeal = new WeakMap<Deal, Evidence>();
const maxSkillDraws = 12;

function hash(seed: string): number {
  let value = 2166136261;
  for (let index = 0; index < seed.length; index += 1) {
    value ^= seed.charCodeAt(index);
    value = Math.imul(value, 16777619);
  }
  value ^= value >>> 16;
  value = Math.imul(value, 0x7feb352d);
  value ^= value >>> 15;
  return value >>> 0;
}

function seededOrder<T extends { id: string }>(rows: T[], seed: string) {
  return rows.map(row => ({ row, key: hash(`${seed}:${row.id}`) })).sort((a, b) => a.key - b.key || a.row.id.localeCompare(b.row.id)).map(entry => entry.row);
}

function pick<T extends { id: string }>(rows: T[], seed: string): T | undefined {
  return seededOrder(rows, seed)[0];
}

function sourceCard(kind: CardRef['kind'], sourceId: string, title: string, note?: string): CardRef {
  return { kind, sourceId, title, ...(note ? { note: note.slice(0, 500) } : {}) };
}

function sourceNodes(data: Sources): TreeNode[] {
  const nodes = data.tree?.nodes;
  return Array.isArray(nodes) ? nodes.filter(row => typeof row?.id === 'string')
    : nodes && typeof nodes === 'object' ? Object.entries(nodes).map(([id, row]) => ({ ...row, id })) : [];
}

function relationNote(row: TheoryRelation) {
  return [row.explanation, ...row.conditions].join(' ');
}

function compatible(skill: SkillRecord, support: SkillRecord, known: string[]) {
  const result = supportAssessment(skill, support, known);
  return result.state === 'eligible' || result.state === 'recommended';
}

/** Draw a seeded catalog combination with independently source-backed research edges. */
export function deal(data: Sources, seed: string, locks: Partial<Deal> = {}): Deal | undefined {
  const seedKey = hash(seed).toString(16);
  const gems = data.skills?.gems ?? [];
  const known = data.skills?.skillTypes ?? [];
  const active = gems.filter(gem => gem.kind === 'active' && gem.selectable && gem.name !== 'Coming Soon');
  const playable = active.filter(gem => gem.gemType === 'active');
  const craftable = playable.filter(gem => gem.craftingTypes?.length && gem.craftingLevel);
  const supports = gems.filter(gem => gem.kind === 'support' && gem.selectable && !/DNT|UNUSED|Coming Soon/i.test(gem.name));
  const uniques = (data.catalog?.uniques ?? []).filter(row => typeof row.id === 'string' && typeof row.name === 'string');
  const notables = sourceNodes(data).filter(row => row.isNotable === true && typeof row.name === 'string');
  const ordinary = notables.filter(row => !row.ascendancyId);

  function fromSkill(skill: SkillRecord) {
    const lockedSupport = locks.support && supports.find(row => row.id === locks.support!.sourceId);
    const eligible = locks.support ? lockedSupport && compatible(skill, lockedSupport, known) ? lockedSupport : undefined
      : pick(supports.filter(support => compatible(skill, support, known)), `${seedKey}:support:${skill.id}`);
    const uniqueCandidates: ItemRecord[] = locks.unique ? uniques.filter(row => row.id === locks.unique!.sourceId) : uniques;
    const passiveCandidates: TreeNode[] = locks.passive ? notables.filter(row => row.id === locks.passive!.sourceId) : ordinary.length ? ordinary : notables;
    const relations = interactions([skill], uniqueCandidates, passiveCandidates, skill.id);
    const itemRelation = pick(relations.filter(row => row.kind === 'skill-item'), `${seedKey}:unique:${skill.id}`);
    let passiveRelation = pick(relations.filter(row => row.kind === 'skill-passive' || row.kind === 'skill-ascendancy'), `${seedKey}:passive:${skill.id}`);
    if (!passiveRelation && !locks.passive && ordinary.length && ordinary.length < notables.length) {
      passiveRelation = pick(interactions([skill], [], notables.filter(row => row.ascendancyId), skill.id), `${seedKey}:ascendancy:${skill.id}`);
    }
    const unique = itemRelation && uniques.find(row => row.id === itemRelation.targetId);
    const passive = passiveRelation && notables.find(row => row.id === passiveRelation.targetId);
    const value: Deal = {
      skill: locks.skill ?? sourceCard('skill', skill.id, skill.name),
      ...(locks.support || eligible ? { support: locks.support ?? sourceCard('support', eligible!.id, eligible!.name, `Pinned source type rules allow pairing with ${skill.name}.`) } : {}),
      ...(locks.unique || unique ? { unique: locks.unique ?? sourceCard('unique', unique!.id, unique!.name!, relationNote(itemRelation!)) } : {}),
      ...(locks.passive || passive ? { passive: locks.passive ?? sourceCard('passive', passive!.id, passive!.name!, relationNote(passiveRelation!)) } : {}),
    };
    const evidence: Evidence = {};
    if (eligible && value.support?.kind === 'support' && value.support.sourceId === eligible.id) evidence.support = { skillId: skill.id, targetId: eligible.id, label: 'Source type rules allow pairing' };
    if (itemRelation && value.unique?.kind === 'unique' && value.unique.sourceId === itemRelation.targetId) evidence.unique = { skillId: skill.id, targetId: itemRelation.targetId, label: 'Conditional modifier match' };
    if (passiveRelation && value.passive?.kind === 'passive' && value.passive.sourceId === passiveRelation.targetId) evidence.passive = { skillId: skill.id, targetId: passiveRelation.targetId, label: 'Conditional passive match' };
    evidenceByDeal.set(value, evidence);
    return { value, evidence };
  }

  if (locks.skill) {
    const skill = active.find(row => row.id === locks.skill!.sourceId);
    return skill && locks.skill.kind === 'skill' ? fromSkill(skill).value : { skill: locks.skill, ...(locks.support ? { support: locks.support } : {}), ...(locks.unique ? { unique: locks.unique } : {}), ...(locks.passive ? { passive: locks.passive } : {}) };
  }
  const candidates = seededOrder(craftable.length ? craftable : playable.length ? playable : active, `${seedKey}:skill`).slice(0, maxSkillDraws);
  let fallback: { value: Deal; evidenceCount: number; hasSupport: boolean } | undefined;
  for (const skill of candidates) {
    const { value, evidence } = fromSkill(skill);
    const hasSupport = !!evidence.support;
    const evidenceCount = Object.keys(evidence).length;
    if (!fallback || hasSupport && !fallback.hasSupport || hasSupport === fallback.hasSupport && evidenceCount > fallback.evidenceCount) fallback = { value, hasSupport, evidenceCount };
    // Prefer a complete research draw when the local catalog has all three links.
    // This is source relation availability, with no estimate of gameplay strength.
    if (evidence.support && (evidence.unique || !uniques.length) && (evidence.passive || !notables.length)) return value;
  }
  return fallback?.value;
}

export function diagramFromDeal(value: Deal): Diagram {
  const slots = ['skill', 'support', 'unique', 'passive'] as const;
  const nodes = slots.flatMap(slot => value[slot] ? [{ ...value[slot]!, id: `deal-${slot}`, x: 0, y: 0 }] : []);
  const evidence = evidenceByDeal.get(value) ?? {};
  const edges = (['support', 'unique', 'passive'] as const).flatMap(slot => {
    const link = evidence[slot];
    const card = value[slot];
    return link && card?.kind === slot && value.skill.kind === 'skill' && value.skill.sourceId === link.skillId && card.sourceId === link.targetId
      ? [{ from: 'deal-skill', to: `deal-${slot}`, label: link.label }] : [];
  });  return { nodes, edges };
}
