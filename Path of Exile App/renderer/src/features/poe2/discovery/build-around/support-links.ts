import { plainLine } from '../../../../../../calculation-engine/poe2/discovery/link-signals.ts';
import { singleSupportApplicability } from '../../phase33-support-compatibility.ts';
import type { PoE2SkillGroup } from '../../skills-types.ts';
import type { Poe2ReferenceData, SkillRecord } from '../../theory-data.ts';

export type SupportLink = {
  support: SkillRecord;
  effect: string;
  reason: string;
  score: number;
  condition?: string;
};

const conditionalEffect = /\b(if|when|while|against|for each|per|after|before|once|recently|nearby|low life|full life|rare or unique|boss|chance to|on \w+ing)\b/i;
const tradeoffEffect = /\b(less|reduced|lose|cannot|can't|no longer|instead|penalty|take .* increased|costs? .* more)\b/i;
const penalty = (line: string) => tradeoffEffect.test(line) && !/less (?:mana |life |spirit )?cost|enemies (?:have|deal) (?:\S+ )?(?:reduced|less)|reduced .*requirements/i.test(line);
// Weak keys keep repeated whole-catalog audits fast without retaining released snapshots.
const effectCache = new WeakMap<SkillRecord, string[]>();

function selectedDefinition(skill: SkillRecord, group?: PoE2SkillGroup) {
  if (group?.skillId && group.skillId !== skill.id) return;
  if (group?.skillDefinitionId) {
    const definition = skill.skillDefinitions.find(row => row.id === group.skillDefinitionId);
    if (!definition) return;
    const byId = group.statSetId ? definition.statSets.find(row => row.id === group.statSetId) : undefined;
    const byPart = group.skillPart === undefined ? undefined
      : Number.isSafeInteger(group.skillPart) && group.skillPart! > 0
        ? definition.statSets[group.skillPart! - 1] : undefined;
    if (group.statSetId && !byId || group.skillPart !== undefined && !byPart || byId && byPart && byId !== byPart) return;
    return { ...definition, statSets: byId || byPart ? [byId ?? byPart!] : definition.statSets };
  }
  if (group?.statSetId || group?.skillPart !== undefined) {
    const primary = skill.skillDefinitions.find(row => row.primary) ?? skill.skillDefinitions[0];
    if (!primary) return;
    const byId = group.statSetId ? primary.statSets.find(row => row.id === group.statSetId) : undefined;
    const byPart = group.skillPart === undefined ? undefined
      : Number.isSafeInteger(group.skillPart) && group.skillPart > 0 ? primary.statSets[group.skillPart - 1] : undefined;
    if (group.statSetId && !byId || group.skillPart !== undefined && !byPart || byId && byPart && byId !== byPart) return;
    return { ...primary, statSets: byId || byPart ? [byId ?? byPart!] : primary.statSets };
  }
  const primary = skill.skillDefinitions.find(row => row.primary)
    ?? skill.skillDefinitions.find(row => row.types?.length);
  return primary ? { ...primary, statSets: primary.statSets } : undefined;
}

function effectLines(support: SkillRecord) {
  const cached = effectCache.get(support);
  if (cached) return cached;
  const grants = support.skillDefinitions.filter(row => !!row.supportRules);
  if (grants.length !== 1) return [];
  const sets = grants[0]!.statSets;
  const lines = new Set<string>();
  for (const set of sets) {
    for (const line of set.staticLines ?? []) if (line.text?.trim()) lines.add(plainLine(line.text));
    for (const level of set.levels) {
      for (const line of level.statLines) if (line.text?.trim()) lines.add(plainLine(line.text));
      if (lines.size) break;
    }
    if (lines.size) break;
  }
  const result = [...lines];
  effectCache.set(support, result);
  return result;
}

function tierEffectKey(row: SupportLink) {
  const tierName = row.support.name.match(/^(.*?)\s+(?:I|II|III|IV|V)$/i)?.[1];
  if (tierName) return `tier:${tierName.toLocaleLowerCase()}`;
  return `${row.support.id}|${row.effect.toLocaleLowerCase().replace(/\b\d+(?:\.\d+)?%?/g, '#')
    .replace(/\s+/g, ' ').trim()}`;
}

// Match whole effect terms. A fire resistance penalty or the verb “fire” is not Fire damage.
function focusTerms(focus: readonly string[]) {
  return [...new Set(focus)].map(value => value.toLowerCase().replace(/s$/, '')).filter(Boolean)
    .map(term => new RegExp('\\b' + term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + 's?\\b', 'i'));
}

function supportReason(skill: SkillRecord, support: SkillRecord, recommended: boolean, cost?: number) {
  const description = plainLine(support.description || '');
  const text = description || (recommended ? skill.name + ' lists this support among its recommended links.'
    : support.name + ' matches the gem types of ' + skill.name + '.');
  return cost !== undefined && cost !== 100 ? text + ' Cost multiplier ' + cost + '%.' : text;
}

/** Build source-backed, individually eligible support ideas for one exact active grant/part. */
export function supportLinks(
  data: Poe2ReferenceData,
  skill: SkillRecord,
  focus: readonly string[] = [],
  group?: PoE2SkillGroup,
  modifiers: readonly string[] = [],
): SupportLink[] {
  const knownTypes = data.skills?.skillTypes;
  const supports = data.skills?.gems;
  if (!knownTypes?.length || !supports?.length || !skill?.selectable || skill.kind !== 'active') return [];
  const definition = selectedDefinition(skill, group);
  if (!definition || !definition.types?.length || !definition.statSets.length) return [];

  if (definition.statSets.some(set => set.staticLines?.some(line => /has no sockets|cannot be supported/i.test(line.text)))) return [];
  const terms = focusTerms(focus);
  const hostTerms = focusTerms(skill.tagLabels.filter(t => !/^(?:Strength|Dexterity|Intelligence|Fire|Cold|Lightning|Attack|Spell)$/i.test(t)));
  const limits = definition.statSets.flatMap(part =>
    (part.staticLines ?? []).flatMap(({ text }) => {
      const affected = /number of projectiles cannot be modified/i.test(text) ? /additional projectiles/i
        : /cannot chain/i.test(text) ? /\bchain\b/i
        : /cannot (?:inflict )?shock/i.test(text) ? /\bshock(?:ing)?\b/i : undefined;
      return affected ? [{ affected, part, text }] : [];
    }));
  const conversions = modifiers.flatMap(line => {
    const match = /^100% of (\w+) damage converted to (\w+) damage/i.exec(line);
    return match ? [{ from: match[1], to: match[2] }] : [];
  });
  const rows: SupportLink[] = [];
  for (const support of supports) {
    if (!support.selectable || support.kind !== 'support' || support.id === skill.id) continue;
    const grants = support.skillDefinitions.filter(row => !!row.supportRules);
    if (grants.length !== 1) continue;
    const resolved = singleSupportApplicability(skill, support, knownTypes, definition.id, 1);
    if (resolved.compatibility.state !== 'eligible') continue;
    const effects = effectLines(support);
    if (!effects.length) continue;

    const benefit = effects.filter(line => !penalty(line));
    const effect = benefit.find(line => terms.some(term => term.test(line))) ??
      benefit.find(line => hostTerms.some(term => term.test(line))) ?? benefit[0] ?? effects[0]!;
    const recommended = skill.recommendedSupportIds.includes(support.id);
    const focusHits = terms.filter(term => term.test(effect)).length;
    const overlap = hostTerms.filter(term => term.test(effect)).length;
    const cost = grants[0]!.supportRules!.costMultiplier;
    const downside = effects.find(line => line !== effect && penalty(line));
    const affected = limits.filter(limit => limit.affected.test(effect));
    if (affected.length && definition.statSets.every(part => affected.some(limit => limit.part === part))) continue;
    const limit = affected[0];
    const caveat = limit ? (limit.part.label?.split(' · ')[0] || 'Skill part') + ' · ' + limit.text : undefined;
    // A support can pass the grant's type test and still need damage that has
    // already been converted away by this item.
    if (conversions.some(({ from }) => effect.toLowerCase().includes(from.toLowerCase() + ' damage from supported skills'))) continue;
    const converts = conversions.find(({ from }) => effect.toLowerCase().includes('extra ' + from.toLowerCase() + ' damage'));
    const conversion = converts ? 'Check the final damage type after conversion to ' + converts.to + '.' : undefined;
    const condition = [caveat, conversion, downside, support.supportEligibility?.conditions?.find(line => line && line !== effect)]
      .filter(Boolean).join(' ');
    const score = 50 + (recommended ? 32 : 0) + Math.min(22, focusHits * 13) + Math.min(8, overlap * 4)
      - (conditionalEffect.test(effect) ? 6 : 0) - (downside || penalty(effect) ? 5 : 0)
      - (cost !== undefined && cost > 100 ? 3 : 0) - (caveat ? 14 : 0)
      - (/charged shots? with/i.test(effect) ? 12 : 0)
      + (recommended ? Math.max(0, 9 - skill.recommendedSupportIds.indexOf(support.id)) : 0);
    const reason = supportReason(skill, support, recommended, cost);
    rows.push({ support, effect, reason, score, ...(condition ? { condition } : {}) });
  }
  rows.sort((a, b) => b.score - a.score || a.support.name.localeCompare(b.support.name) || a.support.id.localeCompare(b.support.id));
  const distinct: SupportLink[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    const key = tierEffectKey(row);
    if (seen.has(key)) continue;
    seen.add(key);
    distinct.push(row);
    if (distinct.length === 20) break;
  }
  return distinct;
}
