import type { Poe2CalculationResult, Poe2Contribution, Poe2Metric } from '../../../../../calculation-engine/poe2/model.ts';
import type { Poe2CalculationData } from '../calculations-adapter.ts';
import type { evaluateBuild } from '../evaluation.ts';

export type Evaluation = ReturnType<typeof evaluateBuild>;
export type Stage = { id?: string; label: string; value: number; unit?: string };
export type FormulaMetric = {
  id: string;
  label: string;
  value: number | null;
  stages: readonly Stage[];
  contributions: readonly Poe2Contribution[];
  components?: readonly Stage[];
  rule?: string;
  reason?: string;
  unit?: string;
};

export function humanize(name: string) {
  return name.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[-_]/g, ' ').replace(/^./, first => first.toUpperCase());
}

function metric(id: string, label: string, value: Poe2Metric, unit?: string): FormulaMetric {
  const breakdown = value.breakdown;
  // Some native breakdowns use the fields for non-stack inputs, such as
  // chance-to-hit or a reservation subtraction. Their named components and
  // result communicate those formulas without interpreting overloaded fields.
  const stack = breakdown && !id.startsWith('defences.outgoing') &&
    !id.startsWith('defences.incoming') && !id.startsWith('defences.chanceToEvade') &&
    id !== 'reservation.remaining' && !breakdown.ruleId?.endsWith('override');
  return {
    id, label, value: value.value, unit, reason: value.reason,
    stages: stack ? [
      { label: 'Base with flat modifiers', value: breakdown.base },
      { label: 'Increased modifier pool', value: breakdown.increased, unit: '%' },
      { label: 'More multiplier', value: breakdown.more, unit: '×' },
    ] : [],
    components: breakdown?.components,
    contributions: breakdown?.contributions ?? [],
    rule: breakdown?.ruleId,
  };
}

export function formulaMetrics(result: Poe2CalculationResult): FormulaMetric[] {
  return [
    ...Object.entries(result.attributes).map(([name, value]) => metric('attributes.' + name, humanize(name), value)),
    ...Object.entries(result.resources).map(([name, value]) => metric('resources.' + name, humanize(name), value)),
    ...Object.entries(result.resistances).map(([name, value]): FormulaMetric => ({
      id: 'resistances.' + name,
      label: humanize(name) + ' resistance',
      value: value.effective,
      unit: '%',
      stages: [
        { label: 'Total before penalty', value: value.total, unit: '%' },
        { label: 'After penalty, uncapped', value: value.uncapped, unit: '%' },
        { label: 'Maximum resistance', value: value.maximum, unit: '%' },
        { label: 'Damage taken multiplier', value: value.damageTakenMultiplier, unit: '×' },
      ],
      contributions: value.contributions,
    })),
    ...Object.entries(result.defences).map(([name, value]) => metric('defences.' + name, humanize(name), value,
      /Chance/.test(name) || name === 'chanceToEvadeIncomingHit' ? '%' : undefined)),
    metric('reservation.capacity', 'Spirit capacity', result.reservation.capacity),
    metric('reservation.used', 'Spirit reserved', result.reservation.used),
    metric('reservation.remaining', 'Spirit remaining', result.reservation.remaining),
    metric('skillManaCost', 'Skill Mana cost', result.skillManaCost),
  ];
}

function record(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
}

export function sourceIdentity(sourceId: string, evaluation: Evaluation, data?: Poe2CalculationData) {
  const source = evaluation.input.sources.find(row => row.id === sourceId);
  const passiveId = /^passive:([^:]+)$/.exec(sourceId)?.[1];
  const nodes = record(data?.tree)?.nodes;
  const node = passiveId ? record(record(nodes)?.[passiveId]) ??
    (Array.isArray(nodes) ? nodes.map(record).find(row => String(row?.id ?? row?.key) === passiveId) : undefined) : undefined;
  const equipment = evaluation.input.equipment?.find(row => row.sourceId === sourceId);
  const slot = equipment?.slot;
  const name = typeof node?.name === 'string' ? node.name : undefined;
  return {
    kind: source?.kind ?? 'engine',
    label: name ? name + ' · passive ' + passiveId : slot ? humanize(slot) +
      (equipment?.weaponSet ? ' · set ' + equipment.weaponSet : '') : sourceId,
    itemId: equipment?.itemId,
    source,
  };
}

export function contributionMatches(
  contribution: Poe2Contribution, sourceLabel: string, query: string,
): boolean {
  const text = [sourceLabel, contribution.sourceId, contribution.id, contribution.kind,
    contribution.stat, humanize(contribution.stat), contribution.value, ...(contribution.conditions ?? []),
    ...(contribution.notConditions ?? []), contribution.equipmentDefence?.itemId].join(' ').toLowerCase();
  return query.toLowerCase().trim().split(/\s+/).every(word => text.includes(word));
}

export function contributionChanges(before: readonly Poe2Contribution[], after: readonly Poe2Contribution[]) {
  const identity = (entry: Poe2Contribution) => JSON.stringify([entry.sourceId, entry.id, entry.kind, entry.stat]);
  const beforeMap = new Map(before.map(entry => [identity(entry), entry]));
  const afterMap = new Map(after.map(entry => [identity(entry), entry]));
  return [...new Set([...beforeMap.keys(), ...afterMap.keys()])].map(key => ({
    before: beforeMap.get(key), after: afterMap.get(key),
  })).filter(row => !row.before || !row.after || JSON.stringify(row.before) !== JSON.stringify(row.after));
}
