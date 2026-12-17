import type { Build } from '../platform.ts';
import type { SkillsSnapshot, SkillGem } from '../skills-types.ts';

export function reservation(build: Build, data: SkillsSnapshot): { used: number; unknown: string[] } {
  const set = build.weaponSet === 2 || build.weaponSet === 3 ? build.weaponSet : 1;
  const groups = Array.isArray(build.poe2Skills) ? build.poe2Skills as Array<Record<string, unknown>> : [];
  const gems = new Map<string, SkillGem>(data.gems.map(gem => [gem.id, gem]));
  const unknown: string[] = [];
  let used = 0;
  for (const group of groups) {
    if ((group.weaponSet ?? 1) !== set || typeof group.skillId !== 'string') continue;
    const gem = gems.get(group.skillId);
    if (!gem) { if (group.selected === true) unknown.push(`Unknown skill ${group.skillId}`); continue; }
    const definition = gem.skillDefinitions.find(row => row.primary) ?? gem.skillDefinitions[0];
    const persistent = gem.gemType === 'spirit' || definition?.types.some(type => /persistent|reservation/i.test(type));
    if (!persistent) continue;
    if (Array.isArray(group.supports) && group.supports.length) { unknown.push(`${gem.name}: linked support reservation multipliers are not modeled`); continue; }
    const level = Number.isInteger(group.level) ? Number(group.level) : 1;
    const spirit = definition?.statSets.flatMap(row => row.levels).find(row => row.level === level)?.reservations?.spirit;
    if (typeof spirit !== 'number' || !Number.isFinite(spirit) || spirit < 0) { unknown.push(`${gem.name}: level ${level} Spirit reservation is unavailable`); continue; }
    used += spirit;
  }
  return { used, unknown };
}
