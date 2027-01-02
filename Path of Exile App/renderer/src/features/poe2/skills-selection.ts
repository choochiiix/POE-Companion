import type { SkillGem } from './skills-types.ts';

type SelectionValue = string | null;

/** Resolve source identity without relying on the ordering of grants or definitions.
 * null means an absent attribute; the literal "nil" remains distinct.
 */
export function resolveSkillSelection(
  gem: SkillGem,
  selection: { variant: SelectionValue; grant: SelectionValue },
): { state: 'resolved'; grantId: string; definitionId: string } |
   { state: 'unverified'; reason: string } {
  const unknown = (reason: string) => ({ state: 'unverified' as const, reason });
  const { variant, grant } = selection;
  if (variant !== null && variant !== 'nil' && (!variant || variant !== gem.card?.variantId))
    return unknown('The variant does not match the pinned card.');
  if (grant !== null && grant !== 'nil' && (!grant || !gem.grantIds.includes(grant)))
    return unknown('The granted effect is not present on the pinned gem.');
  const selectedGrant = grant !== null && grant !== 'nil' ? grant :
    gem.grantIds.length === 1 ? gem.grantIds[0] : undefined;
  if (!selectedGrant) return unknown('The granted effect selection is ambiguous.');
  if (variant !== null && variant !== 'nil' && gem.card?.primaryGrant !== selectedGrant)
    return unknown('The variant and granted effect do not identify the same card.');
  const definitions = gem.skillDefinitions.filter(definition => definition.sourceGrantId === selectedGrant);
  if (definitions.length !== 1) return unknown('The pinned grant does not identify one skill definition.');
  return { state: 'resolved', grantId: selectedGrant, definitionId: definitions[0]!.id };
}
