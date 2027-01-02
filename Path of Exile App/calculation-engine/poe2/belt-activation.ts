export type BeltEvent = 'cold-hit' | 'frozen' | 'manual' | 'constant';

export interface BeltProfile {
  event: BeltEvent;
  duration: number;
  cost: number;
  capacity: number;
  recovery?: { pool: 'Life' | 'Mana'; amount: number };
  grantsPowerCharge?: boolean;
}

/** Local item values. No character recovery, charge generation or uptime is inferred. */
export function beltProfile(base: {
  duration: number; cost: number; charges: number; life: number | null; mana: number | null;
}, quality: number, event: BeltEvent, mods: {
  reducedCost?: number; increasedCapacity?: number; increasedDuration?: number;
  reducedRecovery?: number; instant?: boolean; grantsPowerCharge?: boolean;
}): BeltProfile {
  const charm = event === 'cold-hit' || event === 'frozen';
  const duration = base.duration * (1 + (mods.increasedDuration ?? 0) / 100) * (charm ? 1 + quality / 100 : 1);
  const amount = (base.life ?? base.mana ?? 0) * (100 + quality) * (100 - (mods.reducedRecovery ?? 0)) / 10000;
  return {
    event, duration: mods.instant ? 0 : Math.round(duration * 10) / 10,
    cost: event === 'constant' ? 0 : Math.floor(base.cost * (100 - (mods.reducedCost ?? 0)) / 100),
    capacity: Math.floor(base.charges * (100 + (mods.increasedCapacity ?? 0)) / 100),
    ...(amount ? { recovery: { pool: base.life ? 'Life' : 'Mana', amount } } : {}),
    ...(mods.grantsPowerCharge ? {grantsPowerCharge: true} : {}),
  };
}

/** One event, one activation at most. The caller owns elapsed time and charge state. */
export function activateBeltItem(profile: BeltProfile, event: BeltEvent, charges: number) {
  if (!Number.isSafeInteger(charges) || charges < 0 || charges > profile.capacity)
    return { active: false, reason: 'Invalid charge count.' } as const;
  if (event !== profile.event) return { active: false, reason: 'Trigger did not occur.' } as const;
  if (charges < profile.cost) return { active: false, reason: 'Insufficient charges.' } as const;
  return { active: true, remaining: charges - profile.cost, duration: profile.duration,
    recovery: profile.recovery, powerChargesGranted: profile.grantsPowerCharge ? 1 : 0 } as const;
}
