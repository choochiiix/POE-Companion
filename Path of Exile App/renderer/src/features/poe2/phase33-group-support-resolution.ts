import type { SkillGem } from './skills-types.ts';
import { groupSupportApplicability } from './phase33-support-compatibility.ts';
import { resolveDuplicateSupportEffects, resolveSupportTypeExclusions } from './phase33-support-exclusivity.ts';

export interface GroupSupportLink {
  instanceId: string;
  gem: SkillGem;
  level: number;
  quality: number;
}

/** Resolve a selected group's enabled support links without changing saved data.
 * The caller supplies only enabled links and the selected active grant.
 */
export function resolveGroupSupports(
  active: SkillGem,
  definitionId: string,
  links: readonly GroupSupportLink[],
  knownTypes: readonly string[],
): {
  state: 'eligible' | 'ineligible' | 'unverified';
  effectiveTypes?: string[];
  activeInstanceIds: string[];
  supersededInstanceIds: string[];
} {
  const unknown = () => ({ state: 'unverified' as const, activeInstanceIds: [], supersededInstanceIds: [] });
  if (links.length > 6 || new Set(links.map(link => link.instanceId)).size !== links.length) return unknown();
  const grants = links.map(link => link.gem.skillDefinitions.filter(definition => definition.supportRules));
  if (grants.some(definitions => definitions.length !== 1)) return unknown();
  const duplicates = resolveDuplicateSupportEffects(links.map((link, index) => ({
    instanceId: link.instanceId, grantedEffectId: grants[index]![0]!.id,
    level: link.level, quality: link.quality,
  })));
  if (duplicates.unresolved.length) return unknown();
  const selected = links.filter(link => duplicates.active.includes(link.instanceId));
  const interactions = selected.map(link => ({
    instanceId: link.instanceId,
    ...link.gem.skillDefinitions.find(definition => definition.supportRules)!.supportRules!,
  }));
  const grant = active.skillDefinitions.find(definition => definition.id === definitionId);
  if (!grant) return unknown();
  // SupportedBy markers are source-defined bookkeeping types. Other added
  // types remain subject to the ordinary group applicability checks.
  // The catalog's type vocabulary is derived from active types, so an exclusion
  // used only by support rules can be absent. Multiple pinned gem levels rule out
  // SingleLevelSkill for this grant without guessing about incomplete snapshots.
  const multiLevel = active.maxLevel != null && active.maxLevel > 1 &&
    grant.statSets.some(set => set.levels.some(row => row.level === 1) && set.levels.some(row => row.level > 1));
  const known = [...new Set([...knownTypes, ...(multiLevel ? ['SingleLevelSkill'] : []), ...interactions.flatMap(rule =>
    (rule.addedTypes ?? []).filter(type => type.startsWith('SupportedBy')))])];
  const markers = interactions.map(rule => (rule.addedTypes ?? []).filter(type => type.startsWith('SupportedBy')));
  const markerCounts = new Map<string, number>();
  for (const list of markers) for (const marker of list) markerCounts.set(marker, (markerCounts.get(marker) ?? 0) + 1);
  // Different effects sharing a support marker have source-specific replacement
  // rules. Avoid asserting that both contribute until those rules are known.
  if ([...markerCounts.values()].some(count => count > 1)) return unknown();
  if (interactions.some(rule => rule.allowedTypes?.some(type => type.startsWith('SupportedBy')))) return unknown();
  for (let mask = 0; mask < 1 << interactions.length; mask++) {
    const subset = interactions.filter((_, index) => Boolean(mask & (1 << index)));
    for (const rule of interactions) {
      const result = resolveSupportTypeExclusions(grant.types, [rule, ...subset.filter(other => other !== rule)], known);
      if (result.unresolved.includes(rule.instanceId)) return unknown();
      if (result.excluded.includes(rule.instanceId)) {
        return { state: interactions.length === 1 ? 'ineligible' : 'unverified',
          activeInstanceIds: [], supersededInstanceIds: duplicates.superseded };
      }
    }
  }
  const normalized = selected.map(link => ({
    ...link.gem,
    skillDefinitions: link.gem.skillDefinitions.map(definition => {
      const rules = definition.supportRules;
      return rules ? { ...definition, supportRules: { ...rules, excludedTypes: null,
        addedTypes: rules.addedTypes?.filter(type => !type.startsWith('SupportedBy')) ?? null } } : definition;
    }),
  }));
  const result = groupSupportApplicability(active, normalized, known, definitionId);
  return {
    ...result,
    ...(result.effectiveTypes ? { effectiveTypes: [...new Set([...result.effectiveTypes, ...markers.flat()])] } : {}),
    activeInstanceIds: result.state === 'eligible' ? duplicates.active : [],
    supersededInstanceIds: duplicates.superseded,
  };
}
