import type { Build } from '../platform.ts';
import { mergePoe2Build, validateBuild } from '../platform.ts';
import type { Poe2CalculationData } from '../calculations-adapter.ts';
import { EQUIPMENT_SLOTS, equipmentPatch, isRecord } from '../character-model.ts';
import { weaponSetsFor } from '../weaponSets.ts';
import { skillGroupApplies, skillGroupWeaponSet } from '../selected-skill-group.ts';
import { modifierLines } from '../studio/comparison-board-model.ts';
import { comparisonGate, evaluateBuild, evaluateBuildMetricEligibility, shift } from '../evaluation.ts';
import { contributionChanges, formulaMetrics, type Evaluation, type FormulaMetric } from '../encounter-lab/breakdown-model.ts';
import { parseDraft, toDraft, type Encounter } from './encounter-dial-model.ts';

export type IsolationOption = {
  id: string;
  kind: 'equipment' | 'support';
  name: string;
  context: string;
  changes: Build;
  sourceId: string;
  icon?: string;
  lines: string[];
  warning?: string;
};

function string(value: unknown): string { return typeof value === 'string' ? value : ''; }
function rows(value: unknown): Record<string, unknown>[] { return Array.isArray(value) ? value.filter(isRecord) : []; }

export function isolationOptions(draft: Build, data?: Poe2CalculationData): IsolationOption[] {
  const set = weaponSetsFor(draft).find(value => value === draft.weaponSet) ?? 1;
  const gear = isRecord(draft.equipment) ? draft.equipment : {};
  const weaponSets = isRecord(draft.weaponSets) ? draft.weaponSets : {};
  const activeWeapons = weaponSets[String(set)];
  const usesLegacyWeapons = !isRecord(activeWeapons);
  const weaponGear = isRecord(activeWeapons) ? activeWeapons : gear;
  const options: IsolationOption[] = [];
  for (const slot of EQUIPMENT_SLOTS) {
    const item = (slot.weapon ? weaponGear : gear)[slot.key];
    if (!isRecord(item)) continue;
    // The adapter reads legacy weapons from equipment only when the active set
    // has no saved map. Preserve the other legacy hand and its source identity.
    const changes = slot.weapon && usesLegacyWeapons
      ? { equipment: { ...gear, [slot.key]: null } }
      : equipmentPatch(draft, slot.key, set, null);
    options.push({
      id: 'equipment:' + slot.key, kind: 'equipment',
      name: string(item.name) || string(item.baseType) || string(item.itemClass) || slot.label,
      context: slot.label + (slot.weapon ? ' · set ' + set : ''),
      changes, sourceId: slot.weapon ? 'weapon-set-' + set + ':' + slot.key : 'equipment:' + slot.key,
      icon: string(item.icon) || undefined, lines: modifierLines(item),
    });
  }

  const rawGroups = Array.isArray(draft.poe2Skills) ? draft.poe2Skills : [];
  const gems = new Map(rows(isRecord(data?.skills) ? data.skills.gems : undefined).map(gem => [gem.id, gem]));
  rawGroups.forEach((group, groupIndex) => {
    if (!isRecord(group) || !Array.isArray(group.supports)) return;
    if (skillGroupWeaponSet(group) !== set && (!data?.skills || !skillGroupApplies(group, set, data.skills))) return;
    const originalLinks = group.supports;
    const savedMetadata = isRecord(group.supportMetadata) ? group.supportMetadata : undefined;
    const groupGem = gems.get(group.skillId);
    const groupName = string(group.name) || string(groupGem?.name) || string(group.skillId) || 'Skill group ' + (groupIndex + 1);
    originalLinks.forEach((supportId, supportIndex) => {
      if (typeof supportId !== 'string') return;
      const gem = gems.get(supportId);
      const supportName = string(gem?.name) || supportId;
      const rawMetadata = savedMetadata?.[supportId];
      const metadata = isRecord(rawMetadata) ? rawMetadata : undefined;
      const remaining = originalLinks.filter((_, index) => index !== supportIndex);
      const replacement = { ...group, supports: remaining };
      if (savedMetadata) {
        const nextMetadata = { ...savedMetadata };
        if (!remaining.includes(supportId)) delete nextMetadata[supportId];
        Object.assign(replacement, { supportMetadata: nextMetadata });
      }
      const changes = { poe2Skills: rawGroups.map((row, index) => index === groupIndex ? replacement : row) };
      const disabled = group.enabled === false || metadata?.enabled === false;
      options.push({
        id: 'support:' + groupIndex + ':' + supportIndex + ':' + supportId,
        kind: 'support', name: supportName, context: groupName + ' · set ' + skillGroupWeaponSet(group)
          + ' · socket ' + (typeof metadata?.socket === 'number' ? metadata.socket : supportIndex + 1),
        changes, sourceId: 'support:' + supportId,
        icon: string(gem?.icon) || undefined,
        lines: [string(gem?.description), typeof metadata?.level === 'number' ? 'Saved support level ' + metadata.level : '',
          typeof metadata?.quality === 'number' ? 'Saved quality ' + metadata.quality + '%' : ''].filter(Boolean),
        warning: disabled ? 'This group or link is saved as disabled. A removal may have no active contribution.' :
          !gem ? 'The linked support has no matching local catalog record.' : undefined,
      });
    });
  });
  return options;
}

export function validIsolationEncounter(encounter: Encounter): Encounter | null {
  return parseDraft(toDraft(encounter));
}

export function isolateEvaluation(draft: Build, option: IsolationOption, data: Poe2CalculationData, encounter: Encounter) {
  const context = validIsolationEncounter(encounter);
  if (!context) throw new Error('Review the shared encounter inputs before comparing.');
  const candidate = validateBuild(mergePoe2Build(draft, option.changes));
  const before = evaluateBuild(draft, data, context.penalty, context.enemy, undefined, context);
  const after = evaluateBuild(candidate, data, context.penalty, context.enemy, undefined, context);
  return { before, after, candidate, gate: comparisonGate(draft, candidate, before, after, true) };
}

type IsolationEvaluation = ReturnType<typeof isolateEvaluation>;

function offensiveMetrics(evaluation: Evaluation): FormulaMetric[] {
  const offence = evaluation.result.offence;
  const stages = offence ? [
    { label: 'Raw average hit', value: offence.rawAverageHit },
    ...(offence.criticalChance !== null ? [{ label: 'Critical chance', value: offence.criticalChance, unit: '%' }] : []),
    ...(offence.chanceToHit !== null ? [{ label: 'Chance to hit', value: offence.chanceToHit, unit: '%' }] : []),
    ...(offence.rate !== null ? [{ label: 'Activation rate', value: offence.rate, unit: '/s' }] : []),
  ] : [];
  return [
    { id: 'offence.dps', label: 'Hit DPS', value: offence?.dps ?? null, stages, contributions: [] },
    { id: 'offence.averageHit', label: 'Average hit', value: offence?.averageHit ?? null, stages, contributions: [] },
  ];
}

export function isolationMetrics(evaluation: Evaluation): FormulaMetric[] {
  return [...offensiveMetrics(evaluation), ...formulaMetrics(evaluation.result)];
}

export function isolateMetric(pair: IsolationEvaluation, metricId: string) {
  const before = isolationMetrics(pair.before).find(metric => metric.id === metricId);
  const after = isolationMetrics(pair.after).find(metric => metric.id === metricId);
  if (!before || !after) return;
  const first = evaluateBuildMetricEligibility(pair.before, metricId);
  const second = evaluateBuildMetricEligibility(pair.after, metricId);
  const comparable = pair.gate.canCompareMetric(metricId) && first.status === 'eligible' && second.status === 'eligible';
  const difference = comparable ? shift(before.value, after.value, before.unit === '%') : null;
  const reasons = difference ? [] : [...new Set([
    ...first.reasons.map(reason => 'Equipped: ' + reason),
    ...second.reasons.map(reason => 'Removed: ' + reason),
    ...(!comparable && pair.gate.reason ? [pair.gate.reason] : []),
    ...(!comparable && pair.gate.offenceReason && metricId.startsWith('offence.') ? [pair.gate.offenceReason] : []),
  ])];
  return { before, after, first, second, difference, reasons,
    changes: contributionChanges(before.contributions, after.contributions) };
}

export function isolatedSources(evaluation: Evaluation, option: IsolationOption) {
  return evaluation.input.sources.filter(source => source.id === option.sourceId ||
    source.id.startsWith(option.sourceId + ':'));
}
