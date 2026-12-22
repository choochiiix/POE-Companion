import { amount, count, equation, increased, more } from './rule.ts';
import { noSocketGrant } from './restrictions.ts';
import type { ComponentSource, Equation } from './rule.ts';

const direction = (label: string) => count(label + ' (1–4)', 1, 4);
const toggle = (label: string) => count(label + ' (0/1)', 0, 1);
const offset = (label: string) => amount(label + ' (m)', -Number.MAX_SAFE_INTEGER);
const damage = amount('Eligible damage');
const distance = amount('Distance to target (m)');

function igniteRate(source: ComponentSource, value: number) {
  // "More rapidly" is a separate multiplier, "faster" joins the speed pool.
  const independent = source.ids[0] === 'active_skill_faster_burn_%_final';
  return equation(
    independent ? 'rapid-ignite' : 'faster-ignite',
    'Uninterrupted Ignite on one target',
    'Apply ' +
      (independent ? 'an independent rate multiplier' : 'the combined faster-burning modifier') +
      ' to the rate and its inverse to duration, preserving total damage.',
    [
      amount('Initial Ignite damage/s'),
      amount('Initial duration (s)'),
      ...(independent ? [] : [amount('Other net faster burning (%)', -100)]),
    ],
    ['Rate factor', 'Modified damage/s', 'Duration (s)', 'Damage over full duration'],
    (rate, duration, pool = 0) => {
      const factor = (100 + value + pool) / 100;
      return factor > 0 ? [factor, rate * factor, duration / factor, rate * duration] : undefined;
    },
  );
}

function electrocuted() {
  return equation(
    'primed-electrocution',
    'One hit per distinct eligible enemy',
    'Only primed enemies hit on this event become Electrocuted. Exclude immunity before counting.',
    [count('Distinct enemies hit'), count('Of those, primed'), count('Of those primed, immune')],
    ['Electrocuted', 'Unaffected by this rule'],
    (hit, primed, immune) =>
      immune > primed || primed > hit ? undefined : [primed - immune, hit - primed + immune],
  );
}

export function resolveComponent(source: ComponentSource): Equation | undefined {
  const { ids, values, base, setId } = source;
  if (!ids.length || values.length !== ids.length || !values.every(Number.isSafeInteger)) return;
  const v = values[0]!;
  const id = ids.join('|');
  switch (id) {
    case 'display_no_sockets':
      if (v !== 1 || !noSocketGrant(source.definitionId, setId)) return;
      return equation(
        'no-sockets',
        'The selected grant has no sockets',
        'Reject all proposed support links before evaluating the type rules.',
        [count('Proposed supports')],
        ['Usable links', 'Rejected links'],
        (n) => [0, n],
      );
    case 'companions_are_gigantic':
    case 'minions_are_gigantic':
      // data-sources/poe2/theory/raw/keywords.json, Gigantic. Apply once even
      // when two sources confer this same state on a companion.
      if (v !== 1) return;
      return equation(
        'gigantic',
        'Supported minion gaining Gigantic for the first time',
        'Apply 20% more Life and damage. Add 20% to the size increase pool.',
        [
          amount('Maximum Life before Gigantic'),
          damage,
          amount('Base size'),
          amount('Other size increases (%)', -100),
        ],
        ['Maximum Life', 'Damage', 'Size'],
        (life, hit, size, pool) => [life * 1.2, hit * 1.2, (size * (120 + pool)) / 100],
      );
    case 'minion_melee_splash':
      if (v !== 1) return;
      return equation(
        'melee-splash',
        'One other enemy around the struck target of a supported minion',
        'Start at the 1.5 m Splash radius. Scale by the square root of the area factor before game rounding.',
        [distance, amount('Total area factor'), toggle('Enemy is the primary target')],
        ['Radius before rounding (m)', 'Additional hits on this enemy'],
        (dist, factor, primary) => [
          1.5 * Math.sqrt(factor),
          Number(!primary && dist <= 1.5 * Math.sqrt(factor)),
        ],
      );
    case 'warcries_knock_back_enemies': {
      const outer = base.active_skill_base_area_of_effect_radius;
      if (v !== 1 || outer === undefined || outer <= 0) return;
      return equation(
        'warcry-interrupt',
        'Susceptible enemy inside the smaller interrupt area',
        'Use the measured inner radius, strictly smaller than the unmodified Warcry radius. Count only interruptible actions.',
        [distance, amount('Measured inner radius (m)', 0.01, outer / 10), toggle('Target acting')],
        ['Knockback applies (1 = yes)', 'Actions interrupted'],
        (dist, inner, acting) =>
          inner >= outer / 10 ? undefined : [Number(dist <= inner), dist <= inner ? acting : 0],
      );
    }
    case 'mercenary_companion_equipment_and_skill_restriction':
      if (v !== 1) return;
      return equation(
        'squire-eligibility',
        'A Squire using its equipped weapon and one socketed skill',
        'Require a non-Talisman melee martial weapon and a melee attack, Warcry or Mark. Reject equipment-granted skills.',
        [
          toggle('Melee martial weapon'),
          toggle('Talisman'),
          toggle('Melee attack'),
          toggle('Warcry'),
          toggle('Mark'),
          toggle('Granted by equipment'),
          count('Requested uses'),
        ],
        ['Uses allowed by this restriction'],
        (weapon, talisman, melee, cry, mark, granted, n) => [
          weapon && !talisman && (melee || cry || mark) && !granted ? n : 0,
        ],
      );
    case 'ground_effects_cannot_trigger':
      if (v !== 1) return;
      return equation(
        'protected-ground',
        'A supported ground surface with its duration already modified',
        'Ignore attempted early destruction. Only natural expiration removes the ground.',
        [amount('Modified duration (ms)'), amount('Destruction attempt after creation (ms)')],
        ['Duration protected (ms)'],
        (duration, attempt) => [Math.max(0, duration - attempt)],
      );
    case 'remnants_affect_allies_in_presence_instead':
      if (v !== 1) return;
      return equation(
        'ally-remnant',
        'Remnants collected with a constant number of allies in Presence',
        'Route one application per eligible ally per pickup. The collector is excluded.',
        [count('Remnants collected'), count('Other allies in Presence')],
        ['Ally applications', 'Self applications'],
        (n, allies) => [n * allies, 0],
      );
    case 'support_trigger_mana_flare_on_cast_if_on_full_mana_and_mana_cost':
      if (v !== 1 || setId !== 'SupportManaFlareTwoPlayer') return;
      // Full-Mana, positive-cost casts are the intersection of the active gem
      // description and the hidden DNT translation. Leave zero cost unknown.
      return equation(
        'mana-flare-opportunity',
        'Player uses a supported positive-Mana-cost skill that Hits',
        'Check Full Mana before use and the matching child’s one-second cooldown. No child hit or damage is assumed.',
        [
          amount('Current Mana'),
          amount('Maximum Mana', 1),
          amount('Mana cost', 1),
          amount('Since last matching trigger (ms)'),
        ],
        ['Trigger opportunity (1 = yes)', 'Remaining child cooldown (ms)'],
        (mana, max, cost, since) =>
          mana > max
            ? undefined
            : [Number(mana === max && mana >= cost && since >= 1000), Math.max(0, 1000 - since)],
      );

    case 'ascendancy_cadigans_masterwork_chance_%_for_1_mod':
    case 'ascendancy_cadigans_masterwork_chance_%_for_2_mods':
    case 'ascendancy_cadigans_masterwork_chance_%_for_3_mods': {
      // One categorical roll, not three independent rolls. Each line reports
      // that outcome's contribution. Only the first line also reports the sum.
      const one = base['ascendancy_cadigans_masterwork_chance_%_for_1_mod'];
      const two = base['ascendancy_cadigans_masterwork_chance_%_for_2_mods'];
      const three = base['ascendancy_cadigans_masterwork_chance_%_for_3_mods'];
      if (
        one === undefined ||
        two === undefined ||
        three === undefined ||
        base[id] !== v ||
        Math.min(one, two, three) < 0 ||
        one + two + three !== 100
      )
        return;
      const mods = id.endsWith('_1_mod') ? 1 : id.endsWith('_2_mods') ? 2 : 3;
      const mean = (one + 2 * two + 3 * three) / 100;
      return equation(
        'runic-roll',
        'Cadigan’s Masterwork, one mutually exclusive result per roll',
        'Weight the ' + mods + '-modifier outcome by its chance. Counts shown are expectations.',
        [count('Rolls')],
        [
          'Expected occurrences',
          'Expected modifiers from this outcome',
          ...(mods === 1 ? ['Expected modifiers across all outcomes'] : []),
        ],
        (n) => [(n * v) / 100, (n * v * mods) / 100, ...(mods === 1 ? [n * mean] : [])],
      );
    }
    case 'hazard_rearm_surpassing_%_chance':
      if (v < 0) return;
      return equation(
        'surpassing-rearm',
        'Eligible hazard rearms before independent lifecycle limits',
        'Each full 100% guarantees one rearm. Roll the remainder once for another.',
        [count('Qualifying activations'), amount('Other Surpassing Chance (%)')],
        ['Guaranteed rearms', 'Chance of another per activation (%)', 'Expected rearms'],
        (n, other) => [
          n * Math.floor((v + other) / 100),
          (v + other) % 100,
          (n * (v + other)) / 100,
        ],
      );
    case 'midnight_star_max_ice_crystals':
    case 'runic_tempering_max_runes':
    case 'tempest_of_the_mutewind_base_durability': {
      if (v < 0) return;
      const quality = source.section === 'quality' || source.section === 'alternate-quality';
      const unit =
        id === 'tempest_of_the_mutewind_base_durability'
          ? 'Hits'
          : id === 'runic_tempering_max_runes'
            ? 'Runic Plates'
            : 'Ice Crystals';
      return equation(
        'bounded-count',
        unit + ' of the selected component',
        'Determine remaining capacity before replacement, after applying this source once.',
        [
          count('Current ' + unit),
          count('Additional ' + unit),
          ...(quality ? [count('Base limit')] : []),
        ],
        ['Accepted without exceeding limit', 'Capacity remaining'],
        (current, request, limit = 0) => {
          if (current > limit + v) return;
          return [
            Math.min(limit + v - current, request),
            Math.max(0, limit + v - current - request),
          ];
        },
      );
    }
    case 'active_skill_faster_burn_%_final':
    case 'faster_burn_%':
      return igniteRate(source, v);
    case 'cannot_inflict_decay':
      if (v !== 1) return;
      return equation(
        'decay-exclusion',
        'Explosion that cannot inflict Decay',
        'Consume the eligible existing Decay without adding new Decay from this explosion.',
        [
          amount('Decay on target'),
          amount('Decay consumed'),
          amount('Proposed Decay from explosion'),
        ],
        ['Decay remaining', 'New Decay prevented'],
        (existing, used, proposed) => (used <= existing ? [existing - used, proposed] : undefined),
      );
    case 'darkness_gained_+%_final_from_eclipse_to_grant':
      return more('Darkness gained while Eclipse is active', v, 'Darkness');
    case 'display_herald_of_ice_behaviour':
      if (v !== 1) return;
      return equation(
        'shatter-explosions',
        'Enemies you Shatter while Herald of Ice is active',
        'Only qualifying Shatters explode. Count sources separately from hits on other enemies.',
        [count('Enemies killed'), count('Kills without a qualifying Shatter')],
        ['Explosion sources'],
        (kills, other) => (other <= kills ? [kills - other] : undefined),
      );
    case 'lightning_burst_display':
      if (v !== 1 || base.projectiles_cannot_fork !== 1) return;
      return equation(
        'lightning-spear-bolts',
        'One Lightning Spear use, before splitting',
        'Apply projectile additions to the bolt maximum only. No extra spears or propagation by Pierce, Fork, Chain or Return.',
        [count('Base bolt maximum'), count('Additional projectiles'), count('Available targets')],
        ['Spears fired', 'Maximum bolts with targets', 'Propagation from excluded behaviours'],
        (initial, extra, targets) => [1, Math.min(targets, initial + extra), 0],
      );
    case 'parried_magnitude_+%':
      return increased('Parried debuff magnitude on its target', v, 'magnitude');
    case 'skill_can_flicker':
      if (v !== 1 || setId !== 'StaggeringPalmPlayer') return;
      return equation(
        'palm-targets',
        'Staggering Palm after the first strike',
        'Only a Stun on the first target opens the dash chain. Count distinct further primed targets in range.',
        [toggle('First target stunned'), count('Further primed targets in range')],
        ['Possible strikes including the first'],
        (stunned, n) => [1 + stunned * n],
      );
    case 'skill_cannot_gain_valour_while_honourbound': {
      const cost = base.honourbound_blade_consumes_X_valour_per_attack;
      if (v !== 1 || cost === undefined || cost <= 0) return;
      return equation(
        'honourbound',
        'Actual Valour during Honourbound',
        'Ignore all Valour gain. Spend the per-strike amount until the next trigger is unaffordable.',
        [amount('Initial Valour'), count('Qualifying strikes')],
        ['Funded Waves of Justice', 'Valour remaining'],
        (initial, n) => {
          const funded = Math.min(n, Math.floor(initial / cost));
          return [funded, initial - funded * cost];
        },
      );
    }
    case 'solaris_spear_ground_expands_to_+%_final_by_skill_end':
      return more(
        'Ground Spear radius at the end of its lifetime, without assuming linear growth',
        v,
        'm',
      );
    case 'toxic_domain_pustule_chance_%':
      if (v !== 100) return;
      return equation(
        'pustule-attach',
        'Projectile hits in Toxic Bloom',
        'Attach one Pustule per distinct target without a current Pustule.',
        [count('Distinct eligible targets hit'), count('Already carrying a Pustule')],
        ['New attachments'],
        (hit, occupied) => (occupied <= hit ? [hit - occupied] : undefined),
      );
    case 'walking_calamity_large_meteor_every':
    case 'x_scrap_parts_become_1_ordnance':
      if (v <= 0) return;
      return equation(
        'periodic-award',
        id === 'x_scrap_parts_become_1_ordnance'
          ? 'Converting Scrap Parts to Ordnance'
          : 'Large meteor or star replacing each qualifying event',
        'Combine the prior remainder and new events. Count complete groups and carry the remainder.',
        [count('Prior progress', 0, v - 1), count('New events')],
        ['Completed groups', 'Remainder'],
        (prior, n) => [Math.floor((prior + n) / v), (prior + n) % v],
      );
    case 'curse_apply_as_aura':
    case 'curse_apply_as_curse_zone':
      if (v !== 1) return;
      return equation(
        'curse-region',
        id === 'curse_apply_as_aura' ? 'Aura centred on the user' : 'Cursed Ground',
        'Test distance from the indicated centre against the effective radius, while the region exists.',
        [
          amount('Effective radius (m)'),
          offset('Relative X'),
          offset('Relative Y'),
          toggle('Region active'),
        ],
        ['Distance (m)', 'In curse region (1 = yes)'],
        (radius, x, y, active) => [
          Math.hypot(x, y),
          Number(!!active && Math.hypot(x, y) <= radius),
        ],
      );
    case 'parent_pays_for_me':
      if (v !== 1) return;
      return equation(
        'minion-payer',
        'One resource paid by the player on behalf of Demon Magus',
        'Charge the player the final per-cast cost for each affordable minion spell, with no resource gain.',
        [
          amount('Available player resource'),
          amount('Final spell cost per cast'),
          count('Proposed casts'),
        ],
        ['Casts affordable', 'Player resource remaining', 'Minion payment'],
        (pool, cost, casts) => {
          const paid = cost === 0 ? casts : Math.min(casts, Math.floor(pool / cost));
          return [paid, pool - paid * cost, 0];
        },
      );
    case 'active_skill_can_overload':
    case 'active_skill_show_overload_range_from_voltaic_mark':
      return v === 1 ? electrocuted() : undefined;
    case 'difficulty_of_meeting_conditional_requirement_+%':
      return increased(
        'Difficulty of the supported conditional skill requirement before threshold rounding',
        v,
        'requirement units',
      );
    case 'hazard_can_be_detonated_by_detonator_skills':
      if (v !== 1) return;
      return equation(
        'manual-detonation',
        'Supported traps eligible for a Detonator skill',
        'Restrict to armed traps inside the Detonator area and its target limit.',
        [count('Armed in range'), count('Detonator limit')],
        ['Detonatable traps'],
        (n, limit) => [Math.min(n, limit)],
      );
    case 'nova_skills_cast_at_target_location':
      if (v !== 1) return;
      return equation(
        'targeted-nova',
        'Disk-shaped nova at the targeted location',
        'Use enemy offset from the chosen target point to test whether it lies within the nova.',
        [
          offset('Target X'),
          offset('Target Y'),
          offset('Enemy X'),
          offset('Enemy Y'),
          amount('Nova radius (m)'),
        ],
        ['Distance from centre (m)', 'In area (1 = yes)'],
        (x, y, ex, ey, radius) => {
          const dist = Math.hypot(ex - x, ey - y);
          return [dist, Number(dist <= radius)];
        },
      );
    case 'randomly_curse_self_on_skill_use':
      if (v !== 1) return;
      return equation(
        'self-curse',
        'One random self-curse attempt per supported use, ignoring the curse limit',
        'Separate immune uses from applications. Repeated curses can refresh, so this is not an active stack count.',
        [count('Uses'), count('Uses while immune')],
        ['Applications before duplicate handling'],
        (uses, immune) => (immune > uses ? undefined : [uses - immune]),
      );
    case 'skill_can_only_use_bow':
      if (v !== 1) return;
      return equation(
        'bow-restriction',
        'Weapon gate on a supported attack',
        'Discard attacks made outside a bow weapon set.',
        [
          count('Attacks in weapon set 1'),
          toggle('Set 1 uses bow'),
          count('Attacks in weapon set 2'),
          toggle('Set 2 uses bow'),
        ],
        ['Eligible attack uses'],
        (first, a, second, b) => [first * a + second * b],
      );
    case 'storm_skills_spawn_at_initiator_location':
      if (v !== 1) return;
      return equation(
        'moving-storm',
        'Straight-line travel from the caster to a stationary target',
        'Distance divided by effective speed gives arrival time. Check whether the storm expires first.',
        [distance, amount('Storm travel speed (m/s)', 0.001), amount('Storm lifetime (s)')],
        [
          'Arrival time (s)',
          'Remaining lifetime on arrival (s)',
          'Reaches target before expiry (1 = yes)',
        ],
        (metres, speed, life) => [
          metres / speed,
          Math.max(0, life - metres / speed),
          Number(metres / speed < life),
        ],
      );
    case 'support_called_shots_enable_directional_buff': {
      const bonus = base['support_called_shots_projectile_damage_+%_final_when_matching_direction'];
      const extra =
        base.support_called_shots_additional_projectiles_when_matching_indicated_direction;
      if (v !== 1 || (bonus === undefined) === (extra === undefined)) return;
      return equation(
        'called-direction',
        'Alignment on the current attack before direction changes',
        'Compare the two directions. Apply only this variant’s matching benefit and signal a new indication.',
        [direction('Indicated'), direction('Attack'), damage, count('Projectiles')],
        ['Projectile damage', 'Projectiles fired', 'Change direction (1 = yes)'],
        (target, attack, hit, n) =>
          target === attack
            ? [(hit * (100 + (bonus ?? 0))) / 100, n + (extra ?? 0), 1]
            : [hit, n, 0],
      );
    }
    case 'support_randomise_lower_aoe_+%_final|support_randomise_higher_aoe_+%_final': {
      const high = values[1]!;
      if (v < -100 || high < v) return;
      return equation(
        'random-area',
        'Triggered skill area bounds',
        'Apply the low and high multipliers separately. No probability distribution is assumed.',
        [amount('Initial area (m²)')],
        ['Minimum area (m²)', 'Maximum area (m²)'],
        (area) => [(area * (100 + v)) / 100, (area * (100 + high)) / 100],
      );
    }
    case 'support_stomping_ground':
      if (v !== 1) return;
      return equation(
        'step-trigger',
        'While performing the supported skill',
        'Exclude steps outside the active skill window. Count opportunities before any downstream cooldown.',
        [count('Steps during observation'), count('Steps outside the supported action')],
        ['Shockwave opportunities'],
        (total, outside) => (outside > total ? undefined : [total - outside]),
      );
    case 'traps_have_legs': {
      const pct = base['trap_detonation_radius_+%'];
      if (v !== 1 || pct === undefined || pct < -100) return;
      return equation(
        'running-trap',
        'Armed Skitterbot running straight at a stationary enemy',
        'Reduce trigger range, then divide the distance outside that range by running speed.',
        [
          amount('Distance from landing (m)'),
          amount('Trigger range before support (m)'),
          amount('Running speed (m/s)', 0.001),
        ],
        ['Effective range (m)', 'Time to trigger range (s)'],
        (metres, range, speed) => {
          const reduced = (range * (100 + pct)) / 100;
          return [reduced, Math.max(0, metres - reduced) / speed];
        },
      );
    }
    case 'wall_is_created_along_a_fissure_instead':
      if (v !== 1) return;
      return equation(
        'fissure-wall',
        'Wall centreline along one straight fissure segment',
        'Clamp the target projection to the actual fissure segment. Compare the shortest distance with wall half-width.',
        [
          amount('Fissure length (m)'),
          offset('Target along fissure from start'),
          offset('Target perpendicular'),
          amount('Effective half-width (m)'),
        ],
        ['Distance from wall (m)', 'Within footprint (1 = yes)'],
        (length, along, across, width) => {
          const dist = Math.hypot(along - Math.max(0, Math.min(length, along)), across);
          return [dist, Number(dist <= width)];
        },
      );
    case 'wall_is_created_in_a_circle_instead':
      if (v !== 1) return;
      return equation(
        'circular-wall',
        'Continuous circular wall footprint before any gaps between segments',
        'Compare radial distance to the wall centreline, excluding the empty interior.',
        [
          amount('Wall radius (m)'),
          amount('Distance from centre (m)'),
          amount('Effective half-width (m)'),
        ],
        ['Distance from wall (m)', 'Within footprint (1 = yes)'],
        (radius, dist, width) => [
          Math.abs(dist - radius),
          Number(Math.abs(dist - radius) <= width),
        ],
      );
  }
}
