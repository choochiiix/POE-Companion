import { amount, count, equation, more } from './rule.ts';
import type { ComponentSource, Equation } from './rule.ts';

const first = amount('Main-hand hit before this modifier');
const second = amount('Off-hand hit before this modifier');
const rate = amount('Attack rate before this modifier (/s)');
const cost = amount('Base resource cost per second');
const otherSpeed = amount('Other eligible attack speed factor');
const yes = (label: string) => count(label + ' (0/1)', 0, 1);
const interval = amount('Elapsed (ms)');
const targetCount = count('Eligible enemies');

function pairedDamage(pct: number, costAlso: boolean, condition: string) {
  if (pct <= -100) return;
  return equation(
    'two-hand-hit',
    condition,
    'Apply the signed factor once to each pre-mitigation hit. Keep both hits separate for enemy defences.' +
      (costAlso ? ' Apply the other attack speed factor to ongoing cost.' : ''),
    [first, second, ...(costAlso ? [cost, otherSpeed] : [])],
    ['Main-hand hit', 'Off-hand hit', ...(costAlso ? ['Cost per second'] : [])],
    (main, off, perSecond, speed) => [
      (main * (100 + pct)) / 100,
      (off * (100 + pct)) / 100,
      ...(costAlso ? [perSecond * speed] : []),
    ],
  );
}

function pairedSpeed(pct: number, separate: boolean, costAlso: boolean) {
  if (pct <= -100) return;
  return equation(
    'dual-rate',
    'Dual wield with the indicated pair of usable weapons',
    'Apply the speed factor to attacks per second.' +
      (separate ? ' Count a hit opportunity from each hand per attack.' : '') +
      (costAlso ? ' Apply other speed modifiers to ongoing cost.' : ''),
    [rate, ...(costAlso ? [cost, otherSpeed] : [])],
    [
      'Attacks/s',
      ...(separate ? ['Hit opportunities/s'] : []),
      ...(costAlso ? ['Cost per second'] : []),
    ],
    (base, perSecond, speed) => {
      const attacks = (base * (100 + pct)) / 100;
      return [
        attacks,
        ...(separate ? [2 * attacks] : []),
        ...(costAlso ? [perSecond * speed] : []),
      ];
    },
  );
}

function limit(scope: string, cap: number, unit: string) {
  if (!Number.isSafeInteger(cap) || cap < 1) return;
  return equation(
    'bounded-events',
    scope,
    'Count the first ' +
      cap +
      ' eligible events at most. Additional events do not create another result.',
    [count('Qualifying events')],
    [unit, 'Above limit'],
    (n) => [Math.min(cap, n), Math.max(0, n - cap)],
  );
}

function speedInterval(scope: string, ms: number | undefined) {
  if (ms === undefined || ms <= 0) return;
  return equation(
    'inherited-speed',
    scope,
    'Divide the base interval by the eligible speed multiplier. Count full periods since the previous event.',
    [amount('Net speed increase (%)', -100), interval],
    ['Modified interval (ms)', 'Full periods'],
    (increase, time) =>
      increase > -100
        ? [(ms * 100) / (100 + increase), Math.floor((time * (100 + increase)) / (ms * 100))]
        : undefined,
  );
}

function firstEvents(scope: string, event: string) {
  return equation(
    'event-eligibility',
    scope,
    'Exclude disqualified events. Count opportunities before child costs, cooldowns or delivery checks.',
    [count('Candidate events'), count('Disqualified events')],
    [event + ' opportunities'],
    (n, excluded) => (excluded > n ? undefined : [n - excluded]),
  );
}

/** Source mode numbers are local to a stat set. They have no global numerical interpretation. */
export function resolveComponent(source: ComponentSource): Equation | undefined {
  const { ids, setId, values, base } = source;
  if (!ids.length || values.length !== ids.length || !values.every(Number.isSafeInteger)) return;
  const v = values[0]!;
  const w = values[1]!;
  switch (ids.join('|')) {
    case 'plague_bearer_gains_%_of_damage_from_inflicted_poisons|plague_bearer_maximum_stored_poison_damage':
    case 'plague_bearer_gains_%_of_damage_from_inflicted_poisons': {
      const id = 'plague_bearer_gains_%_of_damage_from_inflicted_poisons';
      const pct = source.section === 'quality' ? (base[id] ?? NaN) + v : v;
      const cap =
        source.section === 'quality' ? base.plague_bearer_maximum_stored_poison_damage : w;
      if (!Number.isFinite(pct) || pct < 0 || cap === undefined || cap <= 0) return;
      return equation(
        'plague-storage',
        'One storage contribution from inflicted Poisons',
        'Take the eligible Poisons’ damage per second once. Limit added storage to free capacity. Stored physical damage cannot be scaled again.',
        [amount('Eligible Poison damage/s'), amount('Already stored', 0, cap)],
        ['Added storage', 'Unscalable physical damage if released'],
        (rate, current) => {
          const added = Math.min(cap - current, (rate * pct) / 100);
          return [added, current + added];
        },
      );
    }
    case 'toxic_pustule_poison_damage_taken_for_max_damage_and_area_bonus':
      if (v <= 0) return;
      return equation(
        'pustule-threshold',
        'Poison damage towards the maximum Pustule bonuses',
        'Check the exact level threshold for maximum radius and damage. No partial ramp is inferred.',
        [amount('Poison damage already credited'), amount('Further eligible Poison damage')],
        ['More needed for maximum', 'Maximum reached (1 = yes)'],
        (initial, further) => [Math.max(0, v - initial - further), Number(initial + further >= v)],
      );
    case 'triggered_blood_moon_crystals_physical_damage_equal_to_x_permilliage_of_remaining_bleed_damage':
      // The special 100-value translation omits the percentage. That case
      // materially disagrees with the per-thousand column and stays blocked.
      if (v < 0 || v === 100) return;
      return equation(
        'bleed-remnant',
        'Bloodmoon Crystals against a Bleeding target',
        'Select the highest expected remaining Bleeding damage and take the specified parts per thousand once.',
        [
          amount('Expected remaining damage of one Bleed'),
          amount('Highest of other Bleeds, zero if none'),
        ],
        ['Unscalable physical damage'],
        (one, others) => [(Math.max(one, others) * v) / 1000],
      );
    case 'active_skill_attack_speed_+%_final_while_dual_wielding|attack_speed_modifiers_apply_to_over_time_cost':
      return w === 1 ? pairedSpeed(v, false, true) : undefined;
    case 'active_skill_attack_speed_+%_final_while_dual_wielding':
      if (setId === 'MoltenBlastPlayer' && v === -15) {
        return equation(
          'molten-volley',
          'Molten Blast with two eligible weapons',
          'Apply the attack speed penalty once and double projectile count across both weapons.',
          [rate, count('Projectiles before dual wield')],
          ['Attacks/s', 'Projectiles per use across both hands'],
          (base, n) => [(base * (100 + v)) / 100, 2 * n],
        );
      }
      return more('Attack frequency while dual wielding', v, 'attacks/s');
    case 'active_skill_damage_+%_final_while_dual_wielding_when_ambushing':
      return pairedDamage(v, false, 'Separate hits while dual wielding and Ambushing');
    case 'active_skill_damage_+%_final_while_dual_wielding':
      return more('One eligible dual-wield hit, before any additional strikes', v, 'damage');
    case 'active_skill_projectile_count_+%_final_while_dual_wielding':
      return equation(
        'dual-projectile-count',
        'Combined volley before distributing projectiles between both hands',
        'Apply the count multiplier once. Show the unrounded amount and its enclosing integer bounds.',
        [count('Base projectile count')],
        ['Unrounded count', 'Lower integer', 'Upper integer'],
        (n) => {
          const combined = (n * (100 + v)) / 100;
          return [combined, Math.floor(combined), Math.ceil(combined)];
        },
      );
    case 'display_attack_X_hits_with_both_weapons_while_dual_wielding': {
      const steps =
        setId === 'ShadowAssaultPlayer' && v === 13
          ? [1, 3]
          : setId === 'HaemorrhagePlayer' && v === 1
            ? [1]
            : setId === 'PerforatePlayer' && v === 23
              ? [2, 3]
              : undefined;
      if (!steps) return;
      return equation(
        'two-hand-sequence',
        'Three-step sequence before ancillary attacks or repeats',
        'Use both hands only at the listed attack positions. Count just the separate hand hits.',
        [count('Steps executed this sequence', 0, 3)],
        ['Paired steps', 'Hits from paired steps', 'Other steps'],
        (n) => {
          const paired = steps.filter((i) => i <= n).length;
          return [paired, paired * 2, n - paired];
        },
      );
    }
    case 'display_hits_X_additional_times_while_dual_wielding':
      if (v < 1) return;
      return equation(
        'dual-additional',
        v === 1 ? 'Additional main-hand hit' : 'Additional hits while dual wielding',
        'Add the specified hits once per use, independent of how many hit the same target.',
        [count('Hits before dual-wield bonus per use'), count('Uses')],
        ['Total hit opportunities'],
        (n, uses) => [(n + v) * uses],
      );
    case 'display_projectiles_distributed_when_dual_wielding': {
      const n = base.base_number_of_projectiles;
      if (v !== 1 || n === undefined || n <= 0) return;
      return equation(
        'distributed-projectiles',
        'Pestilent Volley, one shared projectile count',
        'Subtract observed main-hand launches from the shared total. Do not grant a full volley to each weapon.',
        [count('Additional projectiles'), count('Observed main-hand launches')],
        ['Combined launches', 'Off-hand launches'],
        (extra, main) => (main <= n + extra ? [n + extra, n + extra - main] : undefined),
      );
    }
    case 'display_skill_hits_with_both_weapons_when_dual_wielding|active_skill_attack_speed_+%_final_while_dual_wielding|attack_speed_modifiers_apply_to_over_time_cost':
      return v === 1 && values[2] === 1 ? pairedSpeed(w, true, true) : undefined;
    case 'display_skill_hits_with_both_weapons_when_dual_wielding|active_skill_attack_speed_+%_final_while_dual_wielding':
      return v === 1 ? pairedSpeed(w, true, false) : undefined;
    case 'display_skill_hits_with_both_weapons_when_dual_wielding|active_skill_damage_+%_final_while_dual_wielding|attack_speed_modifiers_apply_to_over_time_cost':
      return v === 1 && values[2] === 1
        ? pairedDamage(w, true, 'Dual-wield hits and ongoing cost')
        : undefined;
    case 'display_skill_hits_with_both_weapons_when_dual_wielding|active_skill_damage_+%_final_while_dual_wielding':
      return v === 1
        ? pairedDamage(w, false, 'Both weapons hit separately while dual wielding')
        : undefined;
    case 'display_skill_hits_with_both_weapons_when_dual_wielding':
      if (v !== 1) return;
      return equation(
        'paired-hit-count',
        'Dual wield with both weapons eligible',
        'Each hand gets its own hit opportunity, with independent hit chance supplied for each.',
        [
          count('Attacks'),
          amount('Main-hand chance to hit (%)', 0, 100),
          amount('Off-hand chance to hit (%)', 0, 100),
        ],
        ['Expected main-hand hits', 'Expected off-hand hits'],
        (n, main, off) => [(n * main) / 100, (n * off) / 100],
      );
    case 'number_of_additional_poison_stacks_while_dual_wielding':
      return equation(
        'dual-poison-limit',
        'Concurrent Poisons from this dual-wielding skill',
        'Add the stack allowance before checking new applications. Count only available slots.',
        [count('Original limit'), count('Currently active'), count('New applications')],
        ['Stack limit', 'Additional without replacement'],
        (cap, active, n) =>
          active <= cap + v ? [cap + v, Math.min(n, cap + v - active)] : undefined,
      );
    case 'skill_specific_stat_description_mode|insulting_cry_max_triggered_shockwaves_per_action':
      return v === 1 && setId === 'IntimidatePlayer'
        ? limit('One empowered attack, counting each enemy hit once', w, 'Shockwaves')
        : undefined;
    case 'random_projectile_direction': {
      const per = base.skill_additional_projectiles_per_seal_broken;
      const cap = base.base_maximum_seals_for_skill;
      const ms = base.base_skill_seal_gain_interval_ms;
      if (
        v !== 1 ||
        setId !== 'SupportSalvoPlayer' ||
        per === undefined ||
        cap === undefined ||
        !ms
      )
        return;
      return equation(
        'salvo-launch',
        'Salvo after the previous use consumed all Seals',
        'Gain one Seal per interval to the cap. Fire the base and extra projectiles in random directions. No target-hit probability is assumed.',
        [count('Projectiles before Seals'), interval],
        ['Seals spent', 'Random-direction launches'],
        (n, time) => {
          const seals = Math.min(cap, Math.floor(time / ms));
          return [seals, n + seals * per];
        },
      );
    }
    case 'skill_specific_stat_description_mode':
      return descriptionMode(setId, v, base);
  }
}

function descriptionMode(
  setId: string,
  mode: number,
  base: ComponentSource['base'],
): Equation | undefined {
  if (mode !== 1) {
    if (
      setId === 'ConvalescenceActivePlayer' &&
      mode === 30 &&
      base.display_this_skill_cooldown_does_not_recover_during_buff === 1
    ) {
      return equation(
        'paused-cooldown',
        'Convalescence, cooldown paused for the whole buff',
        'Add the buff time to the cooldown adjusted by recovery speed.',
        [amount('Buff lifetime (s)'), amount('Cooldown recovery factor', 0.001)],
        ['Ready after (s)'],
        (time, factor) => [time + mode / factor],
      );
    }
    if (setId === 'HeraldOfChayulaExplosionPlayer' && mode === 2) {
      const per = base.skill_deal_X_chaos_damage_per_decay_consumed;
      if (per === undefined || base.cannot_inflict_decay !== 1) return;
      return equation(
        'non-weapon-explosion',
        'Chaos explosion independent of the held weapon',
        'Multiply consumed Decay by the Chaos coefficient. Exclude all weapon damage.',
        [amount('Decay consumed')],
        ['Base Chaos damage'],
        (n) => [per * n],
      );
    }
    if (setId === 'VirtuousBarrierPlayer' && mode === 3) {
      return equation(
        'attribute-motes',
        'Maximum Motes for one attribute',
        'From three, add one per multi-attribute skill requiring it and two per single-attribute skill.',
        [
          count('Multi-attribute skills requiring this attribute'),
          count('Skills requiring only this attribute'),
        ],
        ['Maximum Motes'],
        (multiple, single) => [3 + multiple + 2 * single],
      );
    }
    if ((setId === 'CorpseBeetlesPlayer' || setId === 'BeetleSwarmPlayer') && mode === 2) {
      return equation(
        'beetles-per-corpse',
        'Corpse consumption before population limits',
        'Two Beetles emerge from each consumed corpse.',
        [count('Corpses consumed')],
        ['Beetles summoned'],
        (n) => [2 * n],
      );
    }
    if (setId === 'SummonSpiralingConspiracyPlayer' && mode === 30)
      return limit('Joining an initially empty flock', 30, 'Ravens in flock');
    if (setId === 'RighteousDescentPlayer' && mode === 3) {
      return equation(
        'fragment-reach',
        'Leap with one available Fragment of Divinity',
        'Consume one if the nearer of you or the targeted point is within three metres.',
        [
          amount('Distance from you (m)'),
          amount('Distance from target (m)'),
          count('Fragments available'),
        ],
        ['Remaining fragments', 'Leap empowered (1 = yes)'],
        (here, there, n) => {
          const consumes = Number(n > 0 && Math.min(here, there) <= 3);
          return [n - consumes, consumes];
        },
      );
    }
    return;
  }
  switch (setId) {
    case 'WyvernRendEmpoweredPlayer':
      return more('Empowered Rend area', 150, 'm²');
    case 'SkewerPlayer':
      return equation(
        'weakness-immunity',
        'After applying Weakness, until the target is Heavy Stunned',
        'Count attempted applications while immune separately from attempts after the Heavy Stun reset.',
        [count('Further attempts before reset'), count('Further attempts after reset')],
        ['Prevented applications', 'Next application possible (1 = yes)'],
        (before, after) => [before, Number(after > 0)],
      );
    case 'HeraldOfChayulaPlayer':
      return firstEvents('Attack killing blows excluding targets without Decay', 'Chaos explosion');
    case 'SummonFireDjinnPlayer':
      return equation(
        'djinn-strike',
        'Ruzhan’s Zealotry ready on first damaging skill',
        'Start the four-second cooldown at the first use. The second damaging use can trigger once it expires.',
        [amount('Delay until next damaging use (ms)')],
        ['Attacks over two uses', 'Remaining wait at second use (ms)'],
        (gap) => [gap >= 4000 ? 2 : 1, Math.max(0, 4000 - gap)],
      );
    case 'BladeVortexStormPlayer':
      return equation(
        'blade-inactivity',
        'No new blades created since the last gain',
        'After thirty seconds without creating blades, clear every surviving blade.',
        [count('Surviving blades before timeout'), interval],
        ['Remaining blades', 'Time to expiry (ms)'],
        (n, ms) => [ms < 30000 ? n : 0, Math.max(0, 30000 - ms)],
      );
    case 'TempestBellPlayer':
      return equation(
        'ancestral-eligibility',
        'Tempest Bell treated as a Strike for Ancestral Boost',
        'Match each eligible Bell use to at most one available Strike boost.',
        [count('Eligible Bell uses'), count('Available Strike boosts')],
        ['Boostable uses'],
        (n, boosts) => [Math.min(n, boosts)],
      );
    case 'CyclonePlayer':
      return equation(
        'channel-knockback',
        'Knockback immunity while channelling Cyclone',
        'Exclude the knockback distance that would occur during the channel.',
        [amount('Knockback before immunity (m)'), amount('Part during channel (m)')],
        ['Remaining knockback (m)'],
        (total, during) => (during <= total ? [total - during] : undefined),
      );
    case 'CobraLashPlayer':
      return equation(
        'poison-replacement',
        'First projectile hit against a non-Necrotic Poisoned target',
        'Replace existing eligible Poisons one for one. Other Poison sources cannot add stacks on this hit.',
        [count('Eligible non-Necrotic Poisons'), count('Existing Necrotic Poisons')],
        ['New Necrotic Poisons', 'Necrotic total before caps'],
        (regular, existing) => [regular, existing + regular],
      );
    case 'HeraldOfChayulaActivePlayer': {
      const depth = base.herald_of_chayula_active_maximum_proliferation_depth;
      if (!depth) return;
      return limit(
        'One linear path of subsequent explosions on distinct Decayed targets',
        depth,
        'Further explosions',
      );
    }
    case 'FragmentationRoundsFreezeShatterPlayer':
      return equation(
        'freeze-explosions',
        'One qualifying primary hit per frozen enemy',
        'Consume Freeze only on primary hits. Ignore frozen enemies hit exclusively by secondary explosions.',
        [count('Distinct frozen targets hit'), count('Secondary-only frozen targets')],
        ['Freezes consumed', 'New explosions'],
        (hits, secondary) => (secondary > hits ? undefined : [hits - secondary, hits - secondary]),
      );
    case 'ConcussiveTrapPlayer':
      return equation(
        'trap-consumption',
        'Affected targets with consumable Freeze or Ignite',
        'Count one icy blast per Freeze and one ember burst per Ignite, counting dual-ailment targets in both.',
        [count('Only frozen'), count('Only ignited'), count('Both')],
        ['Icy blasts', 'Ember bursts'],
        (cold, fire, both) => [cold + both, fire + both],
      );
    case 'HonourboundBladeEmpowermentPlayer':
      return equation(
        'effective-valour',
        'While Honourbound, for Valour-scaled effects only',
        'Count the maximum for scaling while retaining the actual pool for payment.',
        [amount('Actual Valour'), amount('Maximum Valour'), amount('Effect per Valour')],
        ['Effect at counted maximum', 'Increase over actual balance'],
        (current, max, per) => (current <= max ? [max * per, (max - current) * per] : undefined),
      );
    case 'BrinerotArcingLightningPlayer':
    case 'BrinerotLivingLightningZapPlayer':
    case 'MutewindTempestSnowballPlayer':
      return equation(
        'thrown-weapon',
        'Only the thrown weapon supplies this component’s weapon damage',
        'Select the thrown hand, then apply this part’s weapon damage effectiveness.',
        [
          amount('Main-hand damage'),
          amount('Off-hand damage'),
          yes('Off hand thrown'),
          amount('Weapon damage effectiveness (%)'),
        ],
        ['Weapon contribution'],
        (main, off, thrown, pct) => [((thrown ? off : main) * pct) / 100],
      );
    case 'ToxicDomainPlayer':
    case 'TriggeredPoisonSporesPustulePlayer':
      return equation(
        'one-pustule',
        'No more than one attachment on each enemy',
        'Count open targets before new attachments. Exclude already occupied targets.',
        [targetCount, count('Occupied targets'), count('Proposed attachments')],
        ['New attachments possible'],
        (targets, used, n) => (used > targets ? undefined : [Math.min(n, targets - used)]),
      );
    case 'PyromanticPactPlayer': {
      const per =
        base[
          'pyromantic_pact_all_damage_%_to_gain_as_fire_to_grant_to_non_channelling_spells_per_100_current_mana'
        ];
      const cost = base.pyromantic_pact_max_mana_permyriad_to_add_to_non_channelled_spell_mana_cost;
      if (per === undefined || cost === undefined) return;
      return equation(
        'high-mana',
        'Non-channelling spell before spending Mana and other modifiers',
        'At 65% Mana or above double both effects. Fire uses full hundreds of current Mana. Cost uses maximum Mana.',
        [amount('Current Mana'), amount('Maximum Mana', 1), amount('Eligible spell damage')],
        ['Extra Fire damage', 'Additional Mana before rounding'],
        (current, max, damage) => {
          if (current > max) return;
          const factor = current * 100 >= max * 65 ? 2 : 1;
          return [
            (damage * Math.floor(current / 100) * per * factor) / 100,
            (max * cost * factor) / 10000,
          ];
        },
      );
    }
    case 'MountedChargeExplosionPlayer': {
      const radius = base.active_skill_base_area_of_effect_radius;
      if (!radius) return;
      return equation(
        'charge-explosion',
        'Charge ending near an enemy or terrain',
        'When either end condition holds, check the target against the base explosion radius.',
        [yes('Near enemy'), yes('Near terrain'), amount('Distance to target (m)')],
        ['Explosions', 'Inside blast (1 = yes)'],
        (enemy, terrain, metres) => [
          Number(!!(enemy || terrain)),
          Number(!!(enemy || terrain) && metres * 10 <= radius),
        ],
      );
    }
    case 'FrostflameNovaColdHitPlayer':
      return equation(
        'ignite-pulses',
        'Cold hits up to but excluding the Ignite expiry',
        'Start at the supplied first hit delay and count hits spaced 500 ms apart in the open-ended window.',
        [amount('Ignite duration (ms)'), amount('First hit after (ms)')],
        ['Cold hit opportunities'],
        (duration, delay) => [Math.max(0, Math.ceil((duration - delay) / 500))],
      );
    case 'FulminationPlayer':
      return limit('Distinct target enemies hit by one Fulmination', 8, 'Enemies hit');
    case 'SummonSpiritOfNgamahuPlayer':
      return equation(
        'infusion-capacity',
        'Spirits of Ngamahu summoned from eligible Fire Spell hits',
        'Use maximum Fire Infusions as the simultaneous spirit limit.',
        [count('Maximum Fire Infusions'), count('Existing spirits'), count('Proposed summons')],
        ['New spirits without replacement'],
        (limit, active, n) => (active <= limit ? [Math.min(n, limit - active)] : undefined),
      );
    case 'ThrashingVinesPlayer':
      return speedInterval(
        'Cast speed modifiers apply to the per-target vine facing interval',
        base.thrashing_vines_base_retarget_frequency_ms,
      );
    case 'RainOfArrowsPlayer':
      return speedInterval(
        'Projectile speed modifies arrow landing frequency before the per-target hit gate',
        base.rain_of_arrows_delay_per_arrow,
      );
    case 'SnipersMarkPlayer':
      return equation(
        'rarity-charges',
        'Consumed Marks on distinct enemies',
        'Normal and magic grant one Frenzy Charge, rare two and unique three before the charge cap.',
        [count('Normal and magic'), count('Rare'), count('Unique')],
        ['Frenzy Charges generated'],
        (ordinary, rare, unique) => [ordinary + 2 * rare + 3 * unique],
      );
    case 'EmergencyReloadPlayer':
      return equation(
        'empowered-clip',
        'One clip after the reload',
        'Start with the maximum ammunition as the number of empowered bolts. Spend one per bolt fired.',
        [count('Clip capacity'), count('Bolts fired')],
        ['Empowered bolts fired', 'Remaining empowerment'],
        (cap, spent) => [Math.min(cap, spent), Math.max(0, cap - spent)],
      );
    case 'ExplosiveShotIgnitedExplosionPlayer':
      return equation(
        'one-secondary',
        'One target hit by secondary explosions from a single projectile explosion',
        'Limit the target to one secondary hit regardless of overlapping secondary areas.',
        [count('Overlapping secondary explosions'), amount('Damage per equal hit')],
        ['Allowed damage', 'Prevented hits'],
        (n, damage) => [n > 0 ? damage : 0, Math.max(0, n - 1)],
      );
    case 'BriarpatchPlayer':
      return equation(
        'overgrown-ground',
        'Thorny Ground while Overgrown for the full duration',
        'Multiply damage frequency by 1.5 and divide duration by the 0.5 expiry rate.',
        [amount('Initial damage frequency (/s)'), amount('Base duration (s)')],
        ['Modified frequency (/s)', 'Duration (s)'],
        (rate, duration) => [rate * 1.5, duration * 2],
      );
    case 'RedbladeForgeImpactExplosionPlayer':
    case 'RedbladeForgePlayer':
      return firstEvents('Strikes excluding those while Redblade-Forged is inactive', 'Flare');
    case 'TemporalRiftPlayer':
      return equation(
        'phased-reset',
        'Delayed damage on casting Temporal Rift',
        'Remove the Phased Form part only. Keep other delayed damage.',
        [amount('Total delayed damage'), amount('Delayed by Phased Form')],
        ['Still delayed'],
        (all, part) => (part <= all ? [all - part] : undefined),
      );
    case 'UnearthPlayer':
      return equation(
        'reviving-constructs',
        'Reviving minions dying with an eligible Unearth effect',
        'Each death can supply one construct. Apply remaining population space.',
        [count('Reviving minion deaths'), count('Open construct slots')],
        ['New constructs without replacement'],
        (n, slots) => [Math.min(n, slots)],
      );
    case 'VerisiumManifestationPlayer':
      return firstEvents('Hits excluding non-attacks', 'Manifest Rune');
    case 'ExplosiveTransmutationPlayer':
      return firstEvents(
        'Remnants encountered excluding those left uncollected',
        'Transmutation Explosion',
      );
    case 'WeaponmasterTriggeredBladePillarPlayer':
      return equation(
        'slam-blades',
        'One Slam with a known effective area',
        'One eruption per full 2.5 m². Limit to five per Slam before the simultaneous population limit.',
        [amount('Slam area (m²)')],
        ['Blade eruptions'],
        (area) => [Math.min(5, Math.floor(area / 2.5))],
      );
    case 'BladePlungePlayer':
    case 'EarthrendPlayer':
      return firstEvents(
        'Fissure ends excluding branches or other ineligible ends',
        'Buried Blade',
      );
    case 'StormhuntPlayer':
      return firstEvents('Releases excluding those outside Perfect Timing', 'Stormshroud');
    case 'CulturalBannerEzomytePlayer':
      return equation(
        'curse-requirements',
        'Socketed curses only, with all other requirements checked separately',
        'Waive the attribute deficit for the socketed curse alone. Preserve requirements of unrelated gems.',
        [
          count('Required attribute for curse'),
          count('Other requirement'),
          count('Available attribute'),
        ],
        ['Deficit waived', 'Remaining deficit'],
        (required, other, have) => [Math.max(0, required - have), Math.max(0, other - have)],
      );
  }
}
