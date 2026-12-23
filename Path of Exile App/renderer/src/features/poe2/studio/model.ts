import { equipmentPatch, EQUIPMENT_SLOTS, getEquippedItem, isRecord, type Poe2CharacterClass } from '../character-model.ts';
import type { ItemCatalogData } from '../items-types.ts';
import { mergePoe2Build, validateBuild, type Build } from '../platform.ts';
import type { SkillGem } from '../skills-types.ts';

// Editable starting points, never a recommendation. Resolve every item and skill in the pinned catalog.
export const starts: Record<string, { weapon: string; gems: string[] }> = {
  Warrior: { weapon: 'Felled Greatclub', gems: ['RollingSlam', 'Earthquake', 'Boneshatter'] },
  Sorceress: { weapon: 'Ashen Staff', gems: ['Spark', 'IceNova', 'FrostBomb'] },
  Witch: { weapon: 'Withered Wand', gems: ['Contagion', 'FlameWall', 'Spark'] },
  Ranger: { weapon: 'Crude Bow', gems: ['LightningArrow', 'PoisonBurstArrow', 'EscapeShot'] },
  Monk: { weapon: 'Wrapped Quarterstaff', gems: ['FallingThunder', 'GlacialCascade', 'IceNova'] },
  Huntress: { weapon: 'Hardwood Spear', gems: ['Twister', 'WhirlingSlash', 'Disengage'] },
  Mercenary: { weapon: 'Makeshift Crossbow', gems: ['PermafrostBolts', 'ExplosiveGrenade', 'ArmourPiercingRounds'] },
  Druid: { weapon: 'Changeling Talisman', gems: ['WolfShred', 'BearMaul', 'Entangle'] },
  Duelist: { weapon: 'Felled Greatclub', gems: ['Earthquake', 'Boneshatter', 'RollingSlam'] },
  Shadow: { weapon: 'Crude Bow', gems: ['PoisonBurstArrow', 'EscapeShot', 'LightningArrow'] },
};

export function startOptions(source: Poe2CharacterClass, gems: SkillGem[], items: ItemCatalogData) {
  const start = starts[source.name];
  const skills = (start?.gems ?? []).flatMap(id => {
    const gem = gems.find(row => row.id.endsWith('/SkillGem' + id) && row.kind === 'active' && row.selectable);
    return gem ? [gem] : [];
  });
  const weapon = items.bases.find(item => item.name === start?.weapon && item.allowedSlots.includes('main-hand'));
  return { skills, weapon };
}

export function newCharacter(source: Poe2CharacterClass, ascendancy: string, level: number,
  options: ReturnType<typeof startOptions>, skillId: string) {
  if (ascendancy && !source.ascendancies.some(row => row.name === ascendancy)) throw Error('Choose a valid ascendancy.');
  const build: Build = { className: source.name, ascendancy, level, weaponSet: 1 };
  if (!skillId) return validateBuild(build);
  const skill = options.skills.find(gem => gem.id === skillId);
  if (!skill || !options.weapon) throw Error('This starting kit is unavailable in the local catalog.');
  return validateBuild({
    ...build, ...equipmentPatch(build, 'main-hand', 1, {
      ...options.weapon, requirements: { ...options.weapon.requirements },
    }),
    poe2Skills: [{ name: skill.name, groupId: 'studio-1', skillId, level: 1, quality: 0,
      supports: [], selected: true, weaponSet: 1 }],
  });
}

export const domains = [
  ['identity', 'Class & passive tree', ['className', 'ascendancy', 'tree']],
  ['level', 'Character level', ['level']],
  ['armour', 'Armour & jewellery', ['equipment']],
  ['weapons', 'Weapon sets', ['weaponSets', 'weaponSet']],
  ['gems', 'Skill groups & links', ['poe2Skills']],
  ['calculation', 'Calculation settings', ['calculation']],
] as const;
export type Domain = typeof domains[number][0];
export function differentDomains(base: Build, donor: Build) {
  return domains.filter(([, , keys]) =>
    keys.some(key => JSON.stringify(base[key]) !== JSON.stringify(donor[key])));
}

export function remixBuild(base: Build, donor: Build, choices: Domain[]) {
  // Copy entire related slices. Never graft external source XML or convert missing fields to defaults.
  const next = { ...base };
  for (const [domain, , keys] of domains) {
    if (!choices.includes(domain)) continue;
    for (const key of keys) {
      if (Object.hasOwn(donor, key)) next[key] = donor[key];
      else delete next[key];
    }
  }
  return validateBuild(mergePoe2Build(next, {}));
}

export function describeBuild(build: Build) {
  const set = build.weaponSet === 3 || build.weaponSet === 2 ? build.weaponSet : 1;
  const gear = EQUIPMENT_SLOTS.flatMap(slot => {
    const item = getEquippedItem(build, slot.key, set);
    return item ? [{ ...slot, item }] : [];
  });
  const groups = Array.isArray(build.poe2Skills) ? build.poe2Skills.filter(isRecord) : [];
  const nodes = isRecord(build.tree) && Array.isArray(build.tree.allocatedNodeIds) ? build.tree.allocatedNodeIds.length : 0;
  return {
    set, gear, groups, nodes,
    className: String(build.className || 'Warrior'),
    level: Number(build.level ?? 1),
    title: String(build.ascendancy || build.className || 'Warrior'),
  };
}
