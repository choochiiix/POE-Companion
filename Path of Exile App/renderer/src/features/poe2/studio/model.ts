import { levelPassiveAllowance } from '../progression-evidence.ts';
import { equipmentPatch, EQUIPMENT_SLOTS, getEquippedItem, isRecord, type Poe2CharacterClass } from '../character-model.ts';
import type { ItemCatalogData, ItemRecord } from '../items-types.ts';
import { resolvePoe2GemRequirements } from '../../../../../calculation-engine/poe2/gem-requirements.ts';
import { mergePoe2Build, validateBuild, type Build } from '../platform.ts';
import type { SkillGem } from '../skills-types.ts';
import { poe2CampaignRewardIds } from '../../../../../calculation-engine/poe2/model.ts';

/** Explicit evaluator context that can only be derived from a true level-one start. */
export function freshStartState(source: Poe2CharacterClass, level: number, ascendancy: string) {
  if (ascendancy) return {};
  return {
    tree: {
      schemaVersion: 1,
      className: source.name,
      ascendancy: 'None',
      allocationMode: 0,
      savedStates: {},
      allocatedNodeIds: [],
      nodeWeaponSets: {},
      attributeSelections: {},
      variantSelections: {},
      masterySelections: {},
      passivePointBudget: levelPassiveAllowance(level) ?? 0,
      ascendancyPointBudget: 0,
      weaponSetPointBudgets: { '1': 0, '2': 0, '3': 0 },
      pointBudgetProvenance: 'unverified',
    },
    calculation: level === 1 ? {
      studioFreshStart: true,
      campaignRewards: Object.fromEntries(poe2CampaignRewardIds.map(id => [id, 'absent'])),
    } : {},
  };
}

/** Legacy internal projection retained for compatibility; production evaluation no longer trusts this marker. */
export function controlledStarterEvaluationBuild(build: Build): Build | undefined {
  const tree = build.tree as Record<string, unknown> | undefined;
  const rewards = (build.calculation as Record<string, unknown> | undefined)?.campaignRewards as
    Record<string, unknown> | undefined;
  const calculation = build.calculation as Record<string, unknown> | undefined;
  if (calculation?.studioFreshStart !== true || build.pobSource || build.guidance || build.guidanceSource || build.importedEncounter || typeof build.className !== 'string' || !Object.hasOwn(starts, build.className) || build.level !== 1 || (typeof build.ascendancy === 'string' && build.ascendancy) ||
      !tree || tree.className !== build.className || tree.ascendancy !== 'None' ||
      tree.pointBudgetProvenance !== 'unverified' || !Array.isArray(tree.allocatedNodeIds) || tree.allocatedNodeIds.length ||
      !isEmptyRecord(tree.nodeWeaponSets) || !isEmptyRecord(tree.attributeSelections) ||
      !isEmptyRecord(tree.variantSelections) || !isEmptyRecord(tree.masterySelections) || !isEmptyRecord(tree.savedStates) ||
      tree.schemaVersion !== 1 || tree.allocationMode !== 0 ||
      tree.passivePointBudget !== 0 || tree.ascendancyPointBudget !== 0 || !zeroWeaponSetBudgets(tree.weaponSetPointBudgets) ||
      !rewards || Object.keys(rewards).length !== poe2CampaignRewardIds.length ||
      poe2CampaignRewardIds.some(id => rewards[id] !== 'absent')) return undefined;
  return { ...build, tree: { ...tree, pointBudgetProvenance: 'controlled-level-only' } };
}

function isEmptyRecord(value: unknown): boolean {
  return !!value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === 0;
}

function zeroWeaponSetBudgets(value: unknown): boolean {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const row = value as Record<string, unknown>;
  return Object.keys(row).length === 3 && [1, 2, 3].every(set => row[String(set)] === 0);
}

// Editable starting points, never a recommendation. Resolve every item and skill in the pinned catalog.
export const starts: Record<string, { weapon: string; gems: string[] }> = {
  Warrior: { weapon: 'Felled Greatclub', gems: ['RollingSlam', 'Earthquake', 'Boneshatter'] },
  Sorceress: { weapon: 'Ashen Staff', gems: ['Spark', 'IceNova', 'FrostBomb'] },
  Witch: { weapon: 'Withered Wand', gems: ['Contagion', 'FlameWall', 'Spark'] },
  Ranger: { weapon: 'Crude Bow', gems: ['LightningArrow', 'PoisonBurstArrow', 'EscapeShot'] },
  Monk: { weapon: 'Wrapped Quarterstaff', gems: ['FallingThunder', 'GlacialCascade', 'IceNova'] },
  Huntress: { weapon: 'Hardwood Spear', gems: ['Twister', 'WhirlingSlash', 'Disengage'] },
  Mercenary: { weapon: 'Makeshift Crossbow', gems: ['PermafrostBolts', 'ExplosiveGrenade', 'ArmourPiercingRounds'] },
  Druid: { weapon: 'Changeling Talisman', gems: ['LunarAssault', 'FuriousSlam', 'Entangle'] },
  Duelist: { weapon: 'Felled Greatclub', gems: ['Earthquake', 'Boneshatter', 'RollingSlam'] },
  Shadow: { weapon: 'Crude Bow', gems: ['PoisonBurstArrow', 'EscapeShot', 'LightningArrow'] },
};

const attributes = ['strength', 'dexterity', 'intelligence'] as const;

function classMeets(source: Poe2CharacterClass, requirements: Partial<Record<typeof attributes[number], number>>) {
  return attributes.every(attribute => {
    const required = requirements[attribute];
    if (typeof required !== 'number' || !Number.isFinite(required) || required < 0) return false;
    const available = source.baseStats?.[attribute];
    return required === 0 || typeof available === 'number' && Number.isFinite(available) && available >= required;
  });
}

function starterWeapon(source: Poe2CharacterClass, item: ItemRecord | undefined) {
  return !!item?.requirements && item.allowedSlots.includes('main-hand') && Number.isInteger(item.requirements.level) &&
    item.requirements.level >= 0 && item.requirements.level <= 1 && classMeets(source, item.requirements);
}

function weaponCategory(value: string) {
  return value.trim() === 'Quarterstaff' ? 'Warstaff' : value.trim();
}

/** The manually used primary source grant establishes the starter gem requirement. */
export function starterGrant(source: Poe2CharacterClass, gem: SkillGem, weapon: ItemRecord) {
  if (gem.kind !== 'active' || !gem.selectable || gem.gemType !== 'active' || gem.maxLevel === 0) return undefined;
  const grants = gem.skillDefinitions.filter(definition => definition.primary && definition.manuallyCasted === true && !definition.supportRules);
  if (grants.length !== 1) return undefined;
  const definition = grants[0];
  const restrictions = [gem.card?.weapons?.split(',') ?? [], gem.weaponTypes, definition.weaponRestrictions];
  if (restrictions.some(types => types.length && !types.some(type => weaponCategory(type) === weaponCategory(weapon.itemClass)))) return undefined;
  const first = definition.statSets[0];
  // These two grants have an initial aggregate/strike record without a source
  // damage multiplier. Start on their first explicit, level-one damage part.
  const statSet = ['rolling_slam', 'boneshatter'].includes(definition.id)
    ? definition.statSets.find(set => set.levels.some(row => row.level === 1 && typeof row.damageMultiplier === 'number' && row.damageMultiplier > 0)) ?? first
    : first;
  if (!statSet) return undefined;
  const level = statSet.levels.find(row => row.level === 1);
  const requirements = resolvePoe2GemRequirements({ selectedSkillId: definition.id,
    source: { id: gem.id, skillId: definition.id, kind: 'socketed-gem' }, requiredLevel: level?.requiredLevel, weights: gem.requirementWeights });
  if (!level || !requirements.requirementsKnown || requirements.requiredLevel === undefined || requirements.requiredLevel > 1 ||
      !requirements.requiredAttributes || !classMeets(source, requirements.requiredAttributes)) return undefined;
  return { definition, statSet, skillPart: definition.statSets.indexOf(statSet) + 1 };
}

export function classStarterWeapon(source: Poe2CharacterClass, bases: readonly ItemRecord[]) {
  const start = starts[source.name];
  const candidate = bases.find(item => item.name === start?.weapon && item.allowedSlots.includes('main-hand'));
  return starterWeapon(source, candidate) ? candidate : undefined;
}

export function startOptions(source: Poe2CharacterClass, gems: SkillGem[], items: Pick<ItemCatalogData, 'bases'>) {
  const start = starts[source.name];
  const weapon = classStarterWeapon(source, items.bases);
  const skills = weapon ? (start?.gems ?? []).flatMap(id => {
    const matches = gems.filter(row => row.id.endsWith('/SkillGem' + id) && row.kind === 'active' && row.selectable);
    const gem = matches.length === 1 ? matches[0] : undefined;
    return gem && starterGrant(source, gem, weapon) ? [gem] : [];
  }) : [];
  return { skills, weapon };
}
export function newCharacter(source: Poe2CharacterClass, ascendancy: string, level: number,
  options: ReturnType<typeof startOptions>, skillId: string) {
  if (ascendancy && !source.ascendancies.some(row => row.name === ascendancy)) throw Error('Choose a valid ascendancy.');
  const build: Build = { className: source.name, ascendancy, level, weaponSet: 1,
    ...freshStartState(source, level, ascendancy) };
  if (!skillId) return validateBuild(build);
  const skill = options.skills.find(gem => gem.id === skillId);
  if (!skill || !options.weapon || !starterWeapon(source, options.weapon)) throw Error('This starting kit is unavailable in the local catalog.');
  const grant = starterGrant(source, skill, options.weapon);
  if (!grant) throw Error('The starting gem or weapon does not meet the pinned level-one source requirements.');
  return validateBuild({
    ...build, ...equipmentPatch(build, 'main-hand', 1, {
      ...options.weapon, requirements: { ...options.weapon.requirements },
    }),
    poe2Skills: [{ name: skill.name, groupId: 'studio-1', skillId, level: 1, quality: 0,
      skillDefinitionId: grant.definition.id, statSetId: grant.statSet.id, skillPart: grant.skillPart,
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
