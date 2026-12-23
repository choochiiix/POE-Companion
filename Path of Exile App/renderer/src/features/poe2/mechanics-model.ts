import type { Poe2TreeData, TreeSnapshot } from './tree-types.ts';
import type { TheoryTerm } from './theory-data.ts';
import { allocationPath, allowedForBuild, indexTree, rootsFor, validateTreeSnapshot } from './tree-model.ts';

export type MechanicEdgeKind = 'generates' | 'consumes' | 'requires' | 'scales' | 'modifies' | 'prevents';
export type MechanicEdge = {
  from: string;
  to: string;
  kind: MechanicEdgeKind;
  evidence: 'modeled' | 'conditional' | 'reference';
  condition: string;
  note: string;
  sourceIds: string[];
};
export type MechanicGroup = 'Ailments' | 'Offence' | 'Defence' | 'Resources' | 'Skill delivery';
export type Mechanic = {
  id: string;
  name: string;
  group: MechanicGroup;
  summary: string;
  aliases: string[];
  edges: MechanicEdge[];
};

function edge(from: string, to: string, kind: MechanicEdgeKind, condition: string, note: string, ...keywords: string[]): MechanicEdge {
  return { from, to, kind, condition, note, evidence: 'conditional', sourceIds: keywords.map(key => 'keyword:' + key) };
}

// Every relationship cites the exact keyword records in the pinned local theory index.
export const mechanicCatalogVersion = 'poe2-mechanics-2';
export const mechanics: Mechanic[] = [
  {
    id: 'ignite', name: 'Ignite', group: 'Ailments',
    summary: 'Fire hit contribution, Flammability and Ignite magnitude have distinct roles.',
    aliases: ['ignite', 'ignites', 'ignited', 'igniting', 'flammability'],
    edges: [
      edge('fire-hit', 'flammability', 'generates', 'Damage must contribute to Flammability.', 'Flammability determines the chance for a hit to Ignite.', 'Flammability', 'Ignite'),
      edge('flammability', 'ignite', 'scales', 'A hit must apply Ignite using the target’s Flammability.', 'Application chance and the resulting ailment magnitude are separate.', 'Ignite', 'Flammability'),
      edge('ignite', 'ignite-damage', 'generates', 'Ignite must be applied to the target.', 'Ignite deals Fire damage over time.', 'Ignite'),
      edge('fire-hit', 'ignite-damage', 'scales', 'Only damage that contributes to the ailment is relevant.', 'The inflicting hit contributes to Ignite magnitude. Subsequent generic damage modifiers are not applied a second time.', 'Ignite', 'Contributes', 'Hit'),
      edge('hit-only-penetration', 'direct-ignite-benefit', 'prevents', 'Resistance Penetration applies to hits.', 'Penetration cannot be counted as a direct benefit to Ignite damage.', 'Penetration', 'Ignite'),
    ],
  },
  {
    id: 'freeze', name: 'Freeze / Chill', group: 'Ailments',
    summary: 'Cold damage can contribute to Freeze buildup or Chill; frozen and chilled states have distinct rules.',
    aliases: ['freeze', 'freezes', 'freezing', 'frozen', 'chill', 'chills', 'chilled', 'chilling'],
    edges: [
      edge('cold-hit', 'freeze', 'generates', 'Cold hit and Freeze buildup requirements apply.', 'Cold hits contribute Freeze buildup toward the frozen state.', 'Freeze', 'AilmentThreshold'),
      edge('freeze', 'frozen-enemy', 'requires', 'The target must reach the Freeze threshold.', 'Frozen targets cannot move or act; frozen-target payoffs require that state.', 'Freeze'),
      edge('ailment-threshold', 'freeze', 'modifies', 'The target’s Elemental Ailment Threshold applies.', 'The threshold affects Freeze buildup from contributing damage.', 'AilmentThreshold', 'Freeze'),
      edge('cold-hit', 'chill', 'generates', 'Chill magnitude must meet the minimum threshold.', 'Chill slows actions according to the relevant damage and target threshold.', 'Chill', 'AilmentThreshold'),
      edge('frozen-enemy', 'freeze-consumption', 'consumes', 'A skill or effect must explicitly consume Freeze.', 'Consumption and ordinary Freeze application are separate effects.', 'Freeze'),
    ],
  },
  {
    id: 'shock', name: 'Shock', group: 'Ailments',
    summary: 'Shock application depends on contributing damage and the target’s ailment threshold.',
    aliases: ['shock', 'shocks', 'shocked', 'shocking'],
    edges: [
      edge('lightning-hit', 'shock', 'generates', 'Lightning damage contributes to application chance.', 'The hit and target threshold determine the chance to apply Shock.', 'Shock', 'AilmentThreshold'),
      edge('shock', 'enemy-damage-taken', 'modifies', 'The target must be Shocked.', 'Shock increases the damage taken by affected targets.', 'Shock'),
      edge('ailment-threshold', 'shock', 'modifies', 'The target’s Elemental Ailment Threshold applies.', 'The threshold affects Shock application from contributing damage.', 'Shock', 'AilmentThreshold'),
      edge('shock', 'ignite-damage', 'modifies', 'The enemy is both Shocked and Ignited.', 'Ignite’s keyword explicitly identifies Shock as a damage mitigation modifier that can affect Ignite damage taken.', 'Shock', 'Ignite'),
      edge('shock', 'poison-damage', 'modifies', 'The enemy is both Shocked and Poisoned.', 'Poison’s keyword explicitly identifies Shock as a damage mitigation modifier that can affect Poison damage taken.', 'Shock', 'Poison'),
      edge('shock', 'bleeding-damage', 'modifies', 'The enemy is both Shocked and Bleeding.', 'Bleeding’s keyword explicitly identifies Shock as a damage mitigation modifier that can affect Bleeding damage taken.', 'Shock', 'Bleeding'),
    ],
  },
  {
    id: 'electrocute', name: 'Electrocution', group: 'Ailments',
    summary: 'Electrocution interrupts the target; it requires specific skill or effect rules.',
    aliases: ['electrocute', 'electrocutes', 'electrocuted', 'electrocution'],
    edges: [
      edge('specific-lightning-hit', 'electrocution-buildup', 'generates', 'The contributing skill or effect must explicitly allow Electrocution.', 'Lightning damage alone does not establish that contribution.', 'Electrocute', 'AilmentThreshold'),
      edge('electrocution', 'target-actions', 'prevents', 'The target must become Electrocuted.', 'Electrocution interrupts actions and temporarily prevents new actions.', 'Electrocute'),
    ],
  },
  {
    id: 'poison', name: 'Poison', group: 'Ailments',
    summary: 'Poison is Chaos damage over time; contributing hit damage and Poison chance serve different purposes.',
    aliases: ['poison', 'poisons', 'poisoned', 'poisoning'],
    edges: [
      edge('poison-chance', 'poison', 'requires', 'An explicit source of Poison chance is required.', 'Contributing damage does not inherently confer Poison chance.', 'Poison'),
      edge('physical-or-chaos-hit', 'poison-magnitude', 'scales', 'The hit must inflict Poison and its damage must contribute.', 'Physical and Chaos hit damage contribute to Poison magnitude by default.', 'Poison', 'Contributes'),
      edge('poison', 'poison-damage', 'generates', 'Poison must be applied to the target.', 'Poison deals Chaos damage over time.', 'Poison'),
      edge('poison', 'life', 'modifies', 'The target must be Poisoned.', 'Poison damage bypasses Energy Shield to remove Life.', 'Poison', 'EnergyShield'),
    ],
  },
  {
    id: 'bleeding', name: 'Bleeding', group: 'Ailments',
    summary: 'Physical hit damage contributes to Bleeding; application requires Bleeding chance.',
    aliases: ['bleed', 'bleeds', 'bleeding'],
    edges: [
      edge('bleeding-chance', 'bleeding', 'requires', 'An explicit source of chance to inflict Bleeding is needed.', 'Physical damage alone does not inherently inflict Bleeding.', 'Bleeding'),
      edge('physical-hit', 'bleeding-magnitude', 'scales', 'Only the contributing hit damage determines the base magnitude.', 'Bleeding damage is based on the inflicting Physical hit.', 'Bleeding', 'Hit'),
      edge('bleeding', 'bleeding-damage', 'generates', 'Bleeding must be applied to the target.', 'Bleeding deals Physical damage over time.', 'Bleeding'),
      edge('movement-or-aggravate', 'bleeding-damage', 'modifies', 'The target must be moving or Bleeding must be Aggravated.', 'These are stated Bleeding-specific damage conditions.', 'Bleeding'),
    ],
  },
  {
    id: 'critical-hits', name: 'Critical hits', group: 'Offence',
    summary: 'Critical chance and Critical Damage Bonus act on eligible hits.',
    aliases: ['critical hit', 'critical hits', 'critical strike', 'critical strikes', 'critical damage', 'critical weakness'],
    edges: [
      edge('skill-or-weapon-base-crit', 'critical-hit-chance', 'scales', 'Use the skill’s applicable base Critical Hit Chance.', 'Attack skills usually use their weapon’s base chance; spells can have skill-specific bases.', 'Critical'),
      edge('critical-hits', 'critical-damage', 'scales', 'The skill must be able to critically hit.', 'Critical Damage Bonus determines the extra damage of a Critical Hit.', 'Critical', 'CriticalDamageBonus'),
    ],
  },
  {
    id: 'armour-break', name: 'Armour break', group: 'Offence',
    summary: 'Breaking armour lowers the target’s Armour; the fully broken state has a separate payoff.',
    aliases: ['armour break', 'break armour', 'breaks armour', 'breaking armour', 'armour is broken', 'fully broken armour', 'broken armour', 'armour broken'],
    edges: [
      edge('armour-break-effect', 'target-armour', 'modifies', 'The effect must explicitly Break Armour.', 'Breaking Armour lowers the target’s Armour.', 'ArmourBreak', 'Armour'),
      edge('zero-armour-after-break', 'fully-broken-armour', 'requires', 'Armour must be brought to zero by Breaking Armour.', 'Fully Broken Armour is a distinct temporary state.', 'ArmourBreak'),
      edge('fully-broken-armour', 'physical-hit-payoff', 'modifies', 'The target is a non-player with Fully Broken Armour.', 'The keyword describes a Physical hit damage-taken benefit for that state.', 'ArmourBreak', 'Hit'),
    ],
  },
  {
    id: 'exposure', name: 'Exposure', group: 'Offence',
    summary: 'Exposure reduces elemental resistances; the source and target rarity affect its impact.',
    aliases: ['exposure', 'fire exposure', 'cold exposure', 'lightning exposure'],
    edges: [
      edge('exposure-effect', 'enemy-elemental-resistance', 'modifies', 'The relevant elemental Exposure must be applied.', 'Exposure lowers total Elemental Resistance; specific sources can override defaults.', 'Exposure'),
      edge('target-rarity', 'exposure-effect', 'modifies', 'The affected enemy’s rarity must be considered.', 'Higher rarity enemies are less affected by Exposure.', 'Exposure'),
    ],
  },
  {
    id: 'curses', name: 'Curses', group: 'Offence',
    summary: 'Curses debuff targets and are subject to a target limit and rarity-based effect rules.',
    aliases: ['curse', 'curses', 'cursed', 'curse effect', 'curse limit'],
    edges: [
      edge('curse-application', 'target-debuff', 'generates', 'A skill or effect must apply the Curse.', 'The Curse’s own text determines its debuff.', 'Curse'),
      edge('curse-limit', 'active-curses', 'modifies', 'The relevant limit and already active Curses apply.', 'Targets have a limit to simultaneous Curses.', 'Curse'),
      edge('target-rarity', 'curse-effect', 'modifies', 'The target rarity must be established.', 'Higher rarity targets are less affected by Curses.', 'Curse'),
    ],
  },
  {
    id: 'stun', name: 'Stun', group: 'Offence',
    summary: 'Light Stun and Heavy Stun use distinct application mechanisms and interrupt actions.',
    aliases: ['stun', 'stuns', 'stunned', 'stunning', 'heavy stun', 'light stun', 'stun buildup'],
    edges: [
      edge('hit', 'light-stun', 'generates', 'The hit must meet the relevant damage and chance requirements.', 'Light Stun occurs when an eligible hit rolls enough chance.', 'Stun', 'LightStun'),
      edge('hit', 'heavy-stun-buildup', 'generates', 'The target must be able to receive Heavy Stun buildup.', 'Heavy Stun buildup fills a distinct stun bar.', 'Stun', 'HeavyStun'),
      edge('heavy-stun-buildup', 'heavy-stun', 'requires', 'The Heavy Stun bar must fill.', 'Heavy Stun interrupts and prevents actions for its duration.', 'HeavyStun'),
    ],
  },
  {
    id: 'es-recovery', name: 'Energy Shield / Recovery', group: 'Defence',
    summary: 'Energy Shield absorbs eligible damage; recharge depends on time since losing Energy Shield.',
    aliases: ['energy shield', 'energy shield recharge', 'recharge'],
    edges: [
      edge('energy-shield', 'life-protection', 'modifies', 'The damage must be eligible to be absorbed by Energy Shield.', 'Energy Shield ordinarily takes damage in place of Life.', 'EnergyShield'),
      edge('energy-shield-loss', 'recharge', 'prevents', 'Further Energy Shield loss interrupts the delay or recharge.', 'Recharge begins after a period without losing Energy Shield.', 'ESRecharge'),
      edge('poison', 'energy-shield-protection', 'prevents', 'The incoming damage is Poison damage.', 'Poison normally bypasses Energy Shield.', 'EnergyShield', 'Poison'),
      edge('bleeding', 'energy-shield-protection', 'prevents', 'The incoming damage is Bleeding damage.', 'Bleeding normally bypasses Energy Shield.', 'EnergyShield', 'Bleeding'),
    ],
  },
  {
    id: 'armour', name: 'Armour', group: 'Defence',
    summary: 'Armour mitigates eligible hits; mitigation depends on the damage of each individual hit.',
    aliases: ['armour'],
    edges: [
      edge('armour', 'physical-hit-damage', 'modifies', 'Armour applies to Physical hit damage by default.', 'The effectiveness of Armour depends on the hit’s damage, favouring smaller hits.', 'Armour'),
    ],
  },
  {
    id: 'block', name: 'Block', group: 'Defence',
    summary: 'Blocking prevents eligible incoming hit damage, with stun and skill restrictions.',
    aliases: ['block', 'blocks', 'blocked', 'blocking', 'block chance'],
    edges: [
      edge('block', 'incoming-hit-damage', 'prevents', 'The incoming hit must be blockable and the defender able to Block.', 'Blocking prevents the hit’s damage.', 'Block'),
      edge('frozen-enemy', 'block', 'prevents', 'The defender is Frozen.', 'The Block keyword identifies Freeze as a restriction on Blocking.', 'Block', 'Freeze'),
      edge('light-stun', 'block', 'prevents', 'The defender is Stunned.', 'The Block keyword identifies Stun as a restriction on Blocking.', 'Block', 'Stun'),
      edge('heavy-stun', 'block', 'prevents', 'The defender is Heavily Stunned.', 'The Block keyword identifies Stun as a restriction on Blocking.', 'Block', 'Stun'),
      edge('block', 'recoup-from-blocked-hit', 'prevents', 'The incoming hit is Blocked and its damage prevented.', 'Recoup depends on damage actually taken from a Hit; a fully prevented hit supplies none.', 'Block', 'Recoup'),
    ],
  },
  {
    id: 'evasion', name: 'Evasion / Accuracy', group: 'Defence',
    summary: 'The attacker’s Accuracy and the defender’s Evasion determine eligible hit avoidance.',
    aliases: ['evasion', 'evade', 'evades', 'evaded', 'accuracy'],
    edges: [
      edge('accuracy', 'chance-to-hit', 'scales', 'The attack checks Accuracy against Evasion.', 'Accuracy is used to determine an attack’s chance to hit.', 'Accuracy', 'Evasion'),
      edge('evasion', 'incoming-hit', 'prevents', 'The hit must be subject to Evasion.', 'Evading prevents a hit from hitting the target at all.', 'Evasion'),
    ],
  },
  {
    id: 'leech', name: 'Leech', group: 'Resources',
    summary: 'Leech recovers a stated resource through eligible damage; watch the resource and recovery rules.',
    aliases: ['leech', 'leeches', 'leeched', 'leeching'],
    edges: [
      edge('eligible-hit', 'leech-instance', 'generates', 'The hit must deal damage covered by a Leech source.', 'Leech ordinarily derives recovery from hit damage.', 'Leech'),
      edge('leech-instance', 'resource-recovery', 'modifies', 'Use the resource specified by the Leech effect.', 'The keyword distinguishes Life, Mana, Energy Shield and Rage leech.', 'Leech'),
      edge('leech-instance', 'rage', 'modifies', 'The Leech effect must explicitly recover Rage.', 'The Leech keyword includes Rage among its possible recovery resources.', 'Leech', 'Rage'),
    ],
  },
  {
    id: 'recoup', name: 'Recoup', group: 'Resources',
    summary: 'Recoup is resource recovery derived from damage actually taken from a hit.',
    aliases: ['recoup', 'recouped', 'recouping'],
    edges: [
      edge('incoming-hit-damage-taken', 'recoup', 'generates', 'Damage must be taken from a Hit and a Recoup effect must apply.', 'Recoup recovers a stated resource over time based on the damage taken.', 'Recoup'),
    ],
  },
  {
    id: 'spirit', name: 'Spirit / Reservation', group: 'Resources',
    summary: 'Persistent Skills can reserve Spirit or another specified resource; weapon sets may differ.',
    aliases: ['spirit', 'reservation', 'reserve', 'reserves', 'reserved', 'reserving'],
    edges: [
      edge('spirit', 'persistent-skills', 'requires', 'Available Spirit must cover the specified reservation.', 'Persistent skills often require Spirit to remain active.', 'Spirit', 'Persistent'),
      edge('reservation', 'available-resource', 'modifies', 'Use the resource named by the reservation.', 'Reservation prevents part of a resource being used for other purposes.', 'Reservation'),
      edge('weapon-set', 'available-spirit', 'modifies', 'Account for set-specific weapons, passives and persistent skills.', 'Spirit availability can differ between weapon sets.', 'Spirit'),
    ],
  },
  {
    id: 'charges', name: 'Charges', group: 'Resources',
    summary: 'Endurance, Frenzy and Power Charges have distinct generation and spending rules.',
    aliases: ['frenzy charge', 'frenzy charges', 'power charge', 'power charges', 'endurance charge', 'endurance charges'],
    edges: [
      edge('charge-generation-effect', 'charge', 'generates', 'A specified generation trigger and charge type apply.', 'Charge-generating skills and effects provide the specified Charges.', 'Charges'),
      edge('charge', 'skill-payoff', 'consumes', 'A skill or effect must explicitly consume the matching charge type.', 'Charges have no inherent benefits but can fuel skills and effects.', 'Charges'),
    ],
  },
  {
    id: 'rage', name: 'Rage', group: 'Resources',
    summary: 'Rage is generated and lost over time; attack damage and spending may depend on the current amount.',
    aliases: ['rage', 'maximum rage'],
    edges: [
      edge('rage-generation-effect', 'rage', 'generates', 'A generation effect must apply and the resource must be below its limit.', 'Rage has specific generation and loss rules.', 'Rage'),
      edge('rage', 'attack-damage', 'scales', 'The damage must be Attack damage.', 'Rage grants an Attack damage benefit based on the amount held.', 'Rage'),
    ],
  },
  {
    id: 'minions', name: 'Minions', group: 'Skill delivery',
    summary: 'Minions are summoned allies with their own rules; persistent minions reserve Spirit.',
    aliases: ['minion', 'minions'],
    edges: [
      edge('minion-skill', 'summoned-ally', 'generates', 'The skill must summon a Minion.', 'Minions accompany and fight alongside the player.', 'Minion'),
      edge('persistent-minion', 'spirit-reservation', 'requires', 'The Minion must be Persistent and active.', 'Persistent Minions reserve Spirit while active.', 'Minion', 'Spirit', 'Persistent'),
    ],
  },
  {
    id: 'totems', name: 'Totems', group: 'Skill delivery',
    summary: 'Totems use skills for you, benefit from your stats and have their own defensive stats.',
    aliases: ['totem', 'totems'],
    edges: [
      edge('totem-skill', 'totem', 'generates', 'An effect must create a Totem.', 'Totems are allied constructs that use skills on your behalf.', 'Totem'),
      edge('player-stats', 'totem-skill', 'scales', 'The applicable stats must affect the Totem’s skill.', 'Totem skills benefit from your stats; Totems are distinct from Minions.', 'Totem', 'Minion'),
      edge('totem-limit', 'active-totems', 'modifies', 'The applicable Totem limit must allow the summoned Totem.', 'Different types of Totem share the limit by default.', 'Totem'),
    ],
  },
  {
    id: 'triggers', name: 'Triggered skills', group: 'Skill delivery',
    summary: 'A triggered skill occurs through a specified trigger; trigger conditions and ordinary skill use differ.',
    aliases: ['trigger', 'triggers', 'triggered', 'triggering'],
    edges: [
      edge('trigger-condition', 'triggered-skill', 'generates', 'The effect must trigger an eligible skill and its conditions must be met.', 'Triggered skills occur immediately without an ordinary cast or attack time.', 'Trigger'),
      edge('multiple-trigger-methods', 'triggered-skill', 'prevents', 'Multiple triggering methods apply to the same skill.', 'The keyword states that conflicting trigger methods disable that skill.', 'Trigger'),
      edge('generated-energy', 'triggered-skill', 'requires', 'The Meta Skill must explicitly generate and use Energy.', 'Energy belongs to its generating Meta Skill and may fuel triggers.', 'Energy', 'Trigger'),
    ],
  },
  {
    id: 'warcries', name: 'Warcries / Empower', group: 'Skill delivery',
    summary: 'Warcries count nearby enemy Power and may Empower subsequent eligible attacks.',
    aliases: ['warcry', 'warcries', 'empower', 'empowered', 'empowers'],
    edges: [
      edge('nearby-enemy-power', 'warcry-effect', 'scales', 'The Warcry must count enemies within its area.', 'Warcries can depend on the total enemy Power counted.', 'Warcry'),
      edge('warcry', 'empowered-attack', 'modifies', 'The subsequent melee Attack must be eligible for that Warcry.', 'Warcries may Empower subsequent attacks, according to their text.', 'Warcry'),
      edge('empowered-skill-modifier', 'empowered-skill', 'scales', 'A modifier must explicitly apply to Empowered Skills.', 'Empowered Skills have no inherent bonus just for being Empowered.', 'Empowered'),
    ],
  },
  {
    id: 'projectiles', name: 'Projectiles', group: 'Skill delivery',
    summary: 'Projectile delivery and collision rules determine which targets can be hit.',
    aliases: ['projectile', 'projectiles', 'pierce', 'pierces', 'piercing', 'chain', 'chains', 'chaining', 'fork', 'forks', 'forking'],
    edges: [
      edge('projectile', 'target-hit', 'requires', 'The Projectile must collide according to its delivery rules.', 'Projectiles usually impact targets when they hit them; projectiles fired together can have hit restrictions.', 'Projectile'),
      edge('pierce', 'projectile-collision', 'modifies', 'The Projectile has an available Pierce.', 'Pierce allows a Projectile to pass through a target while damaging it.', 'Pierce'),
      edge('fork-or-chain', 'projectile-direction', 'modifies', 'The applicable collision behaviour and priority must allow it.', 'Fork splits a Projectile, while Chain redirects it to another target.', 'Fork', 'Chain'),
    ],
  },
];

export type MechanicSource = {
  id: string;
  type: 'skill' | 'support' | 'item' | 'passive' | 'theory';
  name: string;
  detail: string;
  evidence: 'candidate' | 'reference';
  condition: string;
  matchedText: string;
  matchedTerms: string[];
  matchedClauses: string[];
  role: 'generation' | 'consumption' | 'condition' | 'modification' | 'prevention' | 'mention';
};

export type MechanicSourceInput = Pick<MechanicSource, 'id' | 'type' | 'name' | 'detail'>;

export function readableMechanicText(text: string): string {
  return text.replace(/\[(?:[^\]|]+\|)?([^\]]+)\]/g, '$1').replace(/\r\n/g, '\n').trim();
}

function mechanicPattern(term: string): RegExp {
  return new RegExp('\\b' + term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i');
}

function explicitScope(mechanic: Mechanic, line: string): boolean {
  if (mechanic.id === 'spirit') {
    return /\b(?:reserv(?:e|es|ed|ing|ation)|maximum spirit|available spirit|spirit cost|spirit efficiency)\b|\d+\s+(?:to\s+)?spirit\b|\bincreased spirit\b/i.test(line);
  }
  if (mechanic.id === 'es-recovery') return /\benergy shield\b/i.test(line);
  if (mechanic.id === 'projectiles') return /\bprojectiles?\b/i.test(line);
  return true;
}

function candidateRole(text: string): MechanicSource['role'] {
  if (/\b(?:cannot|immune|immunity|prevent|avoid)\b/i.test(text)) return 'prevention';
  if (/\b(?:consume|consumes|consumed|spend|spends|spent|expend)\b/i.test(text)) return 'consumption';
  if (/\b(?:when|while|if|against|per|with|requires)\b/i.test(text)) return 'condition';
  if (/\b(?:inflict|inflicts|apply|applies|gain|gains|generate|generates|summon|summons)\b/i.test(text)) return 'generation';
  if (/\b(?:increased|reduced|more|less|chance|additional|magnitude|duration|effect)\b/i.test(text)) return 'modification';
  return 'mention';
}

/** Text candidates require a whole-term match in an effect clause, never a record name. */
export function mechanicSources(mechanic: Mechanic, sources: MechanicSourceInput[]): MechanicSource[] {
  const patterns = mechanic.aliases.map(term => ({ term, pattern: mechanicPattern(term) }));
  const results: MechanicSource[] = [];
  for (const source of sources) {
    const lines = readableMechanicText(source.detail).split(/\n+|(?<=[.!?])\s+/).map(line => line.trim()).filter(Boolean);
    const matched = lines.map(line => ({ line, terms: patterns.filter(({ pattern }) => pattern.test(line)).map(({ term }) => term) }))
      .filter(({ line, terms }) => terms.length && explicitScope(mechanic, line));
    if (!matched.length) continue;
    const first = matched[0]!;
    results.push({
      ...source, evidence: 'candidate',
      condition: 'Matching source text only. Confirm the exact effect, actor and conditions before using it in a build.',
      matchedText: first.line,
      matchedTerms: [...new Set(matched.flatMap(row => row.terms))],
      matchedClauses: [...new Set(matched.map(row => row.line))],
      role: candidateRole(first.line),
    });
  }
  return results;
}

export function mechanicReferenceTerms(mechanic: Mechanic, terms: TheoryTerm[]): TheoryTerm[] {
  const ids = [...new Set(mechanic.edges.flatMap(row => row.sourceIds))];
  const indexed = new Map(terms.map(term => [term.id, term]));
  return ids.flatMap(id => {
    const term = indexed.get(id);
    return term ? [term] : [];
  });
}
export type SharedMechanicSource = {
  id: string;
  left: MechanicSource;
  right: MechanicSource;
  commonClauses: string[];
};

/** Intersect source records by type and exact identity; retain each independently matched clause. */
export function sharedMechanicSources(left: MechanicSource[], right: MechanicSource[]): SharedMechanicSource[] {
  const key = (row: MechanicSource) => JSON.stringify([row.type, row.id]);
  const indexed = new Map(right.map(row => [key(row), row]));
  return left.flatMap(row => {
    const match = indexed.get(key(row));
    if (!match) return [];
    const otherClauses = new Set(match.matchedClauses);
    return [{
      id: key(row), left: row, right: match,
      commonClauses: row.matchedClauses.filter(clause => otherClauses.has(clause)),
    }];
  }).sort((a, b) => Number(b.commonClauses.length > 0) - Number(a.commonClauses.length > 0)
    || a.left.name.localeCompare(b.left.name) || a.id.localeCompare(b.id));
}

// Exact endpoint identities belonging to each documented mechanic. Combined and generic
// states are not anchors unless the existing relationship explicitly establishes that scope.
const mechanicAnchors: Record<string, readonly string[]> = {
  ignite: ['ignite', 'ignite-damage', 'flammability', 'direct-ignite-benefit'],
  freeze: ['freeze', 'frozen-enemy', 'chill', 'freeze-consumption'],
  shock: ['shock'],
  electrocute: ['electrocution', 'electrocution-buildup'],
  poison: ['poison', 'poison-magnitude', 'poison-damage'],
  bleeding: ['bleeding', 'bleeding-magnitude', 'bleeding-damage'],
  'critical-hits': ['critical-hits', 'critical-hit-chance', 'critical-damage'],
  'armour-break': ['armour-break-effect', 'fully-broken-armour'],
  exposure: ['exposure-effect'],
  curses: ['curse-application', 'curse-limit', 'active-curses', 'curse-effect'],
  stun: ['light-stun', 'heavy-stun', 'heavy-stun-buildup'],
  'es-recovery': ['energy-shield', 'energy-shield-protection', 'recharge', 'energy-shield-loss'],
  armour: ['armour', 'target-armour'],
  block: ['block'],
  evasion: ['evasion', 'accuracy', 'chance-to-hit'],
  leech: ['leech-instance'],
  recoup: ['recoup', 'recoup-from-blocked-hit'],
  spirit: ['spirit', 'spirit-reservation', 'available-spirit', 'reservation'],
  charges: ['charge', 'charge-generation-effect'],
  rage: ['rage'],
  minions: ['minion-skill', 'persistent-minion', 'summoned-ally'],
  totems: ['totem', 'totem-skill', 'totem-limit', 'active-totems'],
  triggers: ['trigger-condition', 'triggered-skill', 'multiple-trigger-methods', 'generated-energy'],
  warcries: ['warcry', 'warcry-effect', 'empowered-attack', 'empowered-skill'],
  projectiles: ['projectile', 'projectile-collision', 'projectile-direction'],
};

export type MechanicTrailStep = {
  mechanicId: string;
  edge: MechanicEdge;
  forward: boolean;
  from: string;
  to: string;
};

/** Breadth-first traversal returns the minimum documented edge count, preserving every edge's direction. */
export function shortestMechanicTrail(leftId: string, rightId: string, directedOnly = false): MechanicTrailStep[] | undefined {
  if (leftId === rightId) return [];
  const starts = mechanicAnchors[leftId];
  const targets = new Set(mechanicAnchors[rightId] ?? []);
  if (!starts?.length || !targets.size) return;
  const adjacency = new Map<string, MechanicTrailStep[]>();
  function add(step: MechanicTrailStep) {
    const previous = adjacency.get(step.from) ?? [];
    adjacency.set(step.from, [...previous, step]);
  }
  for (const mechanic of mechanics) {
    for (const edge of mechanic.edges) {
      add({ mechanicId: mechanic.id, edge, forward: true, from: edge.from, to: edge.to });
      if (!directedOnly) add({ mechanicId: mechanic.id, edge, forward: false, from: edge.to, to: edge.from });
    }
  }
  const queue = [...starts];
  const seen = new Set(starts);
  const previous = new Map<string, MechanicTrailStep>();
  for (let index = 0; index < queue.length; index++) {
    const vertex = queue[index]!;
    if (targets.has(vertex)) {
      const result: MechanicTrailStep[] = [];
      let step = previous.get(vertex);
      while (step) {
        result.push(step);
        step = previous.get(step.from);
      }
      return result.reverse();
    }
    for (const step of adjacency.get(vertex) ?? []) {
      if (seen.has(step.to)) continue;
      seen.add(step.to);
      previous.set(step.to, step);
      queue.push(step.to);
    }
  }
}

export type PathCandidate = { targetId:string; path:string[]; cost:number; category:'passive'|'ascendancy'; qualitative:boolean };
export function recommendTreePaths(data:Poe2TreeData, snapshot:TreeSnapshot, budget:number, limit=100): {paths:PathCandidate[]; evaluated:number; truncated:boolean; errors:string[]} {
  const nodes=indexTree(data,snapshot.className,undefined,snapshot.ascendancy), roots=rootsFor(data,snapshot.className,snapshot.ascendancy), selected=new Set(snapshot.allocatedNodeIds);
  const cls=data.classes.find(row=>row.name===snapshot.className);
  if(!cls) return {paths:[],evaluated:0,truncated:false,errors:['Selected class is unavailable in this tree snapshot.']};
  const ascId=cls.ascendancies.find(row=>row.name===snapshot.ascendancy)?.id??'';
  const errors=validateTreeSnapshot(snapshot,nodes,roots,cls.treeIndex,ascId);
  const cap=Math.max(0,Math.min(100,Math.floor(limit))), maxCost=Math.max(0,Math.min(10,Math.floor(budget)));
  const paths:PathCandidate[]=[];
  const shared=new Set([...roots,...[...selected].filter(id=>!snapshot.nodeWeaponSets[id]?.length)])
  const allowed=(n:ReturnType<typeof indexTree> extends Map<string,infer T>?T:never)=>n.type!=='masteryMarker'&&!snapshot.nodeWeaponSets[n.id]?.length&&allowedForBuild(n,cls.treeIndex,ascId)
  const frontier=[...shared], seen=new Set(frontier)
  for(let i=0;i<frontier.length&&paths.length<=cap;i++){
    const parent=frontier[i]
    for(const id of nodes.get(parent)?.links??[]){
    if(seen.has(id))continue
    seen.add(id)
    const node=nodes.get(id)
    if(!node||!allowed(node))continue
    if(selected.has(node.id)||node.type==='classStart'||node.type==='masteryMarker'||!allowedForBuild(node,cls.treeIndex,ascId)) continue;
    const category=node.ascendancyId?'ascendancy':'passive';
    const path=allocationPath(nodes,roots,shared,node.id,allowed);
    if(!path?.length)continue;const cost=path.filter(k=>!nodes.get(k)?.isFree).length;if(cost>maxCost)continue;frontier.push(id);
    paths.push({targetId:node.id,path,cost,category,qualitative:!!node.isKeystone});
  }
  }
  paths.sort((a,b)=>a.cost-b.cost||Number(a.qualitative)-Number(b.qualitative)||a.targetId.localeCompare(b.targetId));
  const candidates=paths.slice(0,cap);
  const legal=candidates.filter(candidate=>!validateTreeSnapshot({...snapshot,allocatedNodeIds:[...selected,...candidate.path]},nodes,roots,cls.treeIndex,ascId).length);
  return {paths:legal,evaluated:candidates.length,truncated:paths.length>cap,errors};
}

export function compareTreeSnapshots(left:TreeSnapshot,right:TreeSnapshot) {
  const a=new Set(left.allocatedNodeIds),b=new Set(right.allocatedNodeIds);
  const sameClass=left.className===right.className, sameAsc=sameClass&&left.ascendancy===right.ascendancy;
  return {compatible:sameAsc, added:[...b].filter(id=>!a.has(id)).sort(), removed:[...a].filter(id=>!b.has(id)).sort(), retained:[...a].filter(id=>b.has(id)).sort(), limitation:sameAsc?'':sameClass?'Ascendancy differs; allocation legality cannot be compared.':'Class differs; allocation legality cannot be compared.'};
}
