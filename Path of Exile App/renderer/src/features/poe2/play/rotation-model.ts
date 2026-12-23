import type { Build } from '../platform.ts';

export type RotationRef = { groupId?: string; skillId: string; set: 1 | 2 | 3 };
export type RotationAction = { id: string; kind: 'skill'; ref: RotationRef; count: number; manualSeconds?: number; manualMana?: number } |
  { id: string; kind: 'wait'; seconds: number };
export type RotationPlan = { name: string; actions: RotationAction[]; startingMana?: number; manaPerSecond?: number };
export type RotationTiming = { seconds?: number; mana?: number; intervalSource: 'engine' | 'manual' | 'wait' | 'unknown'; costSource: 'engine' | 'manual' | 'wait' | 'unknown' };
export type GroupChoice = { ref: RotationRef; name: string; raw: Record<string, unknown>; enabled: boolean };
const storageKey = 'poe-companion.poe2.rotation-plans.v1';
const maxActions = 48;
const maxPlans = 40;
const memory = new Map<string, RotationPlan>();
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const bounded = (value: unknown, min: number, max: number): value is number => typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
const text = (value: unknown, max: number): value is string => typeof value === 'string' && !!value.trim() && value.length <= max;
const set = (value: unknown): value is 1 | 2 | 3 => value === 1 || value === 2 || value === 3;

export function emptyPlan(): RotationPlan { return { name: 'Combat sequence', actions: [] }; }

export function validateRotation(value: unknown): RotationPlan | undefined {
  if (!record(value) || !text(value.name, 80) || !Array.isArray(value.actions) || value.actions.length > maxActions) return undefined;
  const actions: RotationAction[] = [];
  const ids = new Set<string>();
  for (const row of value.actions) {
    if (!record(row) || !text(row.id, 80) || ids.has(row.id)) return undefined;
    ids.add(row.id);
    if (row.kind === 'wait' && bounded(row.seconds, 0.1, 600)) actions.push({ id: row.id, kind: 'wait', seconds: row.seconds });
    else if (row.kind === 'skill' && record(row.ref) && text(row.ref.skillId, 256) && set(row.ref.set) &&
      (row.ref.groupId === undefined || text(row.ref.groupId, 256)) && bounded(row.count, 1, 50) && Number.isInteger(row.count) &&
      (row.manualSeconds === undefined || bounded(row.manualSeconds, .05, 600)) && (row.manualMana === undefined || bounded(row.manualMana, 0, 1e6))) {
      actions.push({ id: row.id, kind: 'skill', ref: { skillId: row.ref.skillId, set: row.ref.set, ...(typeof row.ref.groupId === 'string' ? { groupId: row.ref.groupId } : {}) }, count: row.count,
        ...(row.manualSeconds !== undefined ? { manualSeconds: row.manualSeconds } : {}), ...(row.manualMana !== undefined ? { manualMana: row.manualMana } : {}) });
    } else return undefined;
  }
  if (value.startingMana !== undefined && !bounded(value.startingMana, 0, 1e9) || value.manaPerSecond !== undefined && !bounded(value.manaPerSecond, 0, 1e6)) return undefined;
  return { name: value.name, actions, ...(value.startingMana !== undefined ? { startingMana: value.startingMana as number } : {}), ...(value.manaPerSecond !== undefined ? { manaPerSecond: value.manaPerSecond as number } : {}) };
}

function storedPlans() {
  const plans = new Map<string, RotationPlan>();
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw || raw.length > 1_000_000) return plans;
    const parsed: unknown = JSON.parse(raw);
    if (!record(parsed) || parsed.version !== 1 || !record(parsed.plans)) return plans;
    for (const [id, value] of Object.entries(parsed.plans).slice(0, maxPlans)) {
      const plan = validateRotation(value);
      if (text(id, 100) && plan) plans.set(id, plan);
    }
  } catch { /* Storage denial keeps the session copy usable. */ }
  return plans;
}

export function readRotation(id: string): RotationPlan {
  return memory.get(id) ?? storedPlans().get(id) ?? emptyPlan();
}

export function saveRotation(id: string, plan: RotationPlan): string {
  const checked = validateRotation(plan);
  if (!checked || !text(id, 100)) return 'Rotation could not be saved because an input is invalid.';
  memory.set(id, checked);
  const plans = storedPlans();
  for (const [key, value] of memory) plans.set(key, value);
  plans.delete(id); plans.set(id, checked);
  try {
    localStorage.setItem(storageKey, JSON.stringify({ version: 1, plans: Object.fromEntries([...plans].slice(-maxPlans)) }));
    return '';
  } catch { return 'Storage unavailable. Rotation changes are retained for this session.'; }
}

export function sameRef(a: RotationRef, b: RotationRef) {
  return a.skillId === b.skillId && a.set === b.set && a.groupId === b.groupId;
}

export function rotationGroups(build: Build): GroupChoice[] {
  if (!Array.isArray(build.poe2Skills)) return [];
  const choices = build.poe2Skills.flatMap(raw => {
    if (!record(raw) || !text(raw.skillId, 256)) return [];
    const weaponSet = set(raw.weaponSet) ? raw.weaponSet : 1;
    const ref: RotationRef = { skillId: raw.skillId, set: weaponSet, ...(text(raw.groupId, 256) ? { groupId: raw.groupId } : {}) };
    return [{ ref, raw, name: String(raw.name ?? raw.skillId), enabled: raw.enabled !== false }];
  });
  return choices.filter(choice => choices.filter(other => sameRef(choice.ref, other.ref)).length === 1);
}

export function actionTiming(action: RotationAction, engine?: { seconds?: number; mana?: number }): RotationTiming {
  if (action.kind === 'wait') return { seconds: action.seconds, mana: 0, intervalSource: 'wait', costSource: 'wait' };
  const seconds = action.manualSeconds ?? engine?.seconds;
  const mana = action.manualMana ?? engine?.mana;
  return { seconds: seconds === undefined ? undefined : seconds * action.count, mana: mana === undefined ? undefined : mana * action.count,
    intervalSource: action.manualSeconds !== undefined ? 'manual' : engine?.seconds !== undefined ? 'engine' : 'unknown',
    costSource: action.manualMana !== undefined ? 'manual' : engine?.mana !== undefined ? 'engine' : 'unknown' };
}

export function rotationTotals(timings: RotationTiming[], plan: RotationPlan) {
  const knownSeconds = timings.reduce((total, row) => total + (row.seconds ?? 0), 0);
  const knownMana = timings.reduce((total, row) => total + (row.mana ?? 0), 0);
  const timeComplete = timings.every(row => row.seconds !== undefined);
  const manaComplete = timings.every(row => row.mana !== undefined);
  const duration = timeComplete ? knownSeconds : undefined;
  const cost = manaComplete ? knownMana : undefined;
  const remaining = plan.startingMana !== undefined && plan.manaPerSecond !== undefined && duration !== undefined && cost !== undefined
    ? plan.startingMana + plan.manaPerSecond * duration - cost : undefined;
  return { duration, cost, knownSeconds, knownMana, remaining };
}

export function moveAction(actions: RotationAction[], index: number, delta: number) {
  const destination = index + delta;
  if (index < 0 || destination < 0 || destination >= actions.length || index >= actions.length) return actions;
  const next = [...actions];
  [next[index], next[destination]] = [next[destination], next[index]];
  return next;
}

export { maxActions };
