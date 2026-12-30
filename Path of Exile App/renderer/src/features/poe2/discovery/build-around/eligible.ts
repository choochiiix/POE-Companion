import type { SkillRecord } from '../../theory-data.ts';

// Development records also carry the selectable flag in the source export.
export function playable(skill: SkillRecord) {
  return skill.kind === 'active' && skill.selectable &&
    !/^(?:Coming Soon|Playtest\b|Removed Skill|.*\{0\}|DNT[- ]UNUSED|UNUSED\b)/i.test(skill.name);
}
