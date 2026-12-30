// Compendium errata only. The build engine and the pinned source records stay on their own patch.
import type { SourceInfo, TheoryTerm } from '../theory-data.ts';

const revision = 'cc38b76790fe8acd7443188a16d52139c8c7eba8';
const onlineVersion = '1.0.1.2.2';

export function updateSource(id: string): SourceInfo {
  const [kind, recordId] = id.split(':');
  const table = kind === 'keyword' ? 'keywords' : 'buffs';
  return {
    dataset: 'RePoE PoE2 ' + onlineVersion,
    revision, table, recordId,
    url: 'https://github.com/repoe-fork/poe2/blob/' + revision + '/data/' + table + '.json',
  };
}

const changes: Record<string, string> = {
  'keyword:BuriedBlade': 'Skills such as Earthrend can [Trigger] a blade to rise from the ground. It damages nearby enemies and stays in place for a time.\n\nA [Chain|Chaining] [Lightning] beam can charge the blade, making it send out its own Chain Lightning.',
  'keyword:ElectrifiedImpale': 'Extracting an Electrified [Impale] adds unscalable [Lightning] damage in place of [Physical] damage.\n\nAn explosion hits the target and enemies within 1.5 metres for 40% of the stored damage. A beam also hits an enemy within 8 metres for the same amount. Both deal unscalable Lightning damage and can [Electrocute].',
  'keyword:FesteringWounds': 'Each Festering Wound gives [Poison] 2% more [BuffEffect|effect] against the target. A target can have up to 20 wounds. Each lasts 8 seconds by default.',
  'keyword:ReapersTouch': "Store up to 100 Reaper’s Touch. Hitting a [MonsterRarity|Normal or Magic] enemy spends one if available and gives that [Hit] [CullingStrike|Culling Strike] with an infinite threshold.\n\nGoing 15 seconds without gaining any clears your entire supply.",
  'keyword:ReadyStance': 'Hold certain [Sword] skills after they finish to [Channelling|channel] Ready Stance. You can maintain it indefinitely at reduced movement speed. Many Sword skills gain bonuses from the stance. Using a skill normally ends it, though [Warcry|Warcries] and [Mark|Marks] preserve it.\n\nBlood and Sand also count as Ready Stance. Specific skills gain additional benefits from these stances. Unless [DualWield|dual wielding], a skill can benefit from only one. When both are available, [WeaponSets|weapon set] 1 favours Blood and set 2 favours Sand.',
  'keyword:Trap': 'Traps are [TwoHanded|two-handed] ranged weapons with [Dexterity] and [Intelligence] requirements. Throw them onto the ground to arm them. You cannot [Attack] directly with them. Trap skills often have area effects and can store multiple uses.\n\n• Arming takes 0.4 seconds after landing by default. [DetonationTime|Detonation time] modifiers affect the delay.\n• An enemy within 1.6 metres [Trigger|triggers] an armed trap.\n• The default [Limit|limit] is 7 traps.\n\nEntering [Stealth] restores a cooldown use. Throwing a trap preserves Stealth and traps wait until Stealth ends to trigger. Simultaneous triggers resolve in placement order, a short time apart.',
  'keyword:Killstreak': "Kill monsters in one area to unlock lasting rewards there. After 8 seconds without a kill, the count falls to your last milestone.\n\n• 25 — 15% more [Evasion] and [EnergyShield|Energy Shield]\n• 60 — 20 [ReapersTouch|Reaper’s Touch], once per area\n• 100 — 5 Life gained on [OpeningBlow|Opening Blow]\n• 150 — 30% increased damage\n• 200 — Enemies in your [Presence] become [Haunted] for 4 seconds\n• 250 — 8% increased [SkillSpeed|skill speed]\n• 350 — Kills [Intimidate] enemies in your Presence\n• 450 — 10% increased movement speed\n• 600 — 5% increased [Critical|critical hit] chance each second, up to 40%. A critical hit resets this bonus.\n• 800 — 50% increased Opening Blow threshold\n• 1,000 — [CullingStrike|Culling Strike] against Unique enemies with 100% increased threshold",
  'status:fury': 'Gain extra [Physical] damage based on your damage.',
  'status:the_beast_boss_beam': 'Standing in the beam deals [Fire] damage to you over time.',
  'status:incinerate_stage_count': 'Your Incinerate deals more damage and covers a larger area.',
  'status:player_aura_temporal': 'You have increased [SkillSpeed|skill speed] and [CooldownRecovery|cooldown recovery rate].',
};

export function updatedText(id: string) {
  return changes[id];
}

const additions: Array<[string, string, string]> = [
  ['ConquerorsSupplies', 'Supplies', 'Spend Supplies on [Missions] and upgrades at The Last Bastion.'],
  ['ConquerorsSupplyChest', 'Supply Chest', 'Open a Supply Chest to collect [ConquerorsSupplies|Supplies].'],
  ['HulkingForm', 'Hulking Form', 'You can have one Hulking Form. It increases maximum Life by 7%, grants 10% of damage as extra [Physical] damage, and increases [Attack] area of effect by 10%.'],
  ['EviscerateAdditionalStrikes', 'Eviscerate Additional Strikes', 'A [KillingBlow|killing blow] with Eviscerate adds [Strike|strikes] to that use of the skill. A Normal kill adds one, a Magic kill adds two, and a Rare or Unique kill adds three.'],
];

export const additionalKeywords: TheoryTerm[] = additions.map(([key, name, definition]) => {
  const id = 'keyword:' + key;
  return { id, name, definition, category: 'Keyword', aliases: [key], sourceRefs: [updateSource(id)] };
});

const newStatuses: Array<[string, string, string, string]> = [
  ['shrine_vampire_batswarm', "Romira’s Swarming Shrine", 'Buff shrine', 'A swarm of vampiric bats surrounds you and you gain extra [Physical] damage.'],
  ['shrine_vampire_batswarm_monster', "Romira’s Swarming Shrine", 'Buff shrine', 'A swarm of vampiric bats surrounds the monster and it gains [Physical] damage.'],
  ['shrine_vampire_batswarm_damage', 'Vampire Bat Swarm', 'Debuff', 'The swarm deals [Physical] damage to you over time.'],
  ['shrine_vampire_reaping', "Romira’s Reaping Shrine", 'Buff shrine', 'Gain [Physical] damage. Scythes periodically sweep the area around you.'],
  ['shrine_vampire_reaping_monster', "Romira’s Reaping Shrine", 'Buff shrine', 'The monster gains [Physical] damage. Scythes periodically sweep the area around it.'],
  ['vampiric_corpse_revenge', 'Every Last Drop', 'Status effect', 'Nearby corpses release their remaining life force as projectiles aimed at you.'],
  ['vampiric_corrupted_blood_monster_mod_aura', 'Forced Transfusion', 'Debuff', 'The aura inflicts [CorruptedBlood|Corrupted Blood] on you.'],
  ['vampire_officer_blood_buff_self', 'Sanguine Surge', 'Buff', 'Gain extra [Physical] damage and a chance to inflict [Bleeding] with your [Hit|hits].'],
  ['vampire_officer_blood_buff_other', 'Sanguine Surge', 'Buff', 'Your [Hit|hits] can cause [Bleeding] and you gain extra [Physical] damage.'],
  ['vampiric_enrage_leech', 'Quenchless Thirst', 'Buff', 'All damage you deal can [LifeLeech|leech Life].'],
  ['vampiric_gargoyle_gaze', 'Compulsive Glare', 'Debuff', 'The gaze slows you and reduces the damage you deal.'],
];

export const additionalStatuses: TheoryTerm[] = newStatuses.map(([key, name, category, definition]) => {
  const id = 'status:' + key;
  return { id, name, definition, category, aliases: [key], sourceRefs: [updateSource(id)] };
});
