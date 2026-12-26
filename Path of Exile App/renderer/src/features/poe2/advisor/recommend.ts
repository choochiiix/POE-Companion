import type { SkillRecord } from '../theory-data.ts';
import type { PoE2SkillGroup } from '../skills-types.ts';
import { analyzeSupports, type SupportAnalysisRow } from '../theory-lab/support-analysis.ts';
import { damageFacts } from './damage.ts';
import { deliveryFacts } from './delivery.ts';
import { controlFacts } from './control.ts';
import { resourceFacts } from './resources.ts';
import { conditionFor } from './conditions.ts';
import { synergyDetails } from './synergies.ts';
import { controlRule } from './control.ts';
import { cap, supportContext, supportMechanisms, type SupportContext } from './support-context.ts';
import { contributionOf } from '../../../../../calculation-engine/poe2/discovery/damage.ts';
import { checkLink } from './links.ts';
import type { AdvisorConceptContext, Candidate, Encounter, Fact, Goal, LinkCheck, Profile } from './types.ts';

export const priorities: Goal[] = ['damage', 'clear', 'speed', 'resource', 'control', 'defence'];
export type Preference = {
  goal: Goal | 'balanced'; tier: number; maxCost?: number; includeSpecial: boolean; query?: string;
};
export type Advice = {
  support: SkillRecord; sourcePick: boolean; lines: string[]; multiplier?: number; link: LinkCheck;
  relevance?: number; benefits: Fact[]; reasons: string[]; tradeoffs: string[]; uncertain: string[]; blocked: string[];
};
const unique = (values: string[]) => [...new Set(values.filter(Boolean))];
const clean = (value: string) => value.replace(/\[(?:[^\]|]+\|)?([^\]]+)\]/g, '$1').replace(/\s+/g, ' ').trim();

export function inspectSupport(support: SkillRecord, context: SupportContext) {
  const {profile,linked,encounter}=context;
  const grants = support.skillDefinitions.filter(def => def.supportRules);
  const grant = grants.length === 1 ? grants[0] : undefined;
  const set = grant?.statSets.length === 1 ? grant.statSets[0] : undefined;
  const level = set?.levels.find(row => row.level === 1);
  if (!grant || !set || !level) return;
  // Never use a quality bonus, alternate grant or higher-level line for a level-one proposal.
  const lines = unique([...(set.staticLines ?? []), ...level.statLines].map(line => clean(line.text)));
  const costMultiplier = grant.supportRules?.costMultiplier;
  const input: Candidate = { profile, support, linked, lines, costMultiplier, encounter };
  const findings = [damageFacts(input), deliveryFacts(input), controlFacts(input), resourceFacts(input)];
  const mechanism=supportMechanisms(support,context);
  const benefits: Fact[] = mechanism.grants.map(({line,state,input})=>({
    goal:'control',line,why:'Adds '+cap(state)+' as a possible outcome of this '+input+' hit.',
    condition:'Check the target threshold and actual '+cap(state)+' application. Uptime is unknown.',
  }));
  const inactive: string[] = [];
  for (const fact of findings.flatMap(finding => finding.benefits)) {
    if (contributionOf(fact.line,true)||!fact.line || benefits.some(row => row.goal === fact.goal && row.line === fact.line)) continue;
    const condition = conditionFor(fact.line, input);
    if (condition.state === 'inactive') {
      inactive.push(condition.reason ?? 'This condition is inactive in the selected encounter.');
      continue;
    }
    const assumption = condition.state === 'unknown' ? condition.reason ?? 'This condition needs confirmation.' : '';
    benefits.push({ ...fact, condition: unique([fact.condition ?? '', assumption]).join(' ') || undefined });
  }
  const synergy = synergyDetails(input);
  // A disabled component on one independent clause cannot void a different
  // effect of the same support. Keep the inactive clause in the evidence.
  const localMiss=benefits.length>0?findings[0]!.blocked.filter(text=>
    /selected damage components do not contain|No matching player hit damage component|contributing base hit component/.test(text)):[];
  const costs = unique([
    ...localMiss,...mechanism.inactive,
    ...synergy.tradeoffs,
    ...findings.flatMap(finding => finding.tradeoffs), ...inactive,
    ...lines.filter(line => !benefits.some(fact => fact.line === line) &&
      /\b(?:less|reduced|cannot|never|lose|sacrifice|instead|costs? life|consume[sd]?|no longer)\b/i.test(line)),
  ]);
  // A less-cost line is a resource benefit. Preserve the most informative explanation of each drawback.
  const tradeoffs = costs.filter(text => !benefits.some(fact => text === fact.line || text.startsWith(fact.line + ' · '))
    && !costs.some(other => other.startsWith(text + ' · ')));
  const relevance=context.multi ? mechanism.unlocks.length?4:mechanism.scales.length||context.missingInput&&mechanism.supplies.includes('hit:Chaos')?3:
    context.goal==='chaos-ailments'?0:
    benefits.some(row=>row.goal==='control'&&['shock','ignite','freeze','ailments','chill','electrocute'].includes(controlRule(row.line.toLowerCase())?.effect??''))?1:0 :
    context.goal==='direct-lightning'&&benefits.some(row=>row.goal==='damage'&&/\b(?:Lightning|Elemental) Damage\b/i.test(row.line)&&!/^Supported Skills Gain .* as extra (?!Lightning)/i.test(row.line))?3:0;
  return { lines, multiplier: costMultiplier, benefits, tradeoffs, reasons: synergy.reasons, relevance,mechanism,
    prerequisites: unique([...synergy.conditions,...mechanism.conditions]), blocked: unique([...synergy.blocked,
      ...context.blocked,...mechanism.conflicts, ...findings.flatMap(row => row.blocked).filter(text=>!localMiss.includes(text))]) };
}

/** Index relevant source facts once per skill/slot/encounter. No simulations or build optimization. */
export function recommend(profile: Profile, supports: SkillRecord[], types: string[], encounter: Encounter,
  replaceId?: string, current?: SupportAnalysisRow[], concept?:AdvisorConceptContext) {
  const { skill, group } = profile;
  const ids = (group.supports ?? []).filter(id => id !== replaceId);
  const linked = supports.filter(row => ids.includes(row.id) && group.supportMetadata?.[row.id]?.enabled !== false);
  const context=supportContext(profile,linked,encounter,concept?.goal??'infer',concept?.pieces,concept?.constraints);
  const analyses = !replaceId && current ? current : analyzeSupports(skill, supports, types, ids, group as PoE2SkillGroup);
  const sourceIds = new Set(skill.recommendedSupportIds);
  const ideas: Advice[] = [];
  const skipped = { incompatible: 0, missing: 0, noBenefit: 0, occupied: 0, conflicts: 0 };
  for (const row of analyses) {
    const support = row.support;
    if (!support.selectable || support.kind !== 'support' || row.state === 'ineligible') { skipped.incompatible++; continue; }
    if (!row.socketAvailable || row.linked || support.id === replaceId) { skipped.occupied++; continue; }
    const facts = inspectSupport(support,context);
    if (!facts) { skipped.missing++; continue; }
    if (!facts.benefits.length&&!facts.blocked.length) { skipped.noBenefit++; continue; }
    let link = checkLink(profile, support, supports, types, replaceId);
    if (!replaceId && link.state==='eligible'&&concept?.constraints?.sockets!==undefined&&concept.constraints.sockets<=0)
      link={state:'ineligible',reasons:['The selected concept has no support sockets available.']};
    if(link.state==='eligible'&&concept?.constraints?.exclude?.includes('support:'+support.id))
      link={state:'ineligible',reasons:['Excluded from this concept.']};
    const blocked = unique([...profile.blocked, ...facts.blocked, ...(link.state === 'ineligible' ? link.reasons : [])]);
    const uncertain = unique([...profile.unknown, ...facts.prerequisites, ...(row.state === 'unverified' ? row.reasons : []),
      ...(link.state === 'unverified' ? link.reasons : [])]);
    if (blocked.length || link.state === 'ineligible') skipped.conflicts++;
    ideas.push({ support, ...facts, sourcePick: sourceIds.has(support.id), link, blocked, uncertain });
  }
  return { ideas, skipped, context };
}

export type Suggestion = Advice & { focus: Fact; conditions: string[]; state: 'fit' | 'conditional' | 'conflict' };
export function shortlist(ideas: Advice[], preference: Preference): Suggestion[] {
  const results: Suggestion[] = [];
  const term = preference.query?.trim().toLowerCase();
  for (const idea of ideas) {
    const tier = idea.support.craftingLevel ?? 0;
    if (tier > preference.tier || (!preference.includeSpecial && !tier)) continue;
    if (preference.maxCost !== undefined && (idea.multiplier === undefined || idea.multiplier > preference.maxCost)) continue;
    if (term && ![idea.support.name, ...idea.lines].join(' ').toLowerCase().includes(term)) continue;
    const matching = idea.benefits.filter(fact => preference.goal === 'balanced' || fact.goal === preference.goal);
    const focus = ((idea.relevance??0)>=4 ? matching[0] : matching.find(row => !row.condition) ?? matching[0])??
      (idea.blocked.length?{goal:preference.goal==='balanced'?'control':preference.goal,line:idea.blocked[0]!,
        why:'This otherwise supported option conflicts with the selected context.'}:undefined);
    if (!focus) continue;
    const conditions = unique([...idea.uncertain, focus.condition ?? '']);
    const state = idea.blocked.length || idea.link.state === 'ineligible' ? 'conflict'
      : conditions.length || idea.link.state !== 'eligible' || !idea.link.next ? 'conditional' : 'fit';
    results.push({ ...idea, focus, conditions, state });
  }
  // This is an evidence order. It has no character score or predicted damage.
  const certainty = { fit: 0, conditional: 1, conflict: 2 };
  results.sort((a, b) => certainty[a.state] - certainty[b.state] ||
    (b.relevance??0)-(a.relevance??0) ||
    Number(!!a.focus.condition) - Number(!!b.focus.condition) ||
    a.tradeoffs.length - b.tradeoffs.length ||
    (a.multiplier ?? 999) - (b.multiplier ?? 999) ||
    (a.support.craftingLevel || 99) - (b.support.craftingLevel || 99) ||
    a.support.name.localeCompare(b.support.name, 'en') || a.support.id.localeCompare(b.support.id, 'en'));
  // Surface different mechanics and families before other tiers of the same idea.
  const ordered: Suggestion[] = [];
  for (const state of ['fit', 'conditional', 'conflict'] as const) {
    const pool = results.filter(row => row.state === state);
    const families = new Set<string>();
    const goals = new Set<Goal>();
    const first: Suggestion[] = [], rest: Suggestion[] = [], variants: Suggestion[] = [];
    for (const row of pool) {
      const name = row.support.name.replace(/ (?:I|II|III|IV|V)$/, '');
      if (families.has(name)) variants.push(row);
      else if (preference.goal === 'balanced' && !goals.has(row.focus.goal)) first.push(row);
      else rest.push(row);
      families.add(name); goals.add(row.focus.goal);
    }
    ordered.push(...first, ...rest, ...variants);
  }
  return ordered;
}
