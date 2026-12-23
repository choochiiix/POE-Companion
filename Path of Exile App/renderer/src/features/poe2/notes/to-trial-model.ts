import { isRecord } from '../character-model.ts';
import { weaponSetsFor } from '../weaponSets.ts';
import { resolveSelectedSkillGroup } from '../selected-skill-group.ts';
import { prepareSkill } from '../advisor/setup.ts';
import { activeProfile } from '../advisor/profile.ts';
import { checkLink } from '../advisor/links.ts';
import { checkProposal } from '../advisor/preview.ts';
import { conditionFor } from '../advisor/conditions.ts';
import type { Encounter } from '../advisor/types.ts';
import type { Build } from '../platform.ts';
import type { SkillRecord } from '../theory-data.ts';
import type { SkillGroupSave } from '../theorycrafting-skill-handoff.ts';
import type { Poe2CalculationData } from '../calculations-adapter.ts';

export function selectableGem(gem: SkillRecord | undefined, kind: 'active' | 'support'): gem is SkillRecord {
  return !!gem && gem.kind === kind && gem.selectable && /\bgems?\b/i.test(gem.itemClass);
}

export function sourceOptions(skill: SkillRecord) {
  return skill.skillDefinitions.filter(definition => !definition.supportRules && (definition.primary || definition.manuallyCasted === true))
    .flatMap(definition => definition.statSets.map((set, index) => ({
      key: JSON.stringify([definition.id, set.id]), name: [definition.displayName || skill.name, set.label || set.id].join(' · '),
      definitionId: definition.id, statSetId: set.id, part: index + 1,
    })));
}
export function existingGroup(build: Build, skill: SkillRecord) {
  const set = build.weaponSet === 2 || build.weaponSet === 3 ? build.weaponSet : 1;
  const rows = Array.isArray(build.poe2Skills) ? build.poe2Skills.filter(isRecord) as SkillGroupSave[] : [];
  return rows.find(group => (group.weaponSet ?? 1) === set && group.skillId === skill.id && group.selected === true) ??
    rows.find(group => (group.weaponSet ?? 1) === set && group.skillId === skill.id);
}
export function defaultOption(build: Build, skill: SkillRecord) {
  const existing = existingGroup(build, skill);
  const options = sourceOptions(skill);
  const candidates = options.filter(row => (!existing?.skillDefinitionId || row.definitionId === existing.skillDefinitionId) &&
    (!existing?.statSetId || row.statSetId === existing.statSetId) &&
    (existing?.skillPart === undefined || row.part === existing.skillPart));
  return candidates.length === 1 ? candidates[0].key : '';
}

type Result = { proposal?: Build; blocked: string[]; warnings: string[]; costs: string[]; accepted: string[] };

export function reviewNoteTrial(base: Build, skillId: string, partKey: string, selected: string[],
  data: Poe2CalculationData, encounter: Encounter): Result {
  const blocked: string[] = [], warnings: string[] = [], costs: string[] = [], accepted: string[] = [];
  const finish = (proposal?: Build): Result => ({ ...(proposal && !blocked.length ? { proposal } : {}),
    blocked: [...new Set(blocked)], warnings: [...new Set(warnings)], costs: [...new Set(costs)], accepted });
  const skillData = isRecord(data.skills) ? data.skills : {};
  const gems = Array.isArray(skillData.gems) ? skillData.gems as SkillRecord[] : [];
  const skill = gems.find(row => row.id === skillId);
  if (!selectableGem(skill, 'active')) { blocked.push('The selected active source is unavailable, unsupported or granted rather than a selectable gem.'); return finish(); }
  const option = sourceOptions(skill).find(row => row.key === partKey);
  if (!option) { blocked.push('Choose one exact source grant and stat set.'); return finish(); }
  const set = base.weaponSet === 2 || base.weaponSet === 3 ? base.weaponSet : 1;
  if (!weaponSetsFor(base).includes(set) || base.weaponSet !== undefined && base.weaponSet !== set) {
    blocked.push('The saved active weapon set is unavailable.'); return finish();
  }
  const groups = Array.isArray(base.poe2Skills) ? base.poe2Skills.filter(isRecord) as SkillGroupSave[] : [];
  const prepared = prepareSkill(groups, skill, set);
  const selectedGroup = prepared && resolveSelectedSkillGroup(prepared, set) as SkillGroupSave | undefined;
  if (!prepared || !selectedGroup || selectedGroup.skillId !== skill.id) {
    blocked.push('Could not prepare the exact selected skill group.'); return finish();
  }
  const configured = { ...selectedGroup, skillDefinitionId: option.definitionId, statSetId: option.statSetId, skillPart: option.part };
  const scratch = { ...base, poe2Skills: prepared.map(group => group === selectedGroup ? configured : group) };
  const initial = activeProfile(skill, configured, scratch);
  blocked.push(...initial.blocked, ...initial.unknown);
  if (blocked.length) return finish();
  let current = initial;
  const supports = gems.filter(gem => gem.kind === 'support');
  const knownTypes = Array.isArray(skillData.skillTypes) ? skillData.skillTypes.filter((value): value is string => typeof value === 'string') : [];
  for (const id of [...new Set(selected)]) {
    const support = supports.find(row => row.id === id);
    if (!selectableGem(support, 'support')) { blocked.push('Referenced support is unavailable or not a selectable support gem: ' + id); continue; }
    if (current.group.supports?.includes(id)) {
      warnings.push(support.name + ' is already linked and will be preserved without duplication.'); continue;
    }
    const link = checkLink(current, support, supports, knownTypes);
    if (link.state !== 'eligible' || !link.next) { blocked.push(support.name + ' · ' + link.reasons.join(' ')); continue; }
    const proposal = checkProposal(current, link.next, data, encounter);
    if (!proposal.proposal || proposal.blocked.length || proposal.unknown.length) {
      blocked.push(...[...proposal.blocked, ...proposal.unknown].map(reason => support.name + ' · ' + reason));
      if (!proposal.blocked.length && !proposal.unknown.length) blocked.push(support.name + ' · The canonical proposal is unavailable.');
      continue;
    }
    const nextGroup = resolveSelectedSkillGroup(proposal.proposal.poe2Skills, set) as SkillGroupSave | undefined;
    if (!nextGroup) { blocked.push('The resolved proposal no longer has one selected skill group.'); break; }
    const nextProfile = activeProfile(skill, nextGroup, proposal.proposal);
    if (nextProfile.blocked.length || nextProfile.unknown.length) {
      blocked.push(...[...nextProfile.blocked, ...nextProfile.unknown].map(reason => support.name + ' · ' + reason)); continue;
    }
    const grant = support.skillDefinitions.find(row => row.supportRules);
    const source = grant?.statSets.find(row => row.id === nextGroup.supportMetadata?.[id]?.statSetId);
    const row = source?.levels.find(level => level.level === nextGroup.supportMetadata?.[id]?.level);
    const lines = [...(source?.staticLines ?? []), ...(row?.statLines ?? [])].map(line => line.text.replace(/\s+/g, ' ').trim()).filter(Boolean);
    for (const line of lines) {
      const condition = conditionFor(line, {
        profile: nextProfile, support, linked: supports.filter(gem => nextGroup.supports?.includes(gem.id)), lines,
        costMultiplier: grant?.supportRules?.costMultiplier, encounter,
      });
      if (condition.state === 'unknown' || condition.state === 'inactive')
        warnings.push(support.name + ' · ' + line + ' · ' + (condition.reason ?? 'Effect condition is unresolved.'));
    }
    accepted.push(support.name);
    costs.push(...proposal.costs);
    current = nextProfile;
  }
  if (blocked.length) return finish();
  const final = checkProposal(initial, current.group, data, encounter);
  blocked.push(...final.blocked, ...final.unknown);
  costs.push(...final.costs);
  if (!final.proposal && !blocked.length) blocked.push('The final canonical proposal is unavailable.');
  return finish(final.proposal);
}
