import type { TheoryTerm } from '../theory-data.ts';

type StatusGuide = {
  summary?: string;
  keywordId?: string;
  aliases?: string[];
  sourceUrl?: string;
  internal?: boolean;
};

const ailmentSource = 'https://poe2db.tw/us/Ailments';
const keywordSource = 'https://poe2db.tw/us/Keywords';
const patch10Source = 'https://poe2db.tw/us/Version_1.0.0';

const guides: Record<string, StatusGuide> = {
  'status:ignited': {
    summary: 'An Ignite is a damaging Fire ailment that deals Fire damage over time.',
    keywordId: 'keyword:Ignite',
    aliases: ['Ignite'],
    sourceUrl: ailmentSource,
  },
  'status:additional_ignite': {
    summary: 'An Ignite is a damaging Fire ailment that deals Fire damage over time.',
    keywordId: 'keyword:Ignite',
    aliases: ['Ignite'],
    sourceUrl: ailmentSource,
  },
  'status:chilled': {
    summary: 'Chill is a Cold ailment that slows the target’s action speed.',
    keywordId: 'keyword:Chill',
    aliases: ['Chill'],
    sourceUrl: ailmentSource,
  },
  'status:frozen': {
    summary: 'Freeze is a Cold ailment that prevents the target from moving or acting.',
    keywordId: 'keyword:Freeze',
    aliases: ['Freeze'],
    sourceUrl: ailmentSource,
  },
  'status:shocked': {
    summary: 'Shock is a Lightning ailment that makes the target take increased damage.',
    keywordId: 'keyword:Shock',
    aliases: ['Shock'],
    sourceUrl: ailmentSource,
  },
  'status:poison': {
    summary: 'Poison deals Chaos damage over time that bypasses Energy Shield.',
    keywordId: 'keyword:Poison',
    aliases: ['Poisoned'],
    sourceUrl: ailmentSource,
  },
  'status:stacking_poison': {
    summary: '[NecroticPoison|Necrotic Poison] deals [Chaos] damage over time that bypasses [EnergyShield|Energy Shield]. It can stack beyond the normal [Poison] limit and cannot spread.',
    keywordId: 'keyword:NecroticPoison',
    aliases: ['Poison', 'Poisoned'],
    sourceUrl: ailmentSource,
  },
  'status:gas_cloud_poison': {
    summary: 'Only one [NecroticPoison|Necrotic Poison] from gas clouds can affect a target at once. It bypasses [EnergyShield|Energy Shield] and can coexist with ordinary [Poison].',
    keywordId: 'keyword:NecroticPoison',
    aliases: ['Poison', 'Poisoned'],
    sourceUrl: ailmentSource,
  },
  'status:bleeding': {
    summary: 'Bleeding is a damaging Physical ailment whose damage over time bypasses Energy Shield.',
    keywordId: 'keyword:Bleeding',
    aliases: ['Bleed'],
    sourceUrl: ailmentSource,
  },
  'status:bleeding_moving': {
    summary: 'Aggravated [Bleeding] deals the extra damage normally associated with a moving target.',
    keywordId: 'keyword:Bleeding',
    aliases: ['Aggravated Bleeding', 'Bleed'],
    sourceUrl: ailmentSource,
  },
  'status:corrupted_blood': {
    summary: 'When damage costs you Life, Corrupted Blood causes extra Life loss and is used up in the process. Excess Life recovery removes it harmlessly. A hit that applies it cannot remove it at the same time.',
    keywordId: 'keyword:CorruptedBlood',
    aliases: ['Corrupted Blood'],
    sourceUrl: patch10Source,
  },
  'status:scorched': {
    summary: 'The source lists a modifier to elemental [Resistances], without a value. Scorch is absent from the standard [Ailments] list.',
    aliases: ['Scorch'],
    sourceUrl: keywordSource,
  },
  'status:frostburn': {
    summary: 'The listed effect makes critical hits against the target more likely.',
    keywordId: 'keyword:Brittle',
    aliases: ['Brittle'],
    sourceUrl: keywordSource,
  },
  'status:sapped': {
    summary: 'The source lists a damage multiplier, without a value. Sap is absent from the standard [Ailments] list.',
    aliases: ['Sap'],
    sourceUrl: keywordSource,
  },
  'status:blinded': {
    summary: '[Blind] lowers the target’s [Accuracy] and [Evasion].',
    keywordId: 'keyword:Blind',
    aliases: ['Blind'],
    sourceUrl: keywordSource,
  },
  'status:hinder': {
    summary: 'Hinder slows the target’s movement speed.',
    keywordId: 'keyword:Hinder',
    aliases: ['Hindered'],
    sourceUrl: keywordSource,
  },
  'status:twilight_order_hinder': {
    summary: 'Hinder slows the target’s movement speed.',
    keywordId: 'keyword:Hinder',
    aliases: ['Hindered'],
    sourceUrl: keywordSource,
  },
  'status:pinned_rain_of_arrows': {
    summary: 'Arrows pin the target in place.',
    aliases: ['Pin', 'Pinned'],
    sourceUrl: keywordSource,
  },
  'status:fortify': {
    summary: 'Fortify reduces damage taken from hits while the effect applies.',
    sourceUrl: keywordSource,
  },
  'status:onslaught_invisible': {
    summary: 'Onslaught grants increased Skill Speed and movement speed in this source snapshot.',
    keywordId: 'keyword:Onslaught',
    aliases: ['Onslaught'],
    sourceUrl: keywordSource,
  },
  'status:curse_temporal_chains': {
    summary: 'Temporal Chains is a Hex that slows the target and makes other effects expire more slowly.',
    keywordId: 'keyword:TemporalChains',
    aliases: ['Temporal Chains', 'Hex'],
    sourceUrl: keywordSource,
  },
  'status:curse_punishment': {
    internal: true,
  },
  'status:curse_newpunishment': {
    summary: 'Punishment is a Curse whose source stats include debilitation on hit, increased damage taken on Low Life, and reflected overkill damage on death.',
    aliases: ['Punishment', 'Hex'],
    sourceUrl: 'https://poe2db.tw/us/Punishment',
  },
  'status:curse_elemental_weakness': {
    summary: 'Elemental Weakness is a Hex that lowers the target’s Elemental Resistances.',
    keywordId: 'keyword:ElementalWeakness',
    aliases: ['Elemental Weakness', 'Hex'],
    sourceUrl: keywordSource,
  },
  'status:curse_fire_weakness': {
    summary: 'This Hex record lowers Fire Resistance. The separate [Flammability] debuff determines the chance to Ignite.',
    keywordId: 'keyword:Flammability',
    aliases: ['Flammability', 'Hex'],
    sourceUrl: keywordSource,
  },
  'status:curse_cold_weakness': {
    summary: 'Hypothermia is a Hex that lowers Cold Resistance.',
    aliases: ['Hypothermia', 'Hex'],
    sourceUrl: keywordSource,
  },
  'status:curse_lightning_weakness': {
    summary: 'Conductivity is a Hex that lowers Lightning Resistance.',
    aliases: ['Conductivity', 'Hex'],
    sourceUrl: keywordSource,
  },
  'status:curse_enfeeble': {
    summary: 'Enfeeble is a Hex that reduces the target’s damage dealt.',
    keywordId: 'keyword:Enfeeble',
    aliases: ['Enfeeble', 'Hex'],
    sourceUrl: keywordSource,
  },
  'status:curse_vulnerability': {
    summary: 'Vulnerability is a Hex that removes a portion of the target’s Armour.',
    keywordId: 'keyword:Vulnerability',
    aliases: ['Vulnerability', 'Hex'],
    sourceUrl: keywordSource,
  },
  'status:curse_silence': {
    summary: 'Silence is a Hex that prevents the target from using spells and warcries.',
    aliases: ['Silence', 'Hex'],
    sourceUrl: keywordSource,
  },
  'status:curse_aura_silence': {
    summary: 'Silence prevents the target from casting spells or using warcries.',
    aliases: ['Silence', 'Hex'],
    sourceUrl: keywordSource,
  },
  'status:ignite_immunity': {
    summary: 'Removes existing Ignite and prevents Ignite while active.',
    keywordId: 'keyword:Ignite',
    aliases: ['Ignite Immunity'],
    sourceUrl: ailmentSource,
  },
  'status:bleeding_immunity': {
    summary: 'Removes existing Bleeding and prevents Bleeding while active.',
    keywordId: 'keyword:Bleeding',
    aliases: ['Bleeding Immunity'],
    sourceUrl: ailmentSource,
  },
  'status:poison_immunity': {
    summary: 'Removes existing Poison and prevents Poison while active.',
    keywordId: 'keyword:Poison',
    aliases: ['Poison Immunity'],
    sourceUrl: ailmentSource,
  },
  'status:corrupted_blood_immunity': {
    summary: 'Removes existing Corrupted Blood and prevents Corrupted Blood while active.',
    keywordId: 'keyword:CorruptedBlood',
    aliases: ['Corrupted Blood Immunity'],
    sourceUrl: keywordSource,
  },
  'status:fire_damage_and_ignite': {
    summary: 'Gain part of your [Physical] damage as extra [Fire] damage and a chance to [Ignite].',
    keywordId: 'keyword:Ignite',
    aliases: ['Ignite'],
    sourceUrl: ailmentSource,
  },
  'status:physical_damage_and_bleed': {
    summary: 'Increases your [Physical] damage and makes your [Attack|attacks] inflict [Bleeding] on [Hit|hit].',
    keywordId: 'keyword:Bleeding',
    aliases: ['Bleed'],
    sourceUrl: ailmentSource,
  },
  'status:elemental_power': {
    summary: 'Deal more [ElementalDamage|elemental damage]. Other damage types can also inflict [ElementalAilments|elemental ailments].',
    sourceUrl: ailmentSource,
  },
  'status:receive_electrocution_buildup': {
    summary: 'This state makes Lightning damage cause Electrocution buildup on the affected target.',
    keywordId: 'keyword:Electrocute',
    aliases: ['Electrocution'],
    sourceUrl: keywordSource,
  },
  'status:grace_period': {
    summary: 'You cannot take damage while the Grace Period lasts.',
  },
  'status:petrified': {
    summary: '[Petrify] covers you in stone, preventing you from moving or acting.',
    keywordId: 'keyword:Petrify',
  },
  'status:flask_petrification': {
    summary: 'You cannot move or act while [Petrify|petrified].',
    keywordId: 'keyword:Petrify',
  },
  'status:petrification_statue_gaze': {
    summary: 'You cannot move or act while [Petrify|petrified].',
    keywordId: 'keyword:Petrify',
  },
  'status:withered': {
    summary: 'Withered makes the target take increased [DamageOverTime|damage over time].',
    keywordId: 'keyword:Withered',
  },
  'status:arcane_surge': {
    summary: 'The buff lets you cast spells faster and regenerate [Mana] more quickly.',
    keywordId: 'keyword:ArcaneSurge',
  },
  'status:unholy_might': {
    summary: 'Gain a portion of all damage as extra [Chaos] damage.',
    keywordId: 'keyword:UnholyMight',
  },
  'status:tailwind': {
    summary: 'A stacking buff that improves speed, [Evasion] and damage prevention on [Deflect|deflected hits].',
    keywordId: 'keyword:Tailwind',
  },
  'status:flammability_ignite_chance_buildup': {
    summary: 'Hits are more likely to [Ignite] you as Flammability builds up.',
    keywordId: 'keyword:Flammability',
  },
  'status:agility': {
    summary: 'Grants the benefits of [Sprint|sprinting].',
    keywordId: 'keyword:Agility',
  },
  'status:cutscene_grace_period': {
    internal: true,
  },
  'status:is_dead_can_revive': {
    internal: true,
  },
  'status:being_revived': {
    internal: true,
  },
  'status:invisible_fire_aura': {
    internal: true,
  },
  'status:monster_magic_effect_buff': {
    internal: true,
  },
  'status:monster_rare_effect_buff': {
    internal: true,
  },
  'status:block_test': {
    internal: true,
  },
  'status:minionstest': {
    internal: true,
  },
  'status:projectiletest': {
    internal: true,
  },
  'status:durationtest': {
    internal: true,
  },
  'status:totemtest': {
    internal: true,
  },
  'status:testnova': {
    internal: true,
  },
  'status:monster_no_drops_buff': {
    internal: true,
  },
  'status:hidden_monster': {
    internal: true,
  },
  'status:leaving_area_protection': {
    internal: true,
  },
  'status:power_shot_hit': {
    internal: true,
  },
  'status:have_been_stunned_recently': {
    internal: true,
  },
  'status:number_of_shocked_enemies_killed_recently': {
    internal: true,
  },
  'status:number_of_ignites_inflicted_recently': {
    internal: true,
  },
  'status:corrupted_blood_removed_by_hits_recently': {
    internal: true,
  },
  'status:display_shade_count': {
    internal: true,
  },
  'status:darkness_spent_last_8_seconds': {
    internal: true,
  },
  'status:weapon_drenched_in_poison': {
    internal: true,
  },
};

const suspectStatusIds = new Set([
  'status:monty_haul', 'status:CarlsTestCheat', 'status:strdexint', 'status:fury_charge',
  'status:rampage_stack', 'status:minion_stat_test', 'status:compound_ignite_spreading_placeholder',
]);

export function statusGuide(term: TheoryTerm): StatusGuide | undefined {
  if (suspectStatusIds.has(term.id) || /\[(?:DNT|UNUSED|Not Displayed)\b/i.test(term.name + term.definition)) {
    return { internal: true };
  }
  return guides[term.id];
}
