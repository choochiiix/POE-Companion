/**
 * Source evidence for build research. A match describes a pairing to investigate.
 * Only the independent rule search can establish a complete mechanical path.
 */
export type ResearchKind = 'unique' | 'skill' | 'notable' | 'ascendancy';
export type ResearchSource = {
  kind: ResearchKind;
  name: string;
  id: string;
  lines: string[];
  tags?: string[];
  equipment?: string;
  requirements?: string[];
  cuttable?: boolean;
  conversions?: ReadonlyMap<string, string>;
  ascendancy?: string;
};

type Role = 'provides' | 'uses' | 'scales' | 'drawback' | 'related';
export type Signal = { topic: string; line: string; role: Role; weight: number };
export type Profile = ResearchSource & {
  signals: Map<string, Signal>;
  blocks: Set<string>;
  grants: string[];
};

// Whole terms only. Do not use the item's name, flavour text, artwork, requirements or other
// variants as evidence. Keep different resources (especially the three charges) separate.
const mechanics: Array<[string, RegExp, number?]> = [
  ['Ignite', /\bignit(?:e[ds]?|ing|ion)\b/i],
  ['Chill', /\bchill(?:s|ed|ing)?\b/i],
  ['Freeze', /\b(?:freez(?:e[sd]?|ing)|frozen|shatter(?:ed|ing|s)?)\b/i],
  ['Shock', /\bshock(?:s|ed|ing)?\b/i],
  ['Electrocute', /\belectrocut(?:e[sd]?|ion|ing)\b/i],
  ['Bleeding', /\bbleed(?:ing|s)?\b/i],
  ['Poison', /\bpoison(?:s|ed|ing)?\b/i],
  ['Ailments', /\bailments?\b/i, 6],
  ['Exposure', /\bexposure\b/i, 7],
  ['Damage taken from Mana', /\bdamage (?:is )?taken from mana before life\b/i, 12],
  ['Armour Break', /\b(?:armour (?:break|broken)|break(?:s|ing)? (?:enemy |their )?armour|broken armour|fully broken)\b/i],
  ['Heavy Stun', /\bheavy stun(?:s|ned|ning)?\b/i],
  ['Stun buildup', /\bstun (?:buildup|build-up|duration)|\bstun (?:the )?enem/i],
  ['Stun Threshold', /\bstun threshold\b/i, 4],
  ['Pin', /\bpin(?:s|ned|ning)?\b/i],
  ['Blind', /\bblind(?:s|ed|ing)?\b/i],
  ['Daze', /\bdaz(?:e[ds]?|ing)\b/i],
  ['Impale', /\bimpal(?:e[ds]?|ing)\b/i],
  ['Intimidate', /\bintimidat(?:e[ds]?|ing)\b/i],
  ['Withered', /\bwither(?:ed|ing)?\b/i],
  ['Flammability', /\bflammability\b/i],
  ['Curses', /\bcurs(?:e[sd]?|ing)\b/i],
  ['Marks', /\bmark(?:s|ed|ing)?\b/i],
  ['Frenzy Charges', /\bfrenzy charges?\b/i],
  ['Endurance Charges', /\bendurance charges?\b/i],
  ['Power Charges', /\bpower charges?\b/i],
  ['Rage', /\brage\b/i],
  ['Sand Disks', /\bsand dis[ck]s?\b/i, 12],
  ['Wind Blades', /\bwind blades?\b/i, 12],
  ['Sacrificial Flame', /\bsacrificial flame\b/i, 12],
  ['Parry', /\bparr(?:y|ied|ies|ying)\b/i, 10],
  ['Abyssal Wasting', /\babyssal wasting\b/i, 11],
  ['Overwhelm', /\boverwhelm\b/i],
  ['Glory', /\bglory\b/i],
  ['Remnants', /\bremnants?\b/i],
  ['Corpses', /\bcorpses?\b/i],
  ['Runic Ward', /\brunic (?:ward|plates?)\b/i],
  ['Thorns', /\bthorns\b/i, 11],
  ['Retaliation', /\b(?:retaliat(?:e|ion)|reflect(?:ed|s)? (?:to |back )?(?:the )?attacker|damage (?:taken )?reflected)\b/i, 8],
  ['Taking hits', /\b(?:when(?:ever)? (?:you(?: are|'re) )?(?:get )?hit|on being hit|hits against you|hit you|damage taken reflected|hits you take|when struck)\b/i, 7],
  ['Surrounded', /\bsurrounded\b/i],
  ['Low Life', /\blow life\b/i],
  ['Full Life', /\bfull life\b/i, 7],
  ['Low Mana', /\blow mana\b/i],
  ['Overkill', /\boverkill\b/i],
  ['Leech', /\bleech(?:es|ing|ed)?\b/i, 7],
  ['Life regeneration', /\b(?:life regen|regenerat\w* (?:[\d%.()\-]+ (?:of )?)?(?:(?:your |maximum )*)life\b)/i, 6],
  ['Mana regeneration', /\b(?:mana regen|regenerat\w* (?:[\d%.()\-]+ (?:of )?)?(?:(?:your |maximum )*)mana\b)/i, 6],
  ['Offerings', /\boffering (?:skills?|effect|duration)|\bofferings\b/i],
  ['Recharge', /\brecharge\b/i, 6],
  ['Recoup', /\brecoup(?:s|ed)?\b/i],
  ['Onslaught', /\bonslaught\b/i],
  ['Tailwind', /\btailwind\b/i],
  ['Aftershocks', /\baftershocks?\b/i],
  ['Ancestral Boost', /\bancestrall?y? boost/i],
  ['Warcries', /\bwarcr(?:y|ies)\b/i],
  ['Totems', /\btotems?\b/i],
  ['Minions', /\bminions?\b/i, 8],
  ['Companions', /\bcompanions?\b/i],
  ['Undead', /\bundead\b/i],
  ['Heralds', /\bheralds?\b/i],
  ['Auras', /\bauras?\b/i],
  ['Banners', /\bbanners?\b/i],
  ['Plants', /\bplants?\b/i],
  ['Grenades', /\bgrenades?\b/i],
  ['Ammunition', /\b(?:ammo|ammunition|reload(?:s|ing)?)\b/i],
  ['Traps', /\btraps?\b/i],
  ['Invocation', /\binvocations?\b/i],
  ['Trigger', /\btrigger(?:ed|s|ing)?\b/i, 7],
  ['Channelling', /\bchannell?(?:ed|ing)\b/i],
  ['Shapeshifting', /\b(?:shapeshift\w*|shapeshifting|animal form)\b/i],
  ['Bear form', /\bbear (?:form|skills?)\b/i],
  ['Wolf form', /\b(?:werewolf|wolf form)\b/i],
  ['Wyvern form', /\bwyvern\b/i],
  ['Unarmed', /\bunarmed\b/i],
  ['Dual wielding', /\bdual wield\w*/i],
  ['Shield skills', /\b(?:shield skills?|shield attacks?|your shield|equipped shield|holding a shield)\b/i],
  ['Slam', /\bslams?\b/i],
  ['Strike', /\bstrike skills?\b/i],
  ['Critical hits', /\bcritical (?:damage|strike|hits?|chance)\b/i, 7],
  ['Projectiles', /\bprojectiles?\b/i, 5],
  ['Chain', /\bchain(?:s|ing)?\b/i],
  ['Pierce', /\bpierc(?:e[sd]?|ing)\b/i],
  ['Fork', /\bfork(?:s|ing)?\b/i],
  ['Area of effect', /\b(?:area of effect|area damage|area skills?)\b/i, 4],
  ['Skill duration', /\bskill effect duration\b/i, 5],
  ['Cooldowns', /\bcooldowns?\b/i, 6],
  ['Damage over time', /\bdamage over time\b|damage per second\b/i, 7],
  ['Attack speed', /\battack speed\b/i, 5],
  ['Cast speed', /\bcast speed\b/i, 5],
  ['Movement speed', /\bmovement speed\b/i, 4],
  ['Melee', /\bmelee (?:skills?|attacks?|damage|hits?)\b/i, 5],
  ['Attacks', /\b(?:attacks?|attack skills?)\b/i, 3],
  ['Spells', /\bspells?\b/i, 4],
  ['Spirit', /\b(?:to |maximum |reserve[sd]? |gain |of |increased |additional |grant[s]? )spirit\b|\bspirit (?:cost|reservation|efficiency)\b/i, 6],
  ['Block', /\bblock(?:s|ed|ing)?\b/i, 7],
  ['Deflection', /\bdeflect(?:ion|ed)?\b/i],
  ['Energy Shield', /\benergy shield\b/i, 6],
  ['Evasion', /\bevasion\b|\bevade(?:s|d)?\b/i, 5],
  ['Armour', /\barmour\b/i, 5],
  ['Life', /\blife\b/i, 3],
  ['Mana', /\bmana\b/i, 4],
  ['Accuracy', /\baccuracy\b/i, 4],
  ['Strength', /\bstrength\b/i, 4],
  ['Dexterity', /\bdexterity\b/i, 4],
  ['Intelligence', /\bintelligence\b/i, 4],
  ['Attributes', /\ball attributes\b/i, 5],
  ['Charms', /\bcharms?\b/i, 6],
  ['Flasks', /\bflasks?\b/i, 6],
  ['Jewels', /\bjewels?\b/i, 6],
  ['Quiver', /\bquivers?\b/i, 10],
  ['Socketed gems', /\bsocketed (?:skill|support|spell|attack|gem)/i, 6],
  ['Socketed items', /\bsockets?:|socketed (?:runes?|soul cores?|augments?|items?)\b/i, 6],
  ['Infusions', /\binfusions?\b/i, 7],
  ['Bell', /\bbells?\b/i],
  ['Fissures', /\bfissures?\b/i],
  ['Combo', /\bcombo\b/i],
  ['Stealth', /\bstealth\b/i],
  ['Buildup', /\bailment threshold\b/i, 4],
];

const damage = ['Physical', 'Fire', 'Cold', 'Lightning', 'Chaos', 'Elemental'];
for (const type of damage) {
  // A fire resistance or a verb such as "Fire an arrow" is not a fire damage source.
  mechanics.push([type + ' damage', new RegExp('\\b' + type +
    ' (?:(?:attack|spell|hit|melee|projectile|area) )?damage\\b|\\b' + type +
    ' (?:spells?|skills?|attacks?)\\b', 'i'), 7]);
  if (type !== 'Physical') mechanics.push([type + ' resistance', new RegExp('\\b' + type + ' resistances?\\b', 'i'), 4]);
  if (!['Physical', 'Elemental'].includes(type)) mechanics.push([type + ' Infusion', new RegExp('\\b'+type+' infusions?\\b', 'i')]);
}
const tags: Record<string, string> = {
  Spell: 'Spells', Attack: 'Attacks', AoE: 'Area of effect', Minion: 'Minions',
  Duration: 'Skill duration', Projectile: 'Projectiles', Chaining: 'Chain', Herald: 'Heralds',
  Warcry: 'Warcries', Trap: 'Traps', Grenade: 'Grenades', Totem: 'Totems', Mark: 'Marks',
  Curse: 'Curses', Aura: 'Auras', Offering: 'Offerings', Companion: 'Companions', Plant: 'Plants', Banner: 'Banners',
  Physical: 'Physical damage', Fire: 'Fire damage', Chaos: 'Chaos damage',
  Lightning: 'Lightning damage', Cold: 'Cold damage', Blocking: 'Block',
  Bear: 'Bear form', Wyvern: 'Wyvern form', Werewolf: 'Wolf form', Shapeshift: 'Shapeshifting',
};
const weights = new Map(mechanics.map(([topic,, weight]) => [topic, weight ?? 9]));
const attributes = ['Strength', 'Dexterity', 'Intelligence'];
const offensiveAilments = new Set(['Ignite', 'Chill', 'Freeze', 'Shock', 'Electrocute', 'Bleeding', 'Poison']);
const resist = /\b(?:immune|immunity|avoid(?:ance)?|unaffected|protect\w* against|cannot be|can't be|on you|on yourself|against you|cannot be inflicted|you suffer)\b/i;
const prevented = /\b(?:cannot|can never|can't|unable to|never|deal no|no longer)\b/i;
const scalar = /\b(?:increas\w*|additional|magnitude|effect of|more|maximum|double[sd]?|bonus|multiplier|efficiency|level of|duration|faster)\b/i;
const produces = /\b(?:inflict\w*|appl(?:y|ies)|gain|generat\w*|creat\w*|grant\w*|gives?|builds? up|chance to|always|recover\w*|deal[st]?|adds?|summon\w*|caus\w*)\b/i;
const demand = /\b(?:consum\w*|requires?|while|against|when|if|for each|for every|per|based on|equal to|spend\w*|using|from|expend\w*|on (?:a |an )?)\b/i;

export function plainLine(text: string) {
  return text.replace(/\[(?:[^\]|]+\|)?([^\]]+)\]/g, '$1')
    .replace(/<\w+>\{([^}]+)\}/g, '$1').replace(/\s+/g, ' ').trim();
}

function lineRole(topic: string, text: string, start: number, end: number): Role | 'block' | undefined {
  const before = text.slice(0, start);
  const after = text.slice(end);
  // A temporary gain lock belongs to the spender. It does not prevent gaining
  // charges before the skill begins, or one part from using another part's effect.
  if (/\b(?:cannot|can't) gain\b/i.test(before) && /while using this skill|during this skill/i.test(text)) return;
  if (topic === 'Undead' && /against undead|undead enemies|undead and demons/i.test(text)) return;
  if (topic === 'Damage over time' && /take |less |no damage|bypasses|you were|you have|per second (?:while|you)|per second per/i.test(text)) return;
  if (/Charges|Corpses|Infusion/.test(topic) && /does not consume|without consuming|no longer consume/i.test(text)) return;
  if (topic === 'Corpses' && /consume|devour|sacrifice|destroy|detonate|in place of/i.test(text)) return 'uses';
  if (topic === 'Evasion' && /be evaded|enemies.*evade|evade your/i.test(text)) return;
  if (offensiveAilments.has(topic) && /reduced duration of|less duration of|reduced (?:chance|magnitude) of/i.test(text)) return 'drawback';
  if (topic === 'Taking hits' && /lose .+ when you are hit/i.test(text)) return 'drawback';
  if (topic === 'Life' && /\b(?:enemy|enemies|monsters?|target|their)\b.{0,32}\b(?:maximum |missing )?life\b/i.test(text)) return;
  if (topic === 'Armour Break' && /armour break taken|your armour (?:is |being )?broken/i.test(text)) return;
  if (topic.endsWith('regeneration') && /enemies|targets cursed|monsters|on you|cannot regenerate/i.test(text)) return;
  if (topic === 'Armour' && /break.*armour|enemy.*armour|equipped armour items|body armour/i.test(text)) return;
  if (topic === 'Armour' && (/\b(?:body|break\w*|broken|enemy|enemies'?) $/i.test(before) ||
      /^ (?:break|of enem)/i.test(after))) return;
  if (topic === 'Evasion' && /cannot evade/i.test(text)) return 'block';
  if (topic === 'Attacks' && /attack speed|enemy attacks|attacks? against you|attacks? from enem/i.test(text)) return;
  if (topic === 'Spells' && /party member|enemy spell/i.test(text)) return;
  if (topic === 'Critical hits' && /against you|from critical|no critical damage bonus/i.test(text)) return;
  if (offensiveAilments.has(topic) && (resist.test(text) || /^ you\b/i.test(after) && !/^ you inflict/.test(after))) return;
  if (topic.endsWith(' damage') && /(?:enemies|monsters?).{0,30}explode|of their maximum life|you take |^take \d|suffer .+damage|kill to explode|prevent .+damage/i.test(text)) return;
  if (topic.endsWith(' damage') && /damage type of each hit you take|damage type.*against you|armour also applies|damage of enemies|enemies in your presence gain|damage leeched|taken|reduction|mitigat|reflect|resistance|damage from hits|prevent|against you/i.test(text)) return;
  if (topic.endsWith(' resistance') && /penetrat|enem(?:y|ies)|cursed|monsters?/i.test(text)) return;
  if (/\bnon[- ]$/i.test(before)) return;
  if (['Life','Mana','Energy Shield'].includes(topic) && /\b(?:enemy|their|monster'?s?|minion'?s?) $/i.test(before)) return;
  if (topic === 'Life' && /\b(?:low|full) $/i.test(before)) return;
  if (topic === 'Block' && /cannot be blocked|unblockable/i.test(text)) return;
  if (attributes.includes(topic) && /requirements?/i.test(text)) return;
  if (topic === 'Jewels' && /non-unique|between jewels|this jewel/i.test(text)) return;
  if (/^(?:no |cannot gain |cannot use |cannot deal |cannot inflict |cannot |never |unable to )$/i.test(before)
      || (prevented.test(before) && start < 44 && /(?:inflict|deal|gain|generate|block|evade|have|leech) *$/i.test(before))) return 'block';
  if (/^[-−]\d/.test(text) || /^ (?:is )?(?:lost|removed|sacrificed)\b/i.test(after) || /\b(?:lose|removes?|less|reduced|sacrifice|degen\w*)\s+(?:[\d%.()\-]+ (?:of (?:your )?)?(?:maximum )?)?$/i.test(before)
      && !/cost|requirements?|delay|cooldown|enemy|costs/i.test(text)) return 'drawback';
  if (/^(?:Life|Mana|Energy Shield)$/.test(topic) &&
      (/^ (?:spent|cost|as (?:extra|maximum)|sacrificed|bypasses)/i.test(after) || /bypasses $/i.test(before))) return 'uses';
  if (topic.endsWith(' damage') && /convert|as extra|gain .* as/i.test(text)) {
    if (/^ (?:converted|as extra|to (?:fire|cold|lightning|physical|chaos)|as (?:fire|cold|lightning|physical|chaos))/i.test(after)) return 'uses';
    if (/ to $| as (?:extra )?$/i.test(before)) return 'provides';
  }
  if (/Charges|Infusion|Rage|Remnants|Corpses/.test(topic) &&
      (/\bconsum\w* (?:all |an? |any |up to \d+ |your )*$/i.test(before) || /^ consumed\b/i.test(after))) return 'uses';
  if (/^(?:Life|Mana|Energy Shield|Strength|Intelligence|Dexterity|Evasion|Armour)$/.test(topic) &&
      /(?:per |equal to |as extra |based on |of |from )(?:[\d%.()\-]+ |your |maximum |of |item )*$/i.test(before) &&
      !/as extra (?:maximum )?$/i.test(before)) return 'uses';
  if (/^(?:Life|Mana|Energy Shield|Strength|Intelligence|Dexterity|Evasion|Armour)$/.test(topic) &&
      /^\+[\d%.()\-]+ to (?:maximum )?$/i.test(before)) return 'provides';
  if (/Charges|Infusion|Rage|Corpses|Remnants/.test(topic) &&
    /(?:if you would gain|instead of|maximum number of|chance to not consume)/i.test(text)) return 'scales';
  if (topic === 'Taking hits' || topic === 'Surrounded') return 'uses';
  if (demand.test(before.slice(-48)) && !/(?:chance to|gains?|grants?|apply|inflict|creates?|additional|increased|deals?)\s+(?:a |an |[\d%.()\-]+ )?$/i.test(before)
      && !/ (?:to|increased|more) (?:maximum )?$/i.test(before)) return 'uses';
  if (/\b(?:gain|generate|create|grants?|inflict|deal|adds?) (?:[\d%.()\-]+ |an? |your |to |of |extra |damage |as |maximum )*$/i.test(before) &&
      !/^ (?:resistance|threshold|cost)/i.test(after)) return 'provides';
  if (scalar.test(text) && !/chance to|damage as extra/i.test(text)) return 'scales';
  if (produces.test(before) || /^\+|^\d|^[(]/.test(text)) return 'provides';
  return 'related';
}

const weapons = ['Sword','Mace','Dagger','Flail','Bow','Crossbow','Spear','Quarterstaff','Talisman','Wand','Sceptre','Staff','Shield'];
const weaponPatterns = weapons.map(name => ({
  name, pattern: new RegExp('\\b' + (name === 'Quarterstaff' ? 'quartersta(?:ff|ve)s?' : name + 's?') + '\\b', 'i'),
}));

// Only unqualified, complete conversions remove a damage type from this
// planning pass. Partial rolls and skill-local conversion are separate cases.
export function fullConversions(lines: readonly string[]) {
  const result = new Map<string, string>();
  for (const text of lines) {
    const match = /^100% of (Lightning|Cold|Fire|Physical|Elemental|Chaos) Damage Converted to (\w+) Damage\.?$/i.exec(text);
    if (!match) continue;
    const types = match[1] === 'Elemental' ? ['Fire', 'Cold', 'Lightning'] : [match[1]!];
    for (const type of types) result.set(type, match[2]!);
  }
  return result;
}

export function profile(source: ResearchSource): Profile {
  const signals = new Map<string, Signal>();
  const blocks = new Set<string>();
  const grants: string[] = [];
  const add = (topic: string, line: string, role: Role, weight = weights.get(topic) ?? 8) => {
    const previous = signals.get(topic);
    if (previous && previous.weight >= weight) return;
    signals.set(topic, { topic, line, role, weight });
  };
  for (const text of source.lines) {
    if (!text || /^(?:requires level|implicits?:|quality:|level:|runes?:)/i.test(text)) continue;
    if (/^(?:enemies in your presence gain|has an? random|has one random|has a radius and|the rolled passive|the keystone itself)/i.test(text)) continue;
    const grant = /^(?:grants? skill:\s*(?:level [\d()–—-]+ )?|grants (?:the )?)(.+?)(?: skill)?[.;]?$/i.exec(text);
    if (grant?.[1] && /grants? skill:|^Grants the .+ Skill/i.test(text)) grants.push(grant[1]);
    if (/^grants? skill:/i.test(text)) continue;
    for (const [topic, expression, weight = 9] of mechanics) {
      const match = expression.exec(text);
      if (!match) continue;
      const role = lineRole(topic, text, match.index, match.index + match[0].length);
      if (!role) continue;
      if (role === 'block') { blocks.add(topic); continue; }
      const specific = /\b(?:per (?:\d+ |point of )?|based on|for every|permanent|conver\w*|as extra|instead|only|always|maximum number|double[sd]?|equal to|level of all)\b/i.test(text);
      const local = source.equipment && /^(\+?[\d%.(),\-]+ )?(?:increased )?(Armour|Energy Shield|Evasion Rating|Physical Damage|Attack Speed)$/i.test(text);
      const score = weight + (specific ? 2 : 0) + (/^\+.*to (?:all )?attributes/i.test(text) ? 1 : 0) - (local ? 2 : 0) - (role === 'related' ? 1 : 0);
      add(topic, text, role, score);
      if (attributes.includes(topic) && /\ball attributes/i.test(text)) add('Attributes', text, role, 4);
      if (topic === 'Attributes') for (const attr of attributes) add(attr, text, role, 3);
      if (offensiveAilments.has(topic)) add('Ailments', text, 'related', 3);
      if (/^(Fire|Lightning|Cold) damage$/.test(topic)) add('Elemental damage', text, 'related', 3);
    }
    for (const { name, pattern } of weaponPatterns) {
      if (!pattern.test(text) || name === 'Shield' && /energy shield/i.test(text)) continue;
      if (/with (?:a |an |your )?|while (?:wielding|holding)|equipped |(?:skills|attacks|damage|hits|reload|projectiles?)\b/i.test(text))
        add(name, text, 'uses', 7);
    }
    if (/when (?:you are )?hit|damage taken reflected|hits against you|retaliate against/i.test(text))
      add('Taking hits', text, 'uses', 7);
    if (/^(?:on|gain .* on) hit|inflict(?:s)? .+ on hit\b/i.test(text)) add('Hits', text, 'uses', 6);
  }
  for (const tag of source.tags ?? []) {
    const topic = tags[tag] || tag;
    const weight = weights.get(topic);
    if (weight === undefined) continue;
    // Skill labels indicate potential scope. They never establish a hit or damage component.
    add(topic, 'Skill tags · ' + source.tags!.join(', '), 'related', weight - 1);
  }
  if (source.tags?.includes('Attack')) add('Attack speed', 'Attack skill', 'related', 3);
  if (source.tags?.includes('Spell') && !source.tags?.includes('Trigger')) add('Cast speed', 'Spell skill', 'related', 3);
  if (source.tags?.includes('Hit')) add('Hits', 'Hit skill', 'related', 3);
  if (source.tags?.includes('Persistent')) add('Spirit', 'Persistent skill', 'related', 2);
  if (source.equipment === 'Quiver') {
    add('Quiver', 'Equipment · Quiver', 'provides', 9);
    add('Bow', 'Quiver requires a bow', 'uses', 8);
  }
  for (const { name, pattern } of weaponPatterns) {
    if (source.equipment && pattern.test(source.equipment)) add(name, 'Equipment · ' + source.equipment, 'provides', 8);
    if (source.requirements?.some(value => pattern.test(value)))
      add(name, 'Requires ' + source.requirements.join(' or '), 'uses', 8);
  }
  if (source.equipment === 'Shield') add('Shield skills', 'Equipment · Shield', 'provides', 8);
  if (source.requirements?.includes('Unarmed')) add('Unarmed', 'Requires Unarmed', 'uses');
  for (const topic of blocks) signals.delete(topic);
  const conversions = source.kind === 'unique' ? fullConversions(source.lines) : undefined;
  return { ...source, signals, blocks, grants, ...(conversions?.size ? { conversions } : {}) };
}

export type ResearchMatch = {
  topic: string;
  score: number;
  relationship: 'Pairing' | 'Grant' | 'Condition' | 'Scaling' | 'Related' | 'Equipment' | 'Tradeoff';
  source: string;
  evidence: string;
  reason: string;
  condition?: string;
};

const scopeKeys = ['Spells', 'Attacks', 'Melee', 'Minions', 'Totems', 'Projectiles', 'Warcries',
  'Grenades', 'Slam', 'Strike', 'Traps', 'Companions', 'Unarmed', 'Bow', 'Quarterstaff', 'Crossbow'];
const scoped = scopeKeys.map(topic => ({
  topic, expression: new RegExp('\\b' + topic.replace(/s$/, '') + 's?\\b', 'i'),
}));

// A specific modifier for minions/bow attacks must not become general spell scaling.
// Compare against the skill's own types, not a coincidental word elsewhere in its text.
export function fitsSkill(line: string, target: Profile) {
  if (target.kind !== 'skill') return true;
  const tags = target.tags ?? [];
  if (/\b(?:projectiles? from|projectile) spells?\b/i.test(line) && !tags.includes('Projectile')) return false;
  if (/^(?:allies|other allies) in your presence/i.test(line) && !tags.includes('Minion')) return false;
  const conversion = /^100% of (\w+) Damage Converted to/i.exec(line)?.[1];
  if (conversion && !target.signals.has(conversion + ' damage') &&
      !(conversion === 'Elemental' && tags.some(t => ['Fire','Cold','Lightning'].includes(t)))) return false;
  const required = /\b(trigger|totem|companion|warcry|trap|grenade|fragment) skills/i.exec(line)?.[1];
  if (required && !tags.some(tag => tag.toLowerCase() === required.toLowerCase())) return false;
  if (/\b(?:minion|totem|trap|companion)s?\b/i.test(line) && !tags.some(t => /^(?:Minion|Totem|Trap|Companion)$/.test(t))) return false;
  if (tags.includes('Minion') && !/minions?|undead|companions?|allies|skeleton|spirit reservation/i.test(line)) return false;

  for (const {topic, expression} of scoped) {
    if (!expression.test(line)) continue;
    if (/(?:attacks? and spells?|spells? and attacks?|spell and attack|attacks? or spells?|attacks? against you)/i.test(line)) continue;
    if (topic === 'Unarmed' && !target.signals.has(topic)) return false;
    if (topic === 'Spells' && !tags.includes('Spell')) return false;
    if (topic === 'Attacks' && !tags.includes('Attack')) return false;
    if (topic === 'Melee' && !tags.includes('Melee')) return false;
    if (topic === 'Minions' && !tags.includes('Minion') && !tags.includes('Companion')) return false;
    if (!target.signals.has(topic)) return false;
  }
  if (/\bthrown weapon/i.test(line) && !tags.includes('Thrown') && !tags.includes('Throw')) return false;
  if (/\bnon[- ]channell/i.test(line) && tags.includes('Channelling')) return false;
  if (/\bnon[- ]herald/i.test(line) && tags.includes('Herald')) return false;
  return true;
}

// A local conversion on one attack cannot feed another attack's damage.
// Reserve directional links for resources and states with production evidence.
const transferable = /Charges|Infusion|Rage|Corpses|Remnants|Glory|^Mana$|^Life$|^Armour$|^Strength$|^Dexterity$|^Intelligence$|^Evasion$|^Energy Shield$|^Thorns$|^Flammability$|^Armour Break$|^Heavy Stun$/;
function suppliesCondition(signal: Signal) {
  if (signal.role !== 'provides') return false;
  if (!transferable.test(signal.topic) && !offensiveAilments.has(signal.topic)) return false;
  if (/instead of|(?:maximum|minimum) (?:number of )?(?:\w+ charges?|rage|infusions?)|duration|resistance|chance to not/i.test(signal.line)) return false;
  if (offensiveAilments.has(signal.topic)) return /\b(?:inflict\w*|chance to|always|appl(?:y|ies)|causes?)\b/i.test(signal.line);
  return /\b(?:gain\w*|generat\w*|creat\w*|grants?|recover\w*|add\w*|leaving behind|inflict\w*|breaks?|leaves?)\b|^\+/i.test(signal.line);
}
const supplies = (role: Role) => role === 'provides' || role === 'scales';
function pair(a: Signal, b: Signal, left: Profile, right: Profile) {
  const topic = a.topic;
  const cost = a.role === 'drawback' || b.role === 'drawback';
  if (offensiveAilments.has(topic) && cost) return;
  if (topic === 'Undead' && (left.kind !== 'skill' || right.kind !== 'skill')) return;
  if (a.role === 'uses' && b.role === 'uses' && /Infusion|Charges|Corpses|Remnants|Rage/.test(topic)) return;
  if (cost && !supplies(a.role) && !supplies(b.role)) return;
  const equipment = weapons.includes(topic) && (a.line.startsWith('Equipment') || b.line.startsWith('Equipment') ||
    a.line.startsWith('Requires') || b.line.startsWith('Requires'));
  const sameSkill = left.kind === 'skill' && right.kind === 'skill';
  if (sameSkill && /non[- ]channelling spells/i.test(a.line) && !fitsSkill(a.line, right)) return;
  if (sameSkill && /non[- ]channelling spells/i.test(b.line) && !fitsSkill(b.line, left)) return;
  if (sameSkill && (topic === 'Attacks' || topic === 'Spells' || topic === 'Hits' || topic === 'Area of effect' || topic === 'Skill duration')) return;
  if (left.kind !== 'skill' && !fitsSkill(a.line, right) || right.kind !== 'skill' && !fitsSkill(b.line, left)) return;
  if (left.kind === 'unique' && right.kind === 'unique' && equipment && a.role === b.role) return;
  if (a.role === 'uses' && b.role === 'uses' && topic.endsWith(' damage') && /convert/i.test(a.line) && /convert/i.test(b.line)) return;
  if (sameSkill && topic === 'Trigger' && a.role === 'related' && b.role === 'related') return;
  const condition = (a.role === 'uses' && suppliesCondition(b)) || (b.role === 'uses' && suppliesCondition(a));
  const scaling = (!sameSkill || !topic.endsWith(' damage')) && (a.role === 'scales' || b.role === 'scales');
  const conversion = topic.endsWith(' damage') && !sameSkill &&
    (a.role === 'uses' && b.role === 'provides' || b.role === 'uses' && a.role === 'provides') &&
    /convert/i.test(a.role === 'uses' ? a.line : b.line);
  const weight = a.weight + b.weight;
  // Shared weapon requirements are useful context but weaker than a specific mechanic.
  const offElement = (record: Profile) => record.kind === 'skill' && topic.endsWith(' damage') &&
    topic !== 'Elemental damage' && !record.tags?.includes(topic.split(' ')[0]!);
  const incidental = offElement(left) || offElement(right);
  const conversionInput = topic.endsWith(' damage') && (a.role === 'uses' && /convert/i.test(a.line) ||
    b.role === 'uses' && /convert/i.test(b.line));
  const score = weight * 3 - (incidental ? 18 : 0) - (conversionInput && !conversion ? 12 : 0) + (condition && !equipment ? 17 : conversion ? 11 : cost ? 1 : scaling ? 7 : 0) +
    (sameSkill && topic.endsWith(' damage') ? -12 : 0) +
    (equipment ? sameSkill ? -15 : -10 : 0) - (a.role === 'related' && b.role === 'related' ? 5 : 0);
  const relationship: ResearchMatch['relationship'] = equipment ? 'Equipment' : cost ? 'Tradeoff' :
    condition ? 'Condition' : scaling ? 'Scaling' : 'Related';
  return { score, relationship };
}

export function compareProfiles(left: Profile, right: Profile): ResearchMatch | undefined {
  let best: Omit<ResearchMatch, 'reason'> | undefined;
  const shared: string[] = [];
  for (const [topic, a] of left.signals) {
    const b = right.signals.get(topic);
    if (!b) continue;
    const edge = pair(a, b, left, right);
    if (!edge) continue;
    shared.push(topic);
    if (!best || edge.score > best.score) best = { topic, ...edge, source: a.line, evidence: b.line };
  }
  if (!best) return;
  const { topic, relationship } = best;
  const other = shared.filter(key => key !== topic && key !== 'Ailments' && key !== 'Hits' && key !== 'Elemental damage')
    .sort((a, b) => (weights.get(b) ?? 7) - (weights.get(a) ?? 7))[0];
  const association = other ? topic + ' and ' + other : topic;
  const provider = left.signals.get(topic)?.role === 'provides' ? left : right;
  const consumer = provider === left ? right : left;
  const modifier = left.signals.get(topic)?.role === 'scales' ? left : right;
  const target = modifier === left ? right : left;
  const reason = relationship === 'Equipment' ? topic === 'Bow' && (left.equipment === 'Quiver' || right.equipment === 'Quiver')
      ? 'A bow opens the quiver slot. Check which of the quiver’s effects apply to your attack.'
      : 'Both can fit a ' + topic + ' setup. Check the weapon type required by each skill.'
    : relationship === 'Tradeoff' ? 'Compare the opposing effects on ' + topic + ' before committing a slot.'
    : relationship === 'Condition' ? provider.name + ' can help meet the ' + topic + ' requirement on ' + consumer.name + '.'
    : topic === 'Taking hits' ? 'Both effects matter when you take a hit. Compare which hit types count for each one.'
    : left.kind === 'skill' && right.kind === 'skill' && topic.endsWith(' damage')
      ? 'Both skills can use ' + topic + ' modifiers. Compare their damage types and which hits benefit.'
    : topic.endsWith(' damage') && /convert/i.test(best.source + ' ' + best.evidence)
      ? 'Trace ' + topic + ' through the conversion. Check the final damage type before choosing bonuses or ailments.'
    : relationship === 'Scaling' ? modifier.name + ' modifies ' + topic + '. Compare its conditions with the effect on ' + target.name + '.'
    : 'Shared mechanic · ' + association + '. Compare the two effects before combining them.';
  return { ...best, reason, score: best.score + Math.min(18, (shared.length - 1) * 6) };
}
