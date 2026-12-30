import type { TheoryTerm } from '../theory-data.ts';

// The source often uses a noun as the headword where a modifier uses a verb.
// These are search spellings, not extra evidence for source citations.
export const actions: Record<string, string[]> = {
  Use: ['using', 'on use', 'when you use', 'used'],
  Cast: ['casting', 'cast a spell', 'self cast', 'self-cast'],
  Trigger: ['trigger', 'triggering', 'triggered', 'triggers'],
  Inflict: ['inflicted', 'inflicting', 'apply', 'applying'],
  Hit: ['on hit', 'hits', 'hitting', 'when hit'],
  KillingBlow: ['killing blows', 'kill with a hit'],
  Kill: ['kills', 'on kill', 'killed', 'killing'],
  Consume: ['consume', 'consumed', 'consuming', 'consumption'],
  GainResource: ['gain', 'gained', 'gaining', 'on gain'],
  Spend: ['spent', 'spending', 'cost', 'pay'],
  Sacrifice: ['sacrifice life', 'sacrificing'],
  Reservation: ['reserve', 'reserved', 'reserving'],
  Recover: ['recovery', 'recovering', 'restore'],
  Regenerate: ['regen', 'regeneration', 'regenerating'],
  ESRecharge: ['recharge', 'recharging', 'es recharge'],
  Leech: ['leeching', 'leeched'],
  Recoup: ['recouped', 'recouping'],
  Evade: ['evading', 'evaded'],
  Block: ['blocked', 'blocking hits'],
  Avoid: ['avoiding', 'avoidance', 'avoided'],
  Deflect: ['deflected', 'deflection'], Interrupt: ['interrupting', 'interrupted'],
  Grant: ['grants', 'granted', 'granting'], Deal: ['dealing', 'damage dealt', 'deals'],
  Take: ['taken', 'taking', 'damage taken'], Prevent: ['prevented', 'preventing'],
  Stack: ['stacks', 'stacking'], Expire: ['expires', 'expiry', 'expired'],
  Strike: ['strikes', 'striking'], Stun: ['stunning', 'stunned'],
  DodgeRoll: ['dodge', 'roll', 'dodge rolling'],
  Attack: ['attack', 'attacking'],
  Channelling: ['channel', 'channeling', 'channeled'],
  Command: ['commanding', 'commanded'],
  Parry: ['parried', 'parrying'],
  Reload: ['reloading'],
  Sprint: ['sprinting'],
  Aggravate: ['aggravate', 'aggravated'],
  ArmourBreak: ['break armour', 'break armor', 'breaking armour'],
  Shatter: ['shattering', 'shattered'],
  Shapeshift: ['shapeshifting', 'shapeshifted'],
  Knockback: ['knock back', 'knocked back'],
  Chain: ['chaining'], Fork: ['forking'], Pierce: ['piercing'], Split: ['splitting'],
  CullingStrike: ['cull', 'culling'], Conversion: ['convert', 'converted'],
};

export const spellings: Record<string, string[]> = {
  ...actions,
  Allies: ['ally'], Accuracy: ['chance to hit'], Immune: ['immunity', 'immune to'],
  Skill: ['skills', 'skill gem', 'skill gems'], SupportGem: ['support', 'support gem', 'supported', 'supported skills'],
  DurationSkill: ['skill effect duration'], Increased: ['increase', 'increases'], Reduced: ['reduce', 'reductions'],
  More: ['multiplicative'], Chance: ['probability'], AddedDamage: ['flat damage', 'added'],
  Additional: ['extra projectile', 'additional projectiles'], While: ['while active'],
  DamageOverTime: ['dot', 'dots'], EnergyShield: ['es'], Armour: ['armor'],
  Critical: ['crit', 'critical strike'], Resistances: ['res', 'resists', 'resistance'],
  Ailments: ['ailment'], Charges: ['frenzy charge', 'endurance charge', 'power charge'],
  AoESkill: ['aoe', 'area of effect'], Buff: ['buffs'], Debuff: ['debuffs'],
  Bleeding: ['bleed', 'bleeds'], Ignite: ['ignites', 'igniting'], Poison: ['poisoning'],
  Electrocute: ['electrocute', 'electrocuting'], Spell: ['spell'], Recently: ['last 4 seconds'],
  AilmentThreshold: ['ailment threshold'], Gain: ['gain as extra', 'added as'],
  BuffMagnitude: ['magnitude'], Life: ['hp', 'health'], Mana: ['mp'],
};

const damageGuide = 'https://mobalytics.gg/poe-2/guides/damage-defence-calc-order';

const companion: Array<[string, string, string, string?]> = [
  ['Skill', 'Skill', 'An ability your character can perform or activate. [Attack|Attacks] and [Spell|spells] are two common types. A skill can come from a gem or another source such as an item.\n\n[SupportGem|Support gems] change the skill they are socketed into. Check the support for restrictions.', 'Support_Gems'],
  ['Grant', 'Grant', 'Give a stat, skill or effect to the stated recipient. A [Buff|buff] can grant a benefit for its duration. An item can grant a skill while the item is equipped.', 'Buff'],
  ['Deal', 'Deal damage', 'Describes damage from the source’s point of view. Check who dealt it. Your [Minion|minion] can deal damage without you dealing it yourself.\n\nThe target’s mitigation and modifiers to [Take|damage taken] determine how much of that damage reaches the target.', 'Pre-mitigation_Damage'],
  ['Take', 'Take damage', 'Describes damage received by the target. Its mitigation, such as [Resistances] or [Armour], applies before its modifiers to damage taken.\n\nA condition that requires damage from a [Hit|hit] excludes [DamageOverTime|damage over time].', damageGuide],
  ['Avoid', 'Avoid', 'A chance to avoid an effect is a chance to escape that specific outcome. Avoiding an [Ailments|ailment] does not by itself prevent the [Hit|hit] or its damage.\n\n[Evade|Evading] instead prevents the hit from connecting.', 'https://mobalytics.gg/poe-2/guides/defences-basics'],
  ['Prevent', 'Prevent', 'Stop some or all of a stated outcome. The amount and the kind of event matter. For instance, [Deflect] prevents part of the damage from a [Hit|hit], while [Block] can prevent the full amount.', 'Deflect'],
  ['Interrupt', 'Interrupt', 'Stop an action already in progress. A [Stun] interrupts the current action and also prevents new actions for a time.', 'Stun'],
  ['Immune', 'Immune', 'An effect you are immune to cannot be applied to you. For example, “Cannot be Ignited” prevents [Ignite].\n\nAn effect you are [Unaffected] by can still be present on you without applying its penalties.', 'https://mobalytics.gg/poe-2/guides/immune'],
  ['Stack', 'Stack', 'Multiple copies of a stacking effect can contribute at once, up to its limit. Check how each copy is gained, refreshed and lost.\n\nFor example, [Tailwind] stacks up to 10 times. For ordinary copies of the same [Buff] or [Debuff], only the strongest normally applies.', 'Tailwind'],
  ['Expire', 'Expire', 'An effect expires when its duration runs out. Removing it early, such as by [Consume|consuming] it, can be a different event. Check which ending the skill requires.', 'Effect_Consumption'],
  ['While', 'While', 'A condition that must be true for the stated effect to apply. For example, “while [Frozen]” checks the current state. “When you [Freeze]” checks the event that caused it.'],
  ['Nearby', 'Nearby', 'Within the area of the effect. The word alone gives no universal distance. Check the skill, item or passive for its radius.\n\n[Presence] is a separate area around your character with its own size modifiers.', 'https://www.poe2wiki.net/wiki/Distance'],
  ['Chance', 'Chance', 'The probability of an outcome when its condition is met. A 25% chance means a one-in-four chance per eligible check. It does not guarantee success every fourth time.\n\nMost chances cap at 100%. Some can [ExceedChance|exceed the cap] or use [Surpassing] chance to produce additional successes.', 'Surpassing_Chance'],
  ['BaseDamage', 'Base Damage', 'The damage a skill starts with. Most [Attack|attacks] use your weapon, while [Spell|spells] normally use the skill’s own values. Check the skill for exceptions and how it scales [AddedDamage|added damage].', damageGuide],
  ['AddedDamage', 'Added Damage', 'An amount added to the skill’s base damage, such as 5 to 10 added [Fire] damage to attacks. The skill’s damage effectiveness can scale this amount.\n\nCheck whether it applies to [Attack|attacks], [Spell|spells] or both.', damageGuide],
  ['Additional', 'Additional', 'An extra amount of the named thing. For example, a skill that fires one [Projectile] and gains two additional projectiles now fires three. That does not guarantee three hits on the same target.', 'Projectile'],
  ['Increased', 'Increased', 'Add applicable increases to the same stat and subtract applicable [Reduced|reductions] before applying the total. [More] and [Less] use separate multipliers.\n\nWith 100 base damage, 30% increased damage and another 20% increased damage give 150 damage.', damageGuide],
  ['Reduced', 'Reduced', 'Subtract the reduction from applicable [Increased|increases] to the same stat. A reduction can offset part or all of an increase.\n\nWith 100 base damage, 30% increased and 10% reduced give 120 damage. Compare [Less].', damageGuide],
  ['More', 'More', 'A multiplier that raises the value it applies to. Separate “more” modifiers normally multiply together.\n\nStart with 100 damage. Applying 30% more and then 20% more gives 156 damage. Two [Increased|increases] of those sizes would give 150.', damageGuide],
  ['Less', 'Less', 'A multiplier that lowers the value it applies to. Separate “less” modifiers normally multiply together.\n\nStart with 100 damage. Applying 20% less twice gives 64 damage. Two 20% [Reduced|reductions] would give 60.', damageGuide],
  ['Use', 'Use', 'You use a skill when you perform it yourself. A [Trigger|triggered skill] can activate without counting as a use.\n\nFor a condition such as “when you use a spell”, check how the spell was activated. A trigger alone will not satisfy that condition.', 'Triggered_Skills'],
  ['Cast', 'Cast', 'Casting is the action you take to perform a [Spell|spell]. A spell can also be [Trigger|triggered] without you performing a cast. An effect that requires you to cast a spell yourself checks for the manual action.', 'Triggered_Skills'],
  ['Inflict', 'Inflict', 'To inflict an effect is to apply it to a target. For example, a [Hit|hit] can inflict [Ignite] when the target has [Flammability].\n\nA condition that checks whether you inflicted an effect cares about the application. A condition that checks whether the enemy is affected cares about its current state.'],
  ['Kill', 'Kill', 'An enemy dies from a source of damage. For “on kill” effects, check who receives credit for the kill. A [KillingBlow|killing blow] specifically requires a [Hit|hit]. [DamageOverTime|Damage over time] can kill without a killing blow.', 'Killing_Blow'],
  ['GainResource', 'Gain', 'Receive the stated resource or effect when its condition occurs. For example, gaining a [Charges|Power Charge] adds a charge, subject to your limit.\n\n“Gain damage as extra” follows the separate rules for [Gain|extra damage].'],
  ['Spend', 'Spend', 'Pay a resource cost, such as the Mana cost of a spell. An [UpfrontCost|upfront cost] is paid in a single amount. A cost per second is paid over time.\n\n[Reservation|Reserving] a resource sets some of it aside while an effect is active. [Sacrifice] has its own rules.'],
  ['Recover', 'Recover', 'Restore a resource such as Life, Mana or [EnergyShield|Energy Shield]. [Regenerate|Regeneration], [Leech] and [Recoup] are different ways to recover resources. A modifier that names one method applies to that method.'],
  ['Regenerate', 'Regenerate', 'Recover a resource over time at the stated rate. A fixed amount per second and a percentage of the maximum per second are different ways of expressing regeneration.\n\n[ESRecharge|Recharge] and [Leech] are separate recovery mechanics.', 'Life'],
  ['Evade', 'Evade', 'Prevent an incoming [Hit|hit] from hitting you. Your [Evasion] and the attacker’s [Accuracy] both matter. A [Block|block] instead prevents damage from a hit that connected.', 'Evasion'],
  ['DodgeRoll', 'Dodge Roll', 'Roll in a chosen direction. The opening part of the roll avoids dodgeable hits. You can be hit again as the roll finishes. Timing and moving out of danger both matter.', 'https://mobalytics.gg/poe-2/guides/dodge-roll-mechanic'],
  ['DamageOverTime', 'Damage over Time', 'Damage applied over a period of time. Its damage ticks do not count as [Hit|hits]. [Ignite], [Poison] and [Bleeding] are examples.\n\nThe hit that inflicts an ailment can satisfy an on-hit condition. The ongoing damage cannot keep activating it.', 'Hit_Damage'],
  ['Damage', 'Damage', 'Damage can come from a [Hit|hit] or from [DamageOverTime|damage over time]. Its [DamageTypes|type] determines which defences can mitigate it. Direct [LifeLoss|Life loss] can occur without taking damage.'],
  ['Life', 'Life', 'The resource that keeps your character alive. Losing all Life normally kills you. [EnergyShield|Energy Shield] can absorb damage before it reaches Life. Some effects cause [LifeLoss|Life loss] directly.', 'Life'],
  ['Mana', 'Mana', 'A resource used to pay for many skills. Check the skill for its [UpfrontCost|upfront cost] or cost per second. Mana recovery restores it, while [Reservation] can limit how much is available.', 'Mana'],
];

export const companionTerms: TheoryTerm[] = companion.map(([key, name, definition, link]) => ({
  id: 'keyword:' + key, name, definition, category: 'Keyword', aliases: [key],
  sourceRefs: [{
    dataset: 'Companion guide', recordId: name,
    url: link?.startsWith('https://') ? link : 'https://poe2db.tw/us/' + (link || 'Keywords'),
  }],
}));

export const ailments = new Set(['Ignite', 'Chill', 'Freeze', 'Shock', 'Electrocute', 'Bleeding', 'Poison']);
export const featured = [
  'Ignite', 'Chill', 'Freeze', 'Shock', 'Electrocute', 'Bleeding', 'Poison', 'Ailments',
  'ArmourBreak', 'Exposure', 'Stun', 'Onslaught', 'Flammability', 'Rage', 'Charges',
  'Use', 'Trigger', 'Hit', 'Inflict', 'Consume', 'Cast', 'Kill', 'KillingBlow', 'Sacrifice',
  'Buff', 'Debuff', 'DamageOverTime', 'Critical', 'Block', 'Evasion', 'EnergyShield', 'Spirit',
];

type Guide = {
  lead: string;
  facts?: Array<[string, string]>;
  paragraphs?: string[];
  example?: string;
};

export const guides: Record<string, Guide> = {
  Ignite: {
    lead: 'A damaging [Ailments|ailment] that burns the target, dealing [Fire] damage over time.',
    facts: [['Base duration', '5 seconds'], ['Base damage per second', '20% of Fire hit damage'], ['Chance to ignite', 'Flammability']],
    paragraphs: [
      'A [Hit|hit] checks the target’s total [Flammability] to determine its chance to Ignite. Flammability from that same hit counts toward the roll.',
      'The hit’s Fire damage sets the strength of the burn. Use the final Fire damage dealt before the target’s damage-taken modifiers. Damage bonuses already used by the hit do not apply a second time.',
      '[Shock] can increase damage taken from the burn. Hit-only modifiers such as [Penetration] do not apply to the burn itself.',
    ],
    example: 'A hit with 500 eligible Fire damage that ignites deals 100 base Fire damage per second for 5 seconds, before the target’s mitigation.',
  },
  Chill: {
    lead: 'A [Cold] ailment that [Slow|slows] the target’s actions.',
    facts: [['On players', '2 seconds'], ['On non-players', '8 seconds'], ['Default slow', '30–50%']],
    paragraphs: ['Cold damage from a [Hit|hit] can chill without a separate chance roll. The size of the hit relative to the target’s [AilmentThreshold|ailment threshold] determines the slow. Chills below 30% are discarded.'],
  },
  Freeze: {
    lead: 'A [Cold] ailment that stops the target from moving or acting.',
    facts: [['On players', '2 seconds'], ['On non-players', '4 seconds'], ['Applied by', 'Freeze buildup']],
    paragraphs: ['Cold damage from [Hit|hits] builds up Freeze until the target is [Frozen]. By default, effects can [Consume|consume] Freeze one extra time on Rare enemies and twice more on Unique enemies before it ends.'],
  },
  Shock: {
    lead: 'A [Lightning] ailment that increases the damage its target takes.',
    facts: [['Damage taken', '20% increased'], ['On players', '4 seconds'], ['On non-players', '8 seconds']],
    paragraphs: ['The more Lightning damage a [Hit|hit] deals relative to the target’s [AilmentThreshold|ailment threshold], the higher its chance to shock. The default chance rises by 1% for every 4% of the threshold dealt as Lightning damage.'],
  },
  Electrocute: {
    lead: 'An ailment that interrupts the target and prevents it from taking actions.',
    facts: [['Base duration', '5 seconds'], ['Damage type', 'Lightning'], ['Applied by', 'Electrocution buildup']],
    paragraphs: ['Only [Lightning] damage from [Hit|hits] with a suitable skill or effect builds Electrocution. Ordinary Lightning damage alone cannot build it.', 'By default, [Consume|consumption] effects can use Electrocution once more on Rare enemies and twice more on Unique enemies before it ends.'],
  },
  Poison: {
    lead: 'A damaging ailment that deals [Chaos] damage over time and bypasses [EnergyShield|Energy Shield].',
    facts: [['Base duration', '4 seconds'], ['Base damage per second', '20% of eligible damage'], ['Requires', 'Chance to poison']],
    paragraphs: ['A source of Poison chance is required. A bigger [Hit|hit] can increase the strength of the Poison, without making it more likely to apply.', 'Use the hit’s [Physical] and Chaos damage before mitigation. Damage modifiers already used for the hit do not apply twice. [Shock] can affect damage taken from Poison, while hit-only effects such as [Penetration] do not apply to the Poison.'],
  },
  Bleeding: {
    lead: 'A damaging ailment that deals [Physical] damage over time and bypasses [EnergyShield|Energy Shield].',
    facts: [['On players', '5 seconds'], ['On non-players', '8 seconds'], ['Base damage per second', '30% of Physical hit damage']],
    paragraphs: ['Physical damage requires a source of Bleeding chance. The bleed uses the hit’s Physical damage before mitigation. Your damage modifiers do not apply a second time.', 'A moving enemy or one with [Aggravate|aggravated Bleeding] takes double bleed damage. These conditions do not give separate multipliers.', '[Shock] can modify the bleed damage taken. Hit-only effects such as [Penetration] do not apply to it.'],
  },
  ArmourBreak: {
    lead: 'Reduce a target’s [Armour]. At zero Armour the target becomes Fully Broken.',
    facts: [['On players', '4 seconds'], ['On non-players', '15 seconds'], ['Physical hit damage taken', '+25% on non-players']],
    paragraphs: ['Fully Broken targets lose the protection of Armour. Non-player targets also take increased [Physical] damage from [Hit|hits].', 'Players break three times as much Armour against Normal monsters and twice as much against Magic monsters.'],
  },
  Charges: {
    lead: 'Endurance, Frenzy and Power Charges fuel skills and other effects.',
    facts: [['Default limit', '3 of each type'], ['Base duration', '15 seconds'], ['Inherent bonus', 'None']],
    paragraphs: ['Gaining another charge refreshes the duration of all charges of that type. Check what a skill does with your charges before you spend them.'],
  },
  Consume: {
    lead: 'Use up an effect on an enemy to gain a benefit.',
    paragraphs: ['Only one consumption benefit can apply at a time. A skill takes priority over other sources.', 'Fully consuming a [Debuff] makes the enemy immune to it for 1 second. If the effect allows multiple consumptions, immunity begins only after the last one removes the debuff.'],
    example: 'A [Freeze] on a Rare enemy can normally be consumed twice. The first consumption leaves the enemy frozen.',
  },
  ArcaneSurge: {
    lead: 'A temporary buff to cast speed and [Mana] regeneration.',
    facts: [['Cast speed', '15% increased'], ['Mana regeneration rate', '20% more'], ['Base duration', '8 seconds']],
    paragraphs: [],
  },
  Withered: {
    lead: 'A [Debuff] that increases the damage a target takes from [DamageOverTime|damage over time].',
    facts: [['Per stack', '5% increased'], ['Maximum stacks', '10'], ['At 10 stacks', '50% increased']],
    paragraphs: [],
  },
  Tailwind: {
    lead: 'A stacking [Buff] that improves movement, [SkillSpeed|skill speed] and defences.',
    facts: [['Movement per stack', '1% increased'], ['Skill speed per stack', '2% increased'], ['Maximum stacks', '10']],
    paragraphs: ['Each stack also increases [Evasion] Rating by 10% and prevents 1% of damage from [Deflect|deflected] hits. You lose all stacks when [Hit|hit].'],
  },
  UnholyMight: {
    lead: 'A [Buff] that grants 30% of all damage as [Gain|extra] [Chaos] damage.',
    paragraphs: [],
    example: 'With Unholy Might, 100 Physical damage adds 30 Chaos damage before other modifiers.',
  },
  Exposure: {
    lead: 'A [Debuff] that lowers a target’s elemental [Resistances|resistance], even below zero.',
    facts: [['Base reduction', '30%'], ['Base duration', '4 seconds'], ['On Unique monsters', '50% less effect']],
    paragraphs: ['Some sources change the amount or duration. Magic monsters take 15% less effect from Exposure and Rare monsters take 30% less.'],
  },
  Flammability: {
    lead: 'A stacking [Debuff] that gives [Hit|hits] a chance to [Ignite]. The burn itself is a separate ailment.',
    facts: [['Each instance', '8 seconds'], ['Maximum chance', '100%'], ['Non-hit threshold', '50%']],
    paragraphs: ['Every 5% of the target’s [AilmentThreshold|ailment threshold] dealt as [Fire] damage adds 1% chance to Ignite by default. Modifiers to ailment chance scale how much Flammability you inflict.', 'Each hit adds its own Flammability before rolling to Ignite. The instances stack and expire independently.', 'Non-hit effects such as [IgnitedGround|Ignited Ground] add Flammability too. They ignite at 50% total Flammability without a random roll.'],
  },
  Rage: {
    lead: 'Each point of Rage gives 1% more [Attack] damage.',
    facts: [['Default maximum', '30'], ['Loss rate', '1 every 0.2 seconds'], ['Loss delay', '4 seconds']],
    paragraphs: ['Gaining Rage or taking damage pauses the loss timer. Only one [Hit|hit] every 0.5 seconds can grant Rage.', 'Rage shares space with [Darkness]. Gaining one can displace the other when there is no room for both.'],
  },
  Trigger: { lead: 'An effect activates a skill without you using it yourself.', example: 'A spell cast by a trigger can hit. It will not satisfy a condition that specifically asks you to use the spell.' },
  Onslaught: { lead: 'A temporary boost to [SkillSpeed|skill speed] and movement speed.', facts: [['Skill speed', '20% increased'], ['Movement speed', '10% increased'], ['Base duration', '4 seconds']], paragraphs: [] },
  Recently: { lead: 'An event happened within the past 4 seconds.', paragraphs: [], example: 'A bonus for hitting an enemy recently stays active for 4 seconds after your last hit.' },
};
