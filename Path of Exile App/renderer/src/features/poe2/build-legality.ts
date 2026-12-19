import type { Poe2CalculationResult } from '../../../../calculation-engine/poe2/model.ts';
import type { Poe2Phase4LegalityDomain, Poe2Phase4LegalityState } from '../../../../calculation-engine/poe2/eligibility.ts';
import { ascendancyId, indexTree, rootsFor, validateTreeSnapshot } from './tree-model.ts';
import type { Poe2TreeData, TreeSnapshot, WeaponSetId } from './tree-types.ts';
import { supportCompatibility } from './skills-model.ts';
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

function equipmentLegality(build: Build, result: Poe2CalculationResult): Poe2Phase4LegalityState {
  const requirements = result.requirements.filter(row => row.slot !== 'active-gem' && row.slot !== 'support-gem');
  const equipment = object(build.equipment) ?? {};
  const hasEquippedItem = Object.values(equipment).some(value => !!object(value));
  const hasWeaponSetItems = Object.values(object(build.weaponSets) ?? {}).some(set =>
    Object.values(object(set) ?? {}).some(value => !!object(value)));
  if ((hasEquippedItem || hasWeaponSetItems) && requirements.length === 0) return 'unknown';
  if (requirements.some(row => row.status === 'unmet' || row.status === 'invalid')) return 'illegal';
  if (requirements.some(row => row.status !== 'met')) return 'unknown';
  if (result.diagnostics.some(row => row.sourceId.startsWith('equipment:') || row.sourceId.startsWith('weapon-set-'))) {
    return 'unknown';
  }
  return 'verified';
}

function passiveLegality(build: Build, data: Poe2CalculationData): Poe2Phase4LegalityState {
  const raw = object(build.tree);
  const tree = object(data.tree) as unknown as Poe2TreeData | undefined;
  if (!raw || !tree || !Array.isArray(raw.allocatedNodeIds)) return 'unknown';
  const className = typeof build.className === 'string' ? build.className : '';
  const ascendancy = typeof raw.ascendancy === 'string' ? raw.ascendancy : 'None';
  const classRow = tree.classes.find(row => row.name === className);
  if (!classRow) return 'unknown';
  const allocatedNodeIds = strings(raw.allocatedNodeIds);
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
  if (budgets.some(value => typeof value !== 'number' || !Number.isFinite(value) || value < 0) ||
      !setBudgets || [1, 2, 3].some(set => typeof setBudgets[String(set)] !== 'number' ||
        !Number.isFinite(setBudgets[String(set)] as number) || (setBudgets[String(set)] as number) < 0)) {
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
  const errors = validateTreeSnapshot(snapshot, indexTree(tree, className), startIds,
    classRow.treeIndex, ascendancyId(tree, className, ascendancy));
  return errors.length ? 'illegal' : 'verified';
}

function skillLegality(
  build: Build,
  data: Poe2CalculationData,
  result: Poe2CalculationResult,
): Poe2Phase4LegalityState {
  const skills = object(data.skills);
  const gems = records(skills?.gems);
  const groups = records(build.poe2Skills);
  const activeSet = build.weaponSet === 2 || build.weaponSet === 3 ? build.weaponSet : 1;
  const selected = groups.filter(group => group.selected === true &&
    (group.weaponSet === undefined || group.weaponSet === activeSet));
  if (selected.length !== 1) return selected.length ? 'illegal' : 'unknown';
  const group = selected[0]!;
  if (group.enabled === false) return 'illegal';
  const skillId = typeof group.skillId === 'string' ? group.skillId : '';
  const active = gems.find(gem => gem.id === skillId);
  const level = group.level;
  if (!active) return 'unknown';
  if (active.kind !== 'active') return 'illegal';
  if (typeof level !== 'number' || !Number.isInteger(level) || level < 1) return 'unknown';
  const skillDefinitions = records(active.skillDefinitions);
  const hasLevel = skillDefinitions.some(definition => records(definition.statSets).some(set =>
    records(set.levels).some(row => row.level === level)));
  if (!hasLevel) return 'illegal';
  const part = group.skillPart;
  if (part !== undefined && (typeof part !== 'number' || !Number.isInteger(part) || part < 1)) return 'illegal';
  const knownTypes = strings(skills?.skillTypes);
  let unknown = false;
  for (const supportId of strings(group.supports)) {
    const support = gems.find(gem => gem.id === supportId);
    const metadata = object(object(group.supportMetadata)?.[supportId]);
    if (metadata?.enabled === false) continue;
    if (!support) { unknown = true; continue; }
    if (support.kind !== 'support') return 'illegal';
    if (typeof metadata?.level !== 'number' || !Number.isInteger(metadata.level) || metadata.level < 1) {
      unknown = true;
      continue;
    }
    const compatible = supportCompatibility(active as unknown as SkillGem, support as unknown as SkillGem, knownTypes);
    if (compatible.state === 'ineligible') return 'illegal';
    if (compatible.state !== 'eligible') unknown = true;
    const hasSupportLevel = records(support.skillDefinitions).some(definition =>
      records(definition.statSets).some(set => records(set.levels).some(row => row.level === metadata.level)));
    if (!hasSupportLevel) return 'illegal';
  }
  const skillRequirements = result.requirements.filter(row => row.slot === 'active-gem' || row.slot === 'support-gem');
  if (skillRequirements.some(row => row.status === 'unmet' || row.status === 'invalid')) return 'illegal';
  if (skillRequirements.some(row => row.status !== 'met')) unknown = true;
  if (result.diagnostics.some(row => row.sourceId.startsWith('skill:') || row.sourceId.startsWith('support:'))) unknown = true;
  return unknown ? 'unknown' : 'verified';
}

function reservationLegality(
  build: Build,
  data: Poe2CalculationData,
  result: Poe2CalculationResult,
  skillState: Poe2Phase4LegalityState,
): Poe2Phase4LegalityState {
  if (skillState === 'illegal') return 'illegal';
  if (skillState !== 'verified') return 'unknown';
  if (result.reservation.overReserved === true) return 'illegal';
  if (result.reservation.overReserved === null ||
      result.reservation.capacity.value === null || result.reservation.used.value === null ||
      result.reservation.remaining.value === null ||
      result.validity['reservation.remaining']?.status !== 'verified') return 'unknown';
  if (result.reservation.groups.some(group => group.cost === null)) return 'unknown';
  const activeSet = build.weaponSet === 2 || build.weaponSet === 3 ? build.weaponSet : 1;
  const enabledGroups = records(build.poe2Skills).filter(group => group.enabled !== false &&
    (group.weaponSet === undefined || group.weaponSet === activeSet));
  const gems = records(object(data.skills)?.gems);
  const knownPersistent = enabledGroups.every(group => {
    const skillId = typeof group.skillId === 'string' ? group.skillId : '';
    const gem = gems.find(row => row.id === skillId);
    const persistent = gem?.gemType === 'spirit' || records(gem?.skillDefinitions).some(definition =>
      records(definition.statSets).some(set => strings(set.types).some(type =>
        /^(?:Persistent|HasReservation|OngoingSkill)$/i.test(type))));
    return !persistent || result.reservation.groups.some(row => row.skillId === skillId && row.cost !== null);
  });
  return knownPersistent ? 'verified' : 'unknown';
}

export function derivePoe2BuildLegality(
  build: Build,
  data: Poe2CalculationData,
  result: Poe2CalculationResult,
): Legality {
  const skill = skillLegality(build, data, result);
  return {
    equipment: equipmentLegality(build, result),
    passives: passiveLegality(build, data),
    skill,
    reservation: reservationLegality(build, data, result, skill),
  };
}
