import type { SkillGem } from '../skills-types.ts';

export type GemPage = 'active' | 'spirit';

// The catalog's "spirit" flag denotes a Meta Skill Gem. The gemcutting
// screen instead groups persistent buffs at tiers 4, 8 and 14.
// Keep this distinction local to browsing, never rewrite a skill definition.
const spiritTiers = new Set([4, 8, 14]);

export function indexGemLibrary(gems: SkillGem[]) {
  const pages: Record<GemPage, SkillGem[]> = { active: [], spirit: [] };
  const spiritNames = new Set(gems.filter(gem => gem.kind === 'active' &&
    spiritTiers.has(gem.craftingLevel ?? 0)).map(gem => gem.name));
  for (const gem of gems) {
    if (gem.kind !== 'active' || gem.name === 'Coming Soon') continue;
    // Untiered grants share the page of their cuttable counterpart when one exists.
    const spirit = gem.craftingLevel ? spiritTiers.has(gem.craftingLevel)
      : spiritNames.has(gem.name) || gem.gemType === 'spirit';
    pages[spirit ? 'spirit' : 'active'].push(gem);
  }
  return pages;
}

export function equippedSkillIds(groups: Record<string, unknown>[], weaponSet: number) {
  const ids = new Set<string>();
  for (const group of groups) {
    if (group.weaponSet !== weaponSet) continue;
    if (typeof group.skillId === 'string') ids.add(group.skillId);
    if (Array.isArray(group.socketedSkillIds)) {
      for (const id of group.socketedSkillIds) if (typeof id === 'string') ids.add(id);
    }
  }
  return ids;
}
