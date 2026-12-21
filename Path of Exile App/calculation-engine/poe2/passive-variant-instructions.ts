/** Selection instructions are UI text. The chosen variant supplies the effects. */
export function isPassiveVariantInstruction(text: string, node: unknown): boolean {
  if (!node || typeof node !== 'object') return false;
  const row = node as { isMultipleChoiceVariant?: boolean; variantEffects?: unknown };
  if (!row.isMultipleChoiceVariant || !Array.isArray(row.variantEffects) || !row.variantEffects.length) return false;
  const plain = text.replace(/\s+/g, ' ').trim();
  return plain === 'Select a Skill learned from your time with a Warband Enables a set of passives associated with the selected Skill' ||
    plain === 'Select a clever trick learned in your youth';
}
