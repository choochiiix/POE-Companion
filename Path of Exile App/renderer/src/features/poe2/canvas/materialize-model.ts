import { isRecord } from '../character-model.ts';
import { validateBuild, type Build } from '../platform.ts';
import { theorycraftingSkillHandoff, type SkillGroupSave } from '../theorycrafting-skill-handoff.ts';
import { analyzeSupports } from '../theory-lab/support-analysis.ts';
import { weaponSetsFor } from '../weaponSets.ts';
import type { SkillRecord } from '../theory-data.ts';
import type { Diagram, Sources } from './types.ts';

export function boardGems(diagram: Diagram, data: Sources, kind: 'skill' | 'support') {
  const byId = new Map((data.skills?.gems ?? []).map(gem => [gem.id, gem]));
  return [...new Set(diagram.nodes.filter(node => node.kind === kind).map(node => node.sourceId))]
    .map(id => byId.get(id)).filter((gem): gem is SkillRecord =>
      !!gem && gem.selectable && gem.kind === (kind === 'skill' ? 'active' : 'support'));
}

export function grantOptions(skill: SkillRecord) {
  const active = skill.skillDefinitions.filter(definition => !definition.supportRules &&
    (definition.primary || definition.manuallyCasted));
  return (active.length ? active : skill.skillDefinitions.filter(definition => !definition.supportRules))
    .flatMap(definition => definition.statSets.flatMap((statSet, index) =>
      statSet.levels.some(level => level.level === 1) ? [{ key: definition.id + '|' + statSet.id,
        definitionId: definition.id, statSetId: statSet.id, part: index + 1,
        name: [definition.displayName || definition.id, statSet.label].filter(Boolean).join(' · ') }] : []));
}

function selectedGroup(groups: SkillGroupSave[], skill: SkillRecord, set: number) {
  return groups.find(group => group.selected && group.skillId === skill.id && (group.weaponSet ?? 1) === set);
}

/** Use the established skill handoff to preserve existing IDs, metadata,
 * mechanic context and links, and allocate only free standard sockets.
 */
export function materializeSkills(base: Build, skill: SkillRecord, chosenSupports: string[], data: Sources, grantKey: string) {
  const set = weaponSetsFor(base).find(candidate => candidate === base.weaponSet) ?? 1;
  const original = Array.isArray(base.poe2Skills) ? base.poe2Skills.filter(isRecord) as SkillGroupSave[] : [];
  const existing = original.find(group => group.skillId === skill.id && (group.weaponSet ?? 1) === set && group.selected) ??
    original.find(group => group.skillId === skill.id && (group.weaponSet ?? 1) === set);
  const priorLinks = existing?.supports ?? [];
  const errors: string[] = [];
  let groups = theorycraftingSkillHandoff(original, skill, set);
  if (!groups) throw Error('The build has no room for a new skill group.');
  const supportRecords = (data.skills?.gems ?? []).filter(gem => gem.kind === 'support');
  const knownTypes = data.skills?.skillTypes ?? [];
  const grants = grantOptions(skill);
  const grant = grants.find(row => row.key === grantKey) ?? (grants.length === 1 ? grants[0] : undefined);
  if (!existing && !grant) errors.push('Choose an exact source grant and skill part.');
  groups = groups.map(group => group === selectedGroup(groups!, skill, set) ?
    { ...group, enabled: true, ...(!existing && grant ? {
      skillDefinitionId: grant.definitionId, statSetId: grant.statSetId, skillPart: grant.part,
    } : {}) } : group);
  const firstGroup = selectedGroup(groups, skill, set)!;
  for (const id of [...new Set(chosenSupports)]) {
    if (priorLinks.includes(id)) continue;
    const support = supportRecords.find(record => record.id === id && record.selectable);
    if (!support) { errors.push('Support source unavailable: ' + id); continue; }
    const supportsAtLevelOne = support.skillDefinitions.filter(definition => definition.supportRules)
      .flatMap(definition => definition.statSets.filter(statSet => statSet.levels.some(level => level.level === 1)));
    if (supportsAtLevelOne.length !== 1) { errors.push(support.name + ' requires a reviewed support source part.'); continue; }
    const next = theorycraftingSkillHandoff(groups, skill, set, id);
    if (!next) { errors.push('No free standard socket for ' + support.name + '.'); continue; }
    const group = selectedGroup(next, skill, set)!;
    groups = next.map(row => row === group ? { ...row, supportMetadata: {
      ...row.supportMetadata, [id]: { ...row.supportMetadata?.[id], level: 1, quality: 0,
        statSetId: supportsAtLevelOne[0].id, enabled: true },
    } } : row);
  }
  const group = selectedGroup(groups, skill, set) ?? firstGroup;
  const analysis = analyzeSupports(skill, supportRecords, knownTypes, group.supports ?? [], group);
  for (const id of chosenSupports) {
    if (priorLinks.includes(id)) continue;
    const row = analysis.find(row => row.support.id === id);
    if (row?.state !== 'eligible' || !row.linked) errors.push((row?.support.name ?? id) + ' has no verified linked combination.');
  }
  return { build: validateBuild({ ...base, weaponSet: set, poe2Skills: groups }), set, group, existing, analysis,
    errors: [...new Set(errors)] };
}
