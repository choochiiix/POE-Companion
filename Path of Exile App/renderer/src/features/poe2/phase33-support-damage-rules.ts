import type { Poe2Modifier } from '../../../../calculation-engine/poe2/model.ts';

type Line = { text?: unknown; sourceIds?: unknown; valuesById?: unknown };

/** Resolve hit-only and weapon-set damage clauses. The selected weapon set is
 * required for conditional clauses. Other clauses remain available to other resolvers. */
export function resolvePhase33SupportDamage(
  line: Line,
  id: string,
  weaponSet?: number,
  types?: readonly string[],
): Poe2Modifier[] | undefined {
  if (typeof line.text !== 'string' || !Array.isArray(line.sourceIds) ||
      line.sourceIds.length !== 1 || typeof line.sourceIds[0] !== 'string' ||
      !line.valuesById || typeof line.valuesById !== 'object') return undefined;
  const source = line.sourceIds[0];
  const value = (line.valuesById as Record<string, unknown>)[source];
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) return undefined;
  const text = line.text.replace(/\s+/g, ' ');
  const hitOnly = [
    'support_deadly_poison_hit_damage_+%_final',
    'support_deep_cuts_hit_damage_+%_final',
    'support_stronger_ignites_hit_damage_+%_final',
    'support_wall_fortress_hit_damage_+%_final',
  ];
  if (hitOnly.includes(source)) {
    const match = text.match(/^Supported Skills deal (\d+)% (more|less) Damage with Hits$/i);
    if (!match || Number(match[1]) * (match[2]?.toLowerCase() === 'less' ? -1 : 1) !== value) return undefined;
    return [{ id, stat: 'damage', kind: 'MORE', value }];
  }
  // Trap damage is a delivery modifier. Callers must provide the selected
  // skill's effective types, including any delivery granted by a support.
  if (source === 'support_trap_damage_+%_final' || source === 'support_chain_reaction_damage_+%_final') {
    const match = text.match(/^Supported Skills deal (\d+)% (more|less) Trap Damage$/);
    if (!match || Number(match[1]) * (match[2] === 'less' ? -1 : 1) !== value ||
        !types?.includes('Trap')) return undefined;
    return [{ id, stat: 'damage', kind: 'MORE', value }];
  }
  // Sacrificial Offering names the Offering skill itself. Danse Macabre
  // additionally requires consuming a skeleton and cannot use this rule.
  if (source === 'support_ablation_offering_skill_damage_+%_final') {
    const match = text.match(/^Supported Offering Skills deal (\d+)% (more|less) Damage$/i);
    if (!match || Number(match[1]) * (match[2]?.toLowerCase() === 'less' ? -1 : 1) !== value ||
        !types) return undefined;
    return types.includes('Offering') ? [{ id, stat: 'damage', kind: 'MORE', value }] : [];
  }
  const set = source === 'support_rigwald_damage_+%_final_in_weapon_set_one' ? 1
    : source === 'support_rigwald_damage_+%_final_in_weapon_set_two' ? 2 : undefined;
  if (set !== undefined) {
    const match = text.match(/^Supported Skills deal (\d+)% (more|less) Damage if used in Weapon Set (I|II)$/);
    if (!match || match[3] !== (set === 1 ? 'I' : 'II') ||
        Number(match[1]) * (match[2] === 'less' ? -1 : 1) !== value ||
        (weaponSet !== 1 && weaponSet !== 2)) return undefined;
    return weaponSet === set ? [{ id, stat: 'damage', kind: 'MORE', value }] : [];
  }
  return undefined;
}
