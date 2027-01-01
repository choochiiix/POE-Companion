import type { Poe2CalculationInput, Poe2Contribution, Poe2RequirementResult } from './model.ts';
import { stackModifiers } from './modifiers.ts';

const attributes = ['strength', 'dexterity', 'intelligence'] as const;

/** Prove an equip order starting with the character and passives. Removing one
 * provider at a time is insufficient when two otherwise unequippable rings
 * could each supply the other's missing points. Never bootstrap that cycle. */
export function groundEquipmentRequirements(
  input: Poe2CalculationInput,
  modifiers: readonly Poe2Contribution[],
  results: Poe2RequirementResult[],
): Poe2RequirementResult[] {
  const equipment = (input.equipment ?? []).filter(item =>
    item.kind !== 'active-gem' && item.kind !== 'support-gem');
  const pending = new Set(equipment.map(item => item.sourceId));
  if (!equipment.some(item => attributes.some(a => item.requiredAttributes?.[a]))) return results;
  const status = new Map(results.map(row => [row.sourceId, row.status]));
  while (pending.size) {
    const available = modifiers.filter(m => !pending.has(m.sourceId));
    const totals = attributes.map(attribute => {
      const base = input.character?.baseAttributes?.[attribute];
      if (base === undefined) return null;
      return Math.max(0, Math.round(stackModifiers(base, available, m => m.stat === attribute).value));
    });
    const previous = pending.size;
    for (const item of equipment) {
      if (!pending.has(item.sourceId) || status.get(item.sourceId) !== 'met') continue;
      const inc = available.reduce((n, m) => n + (m.stat === 'attributeRequirements' ||
        m.stat === 'itemAttributeRequirements' || (item.weapon && m.stat === 'weaponAttributeRequirements')
        ? m.value : 0), 0);
      if (attributes.every((a, i) => {
        const needed = Math.max(0, Math.floor((item.requiredAttributes?.[a] ?? 0) * (1 + inc / 100)));
        return needed === 0 || (totals[i] ?? -1) >= needed;
      })) pending.delete(item.sourceId);
    }
    if (pending.size === previous) break;
  }
  return results.map(row => pending.has(row.sourceId) && row.status === 'met'
    ? { ...row, status: 'unknown', reasons: [...row.reasons,
      'A circular or unresolved equipment dependency prevents proving an equip order.'] }
    : row);
}
