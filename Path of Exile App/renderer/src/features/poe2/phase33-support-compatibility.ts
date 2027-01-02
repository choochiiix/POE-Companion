import { resolveSupportTypeExclusions } from './phase33-support-exclusivity.ts';
import { supportCompatibility } from './skills-model.ts';
import type { SkillGem } from './skills-types.ts';

/**
 * Adding an already-present type leaves the selected grant's type set
 * unchanged. Other type additions require group-wide interaction analysis.
 */
export function selectedSupportCompatibility(
  active: SkillGem,
  support: SkillGem,
  knownTypes: string[],
  definitionId: string,
) {
  const grant = active.skillDefinitions.find(definition => definition.id === definitionId);
  const supportGrant = support.skillDefinitions.find(definition => definition.supportRules);
  const rules = supportGrant?.supportRules;
  if (!grant || !rules?.addedTypes?.length ||
      !rules.addedTypes.every(type => knownTypes.includes(type) && grant.types.includes(type))) {
    return supportCompatibility(active, support, knownTypes, definitionId);
  }
  const normalized = {
    ...support,
    skillDefinitions: support.skillDefinitions.map(definition => definition === supportGrant
      ? { ...definition, supportRules: { ...rules, addedTypes: null } }
      : definition),
  };
  return supportCompatibility(active, normalized, knownTypes, definitionId);
}

// These additions describe duration, damage categories or secondary effects.
// They do not establish a new actor or trigger. Their effects still require
// independent calculation and delivery checks.
const ordinaryAddedTypes = new Set([
  'Duration', 'DamageOverTime', 'Area', 'Hit', 'Cold', 'Fire', 'Chaos',
  'CreatesGroundEffect', 'GeneratesCharges', 'GeneratesRemnants',
  'AppliesDecay', 'CausesBurning',
]);

/** Source-reviewed additions whose group-wide exclusions are checked below.
 * SupportedBy markers may already have been removed by the group resolver. */
export function isReviewedSupportTypeAddition(grantId: unknown, additions: readonly unknown[]): boolean {
  if (grantId === 'SupportMaimPlayer') return additions.length === 1 && additions[0] === 'AppliesMaim';
  if (['SupportComboFinisherPlayer','SupportComboFinisherPlayerTwo','SupportCulminationPlayer','SupportCulminationPlayerTwo','SupportGarukhansResolvePlayer'].includes(String(grantId)))
    return additions.includes('ComboStacking') && additions.includes('HasUsageCondition') &&
      additions.every(type => ['ComboStacking','HasUsageCondition','SupportedByComboFinisher','SupportedByComboMastery'].includes(String(type)));
  if (grantId === 'SupportRageforgedPlayer' || grantId === 'SupportRageforgedPlayerTwo')
    return additions.length === 1 && additions[0] === 'ConsumesRage';
  if (grantId === 'SupportChargeInhibitionPlayer') return additions.length === 1 && additions[0] === 'CannotConsumeCharges';
  if (grantId === 'SupportBitingFrostPlayer' || grantId === 'SupportBitingFrostPlayerTwo')
    return additions.includes('SkillConsumesFreeze') && additions.every(type => type === 'SkillConsumesFreeze' || type === 'SupportedByBitingFrost');
  if (grantId === 'SupportExploitWeaknessPlayer')
    return additions.includes('ConsumesFullyBrokenArmour') && additions.every(type => type === 'ConsumesFullyBrokenArmour' || type === 'SupportedByExploitWeakness');
  if (grantId === 'SupportExcisePlayer') return additions.includes('Cooldown') &&
    additions.every(type => type === 'Cooldown' || type === 'SupportedByExcise');
  if (grantId === 'SupportImmolatePlayer') return additions.length === 1 && additions[0] === 'Duration';
  if (grantId === 'SupportDauntlessPlayer') return (
    (additions.length === 1 && additions[0] === 'HasUsageCondition') ||
    (additions.length === 2 && additions[0] === 'HasUsageCondition' && additions[1] === 'SupportedByUnmoving'));
  return false;
}

/**
 * Resolve applicability for a group with exactly one enabled support.
 * Return the effective types for downstream effect checks. Multiple supports
 * must use the conservative compatibility path until their ordering and
 * dependencies are resolved together.
 */
export function singleSupportApplicability(
  active: SkillGem,
  support: SkillGem,
  knownTypes: string[],
  definitionId: string,
  enabledSupportCount: number,
) {
  const grant = active.skillDefinitions.find(definition => definition.id === definitionId);
  const supportGrants = support.skillDefinitions.filter(definition => definition.supportRules);
  const supportGrant = supportGrants[0];
  const rules = supportGrant?.supportRules;
  const added = rules?.addedTypes ?? [];
  const canResolve = enabledSupportCount === 1 && supportGrants.length === 1 &&
    !!grant && added.every(type => knownTypes.includes(type) && ordinaryAddedTypes.has(type));
  if (!canResolve || !grant || !rules || !supportGrant) {
    return {
      compatibility: selectedSupportCompatibility(active, support, knownTypes, definitionId),
      effectiveTypes: undefined,
    };
  }
  const normalized = {
    ...support,
    skillDefinitions: support.skillDefinitions.map(definition => definition === supportGrant
      ? { ...definition, supportRules: { ...rules, addedTypes: null } }
      : definition),
  };
  const compatibility = supportCompatibility(active, normalized, knownTypes, definitionId);
  return {
    compatibility,
    effectiveTypes: compatibility.state === 'eligible' ? [...new Set([...grant.types, ...added])] : undefined,
  };
}

/**
 * Check exclusions at every stage. Resolve positive dependencies in rounds so
 * a support cannot satisfy its own requirement or create a circular dependency.
 * The resulting types belong to the group, never to the original grant.
 */
export function groupSupportApplicability(
  active: SkillGem,
  supports: readonly SkillGem[],
  knownTypes: string[],
  definitionId: string,
): { state: 'eligible' | 'ineligible' | 'unverified'; effectiveTypes?: string[] } {
  const grant = active.skillDefinitions.find(definition => definition.id === definitionId);
  if (!grant || supports.length > 6 || new Set(supports.map(support => support.id)).size !== supports.length)
    return { state: 'unverified' };
  const additions: string[][] = [];
  const normalized: SkillGem[] = [];
  const interactions: Array<{ instanceId: string; addedTypes: string[]; excludedTypes: string[] | null }> = [];
  const effects = new Set<string>();
  for (const support of supports) {
    const grants = support.skillDefinitions.filter(definition => definition.supportRules);
    const supportGrant = grants[0];
    const rules = supportGrant?.supportRules;
    if (support.kind !== 'support' || grants.length !== 1 || !supportGrant || !rules ||
        effects.has(supportGrant.id)) return { state: 'unverified' };
    effects.add(supportGrant.id);
    const added = rules.addedTypes ?? [];
    if (!isReviewedSupportTypeAddition(supportGrant.id, added) &&
        !added.every(type => (knownTypes.includes(type) && ordinaryAddedTypes.has(type)) ||
          /^SupportedBy[A-Za-z0-9]+$/.test(type))) return { state: 'unverified' };
    additions.push(added);
    interactions.push({ instanceId: support.id, addedTypes: added, excludedTypes: rules.excludedTypes });
    normalized.push({ ...support, skillDefinitions: support.skillDefinitions.map(definition =>
      definition === supportGrant ? { ...definition, supportRules: {
        ...rules, addedTypes: null, excludedTypes: null,
      } } : definition) });
  }
  const allKnown = [...new Set([...knownTypes, ...additions.flat()])];
  for (let index = 0; index < supports.length; index++) {
    const others = interactions.filter((_, i) => i !== index);
    for (let mask = 0; mask < 1 << others.length; mask++) {
      const present = others.filter((_, i) => !!(mask & (1 << i)));
      const exclusions = resolveSupportTypeExclusions(grant.types,
        [interactions[index]!, ...present], allKnown);
      if (exclusions.unresolved.includes(supports[index]!.id)) return { state: 'unverified' };
      if (exclusions.excluded.includes(supports[index]!.id))
        return { state: supports.length === 1 ? 'ineligible' : 'unverified' };
    }
  }
  const pending = new Set(normalized.keys());
  const types = new Set(grant.types);
  while (pending.size) {
    const scoped = { ...active, skillDefinitions: active.skillDefinitions.map(definition =>
      definition === grant ? { ...definition, types: [...types] } : definition) };
    const ready: number[] = [];
    for (const index of pending) {
      const rules = normalized[index]!.skillDefinitions.find(d => d.supportRules)?.supportRules;
      if (supports.length > 1 && rules?.allowedTypes?.some(type => type.startsWith('SupportedBy') ||
          (type === 'NOT' && additions.some(a => a.length))))
        return {state:'unverified'};
      const result = supportCompatibility(scoped, normalized[index]!, allKnown, definitionId);
      if (result.state === 'eligible') ready.push(index);
      else if (supports.length === 1) return {state: result.state === 'ineligible' ? 'ineligible' : 'unverified'};
    }
    if (!ready.length) return {state:'unverified'};
    for (const index of ready) {
      pending.delete(index);
      for (const type of additions[index]!) types.add(type);
    }
  }
  return { state: 'eligible', effectiveTypes: [...types] };
}
