import type { Candidate, Fact, Finding, Goal } from './types.ts';

const normal = (text: string) => text.replace(/\[(?:[^\]|]+\|)?([^\]]+)\]/g, '$1').replace(/\s+/g, ' ').trim();
const positive = (value: unknown) => typeof value === 'number' && Number.isFinite(value) && value > 0;
const costConversion = /\bMana Costs? (?:are |is )?Converted to Life Costs?\b/i;

function sourceResourceLines(input: Candidate) {
  const group = input.profile.group;
  return input.linked.flatMap((gem) => {
    const definitions = (gem.skillDefinitions || []).filter((definition) => definition.supportRules);
    if (definitions.length !== 1 || definitions[0].statSets.length !== 1) return [];
    const set = definitions[0].statSets[0];
    const level = group.supportMetadata?.[gem.id]?.level ?? 1;
    const row = set.levels.find((entry) => entry.level === level);
    if (!row) return [];
    return [...(set.staticLines || []), ...row.statLines].map((line) => normal(line.text));
  });
}

/** Source-scoped resource and defence leads; no resource pool or combat uptime is assumed. */
export function resourceFacts(input: Candidate): Finding {
  const { profile, encounter, costMultiplier } = input;
  const benefits: Fact[] = [];
  const tradeoffs: string[] = [];
  const blocked: string[] = [];
  const types = new Set([...profile.types].map((value) => value.toLowerCase()));
  const has = (...names: string[]) => names.some((name) => types.has(name.toLowerCase()));
  const selectedLevel = profile.group.level;
  const level = typeof selectedLevel === 'number' && Number.isSafeInteger(selectedLevel) && selectedLevel > 0
    ? profile.statSet?.levels.find((row) => row.level === selectedLevel) : undefined;
  const costs = Object.entries(level?.costs || {}).filter(([, value]) => positive(value));
  const hasMana = costs.some(([name]) => name.toLowerCase() === 'mana');
  const hasSpiritReservation = Object.entries(level?.reservations || {}).some(([name, value]) =>
    name.toLowerCase() === 'spirit' && positive(value));
  const linkedLines = sourceResourceLines(input);
  const lines = input.lines.map((line) => ({ line, text: normal(line) }));
  const payLife = [...linkedLines, ...lines.map((entry) => entry.text)].some((text) => costConversion.test(text));
  const hasExplicitCost = lines.some(({ text }) => /\b(?:less Cost|Mana Cost Efficiency|cost \d+(?:\.\d+)?% less)\b/i.test(text));
  const changesLevel = lines.some(({ text }) => /\b(?:to Level of Supported Skill|to Level of Supported Gem)/i.test(text));
  const multiplier = typeof costMultiplier === 'number' && Number.isFinite(costMultiplier) && costMultiplier >= 0
    ? costMultiplier : undefined;
  const combat = encounter.supportCombat;
  const companion = has('Companion');
  const totem = has('SummonsTotem', 'CreatesTotem');
  const minion = profile.minion || has('CreatesMinion');
  const persistent = has('Persistent');
  const physicalAttack = profile.attack && profile.hit && profile.components.has('Physical');
  const elementalHit = profile.hit && (profile.components.has('Fire') || profile.components.has('Cold') || profile.components.has('Lightning'));
  const convertedManaLeech = linkedLines.some((line) => /^Mana Leech from Supported Skills recovers based on Elemental Damage Types instead of Physical Damage$/i.test(line));
  const costLabels = costs.map(([resource]) => resource).join(', ');
  const activeCondition = 'The supported persistent skill must be active; available reservation and uptime are not established.';
  const actorCondition = profile.manual && !profile.minion ? undefined : 'Requires the player to use the supported skill directly.';

  function add(goal: Goal, line: string, why: string, condition?: string) {
    const figures = normal(line).match(/\d+(?:\.\d+)?/g)?.map(Number) ?? [];
    if (!line.startsWith('Cost multiplier ') && figures.length && figures.every((value) => value === 0)) return;
    if (!benefits.some((fact) => fact.goal === goal && fact.line === line)) benefits.push({ goal, line, why, ...(condition ? { condition } : {}) });
  }
  function warn(text: string) {
    if (!tradeoffs.includes(text)) tradeoffs.push(text);
  }
  function conditions(...values: (string | undefined)[]) {
    return values.filter(Boolean).join(' ') || undefined;
  }
  function reduction(line: string, value: number, efficiency: boolean, prerequisite?: string) {
    if (!positive(value)) return;
    if (!costs.length) {
      warn('Selected skill level has no evidenced positive payable cost; a cost saving cannot be established.');
      return;
    }
    if (efficiency && (!hasMana || payLife)) {
      warn(payLife ? 'Mana-to-Life cost conversion makes Mana Cost Efficiency inapplicable to the converted cost.' :
        'No positive Mana cost is evidenced for this selected skill level.');
      return;
    }
    if (!efficiency && value > 100) return;
    const factor = efficiency ? 1 / (1 + value / 100) : 1 - value / 100;
    if (multiplier !== undefined && factor * multiplier / 100 >= 1) {
      warn('The support cost multiplier offsets the displayed cost reduction; no lower upfront cost is established.');
      return;
    }
    if (efficiency && multiplier !== undefined && multiplier > 100) {
      warn('A higher support cost multiplier and additive Mana Cost Efficiency require a net-cost calculation.');
      return;
    }
    const condition = conditions(prerequisite,
      multiplier === undefined ? 'Confirm the support’s overall cost multiplier before treating this as a net saving.' : undefined,
      changesLevel ? 'The support changes effective skill level; recheck the resulting base cost.' : undefined,
      payLife ? 'The current links convert Mana cost to Life; verify the resulting Life expense.' : undefined);
    add('resource', line, efficiency ? 'Applies to the positive Mana cost evidenced at the selected skill level.' :
      'Applies to the evidenced selected-level cost (' + costLabels + '). This is a cost modifier, not an affordability estimate.', condition);
  }

  if (multiplier !== undefined && multiplier > 100) warn('Cost multiplier ' + multiplier + '%');
  if (multiplier !== undefined && multiplier < 100 && !hasExplicitCost) {
    if (costs.length) add('resource', 'Cost multiplier ' + multiplier + '%',
      'A lower source multiplier applies to the selected positive cost (' + costLabels + ').',
      conditions(changesLevel ? 'Effective skill level changes; verify final cost.' : undefined,
        payLife ? 'Verify Life-paid cost after linked conversion.' : undefined));
    else warn('A lower cost multiplier has no evidenced positive selected-level cost to reduce.');
  }

  // New support reservations are independent of the active skill’s reservation.
  const supportDefs = (input.support.skillDefinitions || []).filter((definition) => definition.supportRules);
  if (supportDefs.length === 1 && supportDefs[0].statSets.length === 1) {
    const supportLevel = supportDefs[0].statSets[0].levels.find((row) => row.level === 1);
    for (const [resource, value] of Object.entries(supportLevel?.reservations || {})) {
      if (positive(value)) warn('Support source adds ' + value + ' ' + resource + ' reservation; available reservation budget is unverified.');
    }
  }

  for (const { line, text } of lines) {
    const less = text.match(/^Supported Skills have (\d+(?:\.\d+)?)% less Cost$/i) || text.match(/^Supported Skills cost (\d+(?:\.\d+)?)% less if used while Empowered$/i);
    const efficiency = text.match(/^Supported Skills have (\d+(?:\.\d+)?)% increased Mana Cost Efficiency(?: if you've used a Mana Flask in the past 8 seconds)?$/i);

    if (less) reduction(line, Number(less[1]), false,
      /while Empowered/i.test(text) && combat?.empowered !== true ? 'Requires the supported use to be Empowered.' : undefined);
    else if (efficiency) reduction(line, Number(efficiency[1]), true,
      /Mana Flask in the past/i.test(text) && combat?.usedManaFlaskInPast8Seconds !== true ? 'Requires Mana Flask use within the past 8 seconds.' : undefined);
    else if (costConversion.test(text)) {
      warn(hasMana ? 'Mana cost is converted to Life cost; this shifts payment and may threaten Life rather than remove the expense.' :
        'Mana-to-Life conversion has no evidenced positive Mana cost on the selected skill.');
    } else if (/^Supported Skills Reserve a percentage of your maximum Life equal to \d+% of base Spirit Reservation$/i.test(text)) {
      warn(hasSpiritReservation ? 'Spirit-to-Life reservation changes the resource committed. A Life reservation and its affordability must be evaluated.' :
        'No positive Spirit reservation is evidenced for the selected skill; Life reservation conversion cannot establish a saving.');
    } else if (/^Supported Skills (?:have |gain )?(?:\d+% )?(?:increased Reservation Efficiency|less Reservation)$/i.test(text)) {
      if (hasSpiritReservation) add('resource', line, 'Selected skill has a positive source Spirit reservation.',
        'Confirm final Spirit reservation after support-specific reservations and multipliers.');
      else warn('No positive Spirit reservation is evidenced for the selected skill.');
    } else if (/^\d+% Increased Mana Regeneration Rate while a Supported Skill is active$/i.test(text)) {
      if (persistent) add('resource', line, 'Improves player Mana regeneration while the selected persistent skill is active.', activeCondition);
    } else if (/^Regenerate \d+(?:\.\d+)?% of maximum Life per second while a Supported Skill is active$/i.test(text)) {
      if (persistent) add('defence', line, 'Life regeneration applies during the supported persistent effect.', activeCondition);
    } else if (/^\d+% of maximum Life recovered on kill while a Supported Skill is active$/i.test(text)) {
      if (persistent) add('defence', line, 'Provides Life recovery on kills during the persistent effect.', conditions(activeCondition, 'Requires kills.'));
    } else if (/^\d+% Increased Recovery from Life Flasks while a Supported Skill is active$/i.test(text)) {
      if (persistent) add('defence', line, 'Improves Life Flask recovery during the persistent effect.', conditions(activeCondition, 'Requires a Life Flask with usable charges.'));
    } else if (/^(?:Gain \d+ .*Flask.*Charges (?:\d+ seconds after|when) you kill an enemy with Supported Skills|Enemies killed by Hits from Supported Skills grant \d+% more (?:Life|Mana) Flask Charges)$/i.test(text)) {
      if (profile.hit) add('resource', line, 'Provides flask-charge sustain on kills attributable to this hit skill.', 'Requires enemy kills; single-target charge sustain is not established.');
    } else if (/^Charged Shots with Supported Skills recover \d+% of their Mana cost when used$/i.test(text)) {
      if (profile.attack && profile.hit && has('Bow') && hasMana && !payLife) add('resource', line, 'Refunds Mana for qualifying Charged Shots from a Mana-paid bow attack.', 'Only Charged Shots refund Mana; ordinary shots still incur cost.');
    } else if (/^Supported Skills recover \d+(?:\.\d+)?% of maximum (Life|Mana) per Corpse consumed/i.test(text)) {
      if (has('GrantsStealth', 'TargetsDestructibleCorpses', 'TargetsDestructibleRareCorpses', 'ConsumesCorpses')) {
        if (/maximum Life per Corpse consumed/i.test(text)) add('defence', line, 'Life recovery scales with corpses consumed by the supported use.', 'Requires available corpses and consumption; no per-use corpse count is assumed.');
        if (/maximum Mana per Corpse consumed/i.test(text)) add('resource', line, 'Mana recovery scales with corpses consumed by the supported use.', 'Requires available corpses and consumption; no per-use corpse count is assumed.');
      }
    } else if (/^Supported Skills grant \d+ (?:Life|Mana) Flask Charges for each Corpse Consumed/i.test(text)) {
      if (has('TargetsDestructibleCorpses', 'TargetsDestructibleRareCorpses', 'ConsumesCorpses'))
        add('resource', line, 'Provides flask charges per corpse consumed.', 'Requires actual corpse consumption.');
    } else if (/^Skills Triggered by Supported Meta Skills have \d+% chance to refund half of their Energy cost$/i.test(text)) {
      if (has('GeneratesEnergy', 'Meta')) add('resource', line, 'Refunds part of the Meta activation Energy probabilistically.', 'Requires Energy-funded triggers; this is not a Mana or Spirit saving.');
    } else if (/^Skills Triggered by Supported Skills recover between \d+% and \d+% of cost on use$/i.test(text)) {
      if (has('TriggersOtherSkill')) add('resource', line, 'Refund applies to the triggered skill’s paid cost, not the triggering skill itself.', 'Requires a paid triggered skill; refund varies and can be zero.');
    } else if (/^Regenerate \d+(?:\.\d+)? Mana per second for \d+ seconds when a Supported Skill Shocks an enemy$/i.test(text)) {
      if (profile.hit) add('resource', line, 'Mana regeneration follows a Shock inflicted by the supported skill.', 'Requires actual Shock application; enemy Shock from other skills is not sufficient.');
    } else if (/^Recoup \d+% of your maximum Mana when a Persistent Reviving Minion created by Supported Skill dies$/i.test(text)) {
      if (minion && persistent) add('resource', line, 'Mana recovery is tied to the supported reviving minion’s death.', 'Requires a damageable, reviving minion and a death event.');
    } else if (/^When an Offering from Supported Skills dies, Regenerate \d+% of your Life and Mana per second/i.test(text)) {
      if (has('Offering')) {
        add('resource', line, 'Mana regeneration follows death of the supported Offering.', 'Requires an Offering to die; effect duration depends on its lifetime.');
        add('defence', line, 'Life regeneration follows death of the supported Offering.', 'Requires an Offering to die; effect duration depends on its lifetime.');
      }
    } else if (/\bAllies in (?:Blood|Mana) Fonts Leech (?:Life|Mana) equal to \d+% of Physical Damage dealt by Supported Totem$/i.test(text)) {
      if (totem) add(/Leech Life/i.test(text) ? 'defence' : 'resource', line,
        'The created totem supplies its specified leech font to allies within its radius.',
        'Requires allies inside the font and actual Physical damage from the totem.');
    } else if (/^Recover \d+% of maximum (Life|Mana) over four seconds when Supported Skills Cull an Enemy$/i.test(text)) {
      if (profile.hit) add(/maximum Life/i.test(text) ? 'defence' : 'resource', line, 'Recovery follows a Culling Blow from the supported skill.', 'Requires the supported skill to cull an enemy.');
    } else if (/^Leech \d+% of Physical Attack Damage from Supported Skills as (Life|Mana)$/i.test(text)) {
      const mana = /as Mana$/i.test(text);
      const matchingDamage = mana && convertedManaLeech ? profile.attack && elementalHit : physicalAttack;
      if (!minion && matchingDamage) add(mana ? 'resource' : 'defence', line,
        mana && convertedManaLeech ? 'An enabled linked source changes Mana leech to Elemental damage, and the selected attack has an evidenced Elemental hit component.' :
          'The selected skill has an evidenced Physical Attack hit component. Leech amount and limits are uncalculated.', actorCondition);
      else warn('Physical Attack Damage leech has no evidenced Physical Attack hit component on the selected skill.');
    } else if (/^Life Leeched by Supported Skills is not removed at full Life$/i.test(text)) {
      if (physicalAttack && lines.some((entry) => /^Leech \d+% of Physical Attack Damage .* as Life$/i.test(entry.text)))
        add('defence', line, 'Preserves the supported skill’s Life leech effects on reaching full Life.', actorCondition);
    } else if (/^Enemies Marked by Supported Skills cause you to Leech (Mana|Life) equal to \d+% of Physical Attack Damage they take from your Hits$/i.test(text)) {
      if (has('Mark')) add(/Leech Life/i.test(text) ? 'defence' : 'resource', line,
        'Applies leech to the player’s Physical Attack hits on a target marked by this skill.',
        'Requires the Mark on the target and subsequent player Physical Attack hits; these are separate from the Mark action.');
    } else if (/^Mana Leech from Supported Skills recovers based on Elemental Damage Types instead of Physical Damage$/i.test(text)) {
      if (elementalHit)
        add('resource', line, 'Changes the damage basis of existing Mana leech to evidenced Elemental hit damage.',
          'Requires an applicable Mana leech source; this support does not grant leech itself.');
    } else if (/\bSupported Skills restore \d+% of your maximum Life on use per Endurance Charge Consumed this way$/i.test(text)) {
      if (profile.manual && has('Melee')) add('defence', line, 'Restores Life when Endurance Charges are consumed by the supported use.', 'Requires Endurance Charges to spend.');
    } else if (/^Recover \d+% of maximum Energy Shield when a Supported Skill deals a Killing Blow to a Shocked enemy$/i.test(text)) {
      if (profile.hit) add('defence', line, 'Restores Energy Shield on the specified killing blow.', 'Requires a positive Energy Shield pool and a killing blow against a Shocked enemy.');
    } else if (/^Energy Shield Recharge begins immediately and is not interrupted by Damage/i.test(text)) {
      if (profile.manual && !persistent) add('defence', line, 'Triggers protected Energy Shield recharge during the supported skill use.', 'Requires a positive Energy Shield pool and being Stunned while using this skill.');
    } else if (/^When you enter Ready Stance with Supported Skills, gain Guard/i.test(text)) {
      if (has('ReadiedStance', 'EntersReadiedStance')) add('defence', line, 'Guard is granted on entering this skill’s Ready Stance.', 'Requires entering Ready Stance.');
    } else if (/^Gain \d+ Guard when you Stun an Enemy/i.test(text)) {
      if (profile.attack && has('ShieldSkill')) add('defence', line, 'Guard is granted for Stuns with the supported shield attack.', 'Requires actual Stuns; Heavy Stuns may add Guard as specified.');
    } else if (/^Grants \d+ Guard$/i.test(text)) {
      add('defence', line, 'The selected source effect grants Guard.', 'Requires the source effect itself to be activated; Guard uptime is unverified.');
    } else if (/^Allies in your Presence gain Guard equal to/i.test(text)) {
      if (persistent) add('defence', line, 'Grants Guard to allies in your Presence, not a direct player mitigation estimate.',
        conditions(activeCondition, 'Requires allies in Presence.'));
    } else if (/^Refractive Plating (?:causes \d+% of Armour to apply to Elemental Hit Damage taken|grants Deflection Rating equal to \d+% of Evasion Rating)$/i.test(text)) {
      if (persistent && has('Banner')) add('defence', line, 'The supported Banner’s Refractive Plating modifies mitigation for affected actors.',
        'Requires the Banner aura to affect the actor and a positive relevant Armour or Evasion value.');
    } else if (/^Enemy Hits have \d+% chance to treat all your Resistances as being \d+% while a Supported Skill is active$/i.test(text)) {
      if (persistent) add('defence', line, 'Incoming hits may use the specified resistance value during the persistent skill.',
        conditions(activeCondition, 'Benefit requires actual resistance below the specified value; resistance and chance outcomes are uncalculated.'));
    } else if (/^\d+% increased (?:Armour|Evasion Rating) while using Supported Skills per quarter second of Attack time of Supported Skill$/i.test(text)) {
      if (profile.attack && profile.manual && !has('Channel')) add('defence', line, 'Defence applies during the supported non-channelled attack and scales with its attack time.',
        'Requires positive relevant Armour or Evasion; actual attack time and uptime are uncalculated.');
    } else if (/^\d+% of Damage taken while using Supported Skills is Recouped as (Mana|Life) per quarter second of (Cast|Attack) time of Supported Skill$/i.test(text)) {
      const cast = /Cast time/i.test(text);
      if (profile.manual && !has('Channel') && (cast ? profile.spell : profile.attack)) add(/as Life/i.test(text) ? 'defence' : 'resource',
        line, 'Recoup applies to damage taken during the evidenced supported action.', 'Requires incoming damage during the action; actual action time and recoup limits are uncalculated.');
    } else if (/^(?:Minions from Supported Skills|Totems (?:created|summoned) by Supported Skills|Shades from Supported Skills) have (?:\+\d+% to (?:all )?(?:Maximum )?(?:Elemental |Fire )?Resistances?|\d+% more maximum Life)$/i.test(text)) {
      const correctActor = /^Totems/i.test(text) ? totem : /^Shades/i.test(text) ? has('CreatesShades') : minion;
      if (correctActor) add('defence', line, 'Increases durability of the supported created actor; does not grant the statistic to the player.');
    } else if (/^Companions from Supported Skills have \+\d+ to (?:Deflection|Evasion) Rating per \d+ (?:Deflection|Evasion) Rating you have$/i.test(text)) {
      if (companion) add('defence', line, 'Transfers a scaled defensive rating to the supported companion.', 'Requires a positive player rating of the named type.');
    } else if (/^Totems created by supported Skills regenerate \d+(?:\.\d+)?% of maximum Life per second per allied Totem in effect radius$/i.test(text)) {
      if (totem) add('defence', line, 'Created totems regenerate their own Life based on nearby allied totems.', 'Requires allied totems in radius.');
    } else if (/^\d+% of Damage you take from Hits is taken from Supported Companions' Life before you$/i.test(text)) {
      if (companion) add('defence', line, 'Redirects part of incoming Hit damage into the supported companion’s Life.', 'Requires a living damageable supported companion; redirected damage still depletes its Life.');
    } else if (/^You Recoup \d+% of Damage taken from Supported Minions' Life this way as Life$/i.test(text)) {
      if (companion) add('defence', line, 'Recoups Life based on damage redirected to the supported companion.', 'Requires the companion redirection effect and incoming Hits.');
    } else if (/^Lose up to \d+% of your maximum Runic Ward every \d+ seconds to heal nearby allies/i.test(text)) {
      if (persistent) add('defence', line, 'Spends player Runic Ward to heal nearby allies.', 'Requires available Runic Ward and nearby allies with missing Life; healing is split among eligible allies.');
    } else if (/^When a Supported Skill is used and goes on cooldown, recover \d+% of maximum Life per second of cooldown$/i.test(text)) {
      if (has('Cooldown')) add('defence', line, 'Provides recovery based on the supported skill entering cooldown.', 'Requires an actual use entering cooldown; increased cost and cooldown changes are separate.');
    }

    if (/\b(?:Gain .* as Extra (?:Energy Shield|Runic Ward) Cost|Cost \+\d+ Runic Ward|cost an additional .*Runic Ward|Cost \d+% of maximum Life|Lose \d+% of maximum Life, Mana, and Energy Shield|consume .*Flask charges|Consume all Endurance Charges|spend Runic Ward|remove \d+% of your maximum Life from a nearby Minion|Minions from Supported Skills (?:have \d+% less maximum Life|take \d+% of their maximum Life)|Lose up to .* Runic Ward|Gain Corrupted Blood equal to)/i.test(text)) warn(line);
  }

  return { benefits, tradeoffs, blocked };
}
