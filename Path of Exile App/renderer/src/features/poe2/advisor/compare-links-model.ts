import { comparisonGate, evaluateBuild, evaluateBuildMetricEligibility } from '../evaluation.ts';
import type { Build } from '../platform.ts';
import type { Poe2CalculationData } from '../calculations-adapter.ts';
import type { SkillsSnapshot } from '../skills-types.ts';
import { checkLink } from './links.ts';
import { checkProposal } from './preview.ts';
import type { Suggestion } from './recommend.ts';
import type { Encounter, Profile } from './types.ts';

const unique = (values: string[]) => [...new Set(values.filter(Boolean))];
const canonical = (value: unknown): string => JSON.stringify(value, (_key, row) => row && typeof row === 'object' && !Array.isArray(row)
  ? Object.fromEntries(Object.keys(row).sort().map(key => [key,row[key]])) : row);
export type ComparedLink = { idea: Suggestion; blocked: string[]; unknown: string[]; removed: string[]; proposal?: Build };

/** Pinned ideas are rechecked as exact single-link transitions from the current
 * baseline. A stale pin cannot silently overwrite any other saved support. */
export function compareLinkProposal(profile: Profile, idea: Suggestion, data: Poe2CalculationData, encounter: Encounter): ComparedLink {
  const blocked = [...idea.blocked];
  const unknown = [...idea.conditions];
  const next = idea.link.next;
  const baseline = profile.group.supports ?? [];
  const candidate = next?.supports ?? [];
  const added = candidate.filter(id => !baseline.includes(id));
  const removed = baseline.filter(id => !candidate.includes(id));
  const finish = (proposal?: Build): ComparedLink => ({ idea, blocked: unique(blocked), unknown: unique(unknown), removed, ...(proposal && !blocked.length ? { proposal } : {}) });
  if (idea.link.state !== 'eligible' || !next) {
    (idea.link.state === 'ineligible' ? blocked : unknown).push(...idea.link.reasons);
    return finish();
  }
  const freeChoice = idea.link.reasons.some(reason => /^Uses free socket \d+\.$/.test(reason));
  const replacementChoice = idea.link.reasons.some(reason => /^Replaces the exact occupied socket \d+\.$/.test(reason));
  if (added.length !== 1 || added[0] !== idea.support.id || removed.length > 1 || freeChoice && removed.length !== 0 || replacementChoice && removed.length !== 1) {
    blocked.push('This pinned idea no longer represents one exact link or replacement from the current group.');
    return finish();
  }
  const skillData = data.skills as SkillsSnapshot | undefined;
  const supports = skillData?.gems?.filter(gem => gem.kind === 'support').map(gem => ({ ...gem })) ?? [];
  const rechecked = checkLink(profile, idea.support, supports, skillData?.skillTypes ?? [], removed[0]);
  if (rechecked.state !== 'eligible' || !rechecked.next) {
    (rechecked.state === 'ineligible' ? blocked : unknown).push(...rechecked.reasons);
    return finish();
  }
  if (canonical(rechecked.next) !== canonical(next)) {
    blocked.push('The exact saved socket or group context changed after this idea was pinned.');
    return finish();
  }
  const checked = checkProposal(profile, rechecked.next, data, encounter);
  blocked.push(...checked.blocked);
  unknown.push(...checked.unknown);
  return finish(checked.proposal);
}

type Evaluation = ReturnType<typeof evaluateBuild>;
const metrics = [
  { id:'offence.averageHit', name:'Average hit', value:(row:Evaluation) => row.result.offence?.averageHit },
  { id:'offence.dps', name:'Hit DPS', value:(row:Evaluation) => row.result.offence?.dps },
  { id:'offence.criticalChance', name:'Critical chance (%)', value:(row:Evaluation) => row.result.offence?.criticalChance },
  { id:'resources.life', name:'Life', value:(row:Evaluation) => row.result.resources.life.value },
  { id:'resources.mana', name:'Mana', value:(row:Evaluation) => row.result.resources.mana.value },
  { id:'reservation.remaining', name:'Unreserved Spirit', value:(row:Evaluation) => row.result.reservation.remaining.value },
  { id:'resources.armour', name:'Armour', value:(row:Evaluation) => row.result.resources.armour.value },
  { id:'resources.evasion', name:'Evasion', value:(row:Evaluation) => row.result.resources.evasion.value },
];

/** A numerical row is emitted only when every column shares a verified
 * canonical comparison context. A conditional or failed pin is still useful
 * research evidence, but does not contribute provisional numbers. */
export function compareLinkMetrics(profile: Profile, columns: ComparedLink[], data: Poe2CalculationData, encounter: Encounter) {
  if (columns.length < 2 || columns.some(column => !column.proposal || column.blocked.length || column.unknown.length || column.idea.state !== 'fit')) return [];
  if (!Number.isFinite(encounter.penalty) || encounter.penalty < -200 || encounter.penalty > 0 || !Number.isFinite(encounter.enemy) || encounter.enemy < -100 || encounter.enemy > 100) return [];
  try {
    const evaluate = (build: Build) => evaluateBuild(build,data,encounter.penalty,encounter.enemy,undefined,encounter);
    const baseline = evaluate(profile.draft);
    const candidates = columns.map(column => evaluate(column.proposal!));
    const gates = candidates.map((candidate,index) => comparisonGate(profile.draft, columns[index].proposal!, baseline, candidate, true));
    return metrics.flatMap(metric => {
      if (evaluateBuildMetricEligibility(baseline, metric.id).status !== 'eligible' ||
        candidates.some((candidate,index) => !gates[index].canCompareMetric(metric.id) || evaluateBuildMetricEligibility(candidate,metric.id).status !== 'eligible')) return [];
      const values = [baseline,...candidates].map(metric.value);
      if (values.some(value => typeof value !== 'number' || !Number.isFinite(value)) || values.every(value => value === values[0])) return [];
      return [{ id: metric.id, name: metric.name, values: values as number[] }];
    });
  } catch { return []; }
}
