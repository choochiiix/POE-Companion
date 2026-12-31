export interface ContagionApplication {
  readonly timeMs: number;
  readonly actorId: string;
  readonly strength: number;
}

export interface ContagionWindowRequest {
  readonly perSecond: number;
  readonly durationMs: number;
  readonly observationMs: number;
  readonly applications: readonly ContagionApplication[];
  readonly refreshPolicy: 'equal-strength-nonstacking' | 'unknown' | 'stacking';
  readonly immune: boolean;
  readonly targetDeathMs?: number;
  readonly interrupted: boolean;
}

const whole = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

/** One living target, one actor, equal-strength nonstacking applications.
 * Unsupported actor, strength, refresh, immunity or interruption states stay unavailable. */
export function contagionWindow(request: ContagionWindowRequest) {
  const { perSecond, durationMs, observationMs, applications } = request;
  if (!Number.isFinite(perSecond) || perSecond < 0 || !whole(durationMs) || durationMs === 0 ||
      !whole(observationMs) || observationMs === 0 || !Array.isArray(applications) ||
      request.refreshPolicy !== 'equal-strength-nonstacking' || request.immune ||
      request.targetDeathMs !== undefined || request.interrupted) return;

  if (applications.some(application => !application || typeof application !== 'object' ||
      typeof application.actorId !== 'string' || !application.actorId ||
      !Number.isFinite(application.strength) || application.strength <= 0)) return;
  const first = applications[0];
  if (first && applications.some(application => application.actorId !== first.actorId ||
      application.strength !== first.strength)) return;

  let end = 0;
  let activeMs = 0;
  for (const application of [...applications].sort((a, b) => a.timeMs - b.timeMs)) {
    if (!whole(application.timeMs) || application.timeMs >= observationMs ||
        !Number.isSafeInteger(application.timeMs + durationMs)) return;
    const until = Math.min(observationMs, application.timeMs + durationMs);
    activeMs += Math.max(0, until - Math.max(end, application.timeMs));
    end = Math.max(end, until);
  }
  const damage = perSecond * activeMs / 1000;
  const averagePerSecond = damage * 1000 / observationMs;
  if (!Number.isFinite(damage) || !Number.isFinite(averagePerSecond)) return;
  return { perSecond, activeMs, damage, averagePerSecond, uptime: activeMs / observationMs };
}
