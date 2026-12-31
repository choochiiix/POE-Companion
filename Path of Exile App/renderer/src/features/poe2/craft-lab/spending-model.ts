import type { RecipeTrial } from '../../../../../crafting-engine/poe2/recipe-simulation.ts';

export type SpendingPolicy = {
  maxAttempts: number;
  budget: number;
  retryOnMiss: boolean;
  salvageOnMiss: boolean;
  missAction?: 'retry' | 'keep' | 'salvage' | 'abandon';
  baseCost: number | null;
  prices: Readonly<Record<string, number | null>>;
  ssf?: boolean;
  ownedBases?: number;
  ownedMaterials?: Readonly<Record<string, number>>;
};

export type SpendingLedgerRow = {
  attempt: number;
  seed: number;
  outcome: 'success' | 'miss' | 'stopped' | 'budget';
  spent: Readonly<Record<string, number>>;
  cost: number | null;
  cumulative: number | null;
  action: 'keep' | 'retry' | 'salvage' | 'abandon';
};

export type SpendingRun = {
  seed: number;
  success: boolean;
  attempts: number;
  budgetStopped: boolean;
  ledger: readonly SpendingLedgerRow[];
  total: number | null;
  successSpend: number | null;
  basesUsed: number;
  materialsSpent: Readonly<Record<string, number>>;
};

export function summarizeDecisionOutcomes(statuses: readonly ('met' | 'miss' | 'unknown')[]) {
  const evaluable = statuses.filter(status => status !== 'unknown').length;
  const met = statuses.filter(status => status === 'met').length;
  return { sampled: statuses.length, evaluable, met, probability: evaluable ? met / evaluable : null };
}

export function validateSpendingPolicy(policy: SpendingPolicy) {
  if (!Number.isSafeInteger(policy.maxAttempts) || policy.maxAttempts < 1 || policy.maxAttempts > 50 ||
      !Number.isFinite(policy.budget) || policy.budget < 0 || policy.budget > 1_000_000 ||
      (policy.baseCost !== null && (!Number.isFinite(policy.baseCost) || policy.baseCost < 0)))
    throw Error('Choose between 1 and 50 attempts and a non-negative budget and base cost.');
  for (const price of Object.values(policy.prices)) {
    if (price !== null && (!Number.isFinite(price) || price < 0)) throw Error('Material prices must be non-negative or unknown.');
  }
  if (policy.ssf && (!Number.isSafeInteger(policy.ownedBases) || policy.ownedBases! < 0 ||
      Object.values(policy.ownedMaterials ?? {}).some(count => !Number.isSafeInteger(count) || count < 0)))
    throw Error('Solo self-found inventories must use non-negative whole item counts.');
}

function costOf(spent: Readonly<Record<string, number>>, prices: Readonly<Record<string, number | null>>, baseCost: number | null) {
  if (baseCost === null) return null;
  let total = baseCost;
  for (const [id, count] of Object.entries(spent)) {
    const price = prices[id];
    if (price === undefined || price === null) return null;
    total += count * price;
  }
  return Number.isFinite(total) ? total : null;
}

/** Replay the same saved recipe from a deterministic per-run seed until a branch stops it. */
export function replaySpendingDecision(
  seed: number,
  policy: SpendingPolicy,
  trialForSeed: (seed: number) => RecipeTrial,
): SpendingRun {
  validateSpendingPolicy(policy);
  if (!Number.isSafeInteger(seed) || seed < 0 || seed > 0xffffffff) throw Error('Seed must be an unsigned 32-bit integer.');
  const ledger: SpendingLedgerRow[] = [];
  let cumulative = 0;
  let costKnown = policy.baseCost !== null;
  let successSpend: number | null = null;
  let success = false;
  let budgetStopped = false;
  let basesUsed = 0;
  const materialsSpent: Record<string, number> = {};
  for (let attempt = 0; attempt < policy.maxAttempts; attempt++) {
    const attemptSeed = (seed + Math.imul(attempt, 0x9e3779b1)) >>> 0;
    const trial = trialForSeed(attemptSeed);
    if (policy.ssf) {
      const lacksBase = basesUsed + 1 > (policy.ownedBases ?? 0);
      const lacksMaterial = Object.entries(trial.spent).some(([id, count]) =>
        (materialsSpent[id] ?? 0) + count > (policy.ownedMaterials?.[id] ?? 0));
      if (lacksBase || lacksMaterial) {
        budgetStopped = true;
        ledger.push({ attempt: attempt + 1, seed: attemptSeed, outcome: 'budget', spent: {}, cost: 0,
          cumulative: null, action: 'abandon' });
        break;
      }
    }
    const cost = policy.ssf ? 0 : costOf(trial.spent, policy.prices, policy.baseCost);
    if (cost === null) {
      budgetStopped = true;
      costKnown = false;
      ledger.push({ attempt: attempt + 1, seed: attemptSeed, outcome: 'budget', spent: {},
        cost: null, cumulative: null, action: 'abandon' });
      break;
    }
    const next = cost === null || !costKnown ? null : cumulative + cost;
    if (next !== null && next > policy.budget) {
      budgetStopped = true;
      ledger.push({ attempt: attempt + 1, seed: attemptSeed, outcome: 'budget', spent: {}, cost: 0,
        cumulative: costKnown ? cumulative : null, action: 'abandon' });
      break;
    }
    basesUsed++;
    for (const [id, count] of Object.entries(trial.spent))
      materialsSpent[id] = (materialsSpent[id] ?? 0) + count;
    if (next === null) costKnown = false;
    else cumulative = next;
    const outcome = trial.stop ? 'stopped' : trial.success ? 'success' : 'miss';
    const requestedAction = trial.success ? 'keep' : policy.missAction ?? (policy.retryOnMiss
      ? policy.salvageOnMiss ? 'salvage' : 'retry' : 'keep');
    const action = !trial.success && attempt + 1 === policy.maxAttempts &&
      ['retry', 'salvage'].includes(requestedAction) ? 'abandon' : requestedAction;
    ledger.push({ attempt: attempt + 1, seed: attemptSeed, outcome, spent: { ...trial.spent }, cost,
      cumulative: costKnown ? cumulative : null, action });
    if (trial.success && !trial.stop) {
      success = true;
      successSpend = costKnown ? cumulative : null;
      break;
    }
    if (action === 'keep' || action === 'abandon') break;
  }
  return { seed, success, attempts: ledger.filter(row => row.outcome !== 'budget').length,
    budgetStopped, ledger, total: policy.ssf ? null : costKnown ? cumulative : null, successSpend,
    basesUsed, materialsSpent };
}

export function percentile(values: readonly number[], fraction: number): number | null {
  if (!values.length || !Number.isFinite(fraction) || fraction < 0 || fraction > 1) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.ceil(fraction * sorted.length) - 1] ?? sorted[0] ?? null;
}

export function summarizeSpendingRuns(runs: readonly SpendingRun[]) {
  const spend = runs.flatMap(row => row.total === null ? [] : [row.total]);
  const successfulSpend = runs.flatMap(row => row.success && row.successSpend !== null ? [row.successSpend] : []);
  return {
    sampled: runs.length,
    completed: runs.filter(row => row.attempts > 0).length,
    successful: runs.filter(row => row.success).length,
    budgetStopped: runs.filter(row => row.budgetStopped).length,
    incompleteCosts: runs.filter(row => row.total === null).length,
    median: percentile(spend, .5),
    highEnd: percentile(spend, .9),
    successMedian: percentile(successfulSpend, .5),
    successHighEnd: percentile(successfulSpend, .9),
  };
}
