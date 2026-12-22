import type { Poe2Modifier } from '../../../../calculation-engine/poe2/model.ts';
import type { SupportCombatContext } from './support-combat-context.ts';

type Effect = { modifiers: Poe2Modifier[]; dpsReason?: string };

/** The landed-hit contributions of conditional support source clauses. */
export function resolveConditionalSupportState(
  line: { sourceIds?: unknown; valuesById?: unknown; text?: unknown }, id: string,
  types: readonly string[], context: SupportCombatContext,
): Effect | undefined {
  if (!Array.isArray(line.sourceIds) || line.sourceIds.length < 1 ||
      typeof line.sourceIds[0] !== 'string' || typeof line.text !== 'string' ||
      !line.valuesById || typeof line.valuesById !== 'object' ||
      !types.includes('Hit') || types.some(type => ['Minion','Totem','Proxy','DamageOverTime'].includes(type))) return undefined;
  const source = line.sourceIds[0];
  const values = line.valuesById as Record<string, unknown>;
  const value = values[source];
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) return undefined;
  const more = (amount: number): Poe2Modifier[] => amount ? [{ id, stat: 'damage', kind: 'MORE', value: amount }] : [];
  if (line.sourceIds.length === 2) {
    const second = line.sourceIds[1];
    const cap = typeof second === 'string' ? values[second] : undefined;
    if (typeof cap !== 'number' || !Number.isSafeInteger(cap)) return undefined;
    if (source === 'support_rageforged_consumes_X_rage_to_enrage_skill_use' &&
        second === 'support_rageforged_enraged_damage_+%_final' && value > 0 && cap >= 0 &&
        context.rage !== undefined && context.rage >= value &&
        line.text.replace(/\s+/g, ' ') === 'Supported Skills spend ' + value + ' Rage if possible to deal ' + cap + '% more Damage') {
      return { modifiers: more(cap), dpsReason: 'Rage consumption requires a verified sustainable Rage supply.' };
    }
    const elapsed = context.secondsSinceLastSupportedCritical;
    if (!Number.isSafeInteger(elapsed) || elapsed! < 0) return undefined;
    const reset = ' This Critical Hit Chance is lost whenever a skill supported by Inexorable Critical Critically Hits';
    if (source === 'support_inevitable_criticals_critical_strike_chance_+%_per_second' &&
        second === 'support_inevitable_criticals_critical_strike_chance_+%_cap' &&
        value >= 0 && cap >= 0 &&
        line.text === 'Supported Skills gain ' + value + '% increased Critical Hit Chance each second, up to ' + cap + '%.' + reset)
      return { modifiers: [{ id, stat: 'critChance', kind: 'INC', value: Math.min(cap, value * elapsed!) }],
        dpsReason: 'Critical resets require a verified sustained critical-hit sequence.' };
    if (source === 'support_inevitable_criticals_critical_strike_multiplier_+%_final_per_second' &&
        second === 'support_inevitable_criticals_critical_strike_multiplier_+%_final_cap' &&
        value <= 0 && cap >= -100 && cap <= 0 &&
        line.text === 'Supported Skills gain ' + (-value) + '% less Critical Damage Bonus each second, up to ' + (-cap) +
          '%. This Critical Damage Bonus is lost whenever a skill supported by Inexorable Critical Critically Hits')
      return { modifiers: [{ id, stat: 'critMultiplier', kind: 'MORE', value: Math.max(cap, value * elapsed!) }],
        dpsReason: 'Critical resets require a verified sustained critical-hit sequence.' };
    return undefined;
  }
  if (line.sourceIds.length !== 1) return undefined;
  switch (source) {
    case 'support_combo_finisher_damage_+%_final':
      if (value >= 0 && types.includes('Melee') && line.text === 'Supported Skills deal ' + value + '% more Damage')
        return { modifiers: more(value), dpsReason: 'Combo expenditure requires a verified Combo generation rate.' };
      break;
    case 'support_combo_finisher_required_number_of_combo_stacks':
      if (value > 0 && types.includes('Melee') && Number.isSafeInteger(context.comboBeforeUse) &&
          context.comboBeforeUse! >= value && line.text === 'Supported Skills require ' + value + ' Combo to use')
        return { modifiers: [], dpsReason: 'Combo expenditure requires a verified Combo generation rate.' };
      break;
    case 'skill_maximum_number_of_combo_stacks':
      if (value >= 0 && types.includes('Melee') && Number.isSafeInteger(context.comboBeforeUse) &&
          context.comboBeforeUse! >= 0 && context.comboBeforeUse! <= value &&
          line.text === 'Supported Skills can gain up to ' + value + ' Combo\nSupported Skills expend all Combo on use')
        return { modifiers: [], dpsReason: 'Combo expenditure requires a verified Combo generation rate.' };
      break;
    case 'support_culmination_damage_+%_final_per_combo_stack':
      if (value >= 0 && types.includes('Melee') && Number.isSafeInteger(context.comboBeforeUse) &&
          context.comboBeforeUse! >= 0 &&
          line.text === 'Supported Skills deal ' + value + '% more Damage per Combo expended')
        return { modifiers: more(value * context.comboBeforeUse!),
          dpsReason: 'Combo expenditure requires a verified Combo generation rate.' };
      break;
    case 'rage_skip_consume_chance_%':
      if (value >= 0 && value <= 100 &&
          line.text === 'Supported Skills have ' + value + '% chance to gain the benefits of this Support without spending additional Rage')
        return { modifiers: [], dpsReason: 'Rage consumption requires a verified sustainable Rage supply.' };
      break;
    case 'cannot_consume_power_frenzy_endurance_charges':
      if (value === 1 && !types.includes('ConsumesCharges') &&
          line.text === 'Supported Skills cannot consume Charges') return { modifiers: [] };
      break;
    case 'support_charge_inhibitor_damage_+%_final_if_you_have_charge':
      if (value >= 0 && !types.includes('ConsumesCharges') && typeof context.hasAnyCharge === 'boolean' &&
          line.text === 'Supported Skills deal ' + value + '% more damage if you have a Charge')
        return { modifiers: more(context.hasAnyCharge ? value : 0) };
      break;
    case 'never_freeze':
      if (value === 1 && line.text === 'Supported Skills cannot cause Freeze buildup') return { modifiers: [] };
      break;
    case 'support_active_skill_consume_enemy_freeze_to_apply_chill':
      if (value === 1 && line.text === 'Freezes Consumed by Supported Skills Chill the target') return { modifiers: [] };
      break;
    case 'cannot_break_armour':
      if (value === 1 && line.text === 'Supported Skills cannot Break Armour') return { modifiers: [] };
      break;
    case 'support_active_skill_consume_enemy_freeze_to_gain_damage_+%_final':
      if (value >= 0 && typeof context.targetFrozen === 'boolean' &&
          line.text === 'Supported Skills Consume Freeze on enemies to deal ' + value + '% more Damage') {
        return { modifiers: more(context.targetFrozen ? value : 0),
          ...(context.targetFrozen ? { dpsReason: 'Consuming Freeze requires a verified sustained Freeze supply.' } : {}) };
      }
      break;
    case 'support_gem_consume_enemy_fully_broken_armour_to_gain_damage_+%_final':
      if (value >= 0 && typeof context.targetArmourFullyBroken === 'boolean' &&
          line.text === 'Supported Skills Consume Enemy Fully Broken Armour to deal ' + value + '% more Damage') {
        return { modifiers: more(context.targetArmourFullyBroken ? value : 0),
          ...(context.targetArmourFullyBroken ? { dpsReason: 'Consuming Fully Broken Armour requires verified sustained armour break.' } : {}) };
      }
      break;
    case 'support_cast_speed_+%_per_num_unique_spells_cast_in_last_8_seconds':
      if (value >= 0 && types.includes('Spell') && Number.isSafeInteger(context.distinctSpellsCastInPast8Seconds) &&
          context.distinctSpellsCastInPast8Seconds! >= 0 &&
          line.text === 'Supported Skills have ' + value + "% increased Cast Speed for each different Spell you've Cast in the last eight seconds") {
        const amount = value * context.distinctSpellsCastInPast8Seconds!;
        if (Number.isSafeInteger(amount)) return { modifiers: [{ id, stat: 'castSpeed', kind: 'INC', value: amount }] };
      }
      break;
    case 'support_no_fear_damage_+%_final_per_second_up_to_30%':
      if (value >= 0 && types.includes('Attack') && !types.includes('Travel') && !types.includes('Movement') && Number.isSafeInteger(context.secondsSinceDodgeOrTravel) &&
          context.secondsSinceDodgeOrTravel! >= 0 &&
          line.text === 'Supported Skills gain ' + value + '% more Damage\nevery second, up to 20%\nThis Damage Bonus resets if you\nDodge Roll or use a Travel Skill') {
        return { modifiers: more(Math.min(20, value * context.secondsSinceDodgeOrTravel!)) };
      }
      break;
    case 'support_deceleration_projectile_damage_+%_final':
      if (value >= 0 && types.includes('Projectile') && !types.includes('Melee') &&
          line.text === 'Projectiles from Supported Skills deal ' + value + '% more Damage')
        return { modifiers: more(value) };
      break;
    case 'support_slower_projectiles_projectile_speed_+%_final':
      if (value < 0 && value > -100 && types.includes('Projectile') && !types.includes('Melee') &&
          line.text === 'Supported Skills have ' + (-value) + '% less Projectile Speed')
        return { modifiers: [], dpsReason: 'Changed projectile travel requires verified sustained hit delivery.' };
      break;
  }
  return undefined;
}
