import {
  amount,
  count,
  equation,
  increased,
  more,
  type ComponentSource,
  type Equation,
} from './rule.ts';

/** Exact stat-ID rules for projectile delivery, grenade and crossbow mechanics. */
export function resolveComponent(source: ComponentSource): Equation | undefined {
  const ids = source.ids,
    v = source.values;
  if (!ids.length || ids.length !== v.length || v.some((x) => !Number.isFinite(x))) return;
  const one = (id: string) => ids.length === 1 && ids[0]! === id;
  const pair = (...expected: string[]) =>
    ids.length === expected.length && expected.every((id, i) => ids[i] === id);
  const n = v[0]!;
  const nonnegInt = (x: number) => Number.isSafeInteger(x) && x >= 0;
  if (source.section.endsWith('quality') && pair('base_number_of_projectiles', 'base_skill_detonation_time') && source.base.base_skill_detonation_time !== undefined && (!Number.isFinite(source.base.base_skill_detonation_time) || source.base.base_skill_detonation_time < 0)) return;
  if (
    pair('base_number_of_projectiles', 'base_skill_detonation_time') &&
    nonnegInt(v[0]!) &&
    v[1]! >= 0
  )
    return equation(
      'projectile-and-detonation',
      'Selected skill: added projectiles and detonation delay',
      'Effective projectiles = base count + source addition; delay includes the matching base when available, in seconds',
      [count('Base projectiles per use')],
      ['Effective projectiles per use', source.section.endsWith('quality') && source.base.base_skill_detonation_time === undefined ? 'Detonation delay increment (s)' : 'Detonation delay (s)'],
      (base) => [base + v[0]!, ((source.section.endsWith('quality') ? source.base.base_skill_detonation_time ?? 0 : 0) + v[1]!) / 1000],
    );
  if (
    pair('base_number_of_projectiles', 'skill_can_fire_arrows') &&
    nonnegInt(v[0]!) &&
    v[1]! === 1 &&
    source.setId === 'BlazingVortexNovaPlayer'
  )
    return equation(
      'arrow-projectile-count',
      'Selected skill: arrow projectiles created by one use',
      'Copies produced = inbound projectiles × the source copy count; arrow flag must be true',
      [count('Projectiles fired into Vortex')],
      ['Copied projectiles'],
      (inbound) => [inbound * v[0]!],
    );
  if (
    pair('base_number_of_projectiles', 'skill_can_fire_arrows') &&
    nonnegInt(v[0]!) &&
    v[1]! === 1 &&
    ['SpiralVolleyPlayer', 'PerfectSquallSmallPlayer', 'TornadoShotNovaPlayer'].includes(
      source.setId,
    )
  )
    return equation(
      'arrow-projectile-count',
      `Selected skill (${source.setId}): total arrows fired`,
      'Total arrows = source arrows per use × uses; skill_can_fire_arrows flag is validated true',
      [count('Uses')],
      ['Arrows fired'],
      (uses) => [uses * v[0]!],
    );
  if (
    pair('base_number_of_projectiles', 'projectiles_nova') &&
    nonnegInt(v[0]!) &&
    v[1]! === 1 &&
    source.setId === 'ReleaseDartsPlayer'
  )
    return equation(
      'nova-projectile-count',
      'Selected skill: projectiles fired in a circle by one use',
      'Total projectiles = selected projectiles per use × uses; nova flag must be true',
      [count('Uses')],
      ['Projectiles fired in a circle'],
      (uses) => [uses * v[0]!],
    );
  if (
    pair(
      'base_number_of_projectiles',
      'skill_can_fire_arrows',
      'quality_display_base_number_of_projectiles_is_gem',
    ) &&
    nonnegInt(v[0]!) &&
    v[1]! === 1 &&
    v[2]! === 1
  )
    return equation(
      'arrow-projectile-count',
      'Selected skill: arrow projectiles created by one use',
      'Total arrows = selected arrows per use × uses; arrow and gem-display flags must both be true',
      [count('Uses')],
      ['Arrows fired'],
      (uses) => [uses * v[0]!],
    );
  if (
    pair('base_number_of_projectiles', 'quality_display_base_number_of_projectiles_is_gem') &&
    nonnegInt(v[0]!) &&
    v[1]! === 1
  )
    return equation(
      'projectile-count',
      'Selected skill: projectile count created by one use',
      'Total projectiles = selected projectiles per use × uses; gem-display flag must be true',
      [count('Uses')],
      ['Projectiles fired'],
      (uses) => [uses * v[0]!],
    );
  if (
    pair('base_number_of_crossbow_bolts', 'quality_display_base_number_of_crossbow_bolts_is_gem') &&
    nonnegInt(v[0]!) &&
    v[1]! === 1
  )
    if (source.setId === 'HailstormRoundsAmmoPlayer')
      return equation(
        'crossbow-storage-cap',
        'Hailstorm Rounds: total stored bolt capacity',
        'Full clips = floor(storage cap / clip size); leftover bolts = storage cap mod clip size',
        [count('Clip size', 1)],
        ['Full clips storable', 'Leftover stored bolts'],
        (clip) => [Math.floor(v[0]! / clip), v[0]! % clip],
      );
    else if (
      [
        'GalvanicRoundsAmmoPlayer',
        'ShockburstShardsAmmoPlayer',
        'PlasmaBlastAmmoPlayer',
        'RapidShotAmmoPlayer',
        'StormblastBoltsAmmoPlayer',
      ].includes(source.setId)
    )
      return equation(
        'crossbow-clip-size',
        'Selected crossbow skill: bolts loaded per clip',
        'Clips needed = ceiling(shots / clip size); final clip load = remaining shots after full clips',
        [count('Shots requested')],
        ['Clips needed', 'Bolts in final clip'],
        (shots) => (shots === 0 ? [0, 0] : [Math.ceil(shots / v[0]!), ((shots - 1) % v[0]!) + 1]),
      );
  if (
    one('base_number_of_crossbow_bolts') &&
    nonnegInt(n) &&
    [
      'ExplosiveShotAmmoPlayer',
      'GalvanicRoundsAmmoPlayer',
      'SiegeCascadeAmmoPlayer',
      'StormblastBoltsAmmoPlayer',
      'GlacialBoltAmmoPlayer',
      'ShockburstShardsAmmoPlayer',
      'PlasmaBlastAmmoPlayer',
      'RapidShotAmmoPlayer',
    ].includes(source.setId)
  ) {
    // A positive quality roll may still truncate to zero extra bolts.
    const base = source.section.endsWith('quality') ? source.base.base_number_of_crossbow_bolts : 0;
    if (base === undefined || !nonnegInt(base)) return;
    const clip = base + n;
    if (!Number.isSafeInteger(clip) || clip <= 0) return;
    return equation(
      'crossbow-clip-size',
      `Selected crossbow skill (${source.setId}): shots per clip`,
      `Use ${clip} bolts per clip including the selected adjustment. Round the number of clips up, counting only remaining shots in the last clip.`,
      [count('Shots requested')],
      ['Clips needed', 'Bolts in final clip'],
      (shots) => (shots === 0 ? [0, 0] : [Math.ceil(shots / clip), ((shots - 1) % clip) + 1]),
    );
  }
  if (
    one('base_number_of_crossbow_bolts') &&
    nonnegInt(n) &&
    [
      'ArmourPiercingBoltsAmmoPlayer',
      'PermafrostBoltsAmmoPlayer',
      'IceShardsAmmoPlayer',
      'UnloadAmmoPlayer',
      'IncendiaryShotAmmoPlayer',
      'GravenStakesAmmoPlayer',
      'HighVelocityRoundsAmmoPlayer',
      'FragmentationRoundsAmmoPlayer',
    ].includes(source.setId)
  )
    return equation(
      'crossbow-clip-size-addition',
      `Selected crossbow skill (${source.setId}): added bolts loaded per clip`,
      'Effective clip size = base clip size + source addition; clips needed = ceiling(shots / effective clip size)',
      [count('Base bolts per clip'), count('Shots requested')],
      ['Effective bolts per clip', 'Clips needed'],
      (base, shots) => {
        const clip = base + n;
        return clip > 0 ? [clip, Math.ceil(shots / clip)] : undefined;
      },
    );
  if (
    one('base_number_of_crossbow_bolts') &&
    nonnegInt(n) &&
    source.section === 'quality' &&
    source.setId === 'HailstormRoundsAmmoPlayer'
  )
    return equation(
      'crossbow-storage-addition',
      'Hailstorm Rounds quality: added stored bolt capacity',
      'Total storage = base storage + source addition; clips storable = floor(total storage / clip size)',
      [count('Base stored bolt capacity'), count('Bolts per clip', 1)],
      ['Total stored bolt capacity', 'Full clips storable'],
      (base, clip) => [base + n, Math.floor((base + n) / clip)],
    );
  if (one('number_of_chains') && nonnegInt(n))
    return equation(
      'effective-chain-count',
      'Selected projectile: effective chain attempts after its source bonus',
      'Effective chains = min(base chains + source additional chains, available subsequent targets)',
      [count('Base chain attempts'), count('Available subsequent targets')],
      ['Effective chain attempts'],
      (base, targets) => [Math.min(base + n, targets)],
    );
  if (one('number_of_additional_forks_base') && nonnegInt(n))
    return equation(
      'effective-fork-count',
      'Selected projectile: effective fork count after its source bonus',
      'Effective forks = min(base forks + source additional forks, available fork targets)',
      [count('Base forks'), count('Available fork targets')],
      ['Effective forks'],
      (base, targets) => [Math.min(base + n, targets)],
    );
  if (one('projectile_base_number_of_targets_to_pierce') && nonnegInt(n))
    return equation(
      'effective-pierce-count',
      'Selected projectile: targets pierced up to its source pierce count',
      'Targets pierced = min(selected pierce count, eligible targets on path)',
      [count('Eligible targets on path')],
      ['Targets pierced'],
      (targets) => [Math.min(n, targets)],
    );
  if (one('projectile_number_to_split') && nonnegInt(n))
    return equation(
      'effective-split-target-count',
      'Selected projectile: split targets after its source bonus',
      'Split targets = min(base split targets + source additional targets, available eligible targets)',
      [count('Base split targets'), count('Available eligible targets')],
      ['Split targets'],
      (base, targets) => [Math.min(base + n, targets)],
    );
  const counts: Record<string, [string, string, string]> = {
    base_number_of_allowed_bone_storm_projectiles: [
      'projectile-cap',
      'Selected skill: Bone Storm projectile cap',
      'Maximum projectiles',
    ],
    maximum_number_of_crossbow_heat_stacks: [
      'heat-cap',
      'Selected crossbow: maximum Heat stacks',
      'Maximum Heat stacks',
    ],
    stormblast_bolts_maximum_active_bolt_count: [
      'active-bolt-cap',
      'Selected crossbow: active bolt cap',
      'Maximum active bolts',
    ],
    detonating_arrow_max_number_of_stages: [
      'stage-cap',
      'Selected skill: maximum stages',
      'Maximum stages',
    ],
    number_of_vine_arrow_pod_allowed: [
      'plant-cap',
      'Selected skill: plant limit',
      'Maximum plants',
    ],
  };
  for (const [id, [op, scope, output]] of Object.entries(counts))
    if (one(id) && nonnegInt(n))
      return equation(
        op,
        scope,
        `Allowed count = min(requested count, source cap (${n}))`,
        [count(`Requested ${output.toLowerCase()}`)],
        [output],
        (requested) => [Math.min(requested, n)],
      );
  const increasedIds: Record<string, [string, string]> = {
    'base_projectile_speed_+%': [
      'Selected projectile: projectile speed increase',
      'projectile speed',
    ],
    'multishot_empowered_projectile_speed_+%': [
      'Empowered selected skill: projectile speed increase',
      'projectile speed',
    ],
    'rain_of_arrows_arrow_speed_+%': [
      'Selected Rain of Arrows: arrow fall speed increase',
      'arrow fall speed',
    ],
    'reload_speed_+%': ['Supported crossbow skill: reload speed increase', 'reload speed'],
    'grenade_skill_cooldown_speed_+%': [
      'Supported grenade skill: cooldown recovery rate increase',
      'cooldown recovery rate',
    ],
  };
  for (const [id, [scope, unit]] of Object.entries(increasedIds))
    if (one(id)) return increased(scope, n, unit);
  if (one('active_skill_reload_speed_+%_final'))
    return n >= -100
      ? more('Selected crossbow skill: reload speed modifier', n, 'reload speed')
      : undefined;
  const moreIds: Record<string, [string, string]> = {
    'active_skill_projectile_damage_+%_final_if_pierced_enemy': [
      'Selected projectile: damage after piercing an enemy',
      'projectile damage',
    ],
    'emergency_reload_damage_+%_final': [
      'Crossbow skill while Emergency Reload buff applies: damage',
      'damage',
    ],
    'tornado_shot_projectile_damage_+%_final': [
      'Tornado Shot copied projectile: damage modifier',
      'damage',
    ],
    'empower_barrage_damage_-%_final_with_repeated_projectiles': [
      'Empowered Barrage repeated projectile: damage modifier',
      'damage',
    ],
    'support_spectral_arrows_damage_+%_final_with_non_spectral_projectiles': [
      'Supported skill when fired without Spectral Projectiles: damage',
      'damage',
    ],
    'support_spectral_arrows_damage_+%_final_with_spectral_projectiles': [
      'Supported skill when fired from Spectral Projectiles: damage',
      'damage',
    ],
    'support_double_barrel_crossbow_reload_speed_-%_final': [
      'Supported crossbow skill: Double Barrel reload speed penalty',
      'reload speed',
    ],
    'support_ammo_conservation_crossbow_reload_speed_+%_final': [
      'Supported crossbow skill: Ammo Conservation reload speed penalty',
      'reload speed',
    ],
    'support_auto_shotgun_reload_speed_+%_final': [
      'Supported crossbow skill: Auto Shotgun reload speed penalty',
      'reload speed',
    ],
  };
  for (const [id, [scope, unit]] of Object.entries(moreIds))
    if (one(id)) return more(scope, id.includes('-%_') ? -n : n, unit);
  if (one('support_double_barrel_number_of_crossbow_bolts_+') && nonnegInt(n))
    return equation(
      'crossbow-clip-bolts',
      'Supported crossbow with Double Barrel: loaded bolts per clip',
      'Loaded bolts = base clip size + Double Barrel bolt addition',
      [count('Base bolts loaded per clip')],
      ['Bolts loaded per clip'],
      (base) => [base + n],
    );
  if (one('shearing_bolts_number_of_empowered_attacks') && nonnegInt(n))
    return equation(
      'shearing-empowered-attack-count',
      'Selected skill: attacks empowered by Shearing Bolts',
      'Empowered attacks = min(available subsequent attacks, source empowerment count)',
      [count('Available subsequent attacks')],
      ['Empowered attacks'],
      (attacks) => [Math.min(attacks, n)],
    );
  if (one('number_of_additional_projectiles') && nonnegInt(n))
    return equation(
      'supported-projectile-count',
      'Supported skill: effective projectiles per use',
      'Effective projectiles = base projectiles + supported additional projectiles',
      [count('Base projectiles per use')],
      ['Projectiles per use'],
      (base) => [base + n],
    );
  if (one('spell_skills_fire_2_additional_projectiles_final_chance_%') && n >= 0 && n <= 100)
    return equation(
      'expected-projectile-count',
      'Selected spell: expected extra projectiles from this chance stat',
      'Expected extras = casts × chance / 100 × 2 projectiles; expectation is not a per-cast guarantee',
      [count('Casts')],
      ['Expected additional projectiles'],
      (casts) => [((casts * n) / 100) * 2],
    );
  if (one('spell_skill_%_chance_to_fire_8_additional_projectiles_in_nova') && n >= 0 && n <= 100)
    return equation(
      'expected-projectile-count',
      'Selected spell: expected extra circle projectiles from this chance stat',
      'Expected extras = casts × chance / 100 × 8 projectiles; expectation is not a per-cast guarantee',
      [count('Casts')],
      ['Expected additional projectiles'],
      (casts) => [((casts * n) / 100) * 8],
    );
  if (one('projectile_return_%_chance') && n >= 0 && n <= 100)
    return equation(
      'projectile-return-expectation',
      'Selected projectile: expected returns from the source return chance',
      'Expected returning projectiles = fired projectiles × chance / 100',
      [count('Projectiles fired')],
      ['Expected returning projectiles'],
      (fired) => [(fired * n) / 100],
    );
  if (
    one('surpassing_chance_%_to_gain_x_scrap_part_remnants_on_grenade_or_trap_detonation') &&
    n >= 0
  )
    return equation(
      'surpassing-remnant-count',
      'Your Grenades or Traps when they Detonate: Scrap Part Remnants',
      'Surpassing chance produces floor(chance/100) guaranteed remnants plus a fractional chance for one more; expected remnants = detonations × chance/100. Surpassing chance can exceed 100% ([PoE2 Wiki](https://www.poe2wiki.net/wiki/Chance_can_Surpass_100%25)).',
      [count('Grenade or Trap detonations')],
      ['Guaranteed remnants', 'Expected total remnants'],
      (detonations) => {
        const guaranteedEach = Math.floor(n / 100),
          fractional = (n % 100) / 100;
        return [detonations * guaranteedEach, detonations * (guaranteedEach + fractional)];
      },
    );
  if (one('crossbow_attack_%_chance_to_not_consume_ammo') && n >= 0 && n <= 100)
    return equation(
      'expected-ammo-saving',
      'Supported crossbow attacks: expected ammunition saved',
      'Expected bolts saved = attacks × chance / 100; this is an average, not a per-shot guarantee',
      [count('Attacks')],
      ['Expected bolts saved'],
      (attacks) => [(attacks * n) / 100],
    );
  if (one('grenade_skill_%_chance_to_explode_twice') && n >= 0 && n <= 100)
    return equation(
      'expected-grenade-activations',
      'Supported grenade: expected activations including the second activation chance',
      'Expected activations = grenades × (1 + chance / 100)',
      [count('Grenades fired')],
      ['Expected activations'],
      (grenades) => [grenades * (1 + n / 100)],
    );
  if (one('chance_to_load_a_bolt_on_killing_an_enemy_%') && n >= 0 && n <= 100)
    return equation(
      'expected-kill-reload',
      'Supported skill kills: expected bolts loaded into each eligible crossbow skill',
      'Expected bolts per eligible skill = killing blows × chance / 100',
      [count('Killing blows')],
      ['Expected bolts loaded per eligible skill'],
      (kills) => [(kills * n) / 100],
    );
  if (one('crossbow_load_x_bolts_on_dodge') && nonnegInt(n))
    return equation(
      'dodge-reload',
      'Supported crossbow skill: bolts loaded on Dodge',
      'Bolts loaded per Dodge = selected source value',
      [count('Dodges')],
      ['Bolts loaded'],
      (dodges) => [dodges * n],
    );
  if (one('base_grenade_limit') && nonnegInt(n))
    return equation(
      'grenade-cap',
      'Supported grenade skill: maximum active Grenades',
      'Active grenade count = min(requested active grenades, selected limit)',
      [count('Requested active grenades')],
      ['Allowed active grenades'],
      (requested) => [Math.min(requested, n)],
    );
  if (one('crossbow_barrage_uses_manual_cooldown_each_time') && n === 1)
    return equation(
      'barrage-cooldown-use-consumption',
      'Crossbow Barrage: cooldown uses spent by fired projectiles',
      'Cooldown uses spent = projectiles fired (one use per projectile)',
      [count('Projectiles fired')],
      ['Cooldown uses spent'],
      (projectiles) => [projectiles],
    );
  if (one('projectiles_return') && n === 1)
    return equation(
      'projectile-returns',
      'Selected projectile: travel behavior',
      'Each projectile in this selected component returns to its source; report the projectile count as the number returning',
      [count('Projectiles fired')],
      ['Projectiles returning'],
      (projectiles) => [projectiles],
    );
  if (
    one('support_called_shots_additional_projectiles_when_matching_indicated_direction') &&
    nonnegInt(n)
  )
    return equation(
      'directional-projectile-addition',
      'Supported skill when attacking in the indicated direction',
      'Effective projectiles = base projectiles + source addition while indicated-direction condition is met',
      [count('Base projectiles per use')],
      ['Projectiles per use'],
      (base) => [base + n],
    );
  if (one('skill_additional_projectiles_per_seal_broken') && nonnegInt(n))
    return equation(
      'projectiles-per-seal',
      'Supported skill when breaking seals',
      'Additional projectiles = seals broken × selected projectiles-per-seal stat',
      [count('Seals broken')],
      ['Additional projectiles'],
      (seals) => [seals * n],
    );
  if (
    one('spell_skill_%_chance_to_fire_8_additional_projectiles_in_nova_per_wildshard_stack') &&
    n >= 0 &&
    n <= 100
  )
    return equation(
      'wildshard-nova-projectile-expectation',
      'Supported spell per Wildshard stack',
      'Expected additional projectiles = stacks × chance / 100 × 8; Wildshards are consumed when the circle fires',
      [count('Wildshard stacks')],
      ['Expected additional projectiles'],
      (stacks) => [((stacks * n) / 100) * 8],
    );
  if (
    pair(
      'support_randomise_lower_projectile_speed_+%_final',
      'support_randomise_higher_projectile_speed_+%_final',
    ) &&
    v[0]! >= -100 &&
    v[1]! >= -100
  )
    return equation(
      'random-projectile-speed-range',
      'Skills triggered by supported skills: randomized projectile speed',
      'Speed range endpoints = base speed × (1 + lower/100) and base speed × (1 + upper/100); no distribution mean is inferred',
      [amount('Unmodified projectile speed')],
      ['Minimum speed', 'Maximum speed'],
      (base) => [base * (1 + v[0]! / 100), base * (1 + v[1]! / 100)],
    );
  if (one('support_spectral_arrows_delay_between_projectiles_ms') && n > 0)
    return equation(
      'spectral-projectile-interval',
      'Supported Spectral Stagger Shot: interval between Spectral Projectiles',
      'Projectiles in a finite window = floor(window milliseconds / source interval milliseconds)',
      [amount('Window (s)')],
      ['Projectiles in window'],
      (seconds) => [Math.floor((seconds * 1000) / n)],
    );
  if (one('support_dominus_grasp_chain_count_+%_final') && n >= -100)
    return equation(
      'more-chains',
      'Supported skill: chain count modifier from Piety’s Mercy',
      'Modified chain count = base chains × (1 + other net increases/100) × (1 + this more/100)',
      [count('Base chains'), amount('Other net chain increases (%)', -Number.MAX_SAFE_INTEGER)],
      ['Modified chain count'],
      (base, other) => (other >= -100 ? [base * (1 + other / 100) * (1 + n / 100)] : undefined),
    );
  if (one('support_static_charge_X_chains_per_40_charge') && nonnegInt(n))
    return equation(
      'chains-per-charge',
      'Supported skill when consuming Voltaic Charge',
      'Additional chains = floor(charge consumed / 40) × chains per 40 charge',
      [count('Voltaic Charge consumed')],
      ['Additional chains'],
      (charge) => [Math.floor(charge / 40) * n],
    );
  if (one('explosive_concoction_number_of_secondary_projectiles') && nonnegInt(n) &&
    ['ExplosiveConcoctionSecondPlayer', 'ExplosiveConcoctionPlayer'].includes(source.setId)) {
    const base = source.base.explosive_concoction_number_of_secondary_projectiles;
    if (source.section === 'quality' && base === undefined)
      return equation('ignited-target-projectile-cap', 'Explosive Concoction scenario using an entered base cap',
        'The child base cap is not present on this set; scenario projectiles = min(Ignited enemies, entered pre-quality cap + quality bonus).',
        [count('Assumed pre-quality projectile cap'), count('Ignited enemies')], ['Scenario projectiles with entered base cap'],
        (enteredBase, enemies) => [Math.min(enemies, enteredBase + n)]);
    const cap = source.section === 'quality' ? (base ?? 0) + n : n;
    if (!nonnegInt(cap)) return;
    return equation('ignited-target-projectile-cap', 'Explosive Concoction secondary throw at Ignited enemies',
      'Additional projectiles = min(Ignited enemies, base cap plus quality bonus)',
      [count('Ignited enemies')], ['Additional projectiles'], (enemies) => [Math.min(enemies, cap)]);
  }
  if (
    one('number_of_additional_chains_to_add_after_hitting_the_first_poisoned_target') &&
    nonnegInt(n) &&
    source.setId === 'CobraLashPlayer'
  )
    return equation(
      'poisoned-target-chains',
      'Cobra Lash after first hitting a Poisoned target',
      'Effective chains = min(base chains + the conditional source bonus, subsequent targets available)',
      [
        count('Base chain attempts'),
        count('Subsequent targets available after the Poisoned target'),
      ],
      ['Effective additional chains'],
      (base, targets) => [Math.min(base + n, targets)],
    );
  if (
    one('base_number_of_projectiles') &&
    source.section === 'alternate-quality' &&
    [
      'StormcallerArrowBoltPlayer',
      'StormcallerArrowPlayer',
      'StormLanceBeamPlayer',
      'StormLanceDetonatedBeamPlayer',
      'StormLanceInfusedPlayer',
      'StormLancePlayer',
      'SparkPlayer',
      'SummonSkeletalArsonistsPlayer',
      'PlasmaBlastExplosionPlayer',
      'PlasmaBlastPlayer',
      'MoltenBlastSecondaryPlayer',
      'MoltenBlastPlayer',
      'ExplosiveGrenadePlayer',
      'ChargedSlashReadyStanceBeamPlayer',
      'ChargedSlashReadyStancePlayer',
      'ChargedSlashPlayer',
    ].includes(source.setId) &&
    n >= 0
  )
    return equation(
      'effective-additional-projectiles',
      `Selected skill (${source.setId}): total alternate-quality projectiles`,
      'Per-use projectiles = base projectiles + selected alternate-quality addition; total = per-use count × uses',
      [count('Base projectiles per use'), count('Uses')],
      ['Total projectiles'],
      (base, uses) => [(base + n) * uses],
    );
  if (
    one('base_number_of_projectiles') &&
    source.section === 'alternate-quality' &&
    source.setId === 'StaggeringPalmProjectilePlayer' &&
    n >= 0
  )
    return equation(
      'effective-additional-projectiles',
      'Staggering Palm projectile: alternate-quality total projectiles',
      'Per-use projectiles = base projectiles + selected addition; total = per-use count × uses',
      [count('Base projectiles per use'), count('Uses')],
      ['Total projectiles'],
      (base, uses) => [(base + n) * uses],
    );
  if (
    one('base_number_of_projectiles') &&
    source.section === 'alternate-quality' &&
    ['IncendiaryShotConePlayer', 'IncendiaryShotPlayer'].includes(source.setId) &&
    n >= 0
  )
    return equation(
      'fragment-count',
      'Incendiary Shot: total fragments fired',
      'Total fragments = selected fragments per shot × shots fired',
      [count('Shots fired')],
      ['Fragments fired'],
      (shots) => [shots * n],
    );
  if (
    one('base_number_of_projectiles') &&
    source.section === 'alternate-quality' &&
    source.setId === 'SparkColdInfusedPlayer' &&
    n >= 0
  )
    return equation(
      'circle-projectile-count',
      'Cold Infused Spark: projectiles fired in a circle',
      'Total projectiles = selected projectiles per use × casts',
      [count('Casts')],
      ['Projectiles fired in a circle'],
      (casts) => [casts * n],
    );
  if (
    one('blazing_cluster_maximum_number_of_projectiles_allowed') &&
    nonnegInt(n) &&
    ['EmberFusilladePlayer', 'ScatteringCalamityPlayer'].includes(source.setId)
  )
    return equation(
      'accumulation-cap',
      `Selected skill (${source.setId}): maximum accumulated projectile-like objects`,
      'Accumulated count = min(requested count, selected maximum)',
      [count('Requested accumulated count')],
      ['Allowed accumulated count'],
      (requested) => [Math.min(requested, n)],
    );
  if (
    one('maximum_sword_assault_projectiles') &&
    nonnegInt(n) &&
    source.setId === 'SeethingMetalReservationPlayer'
  )
    return equation(
      'floating-sword-cap',
      'Seething Metal: maximum floating swords',
      'Floating swords allowed = min(requested swords, selected maximum)',
      [count('Requested floating swords')],
      ['Allowed floating swords'],
      (requested) => [Math.min(requested, n)],
    );
  if (
    one('number_of_additional_chains_when_ambushing') &&
    nonnegInt(n) &&
    source.setId === 'CobraLashPlayer'
  )
    return equation(
      'ambush-chain-count',
      'Cobra Lash while Ambushing: additional chains',
      'Effective chains = min(base chains + Ambush bonus, subsequent targets available)',
      [count('Base chain attempts'), count('Subsequent targets available')],
      ['Effective chain attempts'],
      (base, targets) => [Math.min(base + n, targets)],
    );
  if (
    pair(
      'flame_wall_minimum_added_lightning_damage_to_add_to_projectile',
      'flame_wall_maximum_added_lightning_damage_to_add_to_projectile',
    ) &&
    v[0]! >= 0 &&
    v[1]! >= v[0]!
  )
    return equation(
      'infused-wall-added-damage',
      'Projectile after passing through Flame Wall while Infused',
      'Total added damage range = per-projectile source range × eligible projectiles',
      [count('Projectiles passing through Infused wall')],
      ['Total added Lightning Damage minimum', 'Total added Lightning Damage maximum'],
      (projectiles) => [projectiles * v[0]!, projectiles * v[1]!],
    );
  if (one('arc_chains_gained_from_infusion_consumption') && nonnegInt(n))
    return equation(
      'infusion-chain-addition',
      'Arc when consuming Lightning Infusion',
      'Effective chains = min(base chains + source chain addition, available subsequent targets)',
      [count('Base chain attempts'), count('Available subsequent targets')],
      ['Effective chain attempts'],
      (base, targets) => [Math.min(base + n, targets)],
    );
  if (
    one('base_maximum_active_block_distance_for_non_projectiles') &&
    n >= 0 &&
    [
      'RedirectionPlayer',
      'DuplicityPlayer',
      'ParrySwordTwoHandPlayer',
      'ParrySwordPlayer',
      'ParryQuarterstaff',
      'ParryDashPlayer',
      'ParryPlayer',
    ].includes(source.setId)
  )
    return equation(
      'non-projectile-block-distance',
      `Selected active block skill (${source.setId})`,
      'Block is in range when target distance ≤ source distance decimetres / 10 metres',
      [amount('Target distance (m)')],
      ['Can block (0/1)'],
      (distance) => [distance <= n / 10 ? 1 : 0],
    );
  if (
    one('base_maximum_active_block_distance_for_projectiles') &&
    n >= 0 &&
    [
      'RedirectionPlayer',
      'ParrySwordTwoHandPlayer',
      'ParrySwordPlayer',
      'ParryQuarterstaff',
      'ParryDaggerPlayer',
      'ParryDashPlayer',
      'ParryPlayer',
      'DuplicityPlayer',
    ].includes(source.setId)
  )
    return equation(
      'projectile-block-distance',
      `Selected active block skill (${source.setId}): maximum projectile block distance`,
      'Projectile block is in range when enemy distance ≤ source distance decimetres / 10 metres',
      [amount('Enemy distance (m)')],
      ['Can block projectile (0/1)'],
      (distance) => [distance <= n / 10 ? 1 : 0],
    );
  if (
    one('base_maximum_active_block_distance_for_non_projectiles') &&
    n >= 0 &&
    source.setId === 'ParryDaggerPlayer'
  )
    return equation(
      'non-projectile-block-distance',
      'Parry Dagger: maximum non-projectile block distance',
      'Block is in range when target distance ≤ source distance decimetres / 10 metres',
      [amount('Target distance (m)')],
      ['Can block (0/1)'],
      (distance) => [distance <= n / 10 ? 1 : 0],
    );
  if (one('projectile_chain_from_terrain_chance_%') && n >= 0 && n <= 100)
    return equation(
      'terrain-chain-probability',
      'Selected projectile on collision with terrain',
      'Chance = selected percentage / 100; expected additional chains per terrain collision equal that probability',
      [count('Terrain collisions')],
      ['Expected additional chains'],
      (collisions) => [(collisions * n) / 100],
    );
  if (one('projectile_chance_to_chain_1_extra_time_from_terrain_%') && n >= 0 && n <= 100)
    return equation(
      'terrain-chain-probability',
      'Supported projectile after colliding with terrain',
      'Expected additional chains = terrain collisions × chance / 100',
      [count('Terrain collisions')],
      ['Expected additional chains'],
      (collisions) => [(collisions * n) / 100],
    );
  if (one('number_of_poisonbloom_arrow_bloom_allowed') && nonnegInt(n))
    return equation(
      'poisonbloom-cap',
      'Toxic Growth: maximum active pustules',
      'Active pustules = min(requested pustules, selected limit)',
      [count('Requested active pustules')],
      ['Allowed active pustules'],
      (requested) => [Math.min(requested, n)],
    );
  if (one('rain_of_arrows_projectile_count_multiplier_per_frenzy_charge') && n >= -100)
    return more('Rain of Arrows when a Frenzy Charge is consumed', n, 'arrow count');
  if (one('spiral_volley_damage_+%_final_per_frenzy_charge_consumed') && n >= -100)
    return equation(
      'damage-per-frenzy-charge',
      'Spiral Volley per Frenzy Charge consumed',
      'Modified damage = eligible damage × (1 + percent per charge × consumed charges / 100)',
      [amount('Eligible damage'), count('Frenzy Charges consumed')],
      ['Modified damage'],
      (base, charges) => (n * charges >= -100 ? [base * (1 + (n * charges) / 100)] : undefined),
    );
  if (one('spiral_volley_damage_+%_final_when_frenzy_charges_consumed') && n >= -100)
    return more('Spiral Volley when at least one Frenzy Charge is consumed', n, 'damage');
  if (one('spiral_volley_X_chains_per_frenzy_charge_consumed') && nonnegInt(n))
    return equation(
      'chains-per-charge',
      'Spiral Volley per Frenzy Charge consumed',
      'Additional chains = consumed Frenzy Charges × chains per charge',
      [count('Frenzy Charges consumed')],
      ['Additional chains'],
      (charges) => [charges * n],
    );
  if (one('firestorm_improved_bolts_per_chill_consumed') && nonnegInt(n))
    return equation(
      'improved-bolts-per-chill',
      'Ice Storm: improved bolts from Chill consumed',
      'Improved bolts = Chill consumed × bolts per Chill',
      [count('Chill consumed')],
      ['Improved bolts'],
      (chill) => [chill * n],
    );
  if (one('firestorm_improved_bolts_per_monster_power_of_freeze_consumed') && nonnegInt(n))
    return equation(
      'improved-bolts-per-freeze-power',
      'Ice Storm: improved bolts from Freeze power consumed',
      'Improved bolts = consumed Freeze power × bolts per power',
      [count('Freeze power consumed')],
      ['Improved bolts'],
      (power) => [power * n],
    );
  if (one('lightning_strike_base_number_of_projectiles_per_power_charge') && nonnegInt(n))
    return equation(
      'projectiles-per-charge',
      'Falling Thunder projectile: projectiles per Power Charge consumed',
      'Projectiles = Power Charges consumed × projectiles per charge',
      [count('Power Charges consumed')],
      ['Projectiles'],
      (charges) => [charges * n],
    );
  if (one('num_additional_projectiles_per_darkness_consumed') && nonnegInt(n))
    return equation(
      'projectiles-per-darkness',
      'Whirling Blades while Ambushing: additional projectiles from Darkness expended',
      'Additional projectiles = Darkness expended × projectiles per Darkness',
      [count('Darkness expended')],
      ['Additional projectiles'],
      (darkness) => [darkness * n],
    );
  if (one('rain_of_arrows_delay_per_arrow') && n > 0)
    return equation(
      'arrow-fall-interval',
      'Rain of Arrows: interval between falling arrows',
      'Arrows landing in a finite window = floor(window milliseconds / source interval milliseconds)',
      [amount('Window (s)')],
      ['Arrows landed'],
      (seconds) => [Math.floor((seconds * 1000) / n)],
    );
  if (one('base_number_of_arrow_rains_allowed') && nonnegInt(n))
    return equation(
      'active-arrow-rain-cap',
      'Rain of Arrows: maximum simultaneous arrow rains',
      'Active arrow rains = min(requested rains, selected limit)',
      [count('Requested active arrow rains')],
      ['Allowed active arrow rains'],
      (requested) => [Math.min(requested, n)],
    );
  if (one('lightning_rod_number_of_chains_allowed') && nonnegInt(n))
    return equation(
      'lightning-rod-chain-cap',
      'Shockchain Arrow: chain count before the arrow disappears',
      'Effective chains before disappearance = min(source chain cap, available subsequent targets)',
      [count('Available subsequent targets')],
      ['Chains before disappearance'],
      (targets) => [Math.min(n, targets)],
    );
  if (one('permafrost_shard_limit') && nonnegInt(n))
    return equation(
      'active-shard-cap',
      'Ice Shards: maximum active shards',
      'Active shards = min(requested active shards, selected limit)',
      [count('Requested active shards')],
      ['Allowed active shards'],
      (requested) => [Math.min(requested, n)],
    );
  if (one('unleash_blizzard_number_of_bolts') && nonnegInt(n))
    return equation(
      'hailstorm-projectile-count',
      'Apocalypse Cold: Hailstorm ice chunks created',
      'Ice chunks created = selected chunks per Hailstorm × uses',
      [count('Hailstorm uses')],
      ['Ice chunks created'],
      (uses) => [uses * n],
    );
  if (one('tornado_shot_projectile_range') && n >= 0)
    return equation(
      'projectile-range',
      'Tornado Shot copied projectiles: maximum travel distance',
      'Travel distance is min(projectile speed × flight time, source maximum distance); range value is decimetres / 10 metres',
      [amount('Projectile speed (m/s)'), amount('Flight time (s)')],
      ['Travel distance (m)'],
      (speed, time) => [Math.min(speed * time, n / 10)],
    );
  if (one('shield_throw_additional_flight_time_per_chain_ms') && n >= 0)
    return equation(
      'flight-time-per-chain',
      'Shield Throw: added flight time per additional chain',
      'Added flight time = additional chains × source milliseconds / 1000',
      [count('Additional chains')],
      ['Added flight time (s)'],
      (chains) => [(chains * n) / 1000],
    );
  if (
    one('enemies_within_x_units_avoid_your_projectiles') &&
    n >= 0 &&
    source.setId === 'SupportProjectileAccelerationPlayerTwo'
  )
    return equation(
      'minimum-projectile-travel-distance',
      'Supported projectile before it can collide with targets',
      'Minimum travel distance = source decimetres / 10 metres; earliest collision time = distance / speed',
      [amount('Target distance (m)'), amount('Projectile speed (m/s)')],
      ['Can collide (0/1)', 'Earliest collision time (s)'],
      (distance, speed) => (speed > 0 ? [distance >= n / 10 ? 1 : 0, n / 10 / speed] : undefined),
    );
  if (one('shield_throw_projectile_speed_modifiers_apply_inversely_to_flight_time') && n === 1)
    return equation(
      'inverse-flight-time-speed',
      'Shield Throw: projectile speed modifier applied inversely to total flight time',
      'Modified flight time = base flight time / (1 + projectile speed modifier / 100)',
      [amount('Base flight time (s)'), amount('Net projectile speed modifier (%)', -99.999)],
      ['Modified flight time (s)'],
      (base, speed) => [base / (1 + speed / 100)],
    );
  if (one('shockburst_shards_pulse_area_of_effect_+%_final_per_source_hit_count') && n >= -100)
    return equation(
      'pulse-area-per-merged-fragment',
      'Shockburst Shards pulse: area of effect per merged fragment',
      'Area = eligible area × (1 + percent per merged fragment × count / 100)',
      [amount('Eligible area'), count('Merged fragments')],
      ['Modified area'],
      (area, fragments) =>
        n * fragments >= -100 ? [area * (1 + (n * fragments) / 100)] : undefined,
    );
  if (
    one('shockchain_arrow_X_additional_chains_on_first_hitting_shocked_or_electrocuted_enemy') &&
    nonnegInt(n)
  )
    return equation(
      'conditional-chain-addition',
      'Shockchain Arrow after first hitting a Shocked or Electrocuted enemy',
      'Effective chains = min(base chain attempts + conditional bonus, available subsequent targets)',
      [
        count('Base chain attempts'),
        count('Available subsequent targets after first qualifying hit'),
      ],
      ['Effective chains'],
      (base, targets) => [Math.min(base + n, targets)],
    );
  if (
    one('volcano_initial_explosion_number_of_additional_projectiles_per_additional_stage') &&
    nonnegInt(n)
  )
    return equation(
      'projectiles-per-stage',
      'Volcano initial eruption: additional projectiles per additional Stage',
      'Additional projectiles = additional stages × projectiles per stage',
      [count('Additional stages')],
      ['Additional projectiles'],
      (stages) => [stages * n],
    );
  if (one('firestorm_bolt_frequency_+%_if_consumed_fire_infusion') && n >= -100)
    return increased(
      'Firestorm after consuming Fire Infusion: bolt frequency increase',
      n,
      'bolt rate',
    );
  if (
    one('support_chain_reaction_damage_+%_final_per_trap_in_stealth_trigger_sequence') &&
    n >= -100
  )
    return equation(
      'trap-sequence-damage',
      'Supported trap when leaving Stealth: damage per prior Trap triggered in the sequence',
      'Modified damage = eligible damage × (1 + percent per previous Trap × previous Traps / 100)',
      [amount('Eligible trap damage'), count('Previous Traps triggered in sequence')],
      ['Modified trap damage'],
      (base, traps) => (n * traps >= -100 ? [base * (1 + (n * traps) / 100)] : undefined),
    );
  if (one('chaining_range_+%'))
    return increased('Selected skill: chain range increase', n, 'chain range');
  if (one('electrocuting_arrow_damage_taken_+%') && source.setId === 'ElectrocutingArrowPlayer')
    return increased(
      'Targets with attached Electrocuting Arrow Rods: damage taken increase',
      n,
      'damage taken',
    );
  if (
    one('skill_damage_+%_final_per_chain_from_skill_specific_stat') &&
    source.setId === 'RollingMagmaPlayer' &&
    source.section === 'quality' &&
    n >= -100
  )
    return equation(
      'rolling-magma-damage-per-chain',
      'Rolling Magma per chain',
      'Modified damage = eligible damage × (1 + source more percent × chains / 100)',
      [amount('Eligible damage'), count('Chains')],
      ['Modified damage'],
      (base, chains) => (n * chains >= -100 ? [base * (1 + (n * chains) / 100)] : undefined),
    );
  if (
    one('pestilent_volley_explosion_radius_+_if_target_poisoned') &&
    [
      'PestilentVolleyGasExplosionPlayer',
      'PestilentVolleyGasDegenPlayer',
      'PestilentVolleyPlayer',
    ].includes(source.setId) &&
    n >= 0
  )
    return equation(
      'poisoned-target-explosion-radius-addition',
      'Pestilent Volley gas explosion lodged in a Poisoned target',
      'Total radius = base radius + source bonus decimetres / 10; source transform tag is divide_by_ten_1dp_if_required',
      [amount('Base explosion radius (m)')],
      ['Poisoned-target explosion radius (m)'],
      (base) => [base + n / 10],
    );
  if (one('returning_projectiles_always_pierce') && n === 1)
    return equation(
      'return-pierce-count',
      'Returning projectiles from the selected skill: all-target pierce behavior',
      'The stat grants unbounded pierce for the return path; a finite target count cannot be derived from this stat alone',
      [count('Targets on return path')],
      ['Targets pierced on return'],
      (targets) => [targets],
    );
  if (
    pair(
      'lightning_arrow_maximum_number_of_extra_targets',
      'quality_display_lightning_arrow_is_gem',
    ) &&
    nonnegInt(v[0]!) &&
    v[1]! === 1
  )
    return equation(
      'extra-target-cap',
      'Selected Lightning Arrow: beam additional target cap',
      'Additional targets hit = min(available nearby enemies, selected cap); gem-display flag must be true',
      [count('Available nearby enemies')],
      ['Additional targets hit'],
      (enemies) => [Math.min(enemies, v[0]!)],
    );
  if (
    pair(
      'maximum_number_of_crossbow_heat_stacks',
      'quality_display_rapid_shot_maximum_num_of_stacks_is_gem',
    ) &&
    nonnegInt(v[0]!) &&
    v[1]! === 1
  )
    return equation(
      'crossbow-heat-cap',
      'Selected Rapid Shot: maximum Heat stacks',
      'Heat stacks = min(stacks generated, selected maximum); gem-display flag must be true',
      [count('Heat stacks generated')],
      ['Heat stacks after cap'],
      (stacks) => [Math.min(stacks, v[0]!)],
    );
  if (
    pair('empower_barrage_cooldown_%_of_attack_time', 'empowered_barrage_maximum_cooldown_ms') &&
    v[0]! >= 0 &&
    v[1]! >= 0
  )
    return equation(
      'barrage-cooldown-addition',
      'Empowered Barrage: cooldown added from empowered attack time',
      'Added cooldown = min(attack time × percent / 100, cap milliseconds / 1000)',
      [amount('Empowered skill attack time (s)')],
      ['Added cooldown (s)'],
      (attack) => [Math.min((attack * v[0]!) / 100, v[1]! / 1000)],
    );
  const addedDamagePairs: Record<string, [string, string, string]> = {
    'flamepierce_minimum_added_fire_damage_if_pierced_ignited_enemy|flamepierce_maximum_added_fire_damage_if_pierced_ignited_enemy':
      [
        'Supported projectile after piercing an Ignited enemy: added Fire Damage',
        'Added Fire Damage minimum',
        'Added Fire Damage maximum',
      ],
    'freezefork_minimum_added_cold_damage_if_forked_from_frozen_enemy|freezefork_maximum_added_cold_damage_if_forked_from_frozen_enemy':
      [
        'Supported projectile after forking from a Frozen enemy: added Cold Damage',
        'Added Cold Damage minimum',
        'Added Cold Damage maximum',
      ],
  };
  const pairKey = ids.join('|');
  if (addedDamagePairs[pairKey] && v.every((x) => x >= 0) && v[0]! <= v[1]!) {
    const [scope, lo, hi] = addedDamagePairs[pairKey];
    return equation(
      'conditional-added-damage',
      scope,
      'Total added damage range = source per-hit range × qualifying hits',
      [count('Qualifying projectile hits')],
      [lo, hi],
      (hits) => [v[0]! * hits, v[1]! * hits],
    );
  }
  if (
    pair('tornado_shot_projectile_damage_+%_final', 'quality_display_tornado_shot_is_gem') &&
    v[1]! === 1 &&
    v[0]! <= 0 &&
    v[0]! >= -100
  )
    return more('Tornado Shot copied projectiles: damage penalty', v[0]!, 'damage');
  if (pair('number_of_chains', 'shock_effect_+%') && nonnegInt(v[0]!))
    return equation(
      'chains-and-shock-magnitude',
      'Selected skill: additional chains and Shock magnitude increase',
      'Chain count is the first source value; Shock magnitude is increased by the second percentage',
      [
        amount('Base Shock magnitude (%)'),
        amount('Other net Shock magnitude increases (%)', -Number.MAX_SAFE_INTEGER),
      ],
      ['Additional chains', 'Modified Shock magnitude (%)'],
      (base, other) =>
        other + v[1]! >= -100 ? [v[0]!, base * (1 + (other + v[1]!) / 100)] : undefined,
    );
  if (
    pair(
      'empower_barrage_base_number_of_barrage_repeats',
      'empower_barrage_number_of_barrage_repeats_per_frenzy_charge',
    ) &&
    v.every(nonnegInt)
  )
    return equation(
      'barrage-repeat-count',
      'Empowered Barrage: repeats after consuming Frenzy Charges',
      'Repeats = base repeats + repeats per consumed Frenzy Charge × charges consumed',
      [count('Frenzy Charges consumed')],
      ['Repeats'],
      (charges) => [v[0]! + v[1]! * charges],
    );
  if (
    pair('thunderfist_number_of_bolts_delays', 'thunderfist_bolt_delay_ms') &&
    v[0]! >= 0 &&
    v[1]! > 0
  )
    return equation(
      'thunderfist-bolt-rate-cap',
      'Thunderfist: maximum bolt/burst proc rate',
      'Maximum procs in window = floor(window milliseconds / delay milliseconds) × bolts per delay; this is a cap, not guaranteed',
      [amount('Window (s)')],
      ['Maximum procs in window'],
      (seconds) => [Math.floor((seconds * 1000) / v[1]!) * v[0]!],
    );
  if (
    pair(
      'permafrost_shard_damage_+%_final_after_1_second',
      'quality_display_permafrost_shard_damage_+%_final_after_1_second_is_gem',
      'permafrost_shard_bonus_damage_delay_ms',
    ) &&
    v[0]! >= -100 &&
    v[1]! === 1 &&
    v[2]! >= 0
  )
    return equation(
      'armed-shard-delay-damage',
      'Permafrost Shard after arming delay',
      'At or after delay milliseconds, apply the selected more damage modifier; before then no bonus applies',
      [amount('Seconds since arming'), amount('Eligible damage')],
      ['Modified damage'],
      (seconds, base) => [base * (seconds * 1000 >= v[2]! ? 1 + v[0]! / 100 : 1)],
    );
  if (
    pair('base_number_of_projectiles', 'skill_can_fire_arrows') &&
    nonnegInt(v[0]!) &&
    v[1]! === 1
  )
    return equation(
      'arrow-projectile-count',
      'Selected skill: arrow projectiles created by one use',
      'Total arrows = source arrows per use × uses; skill_can_fire_arrows flag is validated true',
      [count('Uses')],
      ['Arrows fired'],
      (uses) => [uses * v[0]!],
    );
  if (
    pair(
      'active_skill_base_area_of_effect_radius',
      'pestilent_volley_explosion_radius_+_if_target_poisoned',
    ) &&
    v.every((x) => x >= 0)
  )
    return equation(
      'poisoned-target-radius-area',
      'Pestilent Volley explosion when lodged in a Poisoned target',
      'Radius in metres = (base radius decimetres + conditional bonus decimetres) / 10; total area multiplies by target count',
      [count('Poisoned targets hit')],
      ['Combined explosion area (m²)'],
      (targets) => [targets * Math.PI * ((v[0]! + v[1]!) / 10) ** 2],
    );
  if (
    pair('projectile_return_%_chance', 'projectile_base_number_of_targets_to_pierce') &&
    v[0]! >= 0 &&
    v[0]! <= 100 &&
    nonnegInt(v[1]!)
  )
    return equation(
      'return-and-pierce-scenario',
      'Selected projectile: expected returns and actual pierces',
      'Expected returns = fired projectiles × return chance; pierces = min(source pierce cap, eligible targets)',
      [count('Projectiles fired'), count('Eligible targets on path')],
      ['Expected returning projectiles', 'Targets pierced'],
      (fired, targets) => [(fired * v[0]!) / 100, Math.min(v[1]!, targets)],
    );
  if (one('active_skill_projectile_damage_+%_final_for_each_remaining_chain') && n >= -100)
    return equation(
      'damage-per-chain',
      'Selected projectile: hit damage per remaining chain',
      'Modified hit damage = eligible hit damage × (1 + percent × remaining chains / 100)',
      [amount('Eligible hit damage'), count('Remaining chains')],
      ['Modified hit damage'],
      (base, chains) => (n * chains >= -100 ? [base * (1 + (n * chains) / 100)] : undefined),
    );
  if (one('active_skill_damage_+%_final_per_time_chained') && n >= -100)
    return equation(
      'damage-per-chain',
      'Selected skill: hit damage per time chained',
      'Modified hit damage = eligible hit damage × (1 + percent × chains / 100)',
      [amount('Eligible hit damage'), count('Times chained')],
      ['Modified hit damage'],
      (base, chains) => (n * chains >= -100 ? [base * (1 + (n * chains) / 100)] : undefined),
    );
  if (
    pair(
      'grenade_hit_damage_+%_final_per_500_ms_stopped_up_to_cap',
      'grenade_hit_damage_+%_final_per_500_ms_stopped_cap',
    ) &&
    v[0]! >= 0 &&
    v[1]! >= 0
  )
    return equation(
      'stationary-grenade-damage',
      'Supported grenade: hit damage while stationary',
      'Bonus = min(seconds stationary × 2 × percent per 500 ms, cap percent); modified damage = base × (1 + bonus/100)',
      [amount('Seconds stationary'), amount('Eligible hit damage')],
      ['Bonus (%)', 'Modified hit damage'],
      (seconds, base) => {
        const bonus = Math.min(seconds * 2 * v[0]!, v[1]!);
        return [bonus, base * (1 + bonus / 100)];
      },
    );
  if (
    pair(
      'base_maximum_active_block_distance_for_non_projectiles',
      'base_maximum_active_block_distance_for_projectiles',
    ) &&
    v.every((x) => x >= 0)
  )
    return equation(
      'block-distance',
      'Selected active block skill: maximum projectile and non-projectile block distance',
      'Each source maximum is in decimetres; return whether each supplied enemy distance is in range',
      [amount('Non-projectile enemy distance (m)'), amount('Projectile enemy distance (m)')],
      ['Non-projectile block in range (0/1)', 'Projectile block in range (0/1)'],
      (nonProjectile, projectile) => [
        nonProjectile <= v[0]! / 10 ? 1 : 0,
        projectile <= v[1]! / 10 ? 1 : 0,
      ],
    );
  if (
    pair(
      'poison_vine_arrow_vine_stored_poison_damage_+%_final',
      'display_statset_hide_usage_stats',
    ) &&
    v[0]! <= 0 &&
    v[1]! === 1
  )
    return equation(
      'vine-stored-poison-damage',
      'Vine Arrow plant after it is Poisoned',
      'Plant Chaos damage per second equals this percent of Poison damage per second; source penalty reduces the 100% base sharing',
      [amount('Poison damage per second')],
      ['Plant Chaos damage per second'],
      (poison) => [(poison * (100 + v[0]!)) / 100],
    );
  if (
    one('sword_assault_surpassing_chance_%_to_generate_another_blade_per_additional_projectile') &&
    n >= 0 &&
    n <= 100
  )
    return equation(
      'expected-floating-swords',
      'Seething Metal: additional projectiles can grant another Floating Sword',
      'Expected additional swords = additional projectiles × chance / 100',
      [count('Additional projectiles')],
      ['Expected additional Floating Swords'],
      (projectiles) => [(projectiles * n) / 100],
    );
  if (
    one('base_number_of_projectiles') &&
    source.section === 'alternate-quality' &&
    source.setId === 'StormcallerArrowPlayer' &&
    n >= 0
  )
    return equation(
      'additional-projectile-count',
      'Stormcaller Arrow: alternate-quality added projectiles',
      'Total projectile count = (base count + source addition) × uses',
      [count('Base projectiles per use'), count('Uses')],
      ['Total projectiles'],
      (base, uses) => [(base + n) * uses],
    );
  if (
    one('base_number_of_projectiles') &&
    source.section === 'alternate-quality' &&
    source.setId === 'StormLanceDetonatedBeamPlayer' &&
    n >= 0
  )
    return equation(
      'additional-projectile-count',
      'Storm Lance detonated beam: alternate-quality added projectiles',
      'Total projectile count = (base count + source addition) × uses',
      [count('Base projectiles per use'), count('Uses')],
      ['Total projectiles'],
      (base, uses) => [(base + n) * uses],
    );
  if (
    one('pestilent_volley_explosion_radius_+_if_target_poisoned') &&
    source.setId === 'PestilentVolleyExplodePlayer' &&
    n >= 0
  )
    return equation(
      'poisoned-target-explosion-radius-addition',
      'Pestilent Volley explosion lodged in a Poisoned target',
      'Radius bonus = scaled source decimetres / 10; total radius = base radius + bonus',
      [amount('Base explosion radius (m)')],
      ['Poisoned-target explosion radius (m)'],
      (base) => [base + n / 10],
    );
  if (
    one('explosive_concoction_number_of_secondary_projectiles') &&
    nonnegInt(n) &&
    source.section === 'quality' &&
    source.setId === 'ExplosiveConcoctionPlayer'
  )
    return equation(
      'ignited-target-projectile-cap',
      'Explosive Concoction: extra projectiles at Ignited enemies',
      'Additional projectiles are capped by Ignited enemy count, up to the selected source limit',
      [count('Ignited enemies')],
      ['Additional projectiles'],
      (enemies) => [Math.min(enemies, n)],
    );
  if (
    one('maximum_sword_assault_projectiles') &&
    nonnegInt(n) &&
    source.section === 'quality' &&
    source.setId === 'SeethingMetalReservationPlayer'
  )
    return equation(
      'floating-sword-cap',
      'Seething Metal quality: maximum floating swords',
      'Floating swords allowed = min(requested swords, selected maximum)',
      [count('Requested floating swords')],
      ['Allowed floating swords'],
      (requested) => [Math.min(requested, n)],
    );
  if (one('poison_vine_arrow_vine_stored_poison_damage_+%_final') && source.section === 'quality' && n >= 0) {
    const base = source.base['poison_vine_arrow_vine_stored_poison_damage_+%_final'];
    const hasBase = typeof base === 'number' && Number.isFinite(base) && base >= -100 && base <= 0;
    return equation('vine-stored-poison-damage', 'Vine Arrow plant after it is Poisoned',
      hasBase ? 'Plant Chaos DPS = Poison DPS x (100 + base penalty + quality bonus) / 100' : 'Incremental plant Chaos DPS from quality = Poison DPS x bonus / 100',
      [amount('Poison damage per second')], [hasBase ? 'Plant Chaos damage per second' : 'Additional plant Chaos damage per second'],
      (poison) => [poison * (hasBase ? 100 + base + n : n) / 100]);
  }
  if (
    one('skeletal_chains_aoe_%_health_dealt_as_physical_damage') &&
    n >= 0 &&
    source.setId === 'AbyssalPactPlayer'
  )
    return equation(
      'minion-life-sacrifice-hit',
      'Abyssal Pact: Physical hit using a damageable Minion’s maximum life',
      'Physical damage = Minion maximum life × source percent / 100; the same life amount is sacrificed',
      [amount('Damageable Minion maximum life')],
      ['Minion life sacrificed', 'Physical damage'],
      (life) => [(life * n) / 100, (life * n) / 100],
    );
  if (
    one('skeletal_chains_aoe_%_health_dealt_as_chaos_damage') &&
    n >= 0 &&
    source.setId === 'DarkPactPlayer'
  )
    return equation(
      'minion-life-sacrifice-chaos-hit',
      'Dark Pact: Chaos hit using Minion life',
      'Chaos damage = Minion life × source percent / 100; the same life amount is sacrificed',
      [amount('Minion life')],
      ['Minion life sacrificed', 'Chaos damage'],
      (life) => [(life * n) / 100, (life * n) / 100],
    );
  if (
    one('skeletal_chains_no_minions_damage_+%_final') &&
    n >= -100 &&
    source.setId === 'DarkPactPlayer'
  )
    return more(
      'Dark Pact when using your own life because no Minion is in range',
      n,
      'hit damage',
    );
  if (
    one('tempest_of_the_mutewind_projectile_added_cold_damage_%_of_weapon_damage') &&
    n >= 0 &&
    ['MutewindTempestImpactExplosionPlayer', 'MutewindTempestPlayer'].includes(source.setId)
  )
    return equation(
      'weapon-damage-as-added-cold',
      'Copied projectile from Mutewind Tempest: added Cold damage',
      'Added Cold damage = thrown weapon damage × source percent / 100',
      [amount('Thrown weapon damage')],
      ['Added Cold damage'],
      (damage) => [(damage * n) / 100],
    );
  if (one('support_long_fuse_detonation_damage_+%_final') && n >= -100)
    return more('Supported skill detonation while Long Fuse applies', n, 'detonation damage');
  if (one('support_called_shots_projectile_damage_+%_final_when_matching_direction') && n >= -100)
    return more(
      'Supported skill while attacking in the indicated direction',
      n,
      'projectile damage',
    );
  if (one('support_chain_reaction_damage_+%_final') && n >= -100)
    return more('Supported Trap damage with Chain Reaction', n, 'trap damage');
  if (one('support_spectral_arrows_maximum_spectral_arrows') && nonnegInt(n))
    return equation(
      'spectral-projectile-cap',
      'Supported skill: maximum active Spectral Projectiles',
      'Active Spectral Projectiles = min(requested active projectiles, selected limit)',
      [count('Requested active Spectral Projectiles')],
      ['Allowed active Spectral Projectiles'],
      (requested) => [Math.min(requested, n)],
    );
  if (one('support_spectral_arrows_base_duration_ms') && n > 0)
    return equation(
      'spectral-arrow-interval',
      'Supported skill: delay before another Spectral Projectile is created',
      'Projectiles after the first = floor(wait window milliseconds / source interval milliseconds)',
      [amount('Wait window (s)')],
      ['Additional Spectral Projectiles'],
      (seconds) => [Math.floor((seconds * 1000) / n)],
    );
  if (one('support_damage_+%_final_per_crossbow_bolt_reloaded_in_past_4_seconds') && n >= -100)
    return equation(
      'damage-per-reloaded-bolt',
      'Supported crossbow skill: hit damage per bolt reloaded in the past 4 seconds',
      'Modified damage = eligible damage × (1 + percent per bolt × bolts reloaded / 100)',
      [amount('Eligible damage'), count('Bolts this skill reloaded in past 4 seconds')],
      ['Modified damage'],
      (base, bolts) => (n * bolts >= -100 ? [base * (1 + (n * bolts) / 100)] : undefined),
    );
  if (one('support_damage_+%_final_per_crossbow_bolt_reloaded_in_past_8_seconds') && n >= -100)
    return equation(
      'damage-per-reloaded-bolt',
      'Supported crossbow skill: hit damage per bolt reloaded in the past 8 seconds',
      'Modified damage = eligible damage × (1 + percent per bolt × bolts reloaded / 100)',
      [amount('Eligible damage'), count('Bolts this skill reloaded in past 8 seconds')],
      ['Modified damage'],
      (base, bolts) => (n * bolts >= -100 ? [base * (1 + (n * bolts) / 100)] : undefined),
    );
  if (one('apply_attack_projectile_weakness_%_on_knockback') && n >= 0)
    return equation(
      'easy-target-magnitude',
      'Supported attack projectile applies Easy Target on Knockback',
      'Each qualifying Knockback applies the selected Easy Target magnitude to its target',
      [count('Qualifying Knockbacks')],
      ['Easy Target applications', 'Magnitude per application (%)'],
      (knockbacks) => [knockbacks, n],
    );
  if (
    one('cast_speed_additive_modifiers_also_apply_to_projectile_speed_at_%_value') &&
    n >= 0 &&
    n <= 100
  )
    return equation(
      'cast-speed-to-projectile-speed',
      'Supported skill: cast speed increases/reductions also affect projectile speed',
      'Transferred projectile speed modifier = additive cast speed modifier × source transfer percent / 100',
      [amount('Net additive cast speed modifier (%)', -Number.MAX_SAFE_INTEGER)],
      ['Transferred projectile speed modifier (%)'],
      (cast) => [(cast * n) / 100],
    );
  if (
    one('consume_x_time_infused_sand_to_trigger_sand_siege_time_freeze_on_use') &&
    nonnegInt(n) &&
    n > 0
  )
    return equation(
      'time-sand-trigger-count',
      'Siege of Time: triggers possible from available Time-Infused Sand',
      'Possible triggers = floor(available Time-Infused Sand / sand consumed per trigger)',
      [count('Available Time-Infused Sand')],
      ['Possible triggers'],
      (sand) => [Math.floor(sand / n)],
    );
  if (one('vine_arrow_area_of_effect_+%_final_when_wet') && n >= -100)
    return more('Vine Arrow while Overgrown', n, 'area of effect');
  if (one('always_chain_from_bloodstalker_designated_enemies') && n === 1)
    return equation(
      'designated-enemy-chain-count',
      'Bloodstalker projectile when it reaches a Deathmarked target',
      'The projectile chains from each supplied Deathmarked target; targets must be available to the projectile',
      [count('Deathmarked targets hit in sequence')],
      ['Chains from Deathmarked targets'],
      (targets) => [targets],
    );
  if (one('always_chain_from_cursed_enemies') && n === 1)
    return equation(
      'cursed-enemy-chain-count',
      'Coiling Bolts projectile chaining from Cursed targets',
      'The projectile may chain from each supplied Cursed target; target availability is an input',
      [count('Cursed targets hit in sequence')],
      ['Chains from Cursed targets'],
      (targets) => [targets],
    );
  if (one('base_temporal_chains_other_buff_time_passed_+%_to_apply') && n <= 0 && n >= -100)
    return equation(
      'curse-buff-expiry-rate',
      'Temporal Chains effect on other effects on the cursed target',
      'Elapsed-time rate = 1 + source percent/100; real expiry time = base duration / rate; subtract real elapsed time',
      [amount('Base effect duration (s)'), amount('Elapsed time since application (s)')],
      ['Effective duration (s)', 'Remaining duration (s)'],
      (duration, elapsed) => {
        const rate = 1 + n / 100;
        return rate > 0 ? [duration / rate, Math.max(0, duration / rate - elapsed)] : undefined;
      },
    );
  if (
    one('damage_+%_final_if_this_skill_consumed_time_infused_sand') &&
    n >= -100 &&
    ['CloneSiegeOfTimeDashPlayer', 'SiegeOfTimePlayer'].includes(source.setId)
  )
    return more('Selected Siege of Time skill after it consumed Time-Infused Sand', n, 'damage');
  if (
    one('ice_volcano_eruption_additional_ice_fragment_projectiles') &&
    nonnegInt(n) &&
    ['FragmentsOfThePastPlayer', 'AscendancyFragmentsOfThePastPlayer'].includes(source.setId)
  )
    return equation(
      'ice-fragment-projectile-count',
      'Fragments of the Past: additional projectiles from initial Ice Volcano eruption',
      'Total additional projectiles = Ice Fragments triggered × additional projectiles per fragment',
      [count('Ice Fragments triggered')],
      ['Additional projectiles'],
      (fragments) => [fragments * n],
    );
  if (
    one('modifiers_to_number_of_projectiles_instead_apply_to_splitting') &&
    n === 1 &&
    ['CoilingBoltsChaosPlayer', 'CoilingBoltsPlayer'].includes(source.setId)
  )
    return equation(
      'projectile-modifier-to-split-targets',
      'Coiling Bolts: projectile count modifiers apply to split target count',
      'Additional split targets = the supplied additional projectile count under this conversion rule',
      [count('Additional projectile count modifier')],
      ['Additional split targets'],
      (x) => [x],
    );
  if (
    one(
      'modifiers_to_number_of_projectiles_instead_apply_to_number_of_targets_projectile_pierces',
    ) &&
    n === 1
  )
    return equation(
      'projectile-modifier-to-pierced-targets',
      'Selected skill: projectile count modifiers apply to pierced target count',
      'Additional pierced targets = supplied additional projectile count under this conversion rule',
      [count('Additional projectile count modifier')],
      ['Additional pierced targets'],
      (x) => [x],
    );
  if (one('base_modifiers_to_number_of_projectiles_instead_apply_to_repeats') && n === 1)
    return equation(
      'projectile-modifier-to-repeats',
      'Freezing Salvo: projectile count modifiers apply to repeat count',
      'Additional repeats = supplied additional projectile count under this conversion rule',
      [count('Additional projectile count modifier')],
      ['Additional repeats'],
      (x) => [x],
    );
  if (one('crushing_earth_max_stages_per_additional_projectile') && nonnegInt(n))
    return equation(
      'projectile-modifier-to-stage-cap',
      'Crushing Earth: additional projectile modifiers increase maximum Stages',
      'Additional maximum Stages = additional projectile count modifier × stages per projectile',
      [count('Additional projectile count modifier')],
      ['Additional maximum Stages'],
      (x) => [x * n],
    );
  if (
    one('base_modifiers_to_number_of_projectiles_instead_apply_to_number_of_impales_inflicted') &&
    n === 1
  )
    return equation(
      'projectile-modifier-to-impales',
      'Graven Stakes: projectile count modifiers apply to Impale count',
      'Additional Impales = supplied additional projectile count under this conversion rule',
      [count('Additional projectile count modifier')],
      ['Additional Impales'],
      (x) => [x],
    );
  if (one('modifiers_to_number_of_projectiles_instead_apply_to_terrain_only_chains') && n === 1)
    return equation(
      'projectile-modifier-to-terrain-chains',
      'Ricochet: projectile count modifiers apply to terrain chains',
      'Additional terrain chains = supplied additional projectile count under this conversion rule',
      [count('Additional projectile count modifier')],
      ['Additional terrain chains'],
      (x) => [x],
    );
  if (one('projectile_damage_modifiers_apply_to_skill_dot') && n === 1)
    return equation(
      'projectile-damage-modifies-dot',
      'Tornado Shot Nova: projectile damage modifiers also modify this skill’s damage over time',
      'Modified DoT = base DoT × (1 + net eligible projectile damage modifier / 100)',
      [
        amount('Base damage per second'),
        amount('Net eligible projectile damage modifier (%)', -99.999),
      ],
      ['Modified damage per second'],
      (base, percent) => [base * (1 + percent / 100)],
    );
  if (one('projectiles_pierce_all_normal_and_magic_enemies') && n === 1)
    return equation(
      'pierce-normal-magic-targets',
      'Graven Stakes: returning projectile pierce through Normal and Magic enemies',
      'Pierced eligible targets = Normal targets + Magic targets on the projectile path',
      [count('Normal targets on path'), count('Magic targets on path')],
      ['Targets pierced'],
      (normal, magic) => [normal + magic],
    );
  if (one('projectiles_can_split_from_terrain') && n === 1)
    return equation(
      'terrain-split-events',
      'Lightning Spear projectiles that collide with terrain',
      'Each supplied qualifying terrain collision creates one terrain split event',
      [count('Qualifying terrain collisions')],
      ['Terrain split events'],
      (collisions) => [collisions],
    );
  if (
    one('projectiles_nova') &&
    n === 1 &&
    source.setId === 'UniqueEarthboundTriggeredSparkColdInfusedPlayer'
  )
    return equation(
      'nova-projectile-spacing',
      'Earthbound Spark Cold Infused projectiles fired in a circle',
      'Even angular spacing = 360 degrees / projectile count',
      [count('Projectiles in circle', 1)],
      ['Angular spacing (degrees)'],
      (projectiles) => [360 / projectiles],
    );
  if (one('projectiles_nova') && n === 1 && source.setId === 'SupportNovaProjectilesPlayer')
    return equation(
      'nova-projectile-spacing',
      'Supported projectiles fired in a circle',
      'Even angular spacing = 360 degrees / projectile count',
      [count('Projectiles in circle', 1)],
      ['Angular spacing (degrees)'],
      (projectiles) => [360 / projectiles],
    );
  if (one('projectiles_nova') && n === 1 && source.setId === 'SupportNovaProjectilesTwoPlayer')
    return equation(
      'nova-projectile-spacing',
      'Supported projectiles fired in a circle',
      'Even angular spacing = 360 degrees / projectile count',
      [count('Projectiles in circle', 1)],
      ['Angular spacing (degrees)'],
      (projectiles) => [360 / projectiles],
    );
  if (one('projectiles_nova') && n === 1 && source.setId === 'PerfectSquallSmallPlayer')
    return equation(
      'nova-projectile-spacing',
      'Perfect Squall small projectile ring',
      'Even angular spacing = 360 degrees / projectile count',
      [count('Projectiles in circle', 1)],
      ['Angular spacing (degrees)'],
      (projectiles) => [360 / projectiles],
    );
  if (one('projectiles_nova') && n === 1 && source.setId === 'ClusterTrapBombletPlayer')
    return equation(
      'nova-projectile-spacing',
      'Cluster Trap bomblet projectiles fired in a circle',
      'Even angular spacing = 360 degrees / projectile count',
      [count('Projectiles in circle', 1)],
      ['Angular spacing (degrees)'],
      (projectiles) => [360 / projectiles],
    );
  if (one('projectiles_rain') && n === 1)
    return equation(
      'rain-projectile-count',
      'Supported skill with Rain projectile behavior',
      'Each supplied projectile fires upward and then hits the ground; projectile count is preserved',
      [count('Projectiles fired')],
      ['Arrows fired upward'],
      (projectiles) => [projectiles],
    );
  if (one('returning_projectiles_cannot_trigger_mirror_nova') && n === 1)
    return equation(
      'mirror-nova-copy-count',
      'Returning projectile colliding with a Mirror Nova',
      'Returning projectiles cannot be copied by Mirror Nova, so copied projectiles = 0 for any collision count',
      [count('Returning projectile collisions with Mirror Nova')],
      ['Copied projectiles'],
      () => [0],
    );
  if (one('skill_has_spectral_arrows') && n === 1)
    return equation(
      'spectral-projectiles-per-attack',
      'Supported attack that creates a Spectral Projectile',
      'Spectral projectiles created = qualifying attacks',
      [count('Qualifying attacks')],
      ['Spectral projectiles created'],
      (attacks) => [attacks],
    );
  if (
    one('skeletal_chains_no_minions_targets_self') &&
    n === 1 &&
    source.setId === 'DarkPactPlayer'
  )
    return equation(
      'dark-pact-life-source',
      'Dark Pact when using Minion life if a Minion is in range, otherwise your life',
      'Life source = Minion life when a Minion is in range; otherwise player life',
      [
        count('Minion in range (0 or 1)', 0, 1),
        amount('Player life'),
        amount('Chosen Minion life'),
      ],
      ['Life source for the skill'],
      (minionInRange, playerLife, minionLife) =>
        Number.isInteger(minionInRange)
          ? [minionInRange === 1 ? minionLife : playerLife]
          : undefined,
    );
  if (one('grenade_skill_does_not_bounce_off_ground') && n === 1)
    return equation(
      'grenade-bounce-count',
      'Supported Adhesive Grenades after initial landing',
      'Supported Grenades stop at initial landing, so bounce count = 0',
      [count('Grenades landed')],
      ['Bounces'],
      () => [0],
    );
  if (one('projectile_randomly_fork_chain_or_pierce') && n === 1)
    return equation(
      'random-projectile-delivery-event-count',
      'Supported projectile with random Fork, Chain, or Pierce behavior',
      'Each projectile performs one of the listed additional delivery events; the source does not specify category weights',
      [count('Projectiles fired')],
      ['Additional delivery events'],
      (projectiles) => [projectiles],
    );
  if (one('cannot_pierce') && n === 1)
    return equation(
      'pierce-disabled',
      'Electrocuting Arrow projectile: Cannot Pierce',
      'Targets pierced = 0 regardless of how many eligible targets the projectile encounters',
      [count('Eligible targets encountered')],
      ['Targets pierced'],
      () => [0],
    );
  if (one('flamepierce_pierce_one_ignited_enemy') && n === 1)
    return equation(
      'conditional-ignited-pierce',
      'Supported projectile after hitting an Ignited enemy',
      'Additional pierce count = qualifying Ignited enemies hit',
      [count('Ignited enemies hit')],
      ['Additional targets pierced'],
      (ignited) => [ignited],
    );
  if (one('freezefork_fork_once_on_hitting_frozen_enemy') && n === 1)
    return equation(
      'conditional-fork',
      'Supported projectile after hitting a Frozen enemy',
      'One additional fork occurs per qualifying Frozen enemy hit',
      [count('Frozen enemies hit')],
      ['Additional forks'],
      (frozen) => [frozen],
    );
  if (one('gain_X_wildshard_stacks_on_cast') && nonnegInt(n))
    return equation(
      'wildshards-per-cast',
      'Supported spell casts: Wildshard stacks gained',
      'Wildshard stacks = supported casts × stacks per cast',
      [count('Supported spell casts')],
      ['Wildshard stacks gained'],
      (casts) => [casts * n],
    );
  if (one('grenade_only_detonate_from_detonators') && n === 1)
    return equation(
      'detonator-grenade-count',
      'Planned Fuse Grenades: only Detonator Skills can trigger explosions',
      'Grenades detonated = min(available grenades, detonator capacity)',
      [count('Available grenades'), count('Detonator capacity')],
      ['Grenades detonated'],
      (grenades, capacity) => [Math.min(grenades, capacity)],
    );
  if (one('trigger_bone_shrapnel_explosion_on_killing_pinned_enemy') && n === 1)
    return equation(
      'bone-shrapnel-trigger-count',
      'Supported skill killing blows against Pinned enemies',
      'Bone Shrapnel explosions = qualifying killing blows',
      [count('Killing blows against Pinned enemies')],
      ['Bone Shrapnel explosions'],
      (kills) => [kills],
    );
  if (one('trigger_caltrops_at_end_of_projectile_flight') && n === 1)
    return equation(
      'caltrops-trigger-count',
      'Supported projectiles that reach the end of their flight',
      'Caltrops triggers = projectiles reaching end of flight',
      [count('Projectiles reaching end of flight')],
      ['Caltrops triggers'],
      (projectiles) => [projectiles],
    );
  if (one('support_tricksters_shard_trigger_fractured_self_on_cast') && n === 1)
    return equation(
      'fragment-self-trigger-count',
      'Supported spell casts: Fragment Self triggers',
      'Triggers = supported spell casts',
      [count('Supported spell casts')],
      ['Fragment Self triggers'],
      (casts) => [casts],
    );
  if (one('active_skill_cannot_manually_reload') && n === 1)
    return equation(
      'manual-reload-disabled',
      'Supported Crossbow Ammunition Skill',
      'Manual reloads completed = 0 while this restriction applies',
      [count('Manual reload attempts')],
      ['Manual reloads completed'],
      () => [0],
    );
  if (one('crossbow_reload_on_heavy_stun') && n === 1)
    return equation(
      'automatic-reload-on-heavy-stun',
      'Supported Crossbow skill when it Heavy Stuns an enemy',
      'Each qualifying Heavy Stun automatically triggers one reload event',
      [count('Qualifying Heavy Stuns')],
      ['Automatic reload events'],
      (stuns) => [stuns],
    );
  return undefined;
}
