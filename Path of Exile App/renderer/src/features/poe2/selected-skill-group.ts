import { isPoe2ReservationInWeaponSet } from '../../../../calculation-engine/poe2/spirit-reservation.ts';

type Row = Record<string, unknown>;
const row = (value: unknown): value is Row => !!value && typeof value === 'object' && !Array.isArray(value);
const rows = (value: unknown): Row[] => Array.isArray(value) ? value.filter(row) : [];

export function skillGroupWeaponSet(group: Row): number {
  return typeof group.weaponSet === 'number' ? group.weaponSet : 1;
}

export function selectedSkillGroups(groups: unknown, weaponSet: number): Row[] {
  return rows(groups).filter(group => group.selected === true && skillGroupWeaponSet(group) === weaponSet);
}

export function resolveSelectedSkillGroup(groups: unknown, weaponSet: number): Row | undefined {
  const matches = selectedSkillGroups(groups, weaponSet);
  return matches.length === 1 && matches[0]?.enabled !== false ? matches[0] : undefined;
}

export function resolveSkillGroupDefinition(group: Row, skills: unknown) {
  const gem = rows(row(skills) ? skills.gems : undefined).find(gem => gem.id === (group.skillId ?? group.id));
  const definitions = rows(gem?.skillDefinitions);
  const primary = definitions.filter(definition => definition.primary === true);
  const activePrimary = primary.filter(definition => !row(definition.supportRules));
  const manualPrimary = activePrimary.filter(definition => definition.manuallyCasted === true);
  const definition = typeof group.skillDefinitionId === 'string'
    ? definitions.find(definition => definition.id === group.skillDefinitionId)
    : primary.length === 1 ? primary[0] : activePrimary.length === 1 ? activePrimary[0] : manualPrimary.length === 1 ? manualPrimary[0]
      : definitions.length === 1 ? definitions[0] : undefined;
  return { gem, definitions, definition };
}

export function skillGroupApplies(group: Row, weaponSet: number, skills: unknown): boolean {
  const { definition } = resolveSkillGroupDefinition(group, skills);
  return isPoe2ReservationInWeaponSet(skillGroupWeaponSet(group), weaponSet,
    Array.isArray(definition?.types) ? definition.types : []);
}

/** Persistent applicability follows the selected grant, including the exact
 * reservation rows on that definition. An unresolved Spirit grant must retain
 * its cost diagnostic until its source can be identified. */
export function skillGroupPersistent(group: Row, skills: unknown): boolean {
  const { gem, definitions, definition } = resolveSkillGroupDefinition(group, skills);
  if (!gem) return group.enabled !== false && !row(group.calculation);
  if (gem.gemType === 'spirit' && (!definition || !Array.isArray(definition.types) || !definition.types.length))
    return true;
  return (definition ? [definition] : definitions).some(candidate =>
    (Array.isArray(candidate.types) && candidate.types.some(type =>
      typeof type === 'string' && /^(?:Persistent|HasReservation|OngoingSkill)$/i.test(type))) ||
    rows(candidate.statSets).some(set => rows(set.levels).some(level =>
      row(level.reservations) && level.reservations.spirit !== undefined)));
}
