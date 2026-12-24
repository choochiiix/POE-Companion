import type { SessionState } from '../workshop-model.ts';

export const MAX_CHECKPOINTS = 4;
export const MAX_BENCH_BRANCHES = 8;
export const MAX_BRANCH_NAME = 48;

export interface BranchCheckpoint {
  readonly id: string;
  readonly label: string;
  readonly sourceLabel: string;
  readonly baseline: SessionState;
  readonly branchIds: readonly string[];
}

function cleanName(name: string) {
  const label = name.trim();
  if (!label || label.length > MAX_BRANCH_NAME) throw Error('Enter a name of 1–48 characters.');
  return label;
}

/** Capture the exact checkpoint, including its RNG, history and armed Omens. */
export function freezeCheckpoint(source: SessionState, id: string, name: string, step: number): BranchCheckpoint {
  const label = cleanName(name);
  const session = source.session.fork(step);
  return {
    id, label, sourceLabel: source.label, branchIds: [],
    baseline: { ...source, id, label, engine: session.engine, session },
  };
}

/** A branch retains inherited history, but owns independent mutable Workshop state. */
export function openCheckpointBranch(checkpoint: BranchCheckpoint, id: string, name: string): SessionState {
  const label = cleanName(name);
  const session = checkpoint.baseline.session.fork();
  return { ...checkpoint.baseline, id, label, engine: session.engine, session };
}

export function branchCosts(checkpoint: BranchCheckpoint, branch: SessionState) {
  const baseline = checkpoint.baseline.session;
  const costs = branch.session.spentById;
  const prefix = branch.session.history;
  const commonPoint = branch.session.step >= baseline.step &&
    baseline.history.every((entry, index) => JSON.stringify(entry) === JSON.stringify(prefix[index]));
  if (!commonPoint) return { commonPoint, costs };
  const inherited = baseline.spentById;
  const delta = Object.fromEntries(Object.entries(costs)
    .map(([id, amount]) => [id, amount - (inherited[id] ?? 0)] as const)
    .filter(([, amount]) => amount > 0));
  return { commonPoint, costs: delta };
}

export function liveBranchCount(checkpoints: readonly BranchCheckpoint[], sessions: readonly SessionState[]) {
  const activeIds = new Set(sessions.map(row => row.id));
  return checkpoints.reduce((sum, checkpoint) =>
    sum + checkpoint.branchIds.filter(id => activeIds.has(id)).length, 0);
}
