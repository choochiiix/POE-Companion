import type {
  Poe2Breakdown,
  Poe2CalculationInput,
  Poe2Contribution,
  Poe2Modifier,
  Poe2ModifierSource,
} from './model.ts';

function compareIdentity(left: { sourceId: string; id: string }, right: { sourceId: string; id: string }): number {
  return left.sourceId.localeCompare(right.sourceId) || left.id.localeCompare(right.id);
}

/** Returns eligible character/skill modifiers in a deterministic provenance order. */
export function collectActiveModifiers(input: Poe2CalculationInput, skillId?: string): Poe2Contribution[] {
  const conditions = new Set(input.conditions ?? []);
  return input.sources.flatMap(source => source.modifiers
    .filter(modifier => modifier.scope !== 'local')
    .filter(modifier => modifier.conditions?.every(condition => conditions.has(condition)) ?? true)
    .filter(modifier => !modifier.notConditions?.some(condition => conditions.has(condition)))
    .filter(modifier => modifier.skillId === undefined || modifier.skillId === skillId)
    .filter(modifier => modifier.weaponSet === undefined || modifier.weaponSet === input.weaponSet)
    .map(modifier => ({ ...modifier, sourceId: source.id })))
    .sort(compareIdentity);
}

export function moreMultiplier(modifiers: readonly Poe2Modifier[]): number {
  return modifiers.reduce((product, modifier) => product * (1 + modifier.value / 100), 1);
}

/** Shared flat/increased/more stack used by every supported engine stage. */
export function stackModifiers(
  baseValue: number,
  modifiers: readonly Poe2Contribution[],
  relevant: (modifier: Poe2Contribution) => boolean,
  ruleId?: string,
): Poe2Breakdown {
  const matching = modifiers.filter(relevant).sort(compareIdentity);
  const flat = matching.filter(modifier => modifier.kind === 'BASE');
  const increased = matching.filter(modifier => modifier.kind === 'INC');
  const more = matching.filter(modifier => modifier.kind === 'MORE');
  const base = baseValue + flat.reduce((sum, modifier) => sum + modifier.value, 0);
  const increasedValue = increased.reduce((sum, modifier) => sum + modifier.value, 0);
  const moreValue = moreMultiplier(more);
  const value = base * (1 + increasedValue / 100) * moreValue;
  if (!Number.isFinite(value)) throw new RangeError('PoE2 calculation overflow');
  return {
    base,
    increased: increasedValue,
    more: moreValue,
    value,
    contributions: matching,
    ...(ruleId ? { ruleId } : {}),
  };
}

export function sourceHasUnsupportedEffects(sources: readonly Poe2ModifierSource[]): boolean {
  return sources.some(source => Boolean(source.unsupported?.length));
}
