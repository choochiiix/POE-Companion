import { mechanicIndex } from '../../../../../../calculation-engine/poe2/discovery/mechanic-links.ts';
import { compareProfiles, fitsSkill, plainLine, type ResearchKind, type ResearchMatch } from '../../../../../../calculation-engine/poe2/discovery/link-signals.ts';
import { pairGuides } from '../../../../../../calculation-engine/poe2/discovery/pair-guides.ts';
import type { Poe2ReferenceData, SkillRecord } from '../../theory-data.ts';
import { compatible, compatibleSet, researchIndex, type RecordProfile, type ResearchIndex } from './profiles.ts';
import { supportLinks } from './support-links.ts';

export type Seed = { kind: 'skill' | 'unique'; id: string };
export type Family = ResearchKind | 'support';
type Piece = { id: string; name: string; icon?: string | null };
export type Recommendation = ResearchMatch & Piece & {
  kind: Family;
  detail: string;
  host?: Piece;
  via?: { id: string; name: string; line: string; url?: string };
  bridge?: Recommendation['via'];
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
  focus?: Piece;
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
    if (!source || seed.skill && seed.tags?.includes('Trigger') &&
        index.byName.get(seed.name)?.some(row => row.skill?.craftingLevel)) continue;
    for (const target of index.byName.get(reverse ? guide.from : guide.to) ?? []) {
      const evidence = matchesLine(target, reverse ? guide.fromLine : guide.toLine);
      if (!evidence || target.skill && target.tags?.includes('Trigger') &&
          index.byName.get(target.name)?.some(row => row.skill?.craftingLevel)) continue;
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
  const effect = skill.skill.description || skill.lines[0] ||
    (skill.tags?.length ? 'Skill tags · ' + skill.tags.join(', ') : undefined);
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

const mechanics = new WeakMap<ResearchIndex, ReturnType<typeof mechanicIndex<RecordProfile>>>();
function direct(index: ResearchIndex, seed: RecordProfile, excluded: ReadonlySet<string>, cap = 12): Groups {
  const groups: Groups = { skill: [], support: [], unique: [], notable: [], ascendancy: [] };
  const reviewed = guided(index, seed);
  let ranked = mechanics.get(index);
  if (!ranked) {
    ranked = mechanicIndex(index.records.values());
    mechanics.set(index, ranked);
  }
  const inferred = ranked(seed);
  const candidates = new Set([...reviewed.keys(), ...inferred.keys()]);
  for (const topic of seed.signals.keys()) for (const row of index.byTopic.get(topic) ?? []) candidates.add(row);
  for (const name of seed.grants) for (const row of index.byName.get(name) ?? []) candidates.add(row);
  for (const row of index.grants.get(seed.name) ?? []) candidates.add(row);
  for (const row of candidates) {
    if (excluded.has(row.id) || !compatible(seed, row)) continue;
    const skill = seed.skill ? seed : row.skill ? row : undefined;
    const ambiguous = skill && (index.byName.get(skill.name)?.filter(candidate => candidate.skill).length ?? 0) > 1;
    const match = reviewed.get(row) ?? (!ambiguous || skill?.providers?.includes(seed.skill ? row : seed) ? grantLink(seed, row) : undefined) ??
      inferred.get(row) ?? compareProfiles(seed, row);
    if (!match || match.score < 15) continue;
    if (seed.conversions?.size && row.kind !== 'skill' && losesDamageSource(seed, match)) continue;
    const access = row.skill && !row.skill.craftingLevel && !reviewed.has(row) && match.relationship !== 'Grant' ? 12 : 0;
    groups[row.kind].push(suggestion(row, { ...match, score: match.score - access }));
  }
  for (const key of ['unique','skill','notable','ascendancy'] as const) {
    if (Number.isFinite(cap)) groups[key] = distinct(groups[key], cap);
  }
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

const targets = ['unique', 'notable', 'ascendancy'] as const;
const join = (...parts: (string | undefined)[]) => [...new Set(parts.filter(Boolean))].join(' ') || undefined;

function through(row: Recommendation, link: Recommendation, score: number): Recommendation {
  return {
    ...row, score, source: link.source,
    availability: join(link.availability, row.availability),
    condition: join(link.condition, row.condition),
    bridge: link.via,
    via: { id: link.id, name: link.name, line: [...new Set([link.evidence, row.source])].join(' · '), url: link.url },
    reason: 'Via ' + link.name + ' · ' + row.reason,
  };
}

function extend(index: ResearchIndex, seed: RecordProfile, groups: Groups, excluded: ReadonlySet<string>) {
  const families = ['skill', ...targets] as const;
  const primary = groups.skill[0];
  const anchor = seed.item && primary && primary.score >= 100 ? primary : undefined;
  const missing = families.filter(kind => groups[kind].length < 3 ||
    anchor && kind !== 'skill' && groups[kind][0].score < 64);
  if (!missing.length) return;
  // Compare multiple paths before choosing a bridge. A scarce direct match
  // should not force all suggestions down the first alphabetical branch.
  const alternatives: Partial<Groups> = {};
  const intermediates = [groups.skill, groups.notable, groups.unique].flatMap(rows =>
    rows.slice(0, rows[0]?.score === 15 ? 1 : 2));
  for (const via of intermediates) {
    const middle = index.records.get(via.kind + ':' + via.id);
    if (!middle || missing.every(kind => kind === middle.kind || groups[kind].length >= 3 && via !== anchor)) continue;
    const next = direct(index, middle, excluded);
    for (const family of missing) {
      if (family === via.kind) continue;
      if (groups[family].length >= 3 && via !== anchor) continue;
      const options = alternatives[family] ??= [];
      for (const row of next[family]) {
        const target = index.records.get(family + ':' + row.id);
        if (!target || seed === target || !compatibleSet(seed, middle, target) ||
            groups[family].some(current => current.name === row.name)) continue;
        if (losesDamageSource(seed, row)) continue;
        const score = via === anchor && row.score >= 75 ? row.score * 0.64 + via.score * 0.16
          : row.score * 0.4 + via.score * 0.2;
        options.push(through(row, via, score));
      }
    }
  }
  for (const family of missing) {
    groups[family] = distinct([...groups[family], ...alternatives[family] ?? []]);
  }
}

function losesDamageSource(item: RecordProfile, row: ResearchMatch) {
  if (!item.conversions?.size) return false;
  for (const type of item.conversions.keys()) {
    if (new RegExp('(?:enemy|enemies|their).*' + type + ' Resistance|' + type + ' Penetration|penetrate.*' + type, 'i').test(row.evidence)) return true;
  }
  return false;
}

// Intersect direct lists before trimming. A useful joint match can be far
// below either piece's top twelve when considered in isolation.
function focusOn(index: ResearchIndex, seed: RecordProfile, link: Recommendation, groups: Groups, excluded: ReadonlySet<string>) {
  const skill = index.records.get('skill:' + link.id);
  if (!skill) return;
  groups.skill = [link, ...groups.skill.filter(row => row !== link)];
  const fromSkill = direct(index, skill, excluded, Infinity);
  const fromItem = direct(index, seed, excluded, Infinity);
  const bridge = link.via && index.byName.get(link.via.name)?.find(r => r.id === link.via?.id);
  const pieces = bridge ? [seed, skill, bridge] : [seed, skill];
  for (const family of targets) {
    const joint: Recommendation[] = [];
    const itemRows = new Map(fromItem[family].map(row => [row.id, row]));
    const seen = new Set<string>();
    for (const row of fromSkill[family]) {
      const target = index.records.get(family + ':' + row.id);
      if (!target || pieces.includes(target) || !compatibleSet(...pieces, target)) continue;
      if (losesDamageSource(seed, row)) continue;
      if (row.detail === 'Quiver' && !skill.requirements?.includes('Bow') && row.relationship === 'Equipment') continue;
      seen.add(row.id);
      const other = itemRows.get(row.id);
      const shared = other && fitsSkill(other.evidence, skill) && other.score >= 40 && row.score >= 40 &&
        ![other, row].some(match => ['Tradeoff', 'Equipment'].includes(match.relationship));
      const pairing = through(row, link, row.score);
      if (other && row.relationship === 'Equipment' && other.relationship === 'Pairing') {
        pairing.score = other.score;
        pairing.reason = other.reason;
        pairing.condition = join(link.condition, other.condition);
        pairing.source = other.source;
        pairing.evidence = other.evidence;
      }
      if (shared && !link.via) {
        // Show exactly which modifier or rule was matched for each piece.
        pairing.score += Math.min(36, other.score * 0.36);
        pairing.source = other.source;
        pairing.via = { id: skill.id, name: skill.name, line: row.source };
        pairing.evidence = [...new Set([other.evidence, row.evidence])].join(' · ');
        pairing.reason = row.evidence === other.evidence
          ? (other.score >= row.score ? other.reason : row.reason)
          : join(row.reason, other.reason)!;
        pairing.condition = join(row.condition, other.condition);
      }
      joint.push(pairing);
    }
    // Only use item-only connections as secondary options. Never present one
    // as an effect on the selected skill or reuse an unrelated indirect path.
    for (const row of fromItem[family]) {
      if (seen.has(row.id) || losesDamageSource(seed, row) || !fitsSkill(row.evidence, skill)) continue;
      const target = index.records.get(family + ':' + row.id);
      if (!target || pieces.includes(target) || !compatibleSet(...pieces, target)) continue;
      if (row.detail === 'Quiver' && !skill.requirements?.includes('Bow') && row.relationship !== 'Pairing') continue;
      // Keep reviewed item interactions such as a quiver that benefits
      // converted hits visible even when the gem has no innate Chaos tag.
      const forWeapon = row.detail === 'Quiver' && skill.requirements?.includes('Bow');
      const factor = row.relationship === 'Pairing' ? (forWeapon ? 0.98 : 0.8) : 0.4;
      joint.push({ ...row, score: row.score * factor, reason: 'For ' + seed.name + ' · ' + row.reason });
    }
    groups[family] = distinct(joint);
  }
  return link;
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
        evidence: plainLine(effect), reason, condition: join(link?.condition, condition), availability: link?.availability,
        source: link?.source ?? plainLine(skill.description || host.lines[0] || skill.name),
        bridge: link?.via,
        via: link && { id: skill.id, name: skill.name, line: link.evidence },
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
  const link = groups.skill.find(row => row.id === (hostId ?? exampleId));
  const focus = seed.item && link ? focusOn(index, seed, link, groups, excluded) : undefined;
  const chosen = focus?.id ?? (noSockets ? link?.id : undefined);
  groups.support = noSockets && !chosen ? [] : supportsFor(data, index, seed, groups, excluded, chosen);
  return {
    seed, groups, topics: topTopics(seed), ...contextual, noSockets, focus,
    hostId: chosen ?? groups.support[0]?.host?.id ?? (noSockets ? '' : seed.skill?.id ?? groups.skill[0]?.id),
  };
}
