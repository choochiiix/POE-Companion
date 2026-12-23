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
  readonly trials: number;
  readonly seed: number;
}

const states = ['Target met', 'Below minimum', 'Stat absent', 'Pending decision', 'Destroyed', 'Action failed', 'Rejected'] as const;
type Outcome = typeof states[number];

export interface LabExample {
  readonly outcome: Outcome;
  readonly seed: number;
  readonly item: Item;
  readonly value?: number;
}

export interface LabResult {
  readonly trials: number;
  readonly counts: Record<Outcome, number>;
  readonly interval: readonly [number, number];
  readonly probability: number;
  readonly distribution: readonly { value: number; count: number }[];
  readonly examples: readonly LabExample[];
  readonly resources: readonly { id: string; amount: number }[];
  readonly rejectedReasons: readonly string[];
  readonly separateOutputs: number;
}

export function targetValue(engine: Engine, item: Item, target: Target): number | undefined {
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

export function sampleLab(engine: Engine, request: LabRequest) {
  const { item, action, omens, target, trials, seed, step } = request;
  if (!Number.isInteger(trials) || trials < 1 || trials > 5000 ||
      !Number.isSafeInteger(seed) || seed < 0 || seed > 0xffffffff ||
      !target.statId || !Number.isFinite(target.minimum)) throw Error('Invalid simulation parameters.');
  const block = labBlock(engine, item, action, omens);
  if (block) throw Error(block);
  const preview = previewWorkshop(engine, item, action, omens);
  const resourceCounts = new Map<string, number>();
  for (const id of preview.costs) {
    resourceCounts.set(id, (resourceCounts.get(id) ?? 0) + (preview.amounts?.[id] ?? 1));
  }
  const counts = Object.fromEntries(states.map(state => [state, 0])) as Record<Outcome, number>;
  const values = new Map<number, number>();
  const examples = new Map<Outcome, LabExample>();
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
      const outcome: Outcome = terminal ?? (value === undefined ? 'Stat absent' : value >= target.minimum ? 'Target met' : 'Below minimum');
      if (value !== undefined) values.set(value, (values.get(value) ?? 0) + 1);
      counts[outcome]++;
      if (!examples.has(outcome) && outcome !== 'Rejected') {
        examples.set(outcome, { outcome, seed: rollSeed, item: output, value });
      }
    },
    finish(): LabResult {
      if (completed !== trials) throw Error('Simulation is incomplete.');
      return {
        trials, counts, interval: wilson(counts['Target met'], trials),
        probability: counts['Target met'] / trials,
        distribution: [...values].sort(([left], [right]) => left - right)
          .map(([value, count]) => ({ value, count })),
        examples: states.flatMap(state => examples.has(state) ? [examples.get(state)!] : []),
        resources: [...resourceCounts].map(([id, amount]) => ({ id, amount })),
        rejectedReasons: [...rejected], separateOutputs,
      };
    },
  };
}
