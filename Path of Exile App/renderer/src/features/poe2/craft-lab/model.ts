import {
  SeededRng, siblingEngine, type Engine, type Item,
} from '../../../../../crafting-engine/poe2/engine.ts';
import { effectiveModifierValues, type Target } from '../../../../../crafting-engine/poe2/objective.ts';
import { previewWorkshop, useWorkshop } from '../../../../../crafting-engine/poe2/workshop.ts';

export interface LabRequest {
  readonly item: Item;
  readonly action: string;
  readonly omens: readonly string[];
  readonly step: number;
  readonly target: Target;
  readonly requiredModIds?: readonly string[];
  readonly trials: number;
  readonly seed: number;
}

const states = ['Target met', 'Target set unmet', 'Below minimum', 'Stat absent', 'Pending decision', 'Destroyed', 'Action failed', 'Rejected'] as const;
export type LabOutcome = typeof states[number];
export const MAX_RETAINED_SAMPLES = 56;

export interface LabExample {
  readonly outcome: LabOutcome;
  readonly seed: number;
  readonly trial: number;
  readonly frequency: number;
  readonly valueFrequency?: number;
  readonly item: Item;
  readonly value?: number;
  readonly matchedModIds?: readonly string[];
}

export interface LabResult {
  readonly trials: number;
  readonly counts: Record<LabOutcome, number>;
  readonly interval: readonly [number, number];
  readonly probability: number;
  readonly distribution: readonly { value: number; count: number }[];
  readonly examples: readonly LabExample[];
  readonly uniqueCounts: Record<LabOutcome, number>;
  readonly resources: readonly { id: string; amount: number }[];
  readonly rejectedReasons: readonly string[];
  readonly separateOutputs: number;
}

export function targetValue(engine: Engine, item: Item, target: Target): number | undefined {
  if (!target.statId) return undefined;
  const values = item.modifiers.flatMap((row, index) => {
    if (target.modId && target.modId !== row.id) return [];
    const value = effectiveModifierValues(engine, item, index)[target.statId];
    return Number.isFinite(value) ? [value!] : [];
  });
  return values.length ? Math.max(...values) : undefined;
}

/** Wilson interval reflects sampling uncertainty under the engine's assumed model. */
export function wilson(success: number, trials: number): [number, number] {
  const p = success / trials;
  const z2 = 1.96 ** 2;
  const middle = (p + z2 / (2 * trials)) / (1 + z2 / trials);
  const radius = 1.96 * Math.sqrt((p * (1 - p) + z2 / (4 * trials)) / trials) / (1 + z2 / trials);
  return [Math.max(0, middle - radius), Math.min(1, middle + radius)];
}

export function budgetChance(probability: number, attempts: number) {
  if (attempts === 0 || probability === 0) return 0;
  if (probability === 1) return 1;
  return -Math.expm1(attempts * Math.log1p(-probability));
}

export function labBlock(engine: Engine, item: Item, action: string, omens: readonly string[]) {
  if (item.special?.hinekoraLock) return 'The item is locked to a specific next result. Use the Workshop forecast for this item.';
  return previewWorkshop(engine, item, action, omens).reason;
}

type Retained = Omit<LabExample, 'frequency' | 'valueFrequency'> & { key: string };

function itemStateKey(outcome: LabOutcome, item: Item) {
  const { base, ...state } = item;
  return JSON.stringify({ outcome, baseId: base.id, state }, (_key, value) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]]))
      : value);
}

function retain(rows: Retained[], sample: Retained, limit: number, compare?: (left: Retained, right: Retained) => number) {
  if (rows.some(row => row.key === sample.key)) return;
  if (!compare && rows.length >= limit) return;
  if (compare && rows.length >= limit && compare(sample, rows.at(-1)!) >= 0) return;
  rows.push(sample);
  if (compare) rows.sort(compare);
  if (rows.length > limit) rows.pop();
}

function highValue(left: Retained, right: Retained) {
  return (right.value ?? -Infinity) - (left.value ?? -Infinity) || left.trial - right.trial;
}
function lowValue(left: Retained, right: Retained) {
  return (left.value ?? Infinity) - (right.value ?? Infinity) || left.trial - right.trial;
}

export function sampleLab(engine: Engine, request: LabRequest) {
  const { item, action, omens, target, trials, seed, step } = request;
  const required = request.requiredModIds ?? [];
  if (required.length > 12 || new Set(required).size !== required.length || required.some(id => !engine.byId.has(id)))
    throw Error('A required exact modifier tier is unavailable.');
  if (!Number.isInteger(trials) || trials < 1 || trials > 5000 ||
      !Number.isSafeInteger(seed) || seed < 0 || seed > 0xffffffff ||
      (!target.statId && !required.length) || !Number.isFinite(target.minimum)) throw Error('Invalid simulation parameters.');
  const block = labBlock(engine, item, action, omens);
  if (block) throw Error(block);
  const preview = previewWorkshop(engine, item, action, omens);
  const resourceCounts = new Map<string, number>();
  for (const id of preview.costs) {
    resourceCounts.set(id, (resourceCounts.get(id) ?? 0) + (preview.amounts?.[id] ?? 1));
  }
  const counts = Object.fromEntries(states.map(state => [state, 0])) as Record<LabOutcome, number>;
  const values = new Map<number, number>();
  const retained = new Map<LabOutcome, { first: Retained[]; highest: Retained[]; nearest: Retained[] }>();
  // At most 5,000 compact item-state signatures; only selected complete Item
  // objects are retained. Counts remain exact across the whole modeled sample.
  const frequencies = new Map<string, number>();
  const uniqueCounts = Object.fromEntries(states.map(state => [state, 0])) as Record<LabOutcome, number>;
  const rejected = new Set<string>();
  const seedStream = new SeededRng(seed);
  let completed = 0;
  let separateOutputs = 0;
  return {
    get completed() { return completed; },
    next() {
      if (completed >= trials) return;
      const rollSeed = Math.floor(seedStream.next() * 4294967296);
      completed++;
      const result = useWorkshop(engine, item, action, new SeededRng(rollSeed), omens, undefined, step + 1);
      if (!result.ok) {
        counts.Rejected++;
        rejected.add(result.reason);
        return;
      }
      const output = result.item;
      if (result.secondary?.length || result.secondaryAugments?.length) separateOutputs++;
      const resolvedEngine = siblingEngine(engine, output.base.id);
      const terminal = output.special?.destroyed ? 'Destroyed'
        : output.pending || output.forgemark || output.siphon?.stage === 'incubating' ? 'Pending decision'
        : result.outcome === 'failure' || output.special?.chanceOutcome === 'protected-failure' ? 'Action failed'
        : !resolvedEngine ? 'Rejected' : undefined;
      if (terminal === 'Rejected') rejected.add('Output base is unavailable.');
      const value = !terminal && resolvedEngine ? targetValue(resolvedEngine, output, target) : undefined;
      const matchedModIds = required.length ? required.filter(id => output.modifiers.some(row => row.id === id)) : undefined;
      const outcome: LabOutcome = terminal ?? (matchedModIds
        ? matchedModIds.length === required.length ? 'Target met' : 'Target set unmet'
        : value === undefined ? 'Stat absent' : value >= target.minimum ? 'Target met' : 'Below minimum');
      if (value !== undefined) values.set(value, (values.get(value) ?? 0) + 1);
      counts[outcome]++;
      if (outcome !== 'Rejected') {
        const key = itemStateKey(outcome, output);
        const previous = frequencies.get(key) ?? 0;
        frequencies.set(key, previous + 1);
        if (!previous) uniqueCounts[outcome]++;
        const bucket = retained.get(outcome) ?? { first: [], highest: [], nearest: [] };
        retained.set(outcome, bucket);
        const sample: Retained = { key, outcome, seed: rollSeed, trial: completed, item: output, value, ...(matchedModIds && { matchedModIds }) };
        if (outcome === 'Target met') {
          retain(bucket.first, sample, 8);
          retain(bucket.highest, sample, 6, highValue);
          retain(bucket.nearest, sample, 6, lowValue);
        } else if (outcome === 'Target set unmet') {
          retain(bucket.first, sample, 4);
          retain(bucket.highest, sample, 8, (left, right) => (right.matchedModIds?.length ?? 0) - (left.matchedModIds?.length ?? 0) || highValue(left, right));
        } else if (outcome === 'Below minimum') {
          retain(bucket.first, sample, 4);
          retain(bucket.highest, sample, 8, highValue);
        } else retain(bucket.first, sample, 3);
      }
    },
    finish(): LabResult {
      if (completed !== trials) throw Error('Simulation is incomplete.');
      return {
        trials, counts, interval: wilson(counts['Target met'], trials),
        probability: counts['Target met'] / trials,
        distribution: [...values].sort(([left], [right]) => left - right)
          .map(([value, count]) => ({ value, count })),
        uniqueCounts,
        examples: states.flatMap(state => {
          const bucket = retained.get(state);
          if (!bucket) return [];
          const distinct = new Map<string, Retained>();
          for (const sample of [...bucket.first, ...bucket.highest, ...bucket.nearest]) {
            if (!distinct.has(sample.key)) distinct.set(sample.key, sample);
          }
          return [...distinct.values()].sort(highValue).map(({ key, ...sample }) => ({
            ...sample, frequency: frequencies.get(key)!,
            ...(sample.value !== undefined && { valueFrequency: values.get(sample.value)! }),
          }));
        }),
        resources: [...resourceCounts].map(([id, amount]) => ({ id, amount })),
        rejectedReasons: [...rejected], separateOutputs,
      };
    },
  };
}
