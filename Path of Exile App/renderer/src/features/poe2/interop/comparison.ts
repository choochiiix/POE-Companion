import { evaluateBuildMetricEligibility, type evaluateBuild } from '../evaluation.ts';
import type { Poe2Metric } from '../../../../../calculation-engine/poe2/model.ts';

type Evaluation = ReturnType<typeof evaluateBuild>;
type Reader = (result: Evaluation['result']) => Poe2Metric;
const metrics = new Map<string, [string, Reader]>();
for (const [name, key] of [['Str', 'strength'], ['Dex', 'dexterity'], ['Int', 'intelligence']] as const)
  metrics.set(name, ['attributes.' + key, result => result.attributes[key]]);
for (const key of ['life', 'mana', 'energyShield', 'evasion', 'armour', 'ward', 'spirit'] as const)
  metrics.set(key[0].toUpperCase() + key.slice(1), ['resources.' + key, result => result.resources[key]]);
for (const key of ['fire', 'cold', 'lightning', 'chaos'] as const)
  metrics.set(key[0].toUpperCase() + key.slice(1) + 'Resist', ['resistances.' + key,
    result => ({ value: result.resistances[key].effective })]);

metrics.set('SpiritUnreserved', ['reservation.remaining', result => result.reservation.remaining]);
metrics.set('MainHandAccuracy', ['defences.playerAccuracy', result => result.defences.playerAccuracy]);
metrics.set('EvadeChance', ['defences.chanceToEvadeIncomingHit', result => result.defences.chanceToEvadeIncomingHit]);
metrics.set('HitChance', ['defences.outgoingChanceToHit', result => result.defences.outgoingChanceToHit]);
metrics.set('AverageDamage', ['offence.averageHit', result => ({value: result.offence?.averageHit ?? null})]);
metrics.set('TotalDPS', ['offence.dps', result => ({value: result.offence?.dps ?? null})]);

const scenarioMetrics = new Set(['MainHandAccuracy','EvadeChance','HitChance','AverageDamage','TotalDPS',
  'FireResist','ColdResist','LightningResist','ChaosResist','Evasion']);

function referenceUnit(name: string) {
  if (/^(?:Fire|Cold|Lightning|Chaos)Resist(?:Total|OverCap|Max)?$|^(?:HitChance|EvadeChance|CritChance|BlockChance|SpellBlockChance|PhysicalDamageReduction)$/.test(name)) return '%';
  if (/DPS$/.test(name)) return ' damage/s';
  if (/^(?:AttackTime|CastTime|Cooldown|Duration|IgniteDuration)$/.test(name)) return ' s';
  if (/^(?:Life|Mana|EnergyShield)(?:Regen|LeechRate|RecoveryRate)$/.test(name)) return '/s';
  return '';
}

function unavailableReason(name: string) {
  if (/DPS|Damage|Crit|HitChance|Speed$/.test(name)) return 'No matching skill component, damage type or timing model.';
  if (/Cost|Cooldown/.test(name)) return 'The source cost channel or cooldown is not mapped for this component.';
  if (/Leech|Regen|Recover/.test(name)) return 'Recovery rate, duration and recovery limits must be matched separately.';
  if (/Charges/.test(name)) return 'A charge preference does not establish current charges or maximum capacity.';
  if (/^Spec:/.test(name)) return 'This is a passive-only subtotal, not the full character value.';
  if (/Block|Evade|Deflect|Dodge|Suppression|MaximumHit|EHP|Reduction/.test(name))
    return 'This defence requires a matching incoming hit and mitigation model.';
  return 'No verified equivalent in this comparison.';
}

/** Keep one row per source record. Never substitute an imported value for an engine result. */
export function comparisonRows(stats: Record<string, unknown>[], evaluation?: Evaluation, stale = false, confirmedScenario = false) {
  const names = stats.map(row => String(row.name));
  const counts = new Map<string, number>();
  for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1);
  return stats.map(({ value }, index) => {
    const name = names[index];
    const mapping = metrics.get(name);
    const original = typeof value === 'number' && Number.isFinite(value) ? value : undefined;
    const metric = evaluation && mapping?.[1](evaluation.result);
    const gate = evaluation && mapping && !stale && counts.get(name) === 1
      ? evaluateBuildMetricEligibility(evaluation, mapping[0]) : undefined;
    const reason = original === undefined ? 'Invalid source value.'
      : counts.get(name) !== 1 ? 'Duplicate source statistic.'
      : !mapping ? unavailableReason(name)
      : scenarioMetrics.has(name) && !confirmedScenario ? 'Confirm matching skill, timing and encounter context first.'
      : stale ? 'The build changed.'
      : !evaluation ? 'Original build or evaluation unavailable.'
      : gate?.status !== 'eligible' ? gate?.reasons[0] || 'Current inputs are incomplete.'
      : metric?.value == null || !Number.isFinite(metric.value) ? metric?.reason || 'Missing result.'
      : undefined;
    const current = reason ? undefined : metric?.value ?? undefined;
    const delta = current !== undefined && original !== undefined ? current - original : undefined;
    return { name, original, current, delta, reason, mapped: !!mapping,
      unit: referenceUnit(name), position: index + 1, metricId: mapping?.[0],
      breakdown: stale ? undefined : metric?.breakdown };
  });
}
