import type { ItemRecord, Poe2ReferenceData, SourceInfo, TheoryTerm, TreeNode } from '../theory-data.ts';
import { indexGemLibrary } from '../skill-index/gem-library.ts';
import { commandSource, gemText, itemText, passiveText } from './catalog-text.ts';
import { keywordGuide } from './keyword-guide.ts';
import { statusGuide } from './status-guide.ts';
import { createTagGuide } from './tag-guide.ts';
import { additionalKeywords, additionalStatuses, updatedText, updateSource } from './updates.ts';
import { actions, ailments, companionTerms, featured, guides, spellings } from './mechanics.ts';

export type Kind = 'status' | 'keyword' | 'tag' | 'skill' | 'support' | 'passive' | 'unique' | 'base';
export type ReferenceEntry = {
  equipment?: ItemRecord;
  id: string;
  name: string;
  category: string;
  kind: Kind;
  definition: string;
  aliases: string[];
  tags: string[];
  icon?: string | null;
  source?: SourceInfo;
  sourceRefs: SourceInfo[];
  relatedIds: string[];
  metadata?: Record<string, unknown>;
  referenceText?: string;
  original?: string;
  mechanic?: string;
  variants?: string[];
  internal?: boolean;
  updated?: boolean;
  preview?: string;
};

export function plain(text: string) {
  return text.replace(/\[(?:[^\]|]+\|)?([^\]]+)\]/g, '$1').replace(/\s+/g, ' ').trim();
}

export function readable(text: string) {
  // Rune tooltips carry colour tags, font instructions and a decorative icon token.
  return text.replace(/<<[^<>]+>>|<(?:rgb\([^)]+\)|font:[^>]+|italic|bold)>|[{}]/g, '')
    .replace(/\[Hits\]/g, '[Hit|Hits]')
    .replace(/\[(?:DNT[^\]]*|UNUSED|Not Displayed)\]\s*/gi, '')
    .replace(/\bup to to\b/g, 'up to').replace(/Heavy Stuned/g, 'Heavy Stunned')
    .replace(/\r/g, '').replace(/[ \t]+/g, ' ').trim();
}

const matching = 'A support can offer both an [Attack] and a [Spell] for the supported skill to [Trigger]. The matching version follows the type of the skill that triggered it.\n\nIf that skill is neither an Attack nor a Spell, the Attack version is used with a [MartialWeapon|martial weapon] equipped. Otherwise, the Spell version is used.';

export function dictionaryEntries(data: Poe2ReferenceData): ReferenceEntry[] {
  if (!data.theory) return [];
  const tagGuide = createTagGuide(data);
  const terms = [...data.theory.terms, ...companionTerms, ...additionalKeywords, ...additionalStatuses];
  const keywords = new Map<string, TheoryTerm>();
  for (const term of terms) {
    if (term.id.startsWith('keyword:') && term.definition && !keywordGuide(term)?.internal) {
      keywords.set(plain(term.name).toLowerCase(), term);
    }
  }
  const variants = new Map<string, string[]>();
  const entries: ReferenceEntry[] = terms.map(term => {
    const key = term.id.slice(term.id.indexOf(':') + 1);
    const kind: Kind = term.id.startsWith('status:') ? 'status' : term.id.startsWith('tag:') ? 'tag' : 'keyword';
    const status = kind === 'status' ? statusGuide(term) : undefined;
    const tag = kind === 'tag' ? tagGuide(term) : undefined;
    const keyword = kind === 'keyword' ? keywordGuide(term) : undefined;
    const extra = status ?? keyword ?? tag;
    const update = updatedText(term.id);
    const name = key === 'MonsterMinionsTakeLifeInsteadMinions1' ? 'Damage shared with pack minions'
      : readable(keyword?.name || tag?.name || term.name) || key.replaceAll('_', ' ');
    const mechanic = status?.keywordId ?? (kind === 'status' && !status?.internal
      ? keywords.get(plain(name).toLowerCase())?.id : undefined);
    const category = kind === 'keyword'
      ? ailments.has(key) ? 'Ailment' : Object.hasOwn(actions, key) ? 'Action' : 'Keyword'
      : term.category;
    const sourceRefs = [...term.sourceRefs];
    if (update) sourceRefs.unshift(updateSource(term.id));
    if (extra?.sourceUrl && !sourceRefs.some(ref => ref.url === extra.sourceUrl)) {
      sourceRefs.push({ dataset: 'Reference check', recordId: name, url: extra.sourceUrl });
    }
    const original = term.definition ?? '';
    const text = readable(update || keyword?.definition || tag?.definition || status?.summary ||
      (term.id === 'keyword:Matching' ? matching : original));
    const internal = !update && (extra?.internal || !text || !!term.invisible && !['status:frozen', 'status:grace_period'].includes(term.id) || /\b(?:cheat|test dummy)\b/i.test(term.name) || key === 'MonsterMinionsTakeLifeInsteadMinions1');
    const definition = internal && !tag && (!text || extra?.internal)
      ? 'This source record has no confirmed player-facing description. Its original fields are available below.'
      : text;
    return {
      id: term.id, name: plain(name), category, kind, definition, internal,
      original: original && (original !== definition || kind === 'keyword' && guides[key]) ? original : undefined,
      updated: !!update || additionalKeywords.includes(term) || additionalStatuses.includes(term),
      referenceText: original && !extra?.internal && !update ? original : definition,
      aliases: [...new Set([...(term.aliases || []), ...(extra?.aliases || [])])],
      preview: kind === 'keyword' ? guides[key]?.lead : undefined,
      tags: [], sourceRefs, mechanic,
      relatedIds: tag?.relatedIds ?? term.relatedIds ?? [],
      metadata: {
        ...(term.stats?.length ? { affectedStats: term.stats } : {}),
        ...(term.stackLimit != null ? { stackLimit: term.stackLimit } : {}),
        ...(term.invisible != null ? { invisible: term.invisible } : {}),
        ...(term.removable != null ? { removable: term.removable } : {}),
        ...(term.visualId ? { visualId: term.visualId } : {}),
        ...(term.conditions?.length ? { conditions: term.conditions } : {}),
        ...(term.usedInCrafting != null ? { usedInCrafting: term.usedInCrafting } : {}),
      },
    };
  });

  // Keep every ID addressable, including same-name effects with different rules.
  for (const entry of entries) {
    if (entry.kind !== 'status' || entry.internal) continue;
    const group = entry.category + ':' + entry.name;
    const ids = variants.get(group) || [];
    ids.push(entry.id);
    variants.set(group, ids);
    entry.variants = ids;
  }
  return entries;
}

// Notes and Canvas keep the same IDs and source metadata as the dictionary.
// Build a view for those readers without modifying the shared engine data.
export function withDictionary(data: Poe2ReferenceData): Poe2ReferenceData {
  if (!data.theory) return data;
  const source = new Map(data.theory.terms.map(term => [term.id, term]));
  const terms: TheoryTerm[] = dictionaryEntries(data).map(entry => ({
    ...source.get(entry.id),
    id: entry.id, name: entry.name, category: entry.category, aliases: entry.aliases,
    definition: plain(entry.definition), relatedIds: entry.relatedIds, sourceRefs: entry.sourceRefs,
    invisible: entry.internal,
  }));
  return { ...data, theory: { ...data.theory, terms } };
}

// Decorative illustrations for glossary terms are drawn from the bundled skills, never
// used to infer links, support eligibility or mechanics.
const termArt: Record<string, string> = {
  Ignite: 'Flame Wall', Chill: 'Frostbolt', Freeze: 'Ice Nova', Shock: 'Lightning Bolt',
  Poison: 'Poisonburst Arrow', Electrocute: 'Lightning Conduit', Bleeding: 'Herald of Blood',
  Ailments: 'Cast on Elemental Ailment', ArmourBreak: 'Armour Breaker', Stun: 'Boneshatter',
  Exposure: 'Elemental Storm', Onslaught: 'Barrage', Flammability: 'Ember Fusillade',
  Rage: 'Raging Cry', Charges: 'Charge Regulation', Use: 'Charged Staff', Trigger: 'Cast on Critical',
  Hit: 'Earthshatter', Inflict: 'Hexblast', Consume: 'Grim Feast', Cast: 'Archmage',
  Kill: 'Bonestorm', KillingBlow: 'Blood Hunt', Sacrifice: 'Pain Offering', Buff: 'Bastion of Light',
  Debuff: 'Despair', DamageOverTime: 'Contagion', Critical: 'Ice Strike', Block: 'Cast on Block',
  Evasion: 'Escape Shot', EnergyShield: 'Energy Barrier', Spirit: 'Ancestral Spirits',
  Fire: 'Fireball', Cold: 'Ice Shards', Lightning: 'Ball Lightning', Chaos: 'Chaos Bolt',
  Physical: 'Leap Slam', Penetration: 'Fire Penetration II', Burning: 'Incinerate',
  AilmentThreshold: 'Arctic Armour', BuffMagnitude: 'Concentrated Area',
  Frozen: 'Frozen Locus', Aggravate: 'Bleeding Concoction', Channelling: 'Flameblast',
  ESRecharge: 'Energy Retention', Mana: 'Mana Tempest', Life: 'Blood Boil', Evade: 'Blink',
  DodgeRoll: 'Cast on Dodge', Recoup: 'Mana Remnants', Recover: 'Grim Feast',
  ArcaneSurge: 'Mana Tempest', Withered: 'Contagion', Tailwind: 'Wind Dancer',
  UnholyMight: 'Profane Ritual', Agility: 'Ghost Dance', Blind: 'Flash Grenade',
  Hinder: 'Temporal Chains', Slow: 'Frost Wall', Petrify: 'Stone Skin',
  Curse: 'Blasphemy', ManaLeech: 'Mana Leech', FireExposure: 'Fire Exposure',
};

export function buildEntries(data: Poe2ReferenceData, nodes: TreeNode[]) {
  const entries = dictionaryEntries(data);
  const art = new Map(data.skills?.gems?.filter(gem => gem.icon).map(gem => [gem.name, gem.icon]));
  for (const entry of entries) {
    if (entry.internal || entry.kind === 'tag') continue;
    const key = (entry.mechanic || entry.id).split(':')[1];
    entry.icon = art.get(termArt[key] || entry.name);
  }
  const spirit = new Set(indexGemLibrary(data.skills?.gems || []).spirit.map(gem => gem.id));
  for (const gem of data.skills?.gems || []) {
    if (!gem.id || !gem.name) continue;
    const support = gem.kind === 'support';
    const source = commandSource(gem);
    const text = gemText(gem);
    const active = gem.kind === 'active' && gem.selectable;
    entries.push({
      id: gem.id,
      name: gem.name.replace(/:\s*\{0\}/g, ''),
      category: support ? 'Support gem' : spirit.has(gem.id) ? 'Spirit gem' : active ? 'Skill gem' : 'Skill record',
      kind: support ? 'support' : 'skill',
      referenceText: text,
      definition: readable(gem.description || text),
      internal: ['Removed Skill', 'Coming Soon'].includes(gem.name) || /^\s*DNT\b/i.test(text),
      preview: readable(gem.description || text).split('\n')[0],
      aliases: [gem.id, ...(gem.grantIds || [])],
      tags: (gem.tags || []).filter(tag => tag !== 'grants_active_skill'),
      icon: gem.icon,
      source: gem.source,
      sourceRefs: [
        ...(gem.source ? [gem.source] : []),
        ...(source ? [{ dataset: 'PoE2DB', recordId: gem.name, url: source }] : []),
      ],
      relatedIds: [...(gem.recommendedSupportIds || [])],
      metadata: {
        releaseState: gem.releaseState || 'not reported',
        gemType: gem.gemType || 'not reported',
        selectable: gem.selectable,
        requiredAttributeWeights: gem.requirementWeights,
        firstStatLevelRequirements: (gem.skillDefinitions || []).flatMap(definition => definition.statSets || []).flatMap(set =>
          typeof set.levels?.[0]?.requiredLevel === 'number' ? [set.levels[0].requiredLevel] : []),
        dropLevel: gem.dropLevel,
        maxLevel: gem.maxLevel,
        maxQuality: gem.maxQuality,
        weaponTypes: gem.weaponTypes,
        skillTypes: [...new Set((gem.skillDefinitions || []).flatMap(definition => definition.types || []))],
        ...(gem.supportEligibility ? { supportEligibility: gem.supportEligibility } : {}),
      },
    });
  }
  const uniques = new Set(data.catalog?.uniques?.map(item => item.id));
  for (const item of [...(data.catalog?.uniques || []), ...(data.catalog?.bases || [])]) {
    if (!item.id || !item.name) continue;
    const unique = uniques.has(item.id);
    const modifiers = [...(item.implicit || []), ...(item.explicit || [])].map(mod => mod.text || mod.name || '').filter(Boolean);
    entries.push({
      equipment: item,
      id: item.id,
      name: item.name,
      internal: /^(?:DNT|UNUSED|\[DNT)\b/i.test(item.name),
      category: unique ? 'Unique item' : 'Item base',
      kind: unique ? 'unique' : 'base',
      referenceText: modifiers.join('\n'),
      definition: readable(itemText(item)),
      aliases: [item.id, item.baseType, item.variant, item.family].filter((value): value is string => Boolean(value)),
      tags: item.tags || [],
      icon: item.icon,
      source: item.source,
      sourceRefs: item.source ? [item.source] : [],
      relatedIds: [item.baseId].filter((value): value is string => Boolean(value)),
      metadata: {
        baseType: item.baseType,
        itemClass: item.itemClass,
        rarity: item.rarity,
        variant: item.variant,
        level: item.level,
        requirements: item.requirements,
        dropLevel: item.dropLevel,
        allowedSlots: item.allowedSlots,
        baseStats: item.baseStats,
        explicitMods: item.explicit?.length || 0,
        implicitMods: item.implicit?.length || 0,
      },
    });
  }
  for (const node of nodes) {
    if (!node.id) continue;
    const stats = Array.isArray(node.stats) ? node.stats : [];
    entries.push({
      id: node.id,
      name: readable(node.name || node.id),
      category: [node.className, node.ascendancy].filter(Boolean).join(' · ') || node.type || 'Passive tree',
      kind: 'passive',
      referenceText: stats.join('\n'),
      definition: readable(passiveText(node)),
      internal: !node.name || !stats.length && node.type === 'small',
      aliases: [node.id, node.type, node.className, node.ascendancy].filter((value): value is string => Boolean(value)),
      tags: [],
      source: node.source,
      sourceRefs: node.source ? [node.source] : [],
      relatedIds: node.links || [],
      metadata: { type: node.type, className: node.className, ascendancy: node.ascendancy, links: node.links?.length || 0 },
    });
  }
  return entries;
}

export const filters = [
  ['all', 'All entries'], ['action', 'Actions'], ['ailment', 'Ailments'], ['buff', 'Buffs'],
  ['debuff', 'Debuffs'], ['status', 'Statuses'], ['keyword', 'Keywords'], ['tag', 'Item tags'],
  ['skill', 'Skills'], ['support', 'Supports'], ['passive', 'Passives'], ['unique', 'Uniques'],
  ['base', 'Bases'], ['archive', 'Source only'],
] as const;
export type Filter = typeof filters[number][0];

function groups(entry: ReferenceEntry): Filter[] {
  if (entry.internal) return ['archive'];
  const kinds: Filter[] = ['all', entry.kind];
  if (entry.category === 'Action') kinds.push('action');
  if (entry.category === 'Ailment') kinds.push('ailment');
  if (entry.kind === 'status') {
    if (['Buff', 'Buff shrine', 'Herald', 'Flask', 'Charm', 'Aspect'].includes(entry.category)) kinds.push('buff');
    if (['Debuff', 'Hex', 'Mark'].includes(entry.category)) kinds.push('debuff');
  }
  return kinds;
}

const normalize = (text: string) => text.toLowerCase().replace(/[’']/g, '').replace(/[_\s-]+/g, ' ').trim();
const featuredEffects = [
  'onslaught', 'arcane_surge', 'tailwind', 'unholy_might', 'agility', 'elusive', 'fortified',
  'ignited', 'chilled', 'frozen', 'shocked', 'bleeding', 'poison', 'withered', 'blinded',
  'hinder', 'flammability_ignite_chance_buildup', 'curse_temporal_chains', 'curse_elemental_weakness',
];
const preference = new Map([
  ...featured.map(key => 'keyword:' + key),
  ...featuredEffects.map(key => 'status:' + key),
].map((id, index) => [id, index]));

export function createIndex(entries: ReferenceEntry[]) {
  return entries.map(entry => {
    const name = normalize(entry.name);
    const words = entry.kind === 'keyword' ? spellings[entry.id.slice(8)] : undefined;
    const aliases = [...entry.aliases, ...(words || [])].map(normalize);
    const id = entry.id.toLowerCase();
    const text = normalize([name, id, entry.category, plain(entry.definition), entry.preview, entry.referenceText, ...aliases, ...entry.tags].join(' '));
    const priority = preference.get(entry.id) ?? (entry.kind === 'keyword' ? 100 : entry.kind === 'status' ? 101 : 102);
    return { entry, name, id, aliases, text, priority, groups: groups(entry) };
  }).sort((a, b) => a.priority - b.priority || a.name.localeCompare(b.name));
}

export function searchIndex(index: ReturnType<typeof createIndex>, query: string, filter: Filter, alphabetical = false) {
  const value = normalize(query);
  const tokens = value.split(' ');
  const raw = query.trim().toLowerCase();
  const counts = new Map<Filter, number>();
  const seen = new Set<string[]>();
  const ranked: ReferenceEntry[][] = [[], [], [], [], [], [], []];
  for (const row of index) {
    const exactId = raw !== '' && row.id === raw;
    if (value && !exactId && !tokens.every(token => row.text.includes(token))) continue;
    const group = row.entry.variants;
    if (group && group.length > 1 && !exactId) {
      if (seen.has(group)) continue;
      seen.add(group);
    }
    for (const key of row.groups) counts.set(key, (counts.get(key) ?? 0) + 1);
    if (!row.groups.includes(filter)) {
      if (!(filter === 'all' && exactId)) continue;
      counts.set('all', (counts.get('all') ?? 0) + 1);
    }
    const exactName = row.name === value;
    const alias = row.aliases.includes(value);
    const rank = !value || exactId ? 0
      : exactName && row.entry.kind === 'keyword' ? 1
      : exactName || (row.entry.kind === 'keyword' && alias) ? 2
      : alias ? 3 : row.name.startsWith(value) ? 4 : row.name.includes(value) ? 5 : 6;
    ranked[rank].push(row.entry);
  }
  const matches = ranked.flat();
  if (alphabetical) matches.sort((a, b) => a.name.localeCompare(b.name));
  return { matches, counts };
}
