import { activeEquipmentBuild } from './character-model.ts';
import { resolveSkillGroupDefinition, selectedSkillGroups, skillGroupApplies, skillGroupPersistent } from './selected-skill-group.ts';
import type { Poe2CalculationResult, Poe2SkillInput } from '../../../../calculation-engine/poe2/model.ts';
import type { Poe2Phase4LegalityDomain, Poe2Phase4LegalityState } from '../../../../calculation-engine/poe2/eligibility.ts';
import { ascendancyId, indexTree, rootsFor, validateTreeSnapshot } from './tree-model.ts';
import type { Poe2TreeData, TreeSnapshot, WeaponSetId } from './tree-types.ts';
import { resolveGroupSupports } from './phase33-group-support-resolution.ts';
import type { GroupSupportLink } from './phase33-group-support-resolution.ts';
import type { SkillGem } from './skills-types.ts';
import type { Build } from './platform.ts';
import type { Poe2CalculationData } from './calculations-adapter.ts';

type Row = Record<string, unknown>;
type Legality = Record<Poe2Phase4LegalityDomain, Poe2Phase4LegalityState>;

const object = (value: unknown): Row | undefined => value && typeof value === 'object' && !Array.isArray(value)
  ? value as Row : undefined;
const strings = (value: unknown): string[] => Array.isArray(value)
  ? value.filter((row): row is string => typeof row === 'string') : [];
const records = (value: unknown): Row[] => Array.isArray(value)
  ? value.map(object).filter((row): row is Row => row !== undefined) : [];

function equipmentLegality(
  build: Build, data: Poe2CalculationData, result: Poe2CalculationResult, adaptedSkill?: Poe2SkillInput,
): Poe2Phase4LegalityState {
  const requirements = result.requirements.filter(row => row.slot !== 'active-gem' && row.slot !== 'support-gem');
  const equipment = object(build.equipment) ?? {};
  const activeSet = build.weaponSet === 2 || build.weaponSet === 3 ? build.weaponSet : 1;
  const selectedSet = object(object(build.weaponSets)?.[String(activeSet)]);
  // Legacy hands alongside an incomplete set have ambiguous ownership.
  if (selectedSet && ['main-hand', 'off-hand'].some(slot =>
    object(equipment[slot]) && !(slot in selectedSet))) return 'unknown';
  // A saved weapon set replaces the legacy hands, including empty hands.
  const overridden = (slot: string) => selectedSet !== undefined && ['main-hand', 'off-hand'].includes(slot);
  const hasEquippedItem = Object.entries(equipment).some(([slot, value]) =>
    !overridden(slot) && !!object(value));
  const hasWeaponSetItems = Object.values(selectedSet ?? {})
    .some(value => !!object(value));
  if ((hasEquippedItem || hasWeaponSetItems) && requirements.length === 0) return 'unknown';
  const expectedSlots = new Set(Object.entries(equipment)
    .filter(([slot, item]) => !!object(item) && !overridden(slot))
    .map(([slot]) => slot));
  for (const [slot, item] of Object.entries(selectedSet ?? {})) {
    if (object(item)) expectedSlots.add(slot);
  }
  if ([...expectedSlots].some(slot => !requirements.some(row => row.slot === slot))) return 'unknown';
  if (requirements.some(row => row.status === 'unmet' || row.status === 'invalid')) return 'illegal';
  if (requirements.some(row => row.status !== 'met')) return 'unknown';
  const hands = { ...Object.fromEntries(Object.entries(equipment).filter(([slot]) => !overridden(slot))),
    ...Object.fromEntries(Object.entries(selectedSet ?? {}).filter(([, item]) => !!object(item))) };
  const main = object(hands['main-hand']), off = object(hands['off-hand']);
  const bases = records(object(data.items)?.bases);
  const itemClass = (item: Row | undefined): string | undefined => {
    if (!item) return undefined;
    const id = item.baseId ?? item.itemId ?? item.id;
    const base = bases.find(row => row.id === id);
    return typeof base?.itemClass === 'string' ? base.itemClass :
      typeof item.itemClass === 'string' ? item.itemClass : undefined;
  };
  const mainClass = itemClass(main), offClass = itemClass(off);
  if (main && !mainClass || off && !offClass) return 'unknown';
  const oneHandWeapon = (value: string | undefined) => !!value &&
    /^(?:One Hand (?:Sword|Axe|Mace)|Wand|Sceptre|Dagger|Claw|Flail|Spear)$/.test(value);
  if (off && oneHandWeapon(offClass) && !main) return 'illegal';
  if (off && offClass === 'Quiver' && mainClass !== 'Bow') return 'illegal';
  const twoHanded = mainClass && /^(?:Two Hand |Bow$|Crossbow$|Staff$|Warstaff$)/i.test(mainClass);
  if (off && twoHanded && !(mainClass === 'Bow' && offClass === 'Quiver')) return 'illegal';
  if (main && off && oneHandWeapon(offClass)) {
    if (!oneHandWeapon(mainClass)) return 'illegal';
    const dual = adaptedSkill?.dualWield;
    if (!dual || adaptedSkill?.kind !== 'attack' ||
        !['alternating', 'separate-hits'].includes(dual.mode) ||
        result.skillIdentity?.skillId !== adaptedSkill.id ||
        !adaptedSkill.statSetId || result.skillIdentity.statSetId !== adaptedSkill.statSetId ||
        !adaptedSkill.mechanicProfile ||
        adaptedSkill.mechanicProfile.statSetId !== adaptedSkill.statSetId) return 'unknown';
    const validHand = (hand: typeof dual.mainHand, expectedClass: string | undefined) =>
      hand.weaponClass === expectedClass && typeof hand.baseTime === 'number' &&
      Number.isFinite(hand.baseTime) && hand.baseTime > 0 &&
      Object.values(hand.weaponDamage).length > 0 && Object.values(hand.weaponDamage).every(range =>
        range && Number.isFinite(range.min) && Number.isFinite(range.max) && range.min >= 0 && range.max >= range.min);
    if (!validHand(dual.mainHand, mainClass) || !validHand(dual.offHand, offClass)) return 'unknown';
  }
  if (result.diagnostics.some(row =>
    (row.sourceId.startsWith('equipment:') || row.sourceId.startsWith('weapon-set-')) &&
    !(row.domains?.length && row.domains.every(domain => domain === 'stunThreshold')))) {
    return 'unknown';
  }
  return 'verified';
}

function passiveLegality(build: Build, data: Poe2CalculationData, result: Poe2CalculationResult): Poe2Phase4LegalityState {
  const raw = object(build.tree);
  const tree = object(data.tree) as unknown as Poe2TreeData | undefined;
  if (!raw || !tree || !Array.isArray(raw.allocatedNodeIds)) return 'unknown';
  const className = typeof build.className === 'string' ? build.className : '';
  const ascendancy = typeof raw.ascendancy === 'string' ? raw.ascendancy : 'None';
  const classRow = tree.classes.find(row => row.name === className);
  if (!classRow) return 'unknown';
  if (typeof raw.className === 'string' && raw.className !== className) return 'illegal';
  if (typeof build.ascendancy === 'string' && build.ascendancy && raw.ascendancy !== undefined &&
      raw.ascendancy !== build.ascendancy &&
      !classRow.ascendancies.some(row => row.name === build.ascendancy && row.id === raw.ascendancy)) return 'illegal';
  const allocatedNodeIds = strings(raw.allocatedNodeIds);
  if (allocatedNodeIds.length !== raw.allocatedNodeIds.length ||
      new Set(allocatedNodeIds).size !== allocatedNodeIds.length) return 'illegal';
  const startIds = rootsFor(tree, className, ascendancy);
  const nonRootAllocations = allocatedNodeIds.filter(id => !startIds.includes(id));
  const provenance = raw.pointBudgetProvenance;
  if (provenance !== 'verified' && !(provenance === 'controlled-level-only' && nonRootAllocations.length === 0)) {
    return 'unknown';
  }
  const passiveBudget = raw.passivePointBudget ??
    (provenance === 'controlled-level-only' ? 0 : raw.pointBudget);
  const ascendancyBudget = raw.ascendancyPointBudget ?? 0;
  const setBudgets = object(raw.weaponSetPointBudgets) ??
    (provenance === 'controlled-level-only' ? { '1': 0, '2': 0, '3': 0 } : undefined);
  const budgets = [passiveBudget, ascendancyBudget];
  if (budgets.some(value => typeof value !== 'number' || !Number.isInteger(value) || value < 0) ||
      !setBudgets || [1, 2, 3].some(set => typeof setBudgets[String(set)] !== 'number' ||
        !Number.isInteger(setBudgets[String(set)] as number) || (setBudgets[String(set)] as number) < 0)) {
    return 'unknown';
  }
  const snapshot: TreeSnapshot = {
    className,
    ascendancy,
    allocatedNodeIds,
    nodeWeaponSets: (object(raw.nodeWeaponSets) ?? {}) as TreeSnapshot['nodeWeaponSets'],
    attributeSelections: (object(raw.attributeSelections) ?? {}) as TreeSnapshot['attributeSelections'],
    variantSelections: (object(raw.variantSelections) ?? {}) as TreeSnapshot['variantSelections'],
    masterySelections: (object(raw.masterySelections) ?? {}) as TreeSnapshot['masterySelections'],
    passivePointBudget: passiveBudget as number,
    ascendancyPointBudget: ascendancyBudget as number,
    weaponSetPointBudgets: setBudgets as TreeSnapshot['weaponSetPointBudgets'],
    ...(provenance === 'verified' ? { pointBudgetProvenance: 'verified' as const } : {}),
  };
  // Connectivity walks only roots and selected nodes. Rebuild that induced
  // graph each time so class overrides and edits never reuse an old snapshot.
  const ids = new Set([...startIds, ...allocatedNodeIds, ...Object.keys(snapshot.nodeWeaponSets)]);
  const errors = validateTreeSnapshot(snapshot, indexTree(tree, className, ids, ascendancy), startIds,
    classRow.treeIndex, ascendancyId(tree, className, ascendancy));
  if (errors.length) return 'illegal';
  // Allocation legality is established by the tree and budgets above. Effect
  // resolution is checked separately by the metric's runtime validity.
  return 'verified';
}

function skillLegality(
  build: Build,
  data: Poe2CalculationData,
  result: Poe2CalculationResult,
  requestedGroup?: Record<string, unknown>,
  adaptedSkill?: Poe2SkillInput,
): Poe2Phase4LegalityState {
  const skills = object(data.skills);
  const gems = records(skills?.gems);
  const groups = records(build.poe2Skills);
  const activeSet = build.weaponSet === 2 || build.weaponSet === 3 ? build.weaponSet : 1;
  const selected = requestedGroup ? [requestedGroup] : selectedSkillGroups(groups, activeSet);
  if (selected.length !== 1) return selected.length ? 'illegal' : 'unknown';
  const group = selected[0]!;
  if (group.enabled === false) return 'illegal';
  const skillId = typeof group.skillId === 'string' ? group.skillId : '';
  const active = gems.find(gem => gem.id === skillId);
  const level = group.level;
  if (!active) return 'unknown';
  if (active.kind !== 'active') return 'illegal';
  const restrictions = object(active.card)?.weapons;
  // Weapon restrictions govern using the skill. A persistent group's Spirit
  // reservation is established independently of its attack's weapon use.
  if (!requestedGroup && typeof restrictions === 'string' && restrictions.trim()) {
    const aliases: Record<string, string> = { Quarterstaff: 'Warstaff' };
    const classes = restrictions.split(',').map(value => value.trim());
    const known = new Set(['Unarmed', 'One Hand Mace', 'Two Hand Mace', 'One Hand Sword',
      'Two Hand Sword', 'One Hand Axe', 'Two Hand Axe', 'Dagger', 'Bow', 'Spear', 'Crossbow',
      'Quarterstaff', 'Warstaff', 'Staff', 'Claw', 'Wand', 'Sceptre', 'Flail']);
    if (classes.some(value => !known.has(value))) return 'unknown';
    const selectedSet = object(object(build.weaponSets)?.[String(activeSet)]);
    const hand = selectedSet ? object(selectedSet['main-hand']) : object(object(build.equipment)?.['main-hand']);
    const id = hand?.baseId ?? hand?.itemId ?? hand?.id;
    const base = records(object(data.items)?.bases).find(row => row.id === id);
    const weaponClass = typeof base?.itemClass === 'string' ? base.itemClass :
      typeof hand?.itemClass === 'string' ? hand.itemClass : hand ? undefined : 'Unarmed';
    if (!weaponClass) return 'unknown';
    if (!classes.some(value => (aliases[value] ?? value) === weaponClass)) return 'illegal';
    if (adaptedSkill?.dualWield) {
      const off = selectedSet ? object(selectedSet['off-hand']) : object(object(build.equipment)?.['off-hand']);
      const offId = off?.baseId ?? off?.itemId ?? off?.id;
      const offBase = records(object(data.items)?.bases).find(row => row.id === offId);
      const offClass = typeof offBase?.itemClass === 'string' ? offBase.itemClass :
        typeof off?.itemClass === 'string' ? off.itemClass : undefined;
      if (!offClass) return 'unknown';
      if (!classes.some(value => (aliases[value] ?? value) === offClass)) return 'illegal';
    }
  }
  if (typeof level !== 'number' || !Number.isInteger(level) || level < 1) return 'unknown';
  const requestedDefinition = typeof group.skillDefinitionId === 'string' ? group.skillDefinitionId : undefined;
  const { definition } = resolveSkillGroupDefinition(group, data.skills);
  if (!definition) return requestedDefinition ? 'illegal' : 'unknown';
  const part = group.skillPart;
  if (part !== undefined && (typeof part !== 'number' || !Number.isInteger(part) || part < 1)) return 'illegal';
  const statSets = records(definition.statSets);
  const setId = typeof group.statSetId === 'string' ? group.statSetId : undefined;
  const statSet = setId ? statSets.find(row => row.id === setId)
    : typeof part === 'number' ? statSets[part - 1] : statSets.length === 1 ? statSets[0] : undefined;
  if (!statSet) return setId || part !== undefined ? 'illegal' : 'unknown';
  if (setId && typeof part === 'number' && statSets[part - 1] !== statSet) return 'illegal';
  if (!records(statSet.levels).some(row => row.level === level)) return 'illegal';
  const knownTypes = strings(skills?.skillTypes);
  // Ballistics excludes this source type, which has no active grant in the
  // current catalog and is therefore absent from the active-type index.
  knownTypes.push('FixedSpeedProjectile');
  let unknown = false;
  const supportIds = strings(group.supports).filter(id =>
    object(object(group.supportMetadata)?.[id])?.enabled !== false);
  const links: GroupSupportLink[] = [];
  for (const [index, supportId] of supportIds.entries()) {
    const support = gems.find(gem => gem.id === supportId);
    const metadata = object(object(group.supportMetadata)?.[supportId]);
    if (metadata?.enabled === false) continue;
    if (!support) { unknown = true; continue; }
    if (support.kind !== 'support') return 'illegal';
    if (typeof metadata?.level !== 'number' || !Number.isInteger(metadata.level) || metadata.level < 1) {
      unknown = true;
      continue;
    }
    const supportDefinitions = records(support.skillDefinitions).filter(definition => object(definition.supportRules));
    if (supportDefinitions.length !== 1) { unknown = true; continue; }
    if (typeof supportDefinitions[0]?.id !== 'string') { unknown = true; continue; }
    const supportSets = records(supportDefinitions[0]?.statSets);
    const supportSetId = typeof metadata.statSetId === 'string' ? metadata.statSetId : undefined;
    const supportSet = supportSetId ? supportSets.find(row => row.id === supportSetId)
      : supportSets.length === 1 ? supportSets[0] : undefined;
    if (!supportSet) { if (supportSetId) return 'illegal'; unknown = true; continue; }
    if (!records(supportSet.levels).some(row => row.level === metadata.level)) return 'illegal';
    const quality = metadata.quality ?? 0;
    if (typeof quality !== 'number' || !Number.isSafeInteger(quality) || quality < 0 ||
        (typeof support.maxQuality === 'number' && quality > support.maxQuality)) return 'illegal';
    links.push({ instanceId: String(index), gem: support as unknown as SkillGem, level: metadata.level, quality });
  }
  if (links.length && (typeof definition.id !== 'string' || !Array.isArray(definition.types) || !definition.types.length)) unknown = true;
  else if (links.length && typeof definition.id === 'string') {
    const compatibility = resolveGroupSupports(active as unknown as SkillGem, definition.id, links, knownTypes);
    if (compatibility.state === 'ineligible') return 'illegal';
    if (compatibility.state !== 'eligible') unknown = true;
  }
  const groupIndex = groups.indexOf(group);
  const groupId = typeof group.groupId === 'string' ? group.groupId : String(groupIndex);
  const skillRequirements = result.requirements.filter(row =>
    (row.slot === 'active-gem' || row.slot === 'support-gem') &&
    (row.sourceId === `skill-group:${groupId}` ||
      row.sourceId.startsWith('support:') && row.sourceId.endsWith(`:${groupId}`)));
  if (!skillRequirements.some(row => row.slot === 'active-gem' && row.itemId === skillId)) unknown = true;
  for (const supportId of strings(group.supports)) {
    if (object(object(group.supportMetadata)?.[supportId])?.enabled === false) continue;
    if (!skillRequirements.some(row => row.slot === 'support-gem' && row.itemId === supportId)) unknown = true;
  }
  if (skillRequirements.some(row => row.status === 'unmet' || row.status === 'invalid')) return 'illegal';
  if (skillRequirements.some(row => row.status !== 'met')) unknown = true;
  if (!requestedGroup && result.diagnostics.some(row => row.sourceId.startsWith('skill:') || row.sourceId.startsWith('support:'))) unknown = true;
  return unknown ? 'unknown' : 'verified';
}

function reservationLegality(
  build: Build,
  data: Poe2CalculationData,
  result: Poe2CalculationResult,
): Poe2Phase4LegalityState {
  if (result.reservation.overReserved === true || result.validity['reservation.used']?.status === 'illegal' ||
      result.validity['reservation.remaining']?.status === 'illegal') return 'illegal';
  if (result.reservation.overReserved === null ||
      result.reservation.capacity.value === null || result.reservation.used.value === null ||
      result.reservation.remaining.value === null ||
      result.validity['reservation.remaining']?.status !== 'verified') return 'unknown';
  if (result.reservation.groups.some(group => group.cost === null)) return 'unknown';
  const activeSet = build.weaponSet === 2 || build.weaponSet === 3 ? build.weaponSet : 1;
  const groups = records(build.poe2Skills);
  const activeGroups = groups.filter(group => skillGroupApplies(group, activeSet, data.skills));
  const enabledGroups = activeGroups.filter(group => group.enabled !== false && skillGroupPersistent(group, data.skills));
  const gems = records(object(data.skills)?.gems);
  let unknown = false;
  for (const group of enabledGroups) {
    const skillId = typeof group.skillId === 'string' ? group.skillId : '';
    const gem = gems.find(row => row.id === skillId);
    if (!gem) { unknown = true; continue; }
    const groupId = typeof group.groupId === 'string' ? group.groupId : String(groups.indexOf(group));
    if (!result.reservation.groups.some(row => row.skillId === skillId &&
      typeof group.level === 'number' && row.level >= group.level &&
      row.sourceId === `skill-group:${groupId}` && row.cost !== null)) {
      unknown = true;
      continue;
    }
    const state = skillLegality(build, data, result, group);
    if (state === 'illegal') return 'illegal';
    if (state !== 'verified') unknown = true;
  }
  if (result.reservation.groups.length !== enabledGroups.length) unknown = true;
  return unknown ? 'unknown' : 'verified';
}

export function derivePoe2BuildLegality(
  build: Build,
  data: Poe2CalculationData,
  result: Poe2CalculationResult,
  adaptedSkill?: Poe2SkillInput,
): Legality {
  build = activeEquipmentBuild(build);
  const skill = skillLegality(build, data, result, undefined, adaptedSkill);
  return {
    equipment: equipmentLegality(build, data, result, adaptedSkill),
    passives: passiveLegality(build, data, result),
    skill,
    reservation: reservationLegality(build, data, result),
  };
}
