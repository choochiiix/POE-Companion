import type { Candidate, Fact, Finding, Goal } from './types';

const clean = (line: string) => line.replace(/\s+/g, ' ').trim();
const positive = (line: string, pattern: RegExp) => {
  const match = line.match(pattern);
  return match && Number(match[1]) > 0 ? match : undefined;
};

function sourceFlags(input: Candidate) {
  const set = input.profile.statSet;
  const level = set?.levels.find(row => row.level === input.profile.group.level) ?? set?.levels[0];
  const selected = new Set<string>();
  const linked = new Set<string>();
  const collect = (target: Set<string>, values: Record<string, number> | undefined) => {
    for (const [id, value] of Object.entries(values ?? {})) if (value > 0) target.add(id);
  };
  for (const line of set?.staticLines ?? []) collect(selected, line.valuesById);
  collect(selected, level?.valuesById);
  for (const line of level?.statLines ?? []) collect(selected, line.valuesById);
  for (const support of input.linked) {
    const definition = support.skillDefinitions?.find(row => row.primary) ?? support.skillDefinitions?.[0];
    const statSet = definition?.statSets[0];
    for (const line of statSet?.staticLines ?? []) collect(linked, line.valuesById);
    collect(linked, statSet?.levels[0]?.valuesById);
    for (const line of statSet?.levels[0]?.statLines ?? []) collect(linked, line.valuesById);
  }
  return { selected, linked };
}

/** Coverage and action-delivery evidence only. Projectile propagation never establishes extra hits. */
export function deliveryFacts(input: Candidate): Finding {
  const { profile, support, encounter } = input;
  const benefits: Fact[] = [], tradeoffs = new Set<string>(), blocked = new Set<string>();
  const { selected, linked } = sourceFlags(input);
  const flag = (id: string) => selected.has(id) || linked.has(id);
  const type = (id: string) => profile.types.has(id);
  const area = type('Area') || type('AreaSpell');
  const projectile = type('Projectile');
  const contact = projectile && profile.hit && !type('ProjectileNoCollision');
  const manual = profile.manual && !['Instant', 'NoAttackOrCastTime', 'Persistent', 'Triggered', 'UsedByProxy'].some(type);
  const attackSpeed = manual && profile.attack && type('Attack') && !type('Herald');
  const castSpeed = manual && profile.spell && type('Spell') && !type('FixedCastTime');
  const cooldown = type('Cooldown') || type('AffectedByCooldownRate');
  const durationArea = type('Duration') && ['CreatesGroundEffect', 'CreatesGasCloud', 'Storm', 'Hazard', 'CreatesFissure', 'Orb'].some(type);
  const noChain = type('CannotChain') || flag('base_projectiles_cannot_chain');
  const noFork = flag('projectiles_cannot_fork');
  const noPierce = flag('cannot_pierce');
  const alwaysPierce = flag('always_pierce');
  const hasPierce = alwaysPierce || flag('base_chance_to_pierce_%') || flag('projectile_base_number_of_targets_to_pierce');
  const redirectedCount = flag('modifiers_to_number_of_projectiles_instead_apply_to_terrain_only_chains') ||
    flag('modifiers_to_number_of_projectiles_instead_apply_to_number_of_targets_projectile_pierces') ||
    flag('base_modifiers_to_number_of_projectiles_instead_apply_to_number_of_impales_inflicted') ||
    flag('base_modifiers_to_number_of_projectiles_instead_apply_to_repeats') ||
    flag('modifiers_to_number_of_projectiles_instead_apply_to_splitting');
  const set = profile.group.weaponSet;
  const combat = encounter.supportCombat;
  const otherTargets = encounter.noOtherTargets === true ? 'The current encounter has no other targets; pack coverage needs additional enemies.'
    : encounter.noOtherTargets === undefined ? 'Additional targets and suitable projectile paths must be available.' : undefined;
  const combine = (...conditions: (string | undefined)[]) => conditions.filter(Boolean).join(' ') || undefined;
  const add = (goal: Goal, line: string, why: string, condition?: string) => {
    if (!benefits.some(fact => fact.goal === goal && fact.line === line)) benefits.push({ goal, line, why, ...(condition ? { condition } : {}) });
  };
  const linkedName = (pattern: RegExp) => input.linked.some(link => pattern.test(link.id) || pattern.test(link.name));
  const canCount = (projectile || type('ProjectileNumber')) && !type('ProjectilesNumberModifiersNotApplied') &&
    !flag('number_of_projectiles_cannot_be_modified');
  const countFact = (line: string, condition?: string) => {
    if (!canCount) {
      blocked.add('Selected delivery does not accept additional projectile-count modifiers.');
      return;
    }
    if (input.lines.some(row => /Supported Skills can only be used with Bows/i.test(clean(row))) && !type('Bow')) {
      blocked.add('The source requires a Bow projectile attack.'); return;
    }
    if (redirectedCount || linkedName(/Ricochet(?:Three| III)$/i)) {
      blocked.add('Projectile-count modifiers are redirected by the current skill or linked support; they do not create extra projectiles.');
      return;
    }
    add('clear', line, 'The selected projectile delivery accepts additional projectiles, providing more coverage paths. No additional hits on one target are inferred.',
      combine(condition, encounter.noOtherTargets === true ? otherTargets : undefined));
  };
  const chainFact = (line: string, condition?: string, terrain = false) => {
    if (noChain || terrain && type('CannotTerrainChain')) { blocked.add('The selected delivery prohibits this kind of chaining.'); return; }
    if (!(contact || type('Chains') && profile.hit && !terrain)) return;
    if (projectile && alwaysPierce && !terrain) {
      blocked.add('An existing always-Pierce effect takes priority over enemy chaining.');
      return;
    }
    const precedence = projectile && hasPierce && !terrain ? 'Piercing takes priority over chaining; the projectile must reach a collision where it does not Pierce.' : undefined;
    add('clear', line, terrain ? 'The source adds terrain-chain behavior to the selected projectile.' :
      'The selected delivery can redirect to distinct targets through chaining; this does not add repeated hits on the same target.',
      combine(condition, terrain ? undefined : precedence, otherTargets));
  };
  const forkFact = (line: string, condition?: string) => {
    if (!contact) return;
    if (noFork) { blocked.add('Selected projectiles cannot Fork.'); return; }
    if (alwaysPierce) { blocked.add('An existing always-Pierce effect takes priority over Fork.'); return; }
    add('clear', line, 'The selected projectile can branch after a collision that does not Split or Pierce; additional same-target hits are not established.',
      combine(condition, hasPierce ? 'Piercing takes priority over Fork.' : undefined, otherTargets));
  };
  const pierceFact = (line: string, condition?: string, returning = false) => {
    if (!contact) return;
    if (noPierce) { blocked.add('Selected projectiles cannot Pierce.'); return; }
    if (alwaysPierce && !returning) { blocked.add('The selected projectile already Pierces all targets.'); return; }
    if (linkedName(/SupportGem(?:Chain|Fork)|\b(?:Chain|Fork)(?: I{1,3})?$/i))
      tradeoffs.add('Piercing takes priority over linked Fork or Chain on enemy collision.');
    add('clear', line, 'The selected projectile can pass through qualifying targets; separate targets and their collision sequence remain required.',
      combine(condition, otherTargets));
  };

  if (typeof input.costMultiplier === 'number' && input.costMultiplier > 100)
    tradeoffs.add('Cost multiplier ' + input.costMultiplier + '%');
  for (const raw of input.lines) {
    const line = clean(raw);
    if (/^(?:Supported|Projectiles from Supported|Returning Projectiles from Supported|Grenades fired by Supported|Totems created by Supported|Cascades from Supported|Minions from Supported).+\b\d+(?:\.\d+)?% (?:less|reduced)\b/i.test(line) ||
        /\b(?:unusable|cannot (?:generate|cause|deal|Ignite|Fork|Chain|Pierce|collide|be triggered)|(?:spend|spends|consume|consumes|lose)\s+(?:\d|a |all |\w+ Charge)|require\s+\d+ Glory)\b/i.test(line) ||
        /\b(?:have|gain) a cooldown of \d+/i.test(line) ||
        /\b(?:more delay|only be used|only have one active|only collide|stop where)\b/i.test(line) ||
        /\bEnemies you inflict .* have \d+% increased (?:Attack|Movement) Speed\b/i.test(line)) tradeoffs.add(line);
    if (positive(line, /^Supported Skills have (\d+(?:\.\d+)?)% (?:increased|more) Area of Effect$/i) && area) {
      const glory = input.lines.some(row => /Supported Skills require \d+ Glory to use/i.test(clean(row)));
      add('clear', line, 'The chosen part is an area effect; increased area can improve spatial coverage, independently of damage or hit count.',
        glory ? 'The supported skill requires Glory before use.' : undefined);
    } else if (positive(line, /^Supported Skills get (\d+(?:\.\d+)?)% increased area of effect per Seal broken$/i) && area && profile.spell && manual) {
      add('clear', line, 'The selected area spell gains area per broken Seal.', 'Requires at least one Seal to be gained and broken.');
    } else if (positive(line, /^Supported Storm Skills gain (\d+(?:\.\d+)?)% increased area of effect per second, up to \d+%$/i) && area && type('Storm')) {
      add('clear', line, 'The chosen Storm expands its area over time.', 'Requires the Storm to persist long enough for the increase.');
    } else if (positive(line, /^Echoes from Supported Spells have (\d+(?:\.\d+)?)% increased Area of Effect$/i) && area && profile.spell && type('Cascadable') && manual) {
      add('clear', line, 'The area benefit is scoped to echoed casts, not the initial spell.', 'Requires an Echo to occur.');
    } else if (positive(line, /^Supported Skills have (\d+(?:\.\d+)?)% more area of effect per time they have Echoed$/i) && area && type('Warcry')) {
      add('clear', line, 'Successive Warcry echoes can cover a wider area.', 'Requires the Warcry to echo.');
    } else if (/^Supported Skills Cascade to either side of the targeted Area along a random axis$/i.test(line) && area && type('Cascadable')) {
      add('clear', line, 'The selected area skill can cover additional locations along a random axis. Overlapping hits are not inferred.');
    } else if (/^Supported Skills create (?:an|[1-9]\d*) additional fissures?$/i.test(line) && type('CreatesFissure') ||
        /^Supported Skills' Fissures branch [1-9]\d* times$/i.test(line) && type('CreatesFissure')) {
      add('clear', line, 'Selected skill creates fissures; extra fissure branches increase potential spatial coverage, not proven repeated hits.');
    } else if (/^Supported Skills cause 1 additional Aftershock ahead and to each side of the initial area$/i.test(line) && type('Slam') && area) {
      add('clear', line, 'The selected Slam can create Aftershocks in additional areas; no simultaneous hits are inferred.');
    } else if (/^Supported Skills have [1-9]\d*% chance to cause (?:an|two|three) additional Aftershocks?$/i.test(line) && type('Slam') && area) {
      add('clear', line, 'The selected Slam has a chance to create additional Aftershocks.', 'Random Aftershock outcome.');
    } else if (/^Supported Skills fire [1-9]\d* additional Projectiles$/i.test(line)) {
      countFact(line);
    } else if (/^Supported Skills fire [1-9]\d* additional Projectiles when Attacking in indicated direction$/i.test(line) && profile.attack) {
      countFact(line, 'Requires an attack matching the indicated direction.');
    } else if (/^Supported Skills fire [1-9]\d* additional Projectile per Seal broken$/i.test(line) && profile.attack) {
      countFact(line, 'Requires a Seal to be gained and broken.');
    } else if (/^Supported Skills have [1-9]\d*% chance to fire [1-9]\d* additional Projectiles in a circle(?: per Wildshard(?: All Wildshards are lost.*)?)?$/i.test(line) && profile.spell) {
      countFact(line, 'Requires the stated random projectile pattern' + (/Wildshard/i.test(line) ? ' and Wildshard availability.' : '.'));
    } else if (/^Supported Skills Chain \+[1-9]\d* times$/i.test(line)) {
      chainFact(line);
    } else if (/^Supported Skills Chain [1-9]\d*% more times$/i.test(line)) {
      chainFact(line, flag('number_of_chains') ? undefined : 'Requires a positive existing chain count.');
    } else if (/^Supported Skills Chain [1-9]\d* time per \d+ Voltaic Charge consumed$/i.test(line)) {
      chainFact(line, 'Requires the stated Voltaic Charge consumption.');
    } else if (/^Projectiles from Supported Skills have [1-9]\d*% chance to Chain an additional time from terrain$/i.test(line)) {
      chainFact(line, 'Requires a qualifying terrain collision; the source chance governs whether chaining occurs.', true);
    } else if (/^Modifiers to number of Projectiles instead apply to the number times Projectiles from Supported Skills Chain from terrain$/i.test(line) && projectile) {
      tradeoffs.add(line);
      if (!noChain && !type('CannotTerrainChain') && !type('ProjectileNoCollision')) {
        chainFact(line, combine('Requires a qualifying terrain collision.', flag('number_of_additional_projectiles') ? undefined : 'Requires a positive projectile-count modifier.'), true);
      }
    } else if (/^Projectiles from Supported Skills Fork$/i.test(line)) {
      forkFact(line);
    } else if (/^Projectiles from Supported Skills Fork after hitting a Frozen enemy$/i.test(line)) {
      forkFact(line, combat?.targetFrozen === true ? undefined : 'Requires an already Frozen enemy; the support cannot cause Freeze buildup.');
    } else if (/^Projectiles from Supported Skills (?:have \+[1-9]\d*% Surpassing chance to Pierce a target|Pierce all Targets)$/i.test(line)) {
      pierceFact(line);
    } else if (/^Returning Projectiles from Supported Skills Pierce all targets$/i.test(line)) {
      pierceFact(line, 'Requires the returning leg of the projectile.', true);
    } else if (/^Projectiles from Supported Skills Pierce Ignited enemies an additional time$/i.test(line)) {
      pierceFact(line, combat?.enemyIgnited === true ? undefined : 'Requires externally Ignited enemies; the support cannot Ignite.');
    } else if (/^Projectiles fired by Supported Skills Fork, Chain an additional time, or Pierce an additional time at random$/i.test(line) && contact) {
      if (!noFork && !alwaysPierce || !noChain && !alwaysPierce || !noPierce && !alwaysPierce)
        add('clear', line, 'Random alternate projectile propagation can alter pack coverage; no specific branch or repeated hit is guaranteed.', combine('Requires a compatible random outcome.', otherTargets));
    } else if (/^Supported Minions' Strikes have Melee Splash$/i.test(line) && type('CreatesMinion') && type('Strike')) {
      add('clear', line, 'The source grants Splash to the supported minions’ Strike actions.', 'Requires the minion to perform its Strike.');
    }

    if (positive(line, /^Supported Skills have (\d+(?:\.\d+)?)% (?:increased|more) Attack Speed$/i) && attackSpeed) {
      add('speed', line, 'The selected skill is a normal timed Attack; the source increases attack action speed.');
    } else if (positive(line, /^Supported Skills have (\d+(?:\.\d+)?)% (?:increased|more) Cast Speed$/i) && castSpeed) {
      add('speed', line, 'The selected skill is a normal timed Spell; the source increases casting speed.');
    } else if (positive(line, /^Supported Skills have (\d+(?:\.\d+)?)% (?:increased|more) Skill Speed$/i) && manual) {
      const movementGate = input.lines.some(row => /become usable after you have moved \d+ metres/i.test(clean(row)));
      add('speed', line, 'The selected action has a normal use time that is affected by Skill Speed.',
        movementGate ? 'The supported skill can only be used after the stated movement requirement.' : undefined);
    } else if (positive(line, /^(?:Supported Skills will consume a Frenzy Charge on use if possible )?Supported Skills have (\d+(?:\.\d+)?)% more Skill Speed when consuming Frenzy Charges$/i) && manual) {
      add('speed', line, 'The source grants faster actions when consuming Frenzy Charges.', 'Requires a Frenzy Charge to be available and consumed on use.');
    } else if (positive(line, /^Supported Skills have (\d+(?:\.\d+)?)% increased Attack speed while you are not at maximum Rage$/i) && attackSpeed) {
      add('speed', line, 'Attack speed increases below maximum Rage.', combat?.atMaximumRage === false ? undefined : 'Requires the character to be below maximum Rage.');
    } else if (positive(line, /^Supported Skills have (\d+(?:\.\d+)?)% increased Cast Speed for each different Spell you've Cast in the last eight seconds$/i) && castSpeed) {
      add('speed', line, 'Casting speed scales with explicitly distinct Spell casts in the last eight seconds.',
        (combat?.distinctSpellsCastInPast8Seconds ?? 0) > 0 ? undefined : 'Requires at least one distinct Spell cast in the last eight seconds.');
    } else if (positive(line, /^Supported Skills have (\d+(?:\.\d+)?)% more Attack speed for each time they've been used Recently$/i) && attackSpeed) {
      add('speed', line, 'Attack speed scales with recent uses, subject to the separate lockout.', 'Requires the recent use count and remaining lockout window.');
    } else if (positive(line, /^Supported Skills have (\d+(?:\.\d+)?)% increased Attack Speed if used in Weapon Set I$/i) && attackSpeed && set !== 2 && set !== 3) {
      add('speed', line, 'The source increases attack speed in weapon set I.', set === 1 ? undefined : 'Requires selecting weapon set I.');
    } else if (positive(line, /^Attacks with Supported Skills that are not Final Strikes have (\d+(?:\.\d+)?)% increased Attack Speed$/i) && attackSpeed && type('PerformsFinalStrike')) {
      add('speed', line, 'The selected combo Attack gains speed only on non-final strikes.', 'Requires a non-final strike in the combo.');
    } else if (positive(line, /^Supported Skills have (\d+(?:\.\d+)?)% (?:increased|more) Cooldown Recovery Rate$/i) && cooldown && !type('CannotHaveCooldown')) {
      add('speed', line, 'The chosen part has a cooldown or explicitly responds to cooldown recovery.',
        type('Cooldown') ? undefined : 'Applies only to the selected cooldown-rate-sensitive behavior.');
    } else if (/^Supported Skills have twice as many Cooldown Uses$/i.test(line) && type('Cooldown') ||
        /^Supported Non-Instant Skills have \+[1-9]\d* Cooldown Uses$/i.test(line) && type('Cooldown') && !type('Instant')) {
      add('speed', line, 'Additional stored uses permit more actions before recharging; they do not establish faster sustained cooldown recovery.',
        'Requires the additional cooldown uses to be available.');
    } else if (positive(line, /^Supported Warcries spend (\d+) Rage to bypass their Cooldown, instead of an Endurance Charge$/i) && type('Warcry') && type('Cooldown')) {
      const needed = Number(line.match(/spend (\d+) Rage/i)?.[1]);
      add('speed', line, 'The source allows the selected Warcry to bypass its cooldown by spending Rage.',
        typeof combat?.rage === 'number' && combat.rage >= needed ? undefined : 'Requires enough Rage to pay the stated cooldown bypass cost.');
    } else if (positive(line, /^Supported Skills have (\d+(?:\.\d+)?)% increased Projectile Speed$/i) &&
        (projectile || type('ProjectileSpeed')) && !type('FixedSpeedProjectile')) {
      const collisionGate = input.lines.some(row => /cannot collide with targets until they have travelled/i.test(clean(row)));
      const distance = encounter.distanceMeters ?? encounter.enemyDistanceMeters;
      add('speed', line, 'Selected projectile travel speed increases; this is delivery speed, not attack or cast rate.',
        collisionGate && !(typeof distance === 'number' && distance >= 6) ? 'Projectiles must travel at least six metres before colliding with the target.' : undefined);
    } else if (positive(line, /^Supported Skills have (\d+(?:\.\d+)?)% increased Totem Placement speed$/i) && manual && type('SummonsTotem')) {
      add('speed', line, 'The selected skill places a Totem faster; this does not increase the Totem’s own action speed.');
    } else if (positive(line, /^Supported Skills have (\d+(?:\.\d+)?)% increased Crossbow Reload speed$/i) && (type('CrossbowAmmoSkill') || type('CrossbowSkill'))) {
      add('speed', line, 'The source increases crossbow ammunition reload speed; attack speed remains separate.', type('CrossbowAmmoSkill') ? undefined : 'Requires a qualifying crossbow reload action.');
    } else if (positive(line, /^Supported Skills have (\d+(?:\.\d+)?)% more Storm travel speed$/i) && type('Storm')) {
      add('speed', line, 'The selected Storm moves faster; this is spatial travel speed and does not establish more hits.');
    } else if (positive(line, /^Supported Minions have (\d+(?:\.\d+)?)% increased Cooldown Recovery Rate for Command Skills$/i) &&
        (type('CommandableMinion') || type('CommandsMinions'))) {
      add('speed', line, 'Cooldown recovery applies specifically to supported minion Command Skills.', 'Requires a supported minion command action.');
    }

    if (positive(line, /^Supported Skills have (\d+(?:\.\d+)?)% more Skill Effect Duration$/i) && durationArea) {
      add('clear', line, 'The chosen skill has a continuing spatial effect and Duration; the source can extend its coverage time, without establishing extra hits.');
    } else if (positive(line, /^(\d+(?:\.\d+)?)% increased duration of Ground Surfaces created by Supported Skills$/i) && type('CreatesGroundEffect')) {
      add('clear', line, 'The source extends Ground Surfaces created by the selected skill; effect uptime depends on the surface persisting.');
    }
  }
  const primary = support.skillDefinitions?.find(definition => definition.primary) ?? support.skillDefinitions?.[0];
  const level = primary?.statSets[0]?.levels[0] as unknown as (Record<string, unknown> | undefined);
  if (primary?.supportRules?.addedTypes?.includes('Cooldown') && !input.lines.some(line => /have a Cooldown of/i.test(line))) {
    const cooldownMs = level?.cooldownMs;
    tradeoffs.add(typeof cooldownMs === 'number' && cooldownMs > 0 ? 'Support adds a ' + cooldownMs / 1000 + ' second cooldown.' : 'Support adds a cooldown.');
  }
  return { benefits, tradeoffs: [...tradeoffs], blocked: [...blocked] };
}
