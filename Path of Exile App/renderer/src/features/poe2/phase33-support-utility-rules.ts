type SourceLine = { text?: unknown; sourceIds?: unknown; valuesById?: unknown };

function readSource(line: SourceLine): [string, number, string] | undefined {
  if (typeof line.text !== 'string' || !Array.isArray(line.sourceIds) ||
      line.sourceIds.length !== 1 || typeof line.sourceIds[0] !== 'string' ||
      !line.valuesById || typeof line.valuesById !== 'object') return undefined;
  const id = line.sourceIds[0];
  const value = (line.valuesById as Record<string, unknown>)[id];
  return typeof value === 'number' && Number.isSafeInteger(value)
    ? [id, value, line.text.replace(/\s+/g, ' ')] : undefined;
}

/** Call for an enabled compatible support. Tags describe the supported active skill. */
export function resolveTypedSupportedGemLevel(line: SourceLine, tags: readonly string[]): number | undefined {
  const parsed = readSource(line);
  if (!parsed) return undefined;
  const [id, value, text] = parsed;
  for (const tag of ['Chaos', 'Cold', 'Fire', 'Lightning', 'Physical', 'Minion']) {
    if (id === 'supported_' + tag.toLowerCase() + '_skill_gem_level_+' &&
        value >= 0 && text === '+' + value + ' to Level of Supported ' + tag + ' Skills') {
      return tags.some(t => t.toLowerCase() === tag.toLowerCase()) ? value : 0;
    }
  }
  return undefined;
}

/** Resolve unconditional cost modifiers. The caller applies efficiency to mana
 * and the cost multiplier to applicable resource costs using its rounding rules. */
export function resolveSupportedCostEffect(line: SourceLine):
  { kind: 'lessCost' | 'manaEfficiency'; value: number } | undefined {
  const parsed = readSource(line);
  if (!parsed) return undefined;
  const [id, value, text] = parsed;
  if (id === 'support_inspiration_cost_+%_final' && value <= 0 && value >= -100 &&
      text === 'Supported Skills have ' + -value + '% less Cost') {
    return { kind: 'lessCost', value: -value };
  }
  if (id === 'base_mana_cost_efficiency_+%' && value >= 0 &&
      text === 'Supported Skills have ' + value + '% increased Mana Cost Efficiency') {
    return { kind: 'manaEfficiency', value };
  }
  return undefined;
}

/** Conditional cost modifiers require explicit encounter state. An unknown
 * condition remains unresolved. An inactive condition contributes zero. */
export function resolveConditionalSupportedCostEffect(
  line: SourceLine,
  context: { usedManaFlaskInPast8Seconds?: boolean; usedWhileEmpowered?: boolean },
): { kind: 'lessCost' | 'manaEfficiency'; value: number } | undefined {
  const parsed = readSource(line);
  if (!parsed) return undefined;
  const [id, value, text] = parsed;
  if (id === 'base_mana_cost_efficiency_+%_if_used_mana_flask_in_past_8_seconds' &&
      value >= 0 && text === "Supported Skills have " + value +
      "% increased Mana Cost Efficiency if you've used a Mana Flask in the past 8 seconds" &&
      typeof context.usedManaFlaskInPast8Seconds === 'boolean') {
    return { kind: 'manaEfficiency', value: context.usedManaFlaskInPast8Seconds ? value : 0 };
  }
  if (id === 'support_discount_skill_cost_+%_final_if_empowered' &&
      value <= 0 && value >= -100 && text === 'Supported Skills cost ' + -value +
      '% less if used while Empowered' && typeof context.usedWhileEmpowered === 'boolean') {
    return { kind: 'lessCost', value: context.usedWhileEmpowered ? -value : 0 };
  }
  return undefined;
}
