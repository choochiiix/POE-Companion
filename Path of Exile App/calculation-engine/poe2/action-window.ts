export interface TimedActionWindowInput {
  /** Half-open window [0, windowMs), in milliseconds. */
  readonly windowMs: number;
  /** Fixed action opportunities, including the first at 0, in milliseconds. */
  readonly intervalMs: number;
  /** Time from paid action start to completed release/impact. */
  readonly releaseDelayMs?: number;
  readonly manaCapacity: number;
  readonly startingMana: number;
  /** Continuous Mana recovery, in Mana per second. */
  readonly manaPerSecond: number;
  readonly manaCost: number;
  readonly damagePerAction: number;
  readonly actor: string;
  readonly target: string;
  readonly action: string;
  readonly part: string;
  readonly cause: string;
  readonly maxAttempts?: number;
}

export interface TimedActionEvent {
  readonly sequence: number;
  readonly timeMs: number;
  readonly phase: 'start' | 'payment' | 'release' | 'impact';
  readonly outcome?: 'paid' | 'unaffordable';
  readonly actor: string;
  readonly target: string;
  readonly action: string;
  readonly part: string;
  readonly cause: string;
  readonly mana?: number;
  readonly damage?: number;
}

export interface TimedActionWindowResult {
  readonly events: readonly TimedActionEvent[];
  readonly attempts: number;
  readonly paidUses: number;
  readonly unaffordableUses: number;
  readonly completedUses: number;
  readonly unfinishedUses: number;
  readonly damage: number;
  readonly averagePerSecond: number;
  readonly finalMana: number;
  readonly firstUnaffordableAtMs: number | null;
}

/**
 * Deterministic one-action scheduler. Opportunities are fixed at n * interval
 * in [0, windowMs). Mana recovers continuously between opportunities, payment
 * happens at start, and a paid action impacts on release. At equal times the previous
 * cast completes before the next start. Zero-delay payment precedes impact. A
 * failed payment consumes no Mana and creates no release or impact.
 */
export function evaluateTimedActionWindow(input: TimedActionWindowInput): TimedActionWindowResult | undefined {
  const {
    windowMs, intervalMs, releaseDelayMs = 0, manaCapacity, startingMana, manaPerSecond, manaCost,
    damagePerAction, actor, target, action, part, cause,
    maxAttempts = 10_000,
  } = input;
  const numbers = [windowMs, intervalMs, releaseDelayMs, manaCapacity, startingMana, manaPerSecond,
    manaCost, damagePerAction, maxAttempts];
  if (numbers.some(value => !Number.isFinite(value)) || windowMs <= 0 || intervalMs <= 0 ||
      releaseDelayMs < 0 || manaCapacity < 0 || startingMana < 0 || startingMana > manaCapacity || manaPerSecond < 0 ||
      manaCost < 0 || damagePerAction < 0 || !Number.isSafeInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > 10_000 ||
      [actor, target, action, part, cause].some(value => typeof value !== 'string' || !value.trim())) return;

  const attempts = Math.ceil(windowMs / intervalMs);
  if (!Number.isSafeInteger(attempts) || attempts > maxAttempts) return;

  const events: TimedActionEvent[] = [];
  const add = (timeMs: number, phase: TimedActionEvent['phase'], mana?: number, damage?: number,
    outcome?: TimedActionEvent['outcome']) => {
    events.push({ sequence: events.length + 1, timeMs, phase, actor, target, action, part, cause,
      ...(mana === undefined ? {} : { mana }), ...(damage === undefined ? {} : { damage }),
      ...(outcome === undefined ? {} : { outcome }) });
  };
  let mana = startingMana;
  let previousMs = 0;
  let paidUses = 0;
  let unaffordableUses = 0;
  let completedUses = 0;
  let unfinishedUses = 0;
  let damage = 0;
  let firstUnaffordableAtMs: number | null = null;

  for (let index = 0; index < attempts; index++) {
    const timeMs = index * intervalMs;
    if (timeMs >= windowMs) break;
    mana = Math.min(manaCapacity, mana + manaPerSecond * ((timeMs - previousMs) / 1000));
    previousMs = timeMs;
    add(timeMs, 'start', mana);
    if (mana < manaCost) {
      unaffordableUses++;
      firstUnaffordableAtMs ??= timeMs;
      add(timeMs, 'payment', mana, undefined, 'unaffordable');
      continue;
    }
    mana = Math.max(0, mana - manaCost);
    paidUses++;
    add(timeMs, 'payment', mana, undefined, 'paid');
    const completionMs = timeMs + releaseDelayMs;
    if (!Number.isFinite(completionMs)) return;
    if (completionMs >= windowMs) {
      unfinishedUses++;
      continue;
    }
    completedUses++;
    add(completionMs, 'release');
    damage += damagePerAction;
    add(completionMs, 'impact', undefined, damagePerAction);
  }
  mana = Math.min(manaCapacity, mana + manaPerSecond * ((windowMs - previousMs) / 1000));
  if (!Number.isFinite(damage) || !Number.isFinite(mana)) return;
  const averagePerSecond = damage / (windowMs / 1000);
  if (!Number.isFinite(averagePerSecond)) return;
  const ordered = events.sort((a, b) => a.timeMs - b.timeMs || a.sequence - b.sequence)
    .map((event, index) => ({ ...event, sequence: index + 1 }));
  return { events: ordered, attempts: paidUses + unaffordableUses,
    paidUses, unaffordableUses, completedUses, unfinishedUses, damage,
    averagePerSecond, finalMana: mana, firstUnaffordableAtMs };
}
