import { unknownCampaignRewardIds } from '../../../../calculation-engine/poe2/campaign.ts';
import { metricDependencies, resistanceStages } from '../../../../calculation-engine/poe2/engine.ts';
import { poe2Phase4MetricScope } from '../../../../calculation-engine/poe2/eligibility.ts';
import type { Poe2Contribution, Poe2ResistanceType } from '../../../../calculation-engine/poe2/model.ts';
import { comparisonGate, evaluateBuildMetricEligibility } from './evaluation.ts';
import { formulaMetrics, humanize, sourceIdentity, type Evaluation, type Stage } from './encounter-lab/breakdown-model.ts';

type Action = 'skills' | 'campaign' | 'tree' | 'character' | 'stats';
export type Blocker = {
  id: string;
  source: string;
  category: 'input' | 'illegal' | 'mapping' | 'mechanic';
  message: string;
  resolution: string;
  destination?: Action;
  affects: readonly string[];
};
const hitMetrics = ['offence.averageHit', 'offence.dps'];
const cause = (id: string, source: string, category: Blocker['category'], message: string,
  resolution: string, affects: readonly string[], destination?: Action): Blocker =>
  ({ id, source, category, message, resolution, affects, destination });

/** Explain an existing decision. Neither English messages nor the availability of
 * an action may upgrade the eligibility result. */
export function metricBlockers(e: Evaluation, id: string): Blocker[] {
  const check = evaluateBuildMetricEligibility(e, id);
  if (check.status === 'eligible') return [];
  const rows: Blocker[] = [];
  const { input, result, context, legality } = e;
  const group = context.groupId ?? context.skillId ?? 'selected';
  const required = poe2Phase4MetricScope[id]?.requiredLegality ?? [];
  if (context.mapping === 'incomplete') rows.push(cause('import.incomplete', 'pob-source', 'mapping',
    'Imported effects are missing or unsupported.', 'Review the original items, tree and skill groups.', [id], 'character'));
  if (hitMetrics.includes(id)) {
    if (context.statSetId === 'IceNovaPlayer') {
      if (context.skillInfusion !== 'none') rows.push(cause('skill.infusion', group,
        context.skillInfusion === undefined ? 'input' : 'mechanic',
        context.skillInfusion === undefined ? 'Consumed infusion is unspecified.' : 'The infused hit is outside this rule.',
        'For the base cast, choose None under Consumed infusion.', hitMetrics, 'skills'));
      if (context.nearFrostbolt !== false) rows.push(cause('skill.nova-origin', group,
        context.nearFrostbolt === undefined ? 'input' : 'mechanic',
        context.nearFrostbolt === undefined ? 'Nova origin is unspecified.' : 'A Frostbolt origin changes the cast.',
        'Choose Player for a nova cast from your character.', hitMetrics, 'skills'));
    }
    if (context.statSetId === 'SparkPlayer' && id === 'offence.dps') rows.push(cause('delivery.spark', group,
      'mechanic', 'Projectile contact and repeat timing are unresolved.',
      'Inspect one hit separately. Projectile count cannot establish repeated contacts with this target.', [id]));
    if (input.effectWindow?.id === 'ContagionPlayer') rows.push(cause('skill.pure-debuff', group, 'mechanic',
      'Contagion applies a debuff without hitting.', 'Inspect the initial Chaos damage rate and application window.', hitMetrics, 'stats'));
    if (!context.skillId) rows.push(cause('skill.selection', group, 'input', 'No unique enabled skill is selected.',
      'Select a committed skill group on this weapon set.', hitMetrics, 'skills'));
    if (input.skill?.kind === 'attack' && !input.skill.mechanicProfile?.alwaysHits && input.enemy?.evasion === undefined) {
      rows.push(cause('enemy.evasion', 'enemy', 'input', 'Target Evasion is unknown.',
        'Supply Evasion in Hit chance context to check accuracy.', hitMetrics, 'stats'));
    }
    if (result.offence) for (const type of ['cold','fire','lightning','chaos'] as const) {
      if (result.offence.damage[type].average && input.enemy?.resistances?.[type] === undefined) {
        rows.push(cause('enemy.' + type, 'enemy', 'input', 'Target ' + type + ' resistance is unknown.',
          'Set the target resistance for this encounter.', hitMetrics, 'stats'));
      }
    }
  }
  if (id === 'offence.dotPerSecond' && input.enemy?.resistances?.chaos === undefined) {
    rows.push(cause('enemy.chaos', 'enemy', 'input', 'Target Chaos resistance is unknown.',
      'Set the target resistance for this encounter.', [id], 'stats'));
  }
  const deps = metricDependencies(id, input);
  const missing = new Set([...deps].flatMap(d => unknownCampaignRewardIds(input, d)));
  for (const reward of missing) rows.push(cause('campaign.unknown', reward, 'input',
    'Reward state is unknown for ' + reward.replaceAll('.', ' · ').replaceAll('-', ' ') + '.',
    'Confirm whether you earned this reward.', [id], 'campaign'));
  for (const domain of required) {
    const state = legality[domain];
    if (state === 'verified') continue;
    const illegal = state === 'illegal';
    if (domain === 'skill' && !illegal && rows.some(row => row.source === group)) continue;
    const destination = { passives: 'tree', equipment: 'character', skill: 'skills', reservation: 'stats' } as const;
    const source = domain === 'skill' ? group : domain;
    const label = domain === 'passives' ? (context.imported ? 'Imported tree' : 'Passive allocation') : humanize(domain);
    rows.push(cause('legality.' + domain + '.' + state, source, illegal ? 'illegal' : 'input',
      label + (illegal ? ' fails its requirements.' : ' has incomplete evidence.'),
      domain === 'passives' ? 'Check class, connected paths, selected sets and earned points.'
        : domain === 'reservation' ? 'Check each enabled reservation and its cost.'
        : 'Check level, attributes, active set and restrictions.', [id], destination[domain]));
  }
  for (const row of result.requirements) {
    if (row.status === 'met') continue;
    const gem = row.slot === 'active-gem' || row.slot === 'support-gem';
    if (gem && !required.includes('skill')) continue;
    rows.push(cause('requirement.' + row.status, row.sourceId, row.status === 'unknown' ? 'mapping' : 'illegal',
      humanize(row.slot) + ' · ' + row.status,
      Object.entries(row.deficits).map(([name, value]) => 'Need ' + value + ' more ' + name).join(', ') ||
        row.reasons.join(' ') || 'Review requirements.', [id], gem ? 'skills' : 'character'));
  }
  if (!rows.length) rows.push(cause('mechanic.' + id, group, 'mechanic',
    'The engine cannot verify this result.', check.reasons[0] ?? 'Review the supporting rules and inputs.', [id]));
  return [...new Map(rows.map(row => [JSON.stringify([row.id,row.source]), row])).values()];
}

export function metricReading(e: Evaluation, id: string) {
  const { result } = e;
  switch (id) {
    case 'offence.averageHit': return { label: 'Average hit', value: result.offence?.averageHit ?? null, unit: ' damage' };
    case 'offence.dps': return { label: 'Hit DPS', value: result.offence?.dps ?? null, unit: '/s' };
    case 'offence.dotPerSecond': return { label: 'Initial debuff', value: result.dot?.perSecond ?? null, unit: '/s' };
    case 'incomingHit.afterDefences': return { label: 'Landed hit', value: result.incomingHit?.afterDefences ?? null, unit: ' damage' };
    default: return formulaMetrics(result).find(m => m.id === id) ?? { label: id, value: null, unit: '' };
  }
}

function describeLine(e: Evaluation, line: Poe2Contribution, inherited: boolean) {
  const origin = sourceIdentity(line.sourceId, e);
  return {
    id: JSON.stringify([line.sourceId, origin.itemId, line.id, line.stat, line.kind]),
    label: origin.label + ' · ' + humanize(line.stat) + (line.kind === 'BASE' ? '' : ' · ' + line.kind),
    value: line.value, source: line.sourceId, lineId: line.id, itemId: origin.itemId, inherited,
    operation: line.kind, stat: line.stat, conditions: line.conditions, excludedWhen: line.notConditions, trace: line.hitTrace,
  };
}

export function explainMetric(e: Evaluation, id: string) {
  const value = metricReading(e, id);
  const metric = 'contributions' in value ? value : undefined;
  const { input, result, context } = e;
  const resistance = id.startsWith('resistances.') ? result.resistances[id.slice(12) as Poe2ResistanceType] : undefined;
  const linked = id === 'resources.life' ? 'strength' : id === 'resources.mana' ? 'intelligence' : undefined;
  const inherited = linked && metric?.components?.some(c => c.id === linked)
    ? result.attributes[linked].breakdown?.contributions ?? [] : [];
  const sources = [...(metric?.contributions ?? []).map(line => describeLine(e, line, false)),
    ...inherited.map(line => describeLine(e, line, true))];
  const stages: Stage[] = [...(metric?.components ?? []).filter(c => !id.startsWith('attributes.') || c.id === 'class-base')];
  if (resistance) {
    const type = id.slice(12) as Poe2ResistanceType;
    const calc = resistanceStages(type, input.resistances?.[type] ?? 0,
      type === 'chaos' ? 0 : result.resistancePenalty, resistance.contributions);
    stages.push(
      { label: 'Base plus flat resistance', value: calc.flat, unit: '%' },
      { label: 'Campaign penalty before scaling', value: calc.penalty, unit: '%' },
      { label: 'Combined multiplier', value: calc.scale, unit: '×' },
      { label: 'Before truncation', value: calc.beforeTruncation, unit: '%' },
      { label: 'Uncapped, truncated toward zero', value: resistance.uncapped, unit: '%' },
      { label: 'Maximum resistance', value: resistance.maximum, unit: '%' },
    );
  } else stages.push(...(metric?.stages ?? []));
  if (id === 'reservation.remaining') {
    if (result.reservation.capacity.value !== null) stages.push({ label: 'Capacity', value: result.reservation.capacity.value });
    if (result.reservation.used.value !== null) stages.push({ label: 'Subtract reserved Spirit', value: result.reservation.used.value });
  }
  if (id === 'offence.dotPerSecond' && result.dot && input.effectWindow?.source.kind === 'debuff') {
    stages.push({ label: 'Initial Chaos per minute', value: input.effectWindow.source.chaosPerMinute },
      { label: 'Seconds per minute', value: 60 },
      { label: 'Target Chaos resistance', value: input.enemy!.resistances!.chaos!, unit: '%' },
      { label: 'Duration', value: result.dot.durationMs, unit: ' ms' });
  }
  if (id === 'offence.dps' && result.offence) {
    stages.push({ label: 'Expected damage per attempt', value: result.offence.averageHit });
    if (result.offence.delivery?.hitsPerUse !== undefined) stages.push({ label: 'Verified contacts per use', value: result.offence.delivery.hitsPerUse });
    if (result.offence.rate !== null) stages.push({ label: 'Activation rate', value: result.offence.rate, unit: '/s' });
  }
  if (value.value !== null) stages.push({
    label: resistance ? 'Effective after limits' : linked ? 'Rounded to nearest point' : 'Result',
    value: value.value, unit: value.unit,
  });
  const precision = id.startsWith('offence.') ? 3 : id.startsWith('defences.') ? 2 : 0;
  const inactive = input.sources.flatMap(source => source.modifiers.flatMap(mod => {
    const set = mod.weaponSet ?? source.weaponSet;
    const excluded = set !== undefined && set !== (input.weaponSet ?? 1) ? 'other weapon set'
      : mod.skillId && mod.skillId !== input.skill?.id ? 'other skill'
      : mod.conditions?.some(c => !input.conditions?.includes(c)) ? 'condition not active'
      : mod.notConditions?.some(c => input.conditions?.includes(c)) ? 'excluded by condition' : undefined;
    return excluded ? [{ source: source.id, line: mod.id, excluded, conditions: mod.conditions ?? mod.notConditions }] : [];
  }));
  return { id, inactive, label: value.label, raw: value.value, unit: value.unit ?? '', precision,
    display: value.value === null ? 'Unavailable' : Number(value.value.toFixed(precision)).toString() + (value.unit ?? ''),
    uncapped: resistance?.uncapped, maximum: resistance?.maximum,
    eligibility: evaluateBuildMetricEligibility(e, id), mapping: context.mapping, legality: e.legality,
    runtime: result.validity[id], blockers: metricBlockers(e, id), dependencies: [...metricDependencies(id, input)],
    rule: metric?.rule ?? (resistance ? 'defence.resistance' : id), snapshot: context.snapshotId ?? result.ruleset,
    set: input.weaponSet ?? 1, sources, stages, context };
}

export function compareMetricEvidence(a: Evaluation, b: Evaluation, id: string) {
  const before = explainMetric(a, id), after = explainMetric(b, id);
  const projection = (e: Evaluation) => ({ poe2Skills: e.context.selection ? [e.context.selection] : [] });
  const gate = comparisonGate(projection(a), projection(b), a, b);
  const allowed = gate.canCompareMetric(id);
  const delta = allowed && before.raw !== null && after.raw !== null ? after.raw - before.raw : null;
  const uncappedDelta = allowed && before.uncapped !== undefined && after.uncapped !== undefined
    ? after.uncapped - before.uncapped : null;
  const difference = (left: typeof before, right: typeof before) => {
    const seen = new Set(right.sources.map(s => JSON.stringify([s.id,s.value])));
    return left.sources.filter(s => !seen.has(JSON.stringify([s.id,s.value])));
  };
  const added = difference(after, before), removed = difference(before, after);
  const net = (lines: typeof added) => lines.reduce((n, line) =>
    n + (!line.inherited && line.operation === 'BASE' && !line.stat.endsWith('MaximumResistance') ? line.value : 0), 0);
  const direct = net(added) - net(removed);
  const reason = allowed ? undefined : after.blockers[0]?.message ?? before.blockers[0]?.message ??
    gate.reason ?? 'The selected context or snapshot changed.';
  return { before, after, delta, uncappedDelta, added, removed, direct,
    residual: delta === null ? null : delta - direct, reason };
}
