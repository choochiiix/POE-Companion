import type { SkillRecord } from '../theory-data.ts';
import { theorycraftingSkillHandoff, type SkillGroupSave } from '../theorycrafting-skill-handoff.ts';

/** Set the exact catalog part on new trials, leaving every pre-existing group untouched. */
export function prepareSkill(groups: SkillGroupSave[], skill: SkillRecord, set: 1 | 2 | 3) {
  const next = theorycraftingSkillHandoff(groups, skill, set);
  if (!next || next.length === groups.length) return next;
  const definitions = skill.skillDefinitions.filter(row => !row.supportRules && row.statSets.length);
  const primary = definitions.filter(row => row.primary);
  const grant = primary.length === 1 ? primary[0] : definitions.length === 1 ? definitions[0] : undefined;
  const part = grant?.statSets[0];
  if (!grant || !part?.levels.some(row => row.level === 1)) return next;
  const index = next.length - 1;
  next[index] = { ...next[index], skillDefinitionId: grant.id, statSetId: part.id, skillPart: 1 };
  return next;
}
