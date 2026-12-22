import { amount, count, equation } from './rule.ts';
import type { ComponentSource, Equation } from './rule.ts';

const yes = (label: string) => count(label + ' (0/1)', 0, 1);
const rarity = count('Rarity (0 Normal, 1 Magic, 2 Rare, 3 Unique)', 0, 3);

// See the pinned Primed, CompoundIgnite, Impale, SpectralImpale, Exposure,
// NecroticPoison and Surpassing entries in theory/raw/keywords.json. A hit
// or application in this file never promises a sustained damage rate.
export function resolveComponent(source: ComponentSource): Equation | undefined {
  const { ids, values, base, section, setId } = source;
  const key = ids.join('|');
  const value = values[0];
  if (!ids.length || values.length !== ids.length || value === undefined) return;
  if (
    section === 'quality' &&
    key === 'self_sacrifice_recover_%_of_sacrificed_life_as_energy_shield'
  ) {
    const initial = base[key],
      ms = base.self_sacrifice_energy_shield_recovery_duration_ms;
    if (!initial || !ms || initial < 0 || ms < 0 || value < 0) return;
    return equation(
      'quality-sacrifice',
      'One uninterrupted Self Sacrifice recovery, before the Energy Shield cap',
      'Add the quality bonus to ' +
        initial +
        '% of Life sacrificed. Divide by ' +
        ms / 1000 +
        ' seconds for the mean rate.',
      [amount('Life sacrificed')],
      ['Recovery (%)', 'Total Energy Shield', 'Average Energy Shield/s'],
      (life) => [
        initial + value,
        (life * (initial + value)) / 100,
        (life * (initial + value) * 10) / ms,
      ],
    );
  }
  if (section !== 'static') return;
  switch (key) {
    case 'toxic_pustule_max_burst_damage_+%_final_from_stored_poison': {
      const threshold = base.toxic_pustule_poison_damage_taken_for_max_damage_and_area_bonus;
      if (!threshold || threshold < 0 || value < 0) return;
      return equation(
        'pustule-maximum',
        'A fully grown Pustule, before mitigation',
        'At least ' +
          threshold +
          ' effective Poison damage grants the full ' +
          value +
          '% more bonus. Partial growth has no verified interpolation.',
        [
          amount('Burst damage at zero growth'),
          amount('Effective accumulated Poison damage', threshold),
        ],
        ['Damage at full growth'],
        (burst) => [(burst * (100 + value)) / 100],
      );
    }
    case 'incinerate_applies_%_exposure_if_consumed_fire_infusion':
      if (value <= 0) return;
      return equation(
        'infused-exposure',
        'Enemy affected by the infused cone with no other Exposure or effect modifiers',
        'Lower total Fire resistance by ' +
          value +
          ' points. Magic, rare and unique monsters receive 15%, 30% and 50% less effect respectively.',
        [amount('Initial total Fire resistance (%)', -Number.MAX_SAFE_INTEGER), rarity],
        ['Exposure before rounding (points)', 'Total Fire resistance before rounding (%)'],
        (resistance, tier) => {
          const magnitude = (value * [100, 85, 70, 50][tier]!) / 100;
          return [magnitude, resistance - magnitude];
        },
      );
    case 'blade_vortex_remove_up_to_X_impale_stacks_from_corpses':
      if (value < 1) return;
      return equation(
        'corpse-impales',
        'A Blade Vortex extraction interval without a target hit',
        'Apply the flat modifier to the removal limit of ' +
          value +
          ', then limit by the Impales on one corpse.',
        [count('Impales on the eligible corpse'), count('Additional Impales extracted')],
        ['Impales removed', 'Remaining on corpse'],
        (n, extra) => [Math.min(n, value + extra), Math.max(0, n - value - extra)],
      );
    case 'cannot_impale|cannot_extract_impale':
      if (value !== 1 || values[1] !== 1) return;
      return equation(
        'impale-exclusion',
        'One hit without other Impale changes',
        'Suppress both creation and extraction. Preserve all prior Impales and exclude their unscalable damage.',
        [
          count('Existing Impales'),
          amount('Hit damage excluding extraction'),
          amount('Stored damage on strongest Impale'),
        ],
        ['Impales after hit', 'Damage of hit', 'Excluded extraction damage'],
        (n, hit, stored) => (!n && stored ? undefined : [n, hit, stored]),
      );
  }
  if (ids.length !== 1 || value !== 1) return;
  switch (key) {
    case 'active_skill_compounding_ignites':
      return equation(
        'compounding-ignite',
        'Same target and use, excluding reflected Ignites, Ignited Ground and ignited Oil',
        'Replace the previous compounding Ignite. Multiply the new magnitude by one plus the number of prior uninterrupted applications.',
        [
          amount('New Ignite before compounding (damage/s)'),
          count('Prior compounded applications'),
        ],
        ['New magnitude (damage/s)', 'Replaced instances'],
        (n, previous) => [n * (1 + previous), Number(previous > 0)],
      );
    case 'active_skill_show_assassins_mark_crush_range':
    case 'active_skill_show_freeze_range_from_freezing_mark': {
      const freeze = setId === 'FreezingMarkPlayer';
      return equation(
        'mark-primed',
        freeze
          ? 'One hit on a target marked for Freeze'
          : 'One hit on a marked target, checking a single eligible immobilisation',
        'Primed starts at 40%, 50%, 60% or 70% buildup by rarity. Check just before the hit with no competing activation, avoidance or immunity.',
        [
          rarity,
          amount(
            freeze ? 'Existing Freeze buildup (%)' : 'Buildup of the chosen debuff (%)',
            0,
            100,
          ),
        ],
        ['Primed threshold (%)', 'Missing buildup (points)', 'Debuff forced (1 = yes)'],
        (tier, buildup) => {
          if (buildup >= 100) return;
          const threshold = 40 + 10 * tier;
          return [threshold, Math.max(0, threshold - buildup), Number(buildup >= threshold)];
        },
      );
    }
    case 'channelled_skill_does_not_break_stealth_until_channelling_ends':
      return equation(
        'stealth-release',
        'A single channel starting in Stealth, with no other interruptions',
        'Preserve Stealth until natural expiry or release, whichever comes first.',
        [amount('Remaining Stealth at start (ms)'), amount('Time until release (ms)')],
        ['Time still in Stealth (ms)', 'Stealth duration lost on release (ms)'],
        (left, release) => [Math.min(left, release), Math.max(0, left - release)],
      );
    case 'dummy_display_blueflame_chargedflame_trigger':
    case 'dummy_display_blueflame_frostflame_trigger':
      return equation(
        'ignite-trigger',
        'Eligible Ignite attempts on distinct targets while the buff is active',
        'Exclude targets still locked by the previous Ignite. Count one opportunity per new Ignite, before child execution.',
        [count('Otherwise successful attempts'), count('Targets still locked')],
        [
          setId === 'ChargedflameReservationPlayer'
            ? 'Volatile Sparks opportunities'
            : 'Volatile Ice opportunities',
        ],
        (total, locked) => (locked > total ? undefined : [total - locked]),
      );
    case 'explosive_shot_do_secondary_explode_on_hitting_ignited_enemy':
      return equation(
        'secondary-explosions',
        'One primary Explosive Shot explosion',
        'Exclude targets without an Ignite before counting secondary explosions. Overlap and secondary hits are separate.',
        [count('Distinct targets hit'), count('Targets without an Ignite')],
        ['Secondary explosions'],
        (total, excluded) => (excluded > total ? undefined : [total - excluded]),
      );
    case 'frozen_claws_hits_trigger_ballistic_ice_chunks_vs_frozen_enemies':
      return equation(
        'first-frozen',
        'One attack with the selected Shred component',
        'Only the first Frozen target hit can trigger Ice Fragments in this attack.',
        [count('Frozen targets hit')],
        ['Trigger opportunities', 'Further Frozen targets skipped'],
        (n) => [Math.min(n, 1), Math.max(n - 1, 0)],
      );
    case 'impales_are_spectral':
      return equation(
        'spectral-impale',
        'One Spectral Impale extracted with the original target and nearby enemies in range',
        'Add the stored amount as unscalable Chaos. Each target within 1.5 metres, including the original, receives a separate 60% explosion.',
        [amount('Stored Impale magnitude'), count('Other targets within 1.5 m')],
        ['Chaos added to extracting hit', 'Explosion per target', 'Explosion across all targets'],
        (stored, others) => [stored, stored * 0.6, (1 + others) * stored * 0.6],
      );
    case 'poisons_you_inflict_can_stack_infintely':
      if (setId === 'CobraLashPlayer') {
        return equation(
          'cobra-poisons',
          'One projectile replacing regular Poisons on its first eligible hit',
          'Create one Necrotic Poison per removed regular Poison on this and each subsequent distinct target. Exclude any further replacement events.',
          [count('Regular Poisons removed'), count('Further distinct targets hit')],
          ['New Necrotic Poisons per target', 'Total applications'],
          (n, further) => [n, n * (1 + further)],
        );
      }
      return equation(
        'necrotic-poisons',
        'Non-cloud Necrotic Poisons on one target before expiration',
        'Necrotic Poisons bypass the regular limit. Use counts after any conversion or removal. Only one Necrotic Poison from gas clouds can affect this target.',
        [
          count('Active regular Poisons'),
          count('Other non-cloud Necrotic Poisons'),
          count('New non-cloud applications'),
          yes('Active gas cloud Poison'),
        ],
        ['Necrotic Poisons', 'All active Poisons', 'Regular slots occupied'],
        (ordinary, existing, added, gas) => [
          existing + added + gas,
          existing + added + gas + ordinary,
          ordinary,
        ],
      );
    case 'spells_can_extract_impale':
      return equation(
        'spell-extraction',
        'A spell hit extracting one ordinary Impale from an unpoisoned enemy',
        'Use the strongest remaining Impale. Add its stored damage as unscalable Physical before mitigation, then remove it.',
        [
          amount('Physical damage before extraction'),
          count('Impales present', 1),
          amount('Strongest Impale magnitude'),
        ],
        ['Pre-mitigation Physical damage', 'Impales left'],
        (hit, n, stored) => [hit + stored, n - 1],
      );
    case 'consume_enemy_daze_to_always_hit':
      return equation(
        'dazzle',
        'Consecutive supported hits against one Dazed enemy with no new Daze or other avoidance',
        'The first hit bypasses evasion and consumes Daze. Use ordinary hit chance for subsequent attempts.',
        [count('Attempts before other avoidance', 1), amount('Ordinary hit chance (%)', 0, 100)],
        ['Dazes consumed', 'Expected hits'],
        (attempts, chance) => [1, 1 + ((attempts - 1) * chance) / 100],
      );
    case 'consume_ignite_freeze_shock_on_hit_to_trigger_elemental_discharge':
      return equation(
        'discharge-consumption',
        'One supported spell hit with at most one of each eligible ailment',
        'Consume present ailments together. Offer one Discharge if any are consumed. Only matching elemental pools can deal damage.',
        [
          yes('Ignited'),
          yes('Frozen'),
          yes('Shocked'),
          amount('Fire'),
          amount('Cold'),
          amount('Lightning'),
        ],
        ['Ailments consumed', 'Trigger opportunities', 'Eligible damage if triggered'],
        (f, c, l, fire, cold, lightning) => [
          f + c + l,
          Math.min(1, f + c + l),
          f * fire + c * cold + l * lightning,
        ],
      );
    case 'ice_crystal_explosion_cold_damage_can_impale':
      return equation(
        'cold-impale',
        'One new Impale from a supported Ice Crystal explosion, at base magnitude',
        'Add eligible Cold to pre-mitigation Physical when storing 30% of the hit. Leave the damage types of the hit unchanged.',
        [amount('Pre-mitigation Physical hit'), amount('Pre-mitigation Cold hit')],
        ['Stored magnitude', 'Amount from Cold'],
        (physical, cold) => [(physical + cold) * 0.3, cold * 0.3],
      );
    case 'wither_on_hit_chance_rollovercapped':
      return equation(
        'wither-surpassing',
        'Withered applications on one eligible hit before any stack cap',
        'Grant one application for each full 100% and roll the remainder once.',
        [amount('Total chance to inflict Withered (%)')],
        ['Guaranteed applications', 'Chance of one more (%)', 'Expected applications'],
        (chance) => [Math.floor(chance / 100), chance % 100, chance / 100],
      );
  }
}
