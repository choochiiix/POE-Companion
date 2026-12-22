import type { ComponentSource } from './rule.ts';

/** An explicit zero-slot grant cannot have a legal support even when tags match. */
export function noSocketGrant(definitionId: string, setId: string): boolean {
  return (
    (definitionId === 'detonate' && setId === 'DetonatePlayer') ||
    (definitionId === 'smash_to_smithereens' && setId === 'SmashToSmithereensPlayer')
  );
}

type Selection = {
  id: string;
  statSets?: readonly {
    id: string;
    staticLines?: readonly { sourceIds?: readonly string[]; valuesById?: Record<string, number> }[];
  }[];
};

export function socketRestriction(skill: Selection): 'unverified' | 'ineligible' | undefined {
  for (const set of skill.statSets ?? []) {
    const lines =
      set.staticLines?.filter((line) => line.sourceIds?.includes('display_no_sockets')) ?? [];
    if (!lines.length && !noSocketGrant(skill.id, set.id)) continue;
    if (
      !noSocketGrant(skill.id, set.id) ||
      lines.length !== 1 ||
      lines[0]?.sourceIds?.length !== 1 ||
      lines[0].valuesById?.display_no_sockets !== 1
    )
      return 'unverified';
    return 'ineligible';
  }
}

/** Inspect only after the selected source has been checked against the raw export. */
export function nonCalculationReason(source: ComponentSource) {
  if (source.ids.length !== 1 || source.raw.length !== 1 || source.values.length !== 1) return;
  if (
    source.section === 'quality' &&
    source.ids[0] === 'dummy_stat_display_nothing' &&
    source.text === '' &&
    source.raw[0] === 1 &&
    source.values[0] === 0 &&
    Number.isSafeInteger(source.quality) &&
    source.quality >= 0 &&
    source.quality < 1000
  ) {
    return 'The empty display placeholder has coefficient 1 per 1,000 quality. Its contribution truncates to zero across the supported quality range.';
  }
  if (
    source.section === 'static' &&
    source.ids[0] === 'skill_can_see_monster_categories' &&
    ['TameBeastPlayer', 'PrimalAvatarPlayer', 'GraveCommandPlayer'].includes(source.setId) &&
    source.raw[0] === 1 &&
    source.values[0] === 1
  ) {
    return 'This socketed gem reveals monster categories in the game interface. It does not change a category, target eligibility or any stat.';
  }
}
