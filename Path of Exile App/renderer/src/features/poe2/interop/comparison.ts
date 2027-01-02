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

/** Keep one row per source record. Never substitute an imported value for an engine result. */
export function comparisonRows(stats: Record<string, unknown>[], evaluation?: Evaluation, stale = false) {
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
      : !mapping ? /DPS|Damage|Crit|HitChance|Speed$/.test(name)
        ? 'Skill, component, timing and enemy context must match.'
        : 'No verified equivalent in this comparison.'
      : stale ? 'The build changed.'
      : !evaluation ? 'Original build or evaluation unavailable.'
      : gate?.status !== 'eligible' ? gate?.reasons[0] || 'Current inputs are incomplete.'
      : metric?.value == null || !Number.isFinite(metric.value) ? metric?.reason || 'Missing result.'
      : undefined;
    const current = reason ? undefined : metric?.value ?? undefined;
    const delta = current !== undefined && original !== undefined ? current - original : undefined;
    return { name, original, current, delta, reason, mapped: !!mapping,
      unit: name.endsWith('Resist') ? '%' : '', breakdown: stale ? undefined : metric?.breakdown };
  });
}
