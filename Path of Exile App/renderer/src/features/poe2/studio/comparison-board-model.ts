import type { Poe2CalculationResult } from '../../../../../calculation-engine/poe2/model.ts';
import { comparisonGate, evaluateBuild, evaluateBuildMetricEligibility, shift } from '../evaluation.ts';
import type { Poe2CalculationData } from '../calculations-adapter.ts';
import { EQUIPMENT_SLOTS, isRecord } from '../character-model.ts';
import type { Build } from '../platform.ts';

export type Entry = { id: string; name: string; build: Build };
type Evaluation = ReturnType<typeof evaluateBuild>;
type CommonEncounter = Parameters<typeof evaluateBuild>[5] & { penalty: number; enemy: number };
type Metric = { id: string; name: string; group: string; read: (result: Poe2CalculationResult) => number | null | undefined; percent?: boolean; suffix?: string };

export const boardMetrics: Metric[] = [
  { id: 'offence.dps', name: 'Hit DPS', group: 'Offence', read: r => r.offence?.dps },
  { id: 'offence.averageHit', name: 'Average hit', group: 'Offence', read: r => r.offence?.averageHit },
  { id: 'offence.rate', name: 'Activation rate', group: 'Offence', read: r => r.offence?.rate, suffix: '/s' },
  { id: 'skillManaCost', name: 'Mana cost', group: 'Offence', read: r => r.skillManaCost.value },
  { id: 'defences.outgoingChanceToHit', name: 'Chance to hit', group: 'Offence', read: r => r.defences.outgoingChanceToHit.value, percent: true },
  { id: 'resources.life', name: 'Life', group: 'Resources', read: r => r.resources.life.value },
  { id: 'resources.mana', name: 'Mana', group: 'Resources', read: r => r.resources.mana.value },
  { id: 'resources.spirit', name: 'Spirit', group: 'Resources', read: r => r.resources.spirit.value },
  { id: 'reservation.remaining', name: 'Unreserved Spirit', group: 'Resources', read: r => r.reservation.remaining.value },
  { id: 'resources.armour', name: 'Armour', group: 'Defences', read: r => r.resources.armour.value },
  { id: 'resources.evasion', name: 'Evasion', group: 'Defences', read: r => r.resources.evasion.value },
  { id: 'resources.energyShield', name: 'Energy Shield', group: 'Defences', read: r => r.resources.energyShield.value },
  { id: 'defences.chanceToEvadeIncomingHit', name: 'Evade chance', group: 'Defences', read: r => r.defences.chanceToEvadeIncomingHit.value, percent: true },
  ...(['fire', 'cold', 'lightning', 'chaos'] as const).map((type): Metric => ({
    id: 'resistances.' + type, name: type[0].toUpperCase() + type.slice(1) + ' resistance', group: 'Resistances',
    read: r => r.resistances[type].effective, percent: true,
  })),
];

export function compareColumns(entries: Entry[], data: Poe2CalculationData, encounter: CommonEncounter) {
  const evaluated = entries.map(entry => {
    try { return { entry, evaluation: evaluateBuild(entry.build, data, encounter.penalty, encounter.enemy, undefined, encounter) }; }
    catch (error) { return { entry, error: String(error), evaluation: undefined }; }
  });
  const baseline = evaluated[0];
  const columns = evaluated.map((row, index) => ({
    ...row,
    gate: index && baseline?.evaluation && row.evaluation
      ? comparisonGate(baseline.entry.build, row.entry.build, baseline.evaluation, row.evaluation, true)
      : undefined,
  }));
  function amount(evaluation: Evaluation | undefined, metric: Metric) {
    const value = evaluation && metric.read(evaluation.result);
    const eligibility = evaluation && evaluateBuildMetricEligibility(evaluation, metric.id);
    return {
      value: typeof value === 'number' && Number.isFinite(value) ? value : null,
      verified: eligibility?.status === 'eligible',
      reasons: eligibility?.reasons ?? [],
    };
  }
  const rows = boardMetrics.map(metric => {
    const base = amount(baseline?.evaluation, metric);
    return {
      metric,
      cells: columns.map((column, index) => {
        const value = amount(column.evaluation, metric);
        const difference = index && base.verified && value.verified && column.gate?.canCompareMetric(metric.id)
          ? shift(base.value, value.value, !!metric.percent) : null;
        const reasons = index ? [...new Set([...base.reasons, ...value.reasons])] : value.reasons;
        return { ...value, difference, reasons: reasons.length ? reasons : index && !difference ? [column.gate?.reason ?? 'Comparison context or required value is unavailable.'] : [] };
      }),
    };
  });
  return { columns, rows };
}

function canonical(value: unknown): unknown {
  return Array.isArray(value) ? value.map(canonical) : isRecord(value)
    ? Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])])) : value;
}
function different(a: unknown, b: unknown) {
  return JSON.stringify(canonical(a)) !== JSON.stringify(canonical(b));
}
function equipment(build: Build) {
  const gear = isRecord(build.equipment) ? build.equipment : {};
  const activeSet = isRecord(build.weaponSets) ? build.weaponSets[String(build.weaponSet ?? 1)] : undefined;
  const hands = isRecord(activeSet) ? activeSet : gear;
  return Object.fromEntries(EQUIPMENT_SLOTS.map(slot => [slot.key, (slot.weapon ? hands : gear)[slot.key]]));
}

export function itemLabel(value: unknown) {
  return isRecord(value) ? String(value.name ?? value.baseType ?? value.itemClass ?? 'Unresolved item') : 'Empty';
}
export function modifierLines(value: unknown) {
  if (!isRecord(value)) return [];
  return ['implicit', 'explicit', 'implicitMods', 'explicitMods'].flatMap(field => {
    const lines = value[field];
    if (!Array.isArray(lines)) return [];
    return lines.flatMap(line => typeof line === 'string' ? [line] : isRecord(line) && typeof line.text === 'string' ? [line.text] : []);
  });
}
export function gearChanges(before: Build, after: Build) {
  const a = equipment(before), b = equipment(after);
  return EQUIPMENT_SLOTS.filter(slot => different(a[slot.key], b[slot.key])).map(slot => {
    const before = a[slot.key], after = b[slot.key];
    const first = isRecord(before) ? before : {}, second = isRecord(after) ? after : {};
    return {
      slot: slot.label, slotKey: slot.key, before, after,
      changedFields: [...new Set([...Object.keys(first), ...Object.keys(second)])]
        .filter(key => different(first[key], second[key])),
    };
  });
}
function skillGroups(build: Build) {
  const rows = Array.isArray(build.poe2Skills) ? build.poe2Skills.filter(isRecord) : [];
  return new Map(rows.map((row, index) => [typeof row.groupId === 'string' ? row.groupId : 'index:' + index, row]));
}
export function skillChanges(before: Build, after: Build) {
  const a = skillGroups(before), b = skillGroups(after);
  return [...new Set([...a.keys(), ...b.keys()])].filter(id => different(a.get(id), b.get(id)))
    .map(id => ({ id, before: a.get(id), after: b.get(id) }));
}
export function treeChanges(before: Build, after: Build) {
  const a = isRecord(before.tree) ? before.tree : {};
  const b = isRecord(after.tree) ? after.tree : {};
  const ids = (tree: Record<string, unknown>) => new Set(Array.isArray(tree.allocatedNodeIds) ? tree.allocatedNodeIds.map(String) : []);
  const first = ids(a), second = ids(b);
  const changed = ['attributeSelections', 'masterySelections', 'variantSelections', 'nodeWeaponSets'].flatMap(field => {
    const firstValue = a[field], secondValue = b[field];
    const left = isRecord(firstValue) ? firstValue : {};
    const right = isRecord(secondValue) ? secondValue : {};
    return [...new Set([...Object.keys(left), ...Object.keys(right)])].filter(id => different(left[id], right[id]))
      .map(id => ({ field, id, before: left[id], after: right[id] }));
  });
  return { added: [...second].filter(id => !first.has(id)), removed: [...first].filter(id => !second.has(id)), changed };
}
