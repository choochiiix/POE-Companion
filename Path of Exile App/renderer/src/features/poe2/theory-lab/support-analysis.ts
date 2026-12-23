import { supportCompatibility } from '../skills-model.ts';
import type { PoE2SkillGroup, SkillDefinition, SkillSupportRules } from '../skills-types.ts';
import type { SkillRecord } from '../theory-data.ts';

export type SupportGoal = 'clear' | 'speed' | 'damage' | 'resource' | 'utility';
export type SupportAnalysisRow = {
  support: SkillRecord;
  state: 'eligible' | 'ineligible' | 'unverified';
  reasons: string[];
  evidence: string[];
  goals: SupportGoal[];
  recommended: boolean;
  linked: boolean;
  disabled: boolean;
  addedTypes: string[];
  costMultiplier?: number;
  socketAvailable: boolean;
};

type GroupContext = Pick<PoE2SkillGroup, 'supportMetadata' | 'skillDefinitionId' | 'statSetId' | 'skillPart' | 'enabled'>;
type State = SupportAnalysisRow['state'];
type Member = { support: SkillRecord; rule?: SkillSupportRules; unverified: boolean };
const goalPatterns: ReadonlyArray<readonly [SupportGoal, RegExp]> = [
  ['clear', /\b(?:area of effect|area damage|chaining|chains? (?:an|to|additional|from)|pierc(?:e|es|ing)|fork(?:s|ing)?|additional projectiles?|projectile count|additional targets?)\b/i],
  ['speed', /\b(?:attack speed|cast speed|skill speed|action speed|cooldown|attack time|cast time)\b/i],
  ['damage', /\b(?:damage|critical (?:hit|chance|strike)|penetration|exposure|armour break)\b/i],
  ['resource', /\b(?:cost|mana|spirit|reservation|recover(?:y|s)?|charges?|energy|leech|life gained)\b/i],
  ['utility', /\b(?:stun|knockback|freeze|chill|shock|ignite|poison|bleed|curse|duration|blind|slow|taunt|remnants?|defen[cs]e|block)\b/i],
];

function ruleFor(support: SkillRecord) {
  return support.skillDefinitions.find(definition => definition.supportRules)?.supportRules;
}

function goalEvidence(support: SkillRecord) {
  const effects = new Set(support.skillDefinitions.flatMap(definition => definition.statSets.flatMap(set => [
    ...set.staticLines ?? [], ...set.qualityLines,
    ...set.levels.flatMap(row => row.statLines),
  ]).map(line => line.text)).filter(Boolean));
  const goals: SupportGoal[] = [];
  const evidence: string[] = [];
  for (const [goal, pattern] of goalPatterns) {
    const match = [...effects].find(text => pattern.test(text));
    if (match) {
      goals.push(goal);
      evidence.push(`${goal} effect · ${match}`);
    }
  }
  const multiplier = ruleFor(support)?.costMultiplier;
  if (multiplier !== undefined && multiplier !== 100 && !goals.includes('resource')) {
    goals.push('resource');
    evidence.push(`resource effect · Source cost multiplier ${multiplier}%`);
  }
  return { goals, evidence };
}

function selectedDefinitions(skill: SkillRecord, group?: GroupContext) {
  if (!group || (!group.skillDefinitionId && !group.statSetId && group.skillPart === undefined)) {
    return skill.skillDefinitions.filter(definition => definition.primary || definition.types?.length);
  }
  const primary = skill.skillDefinitions.find(definition => definition.primary) ?? skill.skillDefinitions[0];
  const definition = group.skillDefinitionId
    ? skill.skillDefinitions.find(row => row.id === group.skillDefinitionId) : primary;
  if (!definition) return [];
  const requested = group.statSetId ? definition.statSets.find(set => set.id === group.statSetId) : undefined;
  const indexed = group.skillPart !== undefined && Number.isInteger(group.skillPart)
    ? definition.statSets[group.skillPart - 1] : undefined;
  if (group.statSetId && !requested || group.skillPart !== undefined && !indexed || requested && indexed && requested !== indexed) return [];
  const chosen = requested ?? indexed;
  return [chosen ? { ...definition, statSets: [chosen] } : definition];
}

function unresolvedMetadata(support: SkillRecord, metadata: NonNullable<PoE2SkillGroup['supportMetadata']>[string] | undefined) {
  return metadata?.verified === false || !!metadata?.statSetId && !support.skillDefinitions.some(definition =>
    definition.supportRules && definition.statSets.some(set => set.id === metadata.statSetId));
}
function memberAssessment(skill: SkillRecord, definition: SkillDefinition, member: Member, types: string[], knownTypes: string[]) {
  if (member.unverified) return { state: 'unverified' as const, message: 'The imported support verification is unresolved.', evidence: [] };
  if (!member.rule) return { state: 'unverified' as const, message: 'The source has no support eligibility rule.', evidence: [] };
  if (member.rule.supportsGemsOnly && !/\bgem\b/i.test(skill.itemClass)) {
    return { state: 'ineligible' as const, message: 'The source restricts this support to skill gems.', evidence: ['supportsGemsOnly'] };
  }
  // The common evaluator resolves exact type postfix rules and known socket restrictions.
  // Added types are applied by the linked-set scan after this member is independently accepted.
  const candidate = { ...member.support, skillDefinitions: member.support.skillDefinitions.map(grant => grant.supportRules
    ? { ...grant, supportRules: { ...grant.supportRules, addedTypes: null } } : grant) };
  const scopedSkill = { ...skill, skillDefinitions: [{ ...definition, types }] };
  return supportCompatibility(scopedSkill, candidate, knownTypes, definition.id);
}

function compareGrant(skill: SkillRecord, definition: SkillDefinition, members: Member[], knownTypes: string[]) {
  const confirmed = new Set<Member>();
  function typesFor(member: Member) {
    return [...new Set([...definition.types, ...[...confirmed].filter(row => row !== member).flatMap(row => row.rule?.addedTypes ?? [])])];
  }
  // Resolve independently legal additions in rounds. No support can satisfy its own initial gate.
  for (let round = 0; round < members.length; round += 1) {
    const newlyConfirmed = members.filter(member => !confirmed.has(member) &&
      memberAssessment(skill, definition, member, typesFor(member), knownTypes).state === 'eligible');
    if (!newlyConfirmed.length) break;
    newlyConfirmed.forEach(member => confirmed.add(member));
  }
  // Recheck all members because a later type addition may invalidate an earlier exclusion.
  const results = members.map(member => ({ member, result: memberAssessment(skill, definition, member, typesFor(member), knownTypes) }));
  const sharedMarkers = new Map<string, string[]>();
  for (const member of confirmed) for (const type of member.rule?.addedTypes ?? []) {
    if (!type.startsWith('SupportedBy')) continue;
    const names = sharedMarkers.get(type) ?? [];
    sharedMarkers.set(type, [...names, member.support.name]);
  }
  const conflicts = [...sharedMarkers.entries()].filter(([, names]) => names.length > 1);
  const blocked = results.filter(row => row.result.state === 'ineligible');
  const unknown = results.filter(row => row.result.state === 'unverified' || !confirmed.has(row.member) && row.result.state === 'eligible');
  const state: State = unknown.length || conflicts.length ? 'unverified' : blocked.length ? 'ineligible' : 'eligible';
  return {
    state,
    reasons: [
      ...blocked.map(row => `${row.member.support.name} · ${row.result.message}`),
      ...unknown.map(row => `${row.member.support.name} · ${row.result.message}`),
      ...conflicts.map(([marker, names]) => `${names.join(' and ')} share source marker ${marker}; their combination needs review.`),
      ...[...confirmed].filter(member => member.rule?.addedTypes?.length).map(member => `${member.support.name} adds ${member.rule!.addedTypes!.join(', ')}.`),
    ],
    evidence: results.flatMap(row => [...row.result.evidence, ...row.member.rule?.addedTypes ?? []]),
  };
}

/** Inspect each possible support in the same source type context as the linked set. */
export function analyzeSupports(skill: SkillRecord | undefined, supports: SkillRecord[], knownTypes: string[], linkedIds: string[], group?: GroupContext): SupportAnalysisRow[] {
  if (!skill) return [];
  const linked = new Set(linkedIds);
  const byId = new Map(supports.map(support => [support.id, support]));
  const typeUniverse = [...new Set([...knownTypes, ...supports.flatMap(support => ruleFor(support)?.addedTypes ?? [])])];
  const definitions = selectedDefinitions(skill, group);
  const missing = [...linked].filter(id => !byId.has(id) && group?.supportMetadata?.[id]?.enabled !== false);
  const activeMembers: Member[] = [...linked].flatMap(id => {
    const support = byId.get(id);
    const metadata = group?.supportMetadata?.[id];
    return support && metadata?.enabled !== false ? [{ support, rule: ruleFor(support), unverified: unresolvedMetadata(support, metadata) }] : [];
  });
  return supports.map(support => {
    const rule = ruleFor(support);
    const metadata = group?.supportMetadata?.[support.id];
    const isLinked = linked.has(support.id);
    const disabled = isLinked && metadata?.enabled === false;
    const member = { support, rule, unverified: isLinked && unresolvedMetadata(support, metadata) };
    const members = [...activeMembers.filter(row => row.support.id !== support.id), member];
    const grants = definitions.map(definition => ({ definition, ...compareGrant(skill, definition, members, typeUniverse) }));
    const state: State = !grants.length || missing.length ? 'unverified' : grants.every(grant => grant.state === 'ineligible') ? 'ineligible'
      : grants.some(grant => grant.state !== 'eligible') ? 'unverified' : 'eligible';
    const reasons = grants.flatMap(grant => grant.reasons.map(reason => definitions.length > 1 ? `${grant.definition.displayName || grant.definition.id} · ${reason}` : reason));
    if (!grants.length) reasons.push('The selected grant or source stat set is unavailable.');
    if (missing.length) reasons.push(`Source records unavailable for ${missing.length} enabled linked support(s).`);
    if (disabled) reasons.push('Currently disabled; assessment assumes this support is enabled.');
    if (group?.enabled === false) reasons.push('The selected group is disabled; this is a hypothetical enabled-group assessment.');
    if (state === 'eligible') reasons.unshift('The source type rules allow this linked combination.');
    const socketAvailable = isLinked || linked.size < 5;
    if (!socketAvailable) reasons.push('All five standard support sockets are occupied. Remove or replace a link to use this support.');
    const goal = goalEvidence(support);
    return {
      support, state, reasons: [...new Set(reasons)], goals: goal.goals,
      evidence: [...new Set([...grants.flatMap(grant => grant.evidence), ...goal.evidence])],
      recommended: skill.recommendedSupportIds.includes(support.id), linked: isLinked, disabled,
      addedTypes: [...rule?.addedTypes ?? []], costMultiplier: rule?.costMultiplier, socketAvailable,
    };
  });
}
