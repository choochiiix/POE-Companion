import { compareProfiles, plainLine, type ResearchKind, type ResearchMatch } from '../../../../../../calculation-engine/poe2/discovery/link-signals.ts';
import { pairGuides } from '../../../../../../calculation-engine/poe2/discovery/pair-guides.ts';
import type { Poe2ReferenceData, SkillRecord } from '../../theory-data.ts';
import { compatible, researchIndex, type RecordProfile, type ResearchIndex } from './profiles.ts';
import { supportLinks } from './support-links.ts';

export type Seed = { kind: 'skill' | 'unique'; id: string };
export type Family = ResearchKind | 'support';
type Piece = { id: string; name: string; icon?: string | null };
export type Recommendation = ResearchMatch & Piece & {
  kind: Family;
  detail: string;
  host?: Piece;
  via?: { name: string; line: string; url?: string };
  url?: string;
  availability?: string;
};
type Groups = Record<Family, Recommendation[]>;
export type BuildAroundResult = {
  seed?: RecordProfile;
  topics: string[];
  groups: Groups;
  context?: string;
  hostId?: string;
  noSockets?: boolean;
  exampleSkills?: SkillRecord[];
};

const nameOrder = new Intl.Collator('en');
const order = (a: Recommendation, b: Recommendation) => b.score - a.score ||
  nameOrder.compare(a.name, b.name) || nameOrder.compare(a.id, b.id);

function describe(row: RecordProfile) {
  if (row.node) return row.ascendancy ?? (row.node.isKeystone ? 'Keystone' : 'Notable');
  if (row.item) return row.equipment || 'Unique item';
  return row.skill?.gemType === 'spirit' ? 'Spirit gem'
    : row.skill?.craftingLevel ? row.skill.card?.type || 'Skill gem' : 'Special skill';
}

function suggestion(row: RecordProfile, match: ResearchMatch): Recommendation {
  return {
    id: row.id, name: row.name, kind: row.kind, detail: describe(row),
    icon: row.item?.icon ?? row.skill?.icon, url: row.note?.url,
    availability: row.note?.baseType ? row.note.baseType + ' base only. Unique modifiers are unverified.'
      : match.relationship === 'Grant' ? undefined : row.availability, ...match,
  };
}

function matchesLine(record: RecordProfile, fragment: string) {
  const query = plainLine(fragment).toLowerCase();
  return record.lines.find(line => line.toLowerCase().includes(query));
}

function guided(index: ResearchIndex, seed: RecordProfile) {
  const guides = new Map<RecordProfile, ResearchMatch>();
  for (const guide of pairGuides) {
    const reverse = guide.to === seed.name && !guide.oneWay;
    if (!reverse && guide.from !== seed.name) continue;
    const source = matchesLine(seed, reverse ? guide.toLine : guide.fromLine);
    if (!source) continue;
    for (const target of index.byName.get(reverse ? guide.from : guide.to) ?? []) {
      const evidence = matchesLine(target, reverse ? guide.fromLine : guide.toLine);
      if (!evidence) continue;
      guides.set(target, {
        source, evidence, score: 116 + (seed.hands && target.skill && target.hands ? 3 : 0), topic: 'Mechanic pairing', relationship: 'Pairing',
        reason: guide.reason, condition: guide.condition,
      });
    }
  }
  return guides;
}

function grantLink(a: RecordProfile, b: RecordProfile): ResearchMatch | undefined {
  const [grant, skill] = a.skill ? [b, a] : [a, b];
  if (!skill.skill || !grant.grants.includes(skill.name)) return;
  const detail = grant.lines.find(line => line.includes(skill.name));
  const effect = skill.skill.description || skill.lines[0];
  if (!detail || !effect) return;
  return {
    score: 108, relationship: 'Grant', topic: 'Granted skill',
    source: a.skill ? effect : detail, evidence: a.skill ? detail : effect,
    reason: grant.name + ' grants ' + skill.name + '. Check the granted level and the skill’s socket rules.',
  };
}

function distinct(rows: Recommendation[], cap = 12) {
  const names = new Set<string>();
  const topics = new Map<string, number>();
  const branches = new Map<string, number>();
  const first: Recommendation[] = [];
  const rest: Recommendation[] = [];
  for (const row of rows.sort(order)) {
    if (names.has(row.name)) continue;
    names.add(row.name);
    const count = topics.get(row.topic) ?? 0;
    const branch = branches.get(row.detail) ?? 0;
    if (count >= 3 || (row.kind === 'ascendancy' && branch > 0)) rest.push(row);
    else {
      first.push(row);
      topics.set(row.topic, count + 1);
      branches.set(row.detail, branch + 1);
    }
    if (first.length === cap) break;
  }
  return [...first, ...rest].slice(0, cap);
}

function direct(index: ResearchIndex, seed: RecordProfile, excluded: ReadonlySet<string>): Groups {
  const groups: Groups = { skill: [], support: [], unique: [], notable: [], ascendancy: [] };
  const reviewed = guided(index, seed);
  const candidates = new Set(reviewed.keys());
  for (const topic of seed.signals.keys()) for (const row of index.byTopic.get(topic) ?? []) candidates.add(row);
  for (const name of seed.grants) for (const row of index.byName.get(name) ?? []) candidates.add(row);
  for (const row of index.grants.get(seed.name) ?? []) candidates.add(row);
  for (const row of candidates) {
    if (excluded.has(row.id) || !compatible(seed, row)) continue;
    const skill = seed.skill ? seed : row.skill ? row : undefined;
    const ambiguous = skill && (index.byName.get(skill.name)?.filter(candidate => candidate.skill).length ?? 0) > 1;
    const match = reviewed.get(row) ?? (ambiguous ? undefined : grantLink(seed, row)) ?? compareProfiles(seed, row);
    if (!match || match.score < 15) continue;
    const access = row.skill && !row.skill.craftingLevel && match.relationship !== 'Grant' ? 12 : 0;
    groups[row.kind].push(suggestion(row, { ...match, score: match.score - access }));
  }
  for (const key of ['unique','skill','notable','ascendancy'] as const) groups[key] = distinct(groups[key]);
  return groups;
}

function topTopics(seed: RecordProfile) {
  return [...seed.signals.values()].filter(value => value.role !== 'drawback')
    .sort((a, b) => b.weight - a.weight).map(row => row.topic).slice(0, 5);
}

// Some uniques change a roll, a passive radius or the opposite ring. For these, show
// concrete examples of *targets* and keep the dependency visible through every hop.
function contextPieces(index: ResearchIndex, seed: RecordProfile, groups: Groups, excluded: ReadonlySet<string>, exampleId?: string) {
  const line = seed.lines.find(text => /reflects opposite ring|random skill|random notable|random keystone|passives? in|jewel sockets/i.test(text)) ??
    seed.lines.find(text => /reflects opposite ring|random skill|random notable|passive|radius|affinity|desecrated modifi|jewel sockets/i.test(text));
  const ring = line && /opposite ring/i.test(line);
  const choice = line && /random skill/i.test(line);
  const keystone = line && /random keystone/i.test(line);
  const passive = line && /passive|notable|radius/i.test(line) && !/socket passive/i.test(line);
  const equipment = seed.equipment === 'Wand' || seed.equipment === 'Staff';
  const sockets = seed.lines.find(text => /^sockets?:|socket passive|jewel sockets/i.test(text));
  if (!line && !equipment && !sockets) return;
  const description = ring ? 'The opposite ring determines which modifiers are reflected.'
    : choice ? 'Match your jewel’s rolled skill. These gems are examples to check against that roll.'
    : passive ? 'Use these passives as examples. Check the actual jewel roll and its position on your tree.'
    : sockets ? 'Choose socketed jewels for the skill you want to build around.'
    : equipment ? 'No verified modifiers are available for this item. These examples use only its weapon type.'
    : 'Your roll determines which effects apply. Use these examples to choose a direction.';
  const topic = ring ? 'Opposite ring' : passive ? 'Passive selection' : equipment ? 'Weapon fit' : 'Roll dependent';
  const family = ring ? 'unique' : passive ? 'notable' : 'skill';
  // Without a known roll or seed number, offer distinct starting scopes that can be
  // tested independently. Never claim that a particular random modifier has rolled.
  const records = [...index.records.values()];
  const examples = family === 'skill' ? records.filter(row => row.skill && row.skill.description &&
    (!equipment || row.tags?.includes('Spell')) && compatible(seed, row) && !excluded.has(row.id)) : [];
  const selected = examples.find(row => row.id === exampleId);
  const targets = family === 'skill'
    ? examples.filter(row => row.skill?.craftingLevel && row.skill.gemType === 'active' &&
      row.skill.recommendedSupportIds.length > 0 && row.tags?.includes('Hit'))
      .sort((a,b) => a.skill!.craftingLevel! - b.skill!.craftingLevel! || nameOrder.compare(a.name,b.name))
    : records.filter(row => ring ? row.equipment === 'Ring'
      : !row.ascendancy && (keystone ? row.node?.isKeystone : row.node?.isNotable && !row.node.isKeystone));
  if (selected) targets.unshift(selected);
  groups[family] = [];
  const seen = new Set<string>();
  for (const row of targets) {
    if (row.kind !== family || !compatible(seed, row) || excluded.has(row.id)) continue;
    const evidence = row.skill?.description || [...row.signals.values()].sort((a, b) => b.weight - a.weight)[0]?.line;
    if (!evidence || (!row.signals.size && row !== selected)) continue;
    const area = row.skill?.card?.weapons || topTopics(row)[0] || row.skill?.id;
    if (!area || seen.has(area)) continue;
    seen.add(area);
    groups[family].push(suggestion(row, {
      relationship: 'Related', score: 15, topic, source: line ?? sockets ?? 'Equipment · ' + seed.equipment,
      evidence, reason: description,
    }));
    if (groups[family].length >= 10) break;
  }
  return { context: description, exampleSkills: examples.map(row => row.skill!) };
}

function extend(index: ResearchIndex, seed: RecordProfile, groups: Groups, excluded: ReadonlySet<string>) {
  const families = ['skill', 'unique', 'notable', 'ascendancy'] as const;
  // When the only direct link is a weapon requirement, also surface specific
  // mechanics of an associated skill. Mark every intermediate explicitly.
  const enough = () => families.every(kind => groups[kind].length >= 3);
  if (enough()) return;
  const intermediates = [groups.skill[0], groups.notable[0], groups.unique[0]].filter(Boolean);
  for (const via of intermediates) {
    if (enough()) break;
    const middle = index.records.get(via.kind + ':' + via.id);
    if (!middle) continue;
    const next = direct(index, middle, excluded);
    for (const family of families) {
      if (groups[family].length >= 3 || family === via.kind) continue;
      const indirect = next[family].flatMap(row => {
        const target = index.records.get(family + ':' + row.id);
        if (!target || !compatible(seed, target) || groups[family].some(current => current.name === row.name)) return [];
        return [{
          ...row, score: row.score * 0.6, source: via.source,
          availability: [via.availability, row.availability].filter(Boolean).join(' '),
          via: { name: middle.name, line: [...new Set([via.evidence, row.source])].join(' · '), url: middle.note?.url },
          reason: 'Via ' + middle.name + ' · ' + row.reason,
        }];
      });
      groups[family] = distinct([...groups[family], ...indirect]);
    }
  }
}

function supportsFor(data: Poe2ReferenceData, index: ResearchIndex, seed: RecordProfile, groups: Groups, excluded: ReadonlySet<string>, chosen?: string) {
  const hosts = seed.skill && !chosen ? [seed] : groups.skill.filter(row => !chosen || chosen === row.id).flatMap(row => {
    const match = index.records.get('skill:' + row.id);
    return match ? [match] : [];
  });
  const ranked: Recommendation[] = [];
  const topics = topTopics(seed);
  for (const host of hosts) {
    const skill = host.skill;
    if (!skill) continue;
    const link = groups.skill.find(row => row.id === host.id);
    const focus = [...new Set([...topics, ...topTopics(host)])];
    const choices = supportLinks(data, skill, focus, undefined, seed.item ? seed.lines : []);
    for (const { support, effect, reason, score, condition } of choices) {
      if (excluded.has(support.id) || /^(?:Playtest|DNT|UNUSED)\b/i.test(support.name)) continue;
      const topic = focus.find(t => effect.toLowerCase().includes(t.toLowerCase()));
      ranked.push({
        id: support.id, name: support.name, icon: support.icon, kind: 'support', detail: skill.name,
        host: { id: skill.id, name: skill.name, icon: skill.icon }, topic: topic ?? 'Compatible link',
        score: score + (link?.score ?? 0) / 5, relationship: 'Pairing',
        evidence: plainLine(effect), reason, condition, availability: link?.availability,
        source: link?.source ?? plainLine(skill.description || host.lines[0] || skill.name),
        via: link && { name: skill.name, line: link.evidence },
      });
    }
    if (ranked.length) break;
  }
  return distinct(ranked);
}

export function buildAround(data: Poe2ReferenceData, start: Seed, excluded: ReadonlySet<string> = new Set(), hostId?: string, exampleId?: string): BuildAroundResult {
  const index = researchIndex(data);
  const seed = index.records.get(start.kind + ':' + start.id);
  if (!seed) return { groups: { unique: [], skill: [], support: [], notable: [], ascendancy: [] }, topics: [] };
  const groups = direct(index, seed, excluded);
  const contextual = seed.note?.baseType ? {
    context: 'No verified modifiers specific to this unique. These suggestions use the ' + seed.note.baseType + ' base only.',
  } : seed.item && (!groups.skill.length || seed.equipment === 'Jewel' && seed.lines.some(line => /random |passives in|passive skills from|jewel sockets/i.test(line)))
    ? contextPieces(index, seed, groups, excluded, exampleId) : undefined;
  extend(index, seed, groups, excluded);
  const noSockets = !!seed.skill && seed.lines.some(line => /has no sockets|cannot be supported/i.test(line));
  // For a socketless skill the direct list must stay empty. A companion host is an
  // explicit, separate choice, never an inferred socket on the original skill.
  const chosen = hostId && (!seed.skill || noSockets) && groups.skill.some(row => row.id === hostId) ? hostId : undefined;
  groups.support = noSockets && !chosen ? [] : supportsFor(data, index, seed, groups, excluded, chosen);
  return {
    seed, groups, topics: topTopics(seed), ...contextual, noSockets,
    hostId: chosen ?? groups.support[0]?.host?.id ?? (noSockets ? '' : seed.skill?.id ?? groups.skill[0]?.id),
  };
}
