import type { Poe2CalculationData } from '../calculations-adapter.ts';
import { resolveSelectedSkillGroup } from '../selected-skill-group.ts';
import type { SkillRecord } from '../theory-data.ts';
import type { SkillGroupSave } from '../theorycrafting-skill-handoff.ts';
import { activeProfile } from './profile.ts';
import { checkProposal } from './preview.ts';
import { recommend, shortlist, type Preference, type Suggestion } from './recommend.ts';
import type { AdvisorConceptContext, Encounter, Profile } from './types.ts';

export type SequencePick = { supportId: string; preference: Preference; replaceId?: string };
export type SequenceStep = { pick: SequencePick; idea: Suggestion; costs: string[] };
export type SequenceState = { profile: Profile; steps: SequenceStep[]; blocked: string[]; unknown: string[] };

export function sequenceSuggestions(profile: Profile, supports: SkillRecord[], types: string[], encounter: Encounter,
  preference: Preference, replaceId?: string, concept?:AdvisorConceptContext) {
  return shortlist(recommend(profile, supports, types, encounter, replaceId, undefined, concept).ideas, preference);
}

/** Any change to the concept or encounter invalidates the scratch choices. */
export function sequenceBaseline(profile:Profile,concept?:AdvisorConceptContext,encounter?:Encounter) {
  const evidence=(concept?.pieces??[]).map(piece=>({id:piece.id,kind:piece.kind,name:piece.name,lines:piece.lines,warning:piece.warning}))
    .sort((a,b)=>a.id.localeCompare(b.id,'en'));
  return JSON.stringify([profile.skill.id,profile.draft,{goal:concept?.goal??'infer',pieces:evidence,
    constraints:concept?.constraints??{},encounter:encounter??null}]);
}

export function inspectSequenceChoice(profile: Profile, idea: Suggestion, data: Poe2CalculationData, encounter: Encounter) {
  const blockers = [...new Set([...idea.blocked, ...(idea.link.state === 'ineligible' ? idea.link.reasons : [])])];
  const uncertain = [...new Set([...idea.conditions, ...(idea.link.state === 'unverified' ? idea.link.reasons : [])])];
  const checked = idea.link.next && idea.link.state === 'eligible' && !blockers.length ? checkProposal(profile, idea.link.next, data, encounter) : undefined;
  const blocked = [...new Set([...blockers, ...checked?.blocked ?? []])];
  const unknown = [...new Set([...uncertain, ...checked?.unknown ?? []])];
  const allowed = idea.state === 'fit' && idea.link.state === 'eligible' && !!checked?.proposal && !blocked.length && !unknown.length;
  return { blocked, unknown, costs: checked?.costs ?? [], proposal: allowed ? checked?.proposal : undefined };
}

/** Rebuild the entire scratch sequence from its original exact group; no step
 * survives a changed type gate, missing source condition or failed requirement. */
export function replaySequence(base: Profile, picks: SequencePick[], data: Poe2CalculationData, supports: SkillRecord[], types: string[], encounter: Encounter,
  concept?:AdvisorConceptContext): SequenceState {
  let profile = base;
  const steps: SequenceStep[] = [];
  for (const pick of picks.slice(0, 3)) {
    if (pick.replaceId && steps.some(step => step.pick.supportId === pick.replaceId)) {
      return { profile, steps, blocked: ['A package step cannot replace a support chosen earlier in the same package.'], unknown: [] };
    }
    const usedSockets=steps.filter(step=>!step.pick.replaceId).length;
    const stepConcept=concept?.constraints?.sockets===undefined?concept:{...concept,
      constraints:{...concept.constraints,sockets:Math.max(0,concept.constraints.sockets-usedSockets)}};
    const idea = sequenceSuggestions(profile, supports, types, encounter, pick.preference, pick.replaceId,stepConcept)
      .find(row => row.support.id === pick.supportId);
    if (!idea) return { profile, steps, blocked: ['A previously chosen support no longer matches the exact goal and linked source context.'], unknown: [] };
    const checked = inspectSequenceChoice(profile, idea, data, encounter);
    if (!checked.proposal) return { profile, steps, blocked: checked.blocked, unknown: checked.unknown.length ? checked.unknown : ['The selected step no longer has a verified proposal.'] };
    const group = resolveSelectedSkillGroup(checked.proposal.poe2Skills, profile.group.weaponSet ?? 1) as SkillGroupSave | undefined;
    if (!group) return { profile, steps, blocked: ['The selected skill group is absent after the proposal.'], unknown: [] };
    profile = activeProfile(base.skill, group, checked.proposal);
    if (profile.blocked.length || profile.unknown.length) return { profile, steps, blocked: profile.blocked, unknown: profile.unknown };
    steps.push({ pick, idea, costs: checked.costs });
  }
  return { profile, steps, blocked: [], unknown: [] };
}

export function finalSequenceCheck(base: Profile, sequence: SequenceState, expected: number, data: Poe2CalculationData, encounter: Encounter) {
  if (sequence.steps.length !== expected || sequence.blocked.length || sequence.unknown.length) return undefined;
  const result = checkProposal(base, sequence.profile.group, data, encounter);
  return { ...result, proposal: result.blocked.length || result.unknown.length ? undefined : result.proposal };
}
