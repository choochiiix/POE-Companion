/** Pinned CalcOffence rounds a single stored use to the next server tick.
 * Multiple stored uses retain the unrounded recharge duration. Data.lua
 * sets the tick duration to 0.033 seconds. */
export function effectivePoe2CooldownSeconds(baseSeconds: number, storedUses: number, increasedRecovery: number): number {
  const cooldown = baseSeconds / (1 + increasedRecovery / 100);
  const ticksPerSecond = 1 / 0.033;
  return storedUses > 1 ? cooldown : Math.ceil(cooldown * ticksPerSecond) / ticksPerSecond;
}
