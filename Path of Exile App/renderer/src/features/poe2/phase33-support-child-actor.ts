/** True when a support definition grants a separate triggered or proxy actor.
 * Its stat lines describe that child skill and must not be added to the linked
 * active skill's hit. Definitions with supportRules remain parent support
 * effects and are deliberately excluded. */
export function isDeferredSupportChildDefinition(value: unknown): boolean {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const definition = value as { types?: unknown; supportRules?: unknown };
  if (definition.supportRules !== undefined || !Array.isArray(definition.types)) return false;
  const types = definition.types.filter((type): type is string => typeof type === 'string');
  return types.includes('SkillGrantedBySupport') &&
    (types.includes('Triggered') || types.includes('UsedByProxy'));
}
