/**
 * Source-described requirements for selected player-hit variants. Context must
 * be explicitly established by the caller. An omitted value remains unknown.
 */
export function activeHitPrerequisite(
  definitionId: string,
  statSetId: string,
  context?: { targetInCullingRange?: boolean; fireInfusion?: boolean; coldInfusion?: boolean; nearFrostbolt?: boolean },
): string | undefined {
  if (definitionId === 'comet' && statSetId === 'CometPlayer')
    return context?.fireInfusion === false ? undefined : 'Base Comet requires an explicitly uninfused cast.';
  if (definitionId === 'ice_nova') {
    if (statSetId === 'IceNovaPlayer')
      return context?.coldInfusion === false && context.nearFrostbolt === false
        ? undefined : 'Base Ice Nova requires no Cold Infusion and a player origin.';
    if (statSetId === 'IceNovaPlayerOnFrostbolt')
      return context?.nearFrostbolt === true && context.coldInfusion === false
        ? undefined : 'Frostbolt Ice Nova requires a Frostbolt origin and no Cold Infusion.';
    if (statSetId === 'IceNovaColdInfusedPlayer')
      return context?.coldInfusion === true && context.nearFrostbolt === false
        ? undefined : 'The reviewed Cold-Infused Ice Nova requires a player origin.';
  }
  const rules: Record<string, readonly [keyof NonNullable<typeof context>, string]> = {
    'power_siphon/PowerSiphonPlayer': [
      'targetInCullingRange', 'Power Siphon can only target enemies in Culling range.',
    ],
    'comet/CometFireInfusionPlayer': [
      'fireInfusion', 'The selected Comet variant requires a Fire Infusion.',
    ],
  };
  const key = definitionId + '/' + statSetId;
  if (!Object.hasOwn(rules, key)) return undefined;
  const [condition, message] = rules[key]!;
  return context?.[condition] === true ? undefined : message;
}
