import type { Poe2Modifier } from '../../../../calculation-engine/poe2/model.ts';

/**
 * Arakaali's Lust scales one hit modifier by the enemy's Poison stacks.
 * Pinned PoB2 sup_dex.lua maps the two stats to a MORE Hit modifier with
 * Multiplier:PoisonStacks and limitTotal ArakaaliMaxHitDamage (40).
 */
export function resolvePoisonCountSupportDamage(
  line: { text?: unknown; sourceIds?: unknown; valuesById?: unknown },
  id: string, enemyPoisonStacks: number | undefined, selectedPlayerHit: boolean | undefined,
): Poe2Modifier[] | undefined {
  const per = 'support_debilitate_hit_damage_+%_final_per_poison_stack';
  const cap = 'support_debilitate_hit_damage_+%_final_max';
  if (selectedPlayerHit !== true || !Number.isSafeInteger(enemyPoisonStacks) ||
      enemyPoisonStacks! < 0 || !Array.isArray(line.sourceIds) || line.sourceIds.length !== 2 ||
      line.sourceIds[0] !== per || line.sourceIds[1] !== cap ||
      !line.valuesById || typeof line.valuesById !== 'object') return undefined;
  const values = line.valuesById as Record<string, unknown>;
  const value = values[per] ?? values[per + '\n' + cap];
  if (values[cap] !== undefined && values[cap] !== 40) return undefined;
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value !== 8 ||
      line.text !== 'Supported Skills deal 8% more Damage with Hits for each Poison on the Enemy, up to 40%')
    return undefined;
  const amount = Math.min(value * enemyPoisonStacks!, 40);
  return amount ? [{ id, stat: 'damage', kind: 'MORE', value: amount }] : [];
}

/**
 * Dauntless requires at least 1500 ms stationary to use the skill. Its
 * pinned stat map floors StationarySeconds / 0.25 and caps the resulting
 * MORE hit modifier at 45. Unknown or unusable states remain unresolved.
 */
export function resolveStationarySupportDamage(
  line: { text?: unknown; sourceIds?: unknown; valuesById?: unknown },
  id: string, stationaryMs: number | undefined, selectedPlayerHit: boolean | undefined,
): Poe2Modifier[] | undefined {
  if (selectedPlayerHit !== true || !Number.isSafeInteger(stationaryMs) || stationaryMs! < 1500 ||
      !Array.isArray(line.sourceIds) || !line.valuesById || typeof line.valuesById !== 'object' ||
      typeof line.text !== 'string') return undefined;
  const values = line.valuesById as Record<string, unknown>;
  const requirement = 'skill_cannot_be_used_unless_stationary_for_X_ms';
  if (line.sourceIds.length === 1 && line.sourceIds[0] === requirement &&
      values[requirement] === 1500 &&
      line.text.replace(/\s+/g, ' ') ===
        'Supported Skills cannot be used unless you have been stationary for 1.5 seconds This timer resets when you move') return [];
  const per = 'support_unmoving_damage_+%_final_per_250_ms_stationary';
  const cap = 'support_unmoving_damage_multiplier_cap';
  if (line.sourceIds.length !== 2 || line.sourceIds[0] !== per || line.sourceIds[1] !== cap ||
      (values[per] ?? values[per + '\n' + cap]) !== 3 ||
      (values[cap] !== undefined && values[cap] !== 45) ||
      line.text.replace(/\s+/g, ' ') !==
        'Supported Skills deal 3% more Damage with Hits for each quarter second you have been stationary, up to 45% This Damage bonus resets when you move')
    return undefined;
  return [{ id, stat: 'damage', kind: 'MORE', value: Math.min(45, 3 * Math.floor(stationaryMs! / 250)) }];
}
