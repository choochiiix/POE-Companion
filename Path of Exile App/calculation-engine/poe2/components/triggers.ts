import { componentColumns, supportGrants } from './columns.generated.ts';
import { amount, count, equation } from './rule.ts';
import type { ComponentSource, Equation } from './rule.ts';

const elapsed = amount('Elapsed since trigger (ms)');

function timing(scope: string, cooldown: number | undefined, maximum: number | undefined) {
  if (!cooldown || !maximum) return;
  // One identical interval per charge. Restrict multi-use results to a
  // single burst before recharge to avoid assuming parallel recharge.
  if (maximum > 1)
    return equation(
      'trigger-burst',
      scope,
      'Count simultaneous qualifying hits against the initially full stored uses. No recharge during the burst.',
      [count('Qualifying simultaneous hits'), count('Other uses spent in this burst', 0, maximum)],
      ['Trigger opportunities', 'Stored uses remaining', 'Wait for first recharge from full (ms)'],
      (hits, spent) => [
        Math.min(hits, maximum - spent),
        Math.max(0, maximum - spent - hits),
        hits + spent ? cooldown : 0,
      ],
    );
  return equation(
    'periodic-trigger',
    scope,
    'The first hit is ready. After each trigger, skip hits until the full cooldown elapses. No recovery modifiers.',
    [count('Equally spaced qualifying hits'), count('Spacing between hits (ms)', 1)],
    ['Trigger opportunities', 'Blocked hits'],
    (n, interval) => {
      const ready = n === 0 ? 0 : 1 + Math.floor((n - 1) / Math.ceil(cooldown / interval));
      return [ready, n - ready];
    },
  );
}

export function resolveComponent(source: ComponentSource): Equation | undefined {
  if (
    source.gemType !== 'support' ||
    source.section !== 'static' ||
    source.ids.length !== 1 ||
    source.values.length !== 1 ||
    source.values[0] !== 1 ||
    source.definitionId !== source.setId
  )
    return;
  const grants = supportGrants[source.gemId];
  if (!grants?.length) return;
  const single = grants.length === 1 ? grants[0] : undefined;
  const table = single && componentColumns[single.grant + '/' + single.set];
  const stat = (name: string) => {
    const column = table?.[2][name];
    return typeof column === 'number' ? column : undefined;
  };
  switch (source.ids[0]) {
    case 'poison_clouds_trigger_cloud_of_vipers':
      if (
        grants.length !== 2 ||
        !grants.some((g) => g.set === 'CloudOfVipersAttackPlayer') ||
        !grants.some((g) => g.set === 'CloudOfVipersSpellPlayer')
      )
        return;
      return equation(
        'matching-cloud',
        'Eligible gas clouds, excluding sources with an unknown or mixed type',
        'Assign each created cloud to its matching attack or spell child. Exclude non-qualifying creations.',
        [count('Clouds from attacks'), count('Clouds from spells'), count('Other clouds')],
        ['Clouds created', 'Matching Viper trigger opportunities'],
        (attacks, spells, other) => [attacks + spells + other, attacks + spells],
      );
    case 'support_electrocute_lineage_triggers_explosion': {
      const pct = stat('skill_specific_stat_description_mode');
      const radius = stat('active_skill_base_area_of_effect_radius');
      if (
        single?.set !== 'TriggeredLightningDetonateDeadPlayer' ||
        pct !== 15 ||
        !radius ||
        stat('cannot_electrocute') !== 1
      )
        return;
      return equation(
        'corpse-lightning',
        'Death of a target Electrocuted by the supported skill',
        'Take 15% of corpse maximum Life as Lightning damage. Apply the base radius. The explosion cannot build Electrocution.',
        [amount('Corpse maximum Life'), amount('Distance to second target (m)')],
        ['Base Lightning damage in range', 'Electrocution buildup'],
        (life, metres) => [metres * 10 <= radius ? (life * pct) / 100 : 0, 0],
      );
    }
    case 'support_fan_the_flames_trigger_explosion_on_hit_vs_ignited_enemies':
      if (grants.length !== 2 || !grants.every((g) => g.cooldown === 100 && g.uses === 5)) return;
      return timing(
        'Hits against Ignited enemies with one matching Fan the Flames child at full charges',
        grants[0]!.cooldown,
        grants[0]!.uses,
      );
    case 'support_hatching_elementals_triggered_on_shatter': {
      const maximum = stat('maximum_hatching_elementals_allowed');
      const number = stat('support_hatching_elementals_number_of_elementals_per_hatch');
      const life = stat('base_skill_effect_duration');
      if (!maximum || !life || !number) return;
      return equation(
        'skittering-stones',
        'Simultaneous shatters of supported Earthen Formations',
        'Create the selected number per shatter up to free space. Remove this batch at its lifetime.',
        [count('Shatters'), count('Existing minions', 0, maximum), elapsed],
        ['New without replacement', 'New batch surviving'],
        (n, current, time) => {
          const created = Math.min(maximum - current, n * number);
          return [created, time < life ? created : 0];
        },
      );
    }
    case 'support_knockback_wave_on_stunned': {
      const radius = stat('active_skill_base_area_of_effect_radius');
      if (!radius || single?.set !== 'KnockbackWavePlayer') return;
      return equation(
        'wind-wave',
        'Stuns while performing a supported skill with an enemy at fixed distance',
        'Check the base wave radius and target immunity before counting knockback opportunities.',
        [
          count('Stuns during use'),
          amount('Enemy distance (m)'),
          count('Knockback immune (0/1)', 0, 1),
        ],
        ['Knockback opportunities'],
        (n, dist, immune) => [!immune && dist * 10 <= radius ? n : 0],
      );
    }
    case 'support_trigger_pummel_on_heavy_stun': {
      const costs = single?.ward;
      if (
        !costs ||
        !table ||
        costs.length !== table[1].length ||
        !table[1].every((level, i) => level === i + 1) ||
        !costs.every((n) => n > 0) ||
        stat('active_skill_hit_damage_stun_multiplier_+%_final') !== -100
      )
        return;
      return equation(
        'ward-trigger',
        'Runic Shockwave on Heavy Stun, with no Ward replenishment',
        'Look up the triggered level’s exact Ward cost. Limit activations by both events and available Ward. Shockwaves cannot produce their own next stun.',
        [
          count('Triggered skill level', 1, costs.length),
          count('Heavy Stuns'),
          amount('Available Runic Ward'),
        ],
        ['Ward per trigger', 'Funded triggers', 'Ward remaining'],
        (level, n, ward) => {
          const cost = costs[level - 1]!;
          const spent = Math.min(n, Math.floor(ward / cost));
          return [cost, spent, ward - spent * cost];
        },
      );
    }
    case 'support_trigger_shocked_ground_on_mark_activate': {
      const lifetime = stat('base_skill_effect_duration');
      const radii = table?.[2].active_skill_base_area_of_effect_radius;
      if (
        !lifetime ||
        !Array.isArray(radii) ||
        !table?.[1].every((level, i) => level === i + 1) ||
        stat('chance_to_trigger_shocked_ground_on_mark_activated_%') !== 100
      )
        return;
      return equation(
        'charged-mark-ground',
        'One Mark activation, before area and duration modifiers',
        'Read the Shocked Ground radius at the triggered level. Check distance and expiry independently.',
        [
          count('Triggered skill level', 1, radii.length),
          amount('Distance from target (m)'),
          elapsed,
        ],
        ['Radius (m)', 'Inside active ground (1 = yes)'],
        (level, dist, time) => {
          const radius = radii[level - 1];
          return Number.isSafeInteger(radius)
            ? [radius / 10, Number(dist * 10 <= radius && time < lifetime)]
            : undefined;
        },
      );
    }
    case 'trigger_ballistic_ice_chunks_on_killing_frozen_enemy': {
      const fragments = stat('base_number_of_projectiles');
      const fuse = stat('base_skill_detonation_time');
      if (!fragments || !fuse || stat('never_freeze') !== 1) return;
      return equation(
        'frozen-spite',
        'Simultaneous killing blows against Frozen enemies',
        'Multiply trigger events by projectile count. Count delayed detonations before any overlap or enemy hit model.',
        [count('Eligible killing blows'), elapsed],
        ['Fragments fired', 'Detonations due'],
        (n, time) => [n * fragments, time < fuse ? 0 : n * fragments],
      );
    }
    case 'trigger_frozen_vortex_on_shattering_enemy': {
      const pct = stat('frozen_overkill_damage_%_dealt_per_second_as_icy_vortex');
      const duration = stat('base_skill_effect_duration');
      if (!duration || !pct) return;
      return equation(
        'shatter-vortex',
        'Single Vortex after Shatter before enemy mitigation',
        'Apply the per-second fraction of overkill damage for time in the Vortex, limited to its lifetime.',
        [amount('Overkill damage'), amount('Time inside this Vortex (ms)')],
        ['Base Cold damage/s', 'Total Cold damage'],
        (overkill, time) => [
          (overkill * pct) / 100,
          (overkill * pct * Math.min(duration, time)) / 100000,
        ],
      );
    }
    case 'trigger_haemocrystals_on_hit_vs_bleeding_enemy':
      if (single?.set !== 'TriggeredHaemocrystalsPlayer') return;
      return timing('Supported attack hits against Bleeding targets', single.cooldown, single.uses);
    case 'trigger_poison_spore_pustule':
      if (single?.set !== 'TriggeredPoisonSporesPustulePlayer') return;
      return timing(
        'Eligible hits on distinct targets without attached Pustules',
        single.cooldown,
        single.uses,
      );
    case 'triggers_soulbreaker_on_breaking_enemy_energy_shield':
      if (single?.set !== 'TriggeredSoulbreakerPlayer') return;
      return equation(
        'soulbreaker',
        'One supported hit against a target with Energy Shield',
        'Trigger once only if positive Energy Shield reaches zero from the hit.',
        [amount('Energy Shield before hit'), amount('Hit damage routed to Energy Shield')],
        ['Shield remaining', 'Chaos nova opportunities'],
        (shield, routed) => [Math.max(0, shield - routed), Number(shield > 0 && routed >= shield)],
      );
  }
}
