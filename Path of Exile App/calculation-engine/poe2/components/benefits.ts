import { amount, count, equation } from './rule.ts';
import type { ComponentSource, Equation } from './rule.ts';

const binary = (label: string) => count(label + ' (0/1)', 0, 1);
const other = amount('Other net increases to damage taken (%)', -100);
const elapsed = amount('Elapsed time (ms)');

/**
 * Keyword definitions in the matching theory export supply the numbers for
 * Parried, Fully Broken and Sundered Armour, Mysticism and Vampiric Boost.
 * These are isolated state changes. Never apply them a second time to a
 * subtotal already including the keyword.
 */
export function resolveComponent(source: ComponentSource): Equation | undefined {
  const { section, ids, values, base } = source;
  if (section !== 'static' || ids.length !== values.length) return;
  if (
    ids.length === 2 &&
    ids.join('|') ===
      'support_relentless_rage_spending_X_rage_grants_rage_on_next_skill_use|support_relentless_rage_gain_X_rage_on_skill_use_if_enough_was_spent'
  ) {
    const [threshold, gain] = values;
    if (!threshold || !gain || threshold < 0 || gain < 0) return;
    return equation(
      'relentless-rage',
      'Next supported use after one Rage spending event',
      'Spending at least the threshold arms a single buff. Consume it on the next supported use and limit gain to available space.',
      [amount('Rage spent'), amount('Rage before next use'), amount('Maximum Rage')],
      ['Buff consumed (1 = yes)', 'Rage gained', 'New Rage'],
      (spent, current, max) => {
        if (current > max) return;
        const n = spent >= threshold ? Math.min(gain, max - current) : 0;
        return [Number(spent >= threshold), n, current + n];
      },
    );
  }
  if (ids.length !== 1 || values[0] !== 1) return;
  switch (ids[0]) {
    case 'base_skill_applies_parry':
      return equation(
        'parried',
        'Next attack against a target still Parried, before any consumption',
        'The default debuff gives 50% more attack damage and prevents evasion. Scale its magnitude by increased effect.',
        [
          amount('Eligible attack hit'),
          amount('Net Parried magnitude increases (%)', -100),
          amount('Evade chance before Parried (%)', 0, 100),
        ],
        ['Attack damage before mitigation', 'Evade chance removed (points)'],
        (hit, effect, evade) => [hit * (1 + 0.5 * (1 + effect / 100)), evade],
      );
    case 'branched_blade_pillar_fissures_do_not_create_blades':
      return equation(
        'fissure-exclusion',
        'One Blade Plunge use',
        'Exclude branch endpoints when checking for blade creation.',
        [count('All fissure endpoints'), count('Endpoints on branches')],
        ['Blade-producing ends'],
        (all, branches) => (branches <= all ? [all - branches] : undefined),
      );
    case 'cannot_inflict_bloodstone_lance':
      return equation(
        'lance-removal',
        'Shattering Spite against targets within Presence',
        'Remove existing Bloodstone Lances from targets in range. The explosions cannot replace them.',
        [count('Total Lances'), count('Lances within Presence')],
        ['Destroyed', 'Remaining'],
        (total, inside) => (inside <= total ? [inside, total - inside] : undefined),
      );
    case 'display_causes_shockwave_when_readied':
      return equation(
        'ready-wave',
        'Sword Slash while in Ready Stance',
        'Exclude uses in other stances before counting wave launches.',
        [count('Sword Slash uses'), count('Uses outside Ready Stance')],
        ['Waves launched'],
        (uses, other) => (other <= uses ? [uses - other] : undefined),
      );
    case 'display_herald_of_blood_behaviour':
      return equation(
        'blood-explosions',
        'Kills by this player while Herald of Blood is active',
        'Exclude targets with no Blood Loss at death.',
        [count('Player kills'), count('Killed targets without Blood Loss')],
        ['Explosion sources'],
        (n, excluded) => (excluded <= n ? [n - excluded] : undefined),
      );
    case 'elemental_discharge_no_physical_chaos_damage':
      return equation(
        'element-selection',
        'Elemental Discharge, eligible pools after conversion',
        'Keep only damage of elements whose corresponding ailments were consumed. Exclude Physical and Chaos.',
        [
          amount('Fire'),
          amount('Cold'),
          amount('Lightning'),
          amount('Physical'),
          amount('Chaos'),
          binary('Fire matched'),
          binary('Cold matched'),
          binary('Lightning matched'),
        ],
        ['Eligible elemental damage', 'Excluded damage'],
        (fire, cold, lightning, physical, chaos, f, c, l) => {
          const total = fire * f + cold * c + lightning * l;
          return [total, physical + chaos + fire * (1 - f) + cold * (1 - c) + lightning * (1 - l)];
        },
      );
    case 'curse_ignores_curse_limit':
      return equation(
        'unlimited-curse',
        'Distinct supported curses ignoring the normal curse limit',
        'Exempt supported curses from the count. Check remaining ordinary curse capacity separately.',
        [
          count('Normal curse limit'),
          count('Existing ordinary curses'),
          count('New distinct exempt curses'),
        ],
        ['Curses after application', 'Ordinary slots still free'],
        (cap, active, newCurses) =>
          active <= cap ? [active + newCurses, cap - active] : undefined,
      );
    case 'curses_reflected_to_self':
      return equation(
        'curse-reflection',
        'Atziri’s Allure after applying the supported curses',
        'Count only inflictions while the caster could receive the reflected curse. Repeats can refresh an existing curse.',
        [count('Successful inflictions'), count('Reflections prevented by immunity')],
        ['Reflected applications'],
        (n, prevented) => (prevented <= n ? [n - prevented] : undefined),
      );
    case 'fully_broken_armour_and_sundered_armour_you_inflict_also_applies_to_cold_and_lightning_damage':
    case 'fully_broken_armour_and_sundered_armour_you_inflict_also_applies_to_cold_damage': {
      const both =
        ids[0] ===
        'fully_broken_armour_and_sundered_armour_you_inflict_also_applies_to_cold_and_lightning_damage';
      return equation(
        'elemental-break',
        'Non-player target with Fully Broken Armour from the supported skill',
        'Add 25 points of increased damage taken for Fully Broken Armour and another 25 if Sundered.',
        [
          amount('Base Cold hit'),
          ...(both ? [amount('Base Lightning hit')] : []),
          binary('Also Sundered'),
          other,
        ],
        ['Added damage taken (%)', 'Cold damage', ...(both ? ['Lightning damage'] : [])],
        (cold, ...inputs) => {
          const [lightning = 0, sundered = 0, pool = 0] = both ? inputs : [0, ...inputs];
          const pct = 25 + 25 * sundered;
          return [
            pct,
            (cold * (100 + pct + pool)) / 100,
            ...(both ? [(lightning * (100 + pct + pool)) / 100] : []),
          ];
        },
      );
    }
    case 'hits_cannot_consume_corrupted_blood':
      return equation(
        'preserved-blood',
        'Hit damage that cannot consume Corrupted Blood',
        'Count only direct Life loss. Leave the stored pool intact and calculate the usual extra loss prevented.',
        [amount('Life lost to damage'), amount('Stored Corrupted Blood')],
        ['Additional Life loss prevented', 'Corrupted Blood remaining'],
        (lost, stored) => [Math.min(lost, stored), stored],
      );
    case 'life_leech_from_source_not_removed_at_full_life':
      return equation(
        'preserved-leech',
        'Supported leech instance continuing through full Life',
        'Keep the instance running. Only recovery after Life falls below full can refill the next deficit.',
        [
          amount('Remaining duration (s)'),
          amount('Time at full Life (s)'),
          amount('Constant recovery/s'),
          amount('Next Life deficit'),
        ],
        ['Remaining duration (s)', 'Life recoverable'],
        (duration, atFull, rate, missing) => {
          const left = Math.max(0, duration - atFull);
          return [left, Math.min(missing, left * rate)];
        },
      );
    case 'marks_avoid_consumption_when_first_activated':
      return equation(
        'eternal-mark',
        'Mark which normally consumes on activation, before natural expiry',
        'Preserve the first activation. Consume on the second without adding another Mark.',
        [count('Activation opportunities before expiry')],
        ['Activations', 'Mark remains (1 = yes)'],
        (n) => [Math.min(n, 2), Number(n < 2)],
      );
    case 'support_armour_explosion':
      return equation(
        'armour-explosion',
        'One eligible attack or Warcry hit with no previous Full Break',
        'Count only a transition from positive Armour to zero. Use break amount after target adjustments.',
        [amount('Armour before hit'), amount('Effective break')],
        ['Remaining Armour', 'Explosion opportunities'],
        (before, broken) => [Math.max(0, before - broken), Number(before > 0 && broken >= before)],
      );
    case 'support_hits_inflict_sundered_armour_on_hit':
      return equation(
        'sundered-armour',
        'Supported hit on a Fully Broken non-player target',
        'Apply Sundered on the preceding hit. While both debuffs persist, the next physical hit receives 50 points of increased damage taken.',
        [
          amount('Next physical hit'),
          other,
          amount('Remaining duration at application (ms)'),
          elapsed,
        ],
        ['Damage before other multipliers', 'Remaining Sundered time (ms)'],
        (hit, pool, duration, time) => [
          (hit * (100 + pool + (time < duration ? 50 : 0))) / 100,
          Math.max(0, duration - time),
        ],
      );
    case 'support_warcries_detonate_your_ice_fragments':
    case 'support_warcries_explode_ice_crystals': {
      const bonus =
        base.support_warcries_empower_x_additional_per_5_total_ice_crystals_or_fragments_destroyed;
      if (
        !bonus ||
        base.support_warcries_detonate_your_ice_fragments !== 1 ||
        base.support_warcries_explode_ice_crystals !== 1
      )
        return;
      const fragments = ids[0] === 'support_warcries_detonate_your_ice_fragments';
      return equation(
        'ice-destruction',
        'One supported Warcry with both ice effects active',
        'Combine both object counts for a single threshold of five. Grant the bonus once per Warcry.',
        [count('Ice Fragments detonated'), count('Ice Crystals exploded')],
        [
          fragments ? 'Fragments detonated' : 'Crystals exploded',
          'Additional empowered attacks across both effects',
        ],
        (n, crystals) => [fragments ? n : crystals, n + crystals >= 5 ? bonus : 0],
      );
    }
    case 'you_have_mysticism_while_on_full_energy_shield':
      return equation(
        'mysticism',
        'Active supported buff before casting a spell',
        'At full Energy Shield, Mysticism grants 15% more spell damage and converts Mana costs to Energy Shield.',
        [
          amount('Current Energy Shield'),
          amount('Maximum Energy Shield', 1),
          amount('Spell damage'),
          amount('Mana cost before conversion'),
        ],
        ['Spell damage', 'Mana cost', 'Energy Shield cost'],
        (current, max, hit, mana) =>
          current > max
            ? undefined
            : current === max
              ? [(hit * 115) / 100, 0, mana]
              : [hit, mana, 0],
      );
    case 'your_strikes_are_vampirically_boosted':
      return equation(
        'vampiric-boost',
        'Vampirically Boosted Strike, before leech resistance',
        'Apply 30% more Physical damage. Leech 30% of the Physical damage dealt after mitigation as Life.',
        [amount('Physical hit'), amount('Fraction dealt after mitigation', 0, 1)],
        ['Physical before mitigation', 'Physical dealt', 'Life leech before resistance'],
        (physical, fraction) => [
          physical * 1.3,
          physical * 1.3 * fraction,
          (physical * 39 * fraction) / 100,
        ],
      );
  }
}
