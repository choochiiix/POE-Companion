/** A single Bell. Inputs are observed events, never assumed attack speed or uptime. */
export function bellSequence(input: {
  adept: boolean;
  master: boolean;
  switched: boolean;
  strikes: number;
  otherAttackHits: number;
  extraComboEvents: number;
  rechargeDelayMs: number;
  hitTimesMs: number[];
}) {
  const { strikes, otherAttackHits, extraComboEvents, rechargeDelayMs, hitTimesMs } = input;
  if (![strikes, otherAttackHits, extraComboEvents, rechargeDelayMs].every(n =>
    Number.isSafeInteger(n) && n >= 0 && n <= 60000) ||
    extraComboEvents > strikes + otherAttackHits || hitTimesMs.length > 100 ||
    hitTimesMs.some((ms, i) => !Number.isSafeInteger(ms) || ms < 0 || ms > 60000 ||
      (i > 0 && ms < hitTimesMs[i - 1]!))) return;
  const qualifying = strikes + (input.master ? otherAttackHits : 0);
  // Only count explicitly reported bonus outcomes. Do not roll a chance or
  // apply the additional Combo recursively to another additional Combo.
  const earned = Math.min(4, qualifying * (input.adept ? 2 : 1) + extraComboEvents);
  const combo = input.switched && !input.master ? 0 : earned;
  const placed = combo === 4;
  const delayCut = placed && input.adept ? Math.min(rechargeDelayMs, 4 * 200) : 0;
  let hits = 0, nextTrigger = 0;
  const events = hitTimesMs.map(ms => {
    if (!placed) return { ms, reason: 'Insufficient Combo' };
    if (hits >= 10) return { ms, reason: 'Bell destroyed' };
    if (ms >= 6000) return { ms, reason: 'Bell expired' };
    hits++;
    if (ms < nextTrigger) return { ms, reason: 'Shockwave on cooldown' };
    nextTrigger = ms + 300;
    return { ms, hit: hits, reason: 'Shockwave' };
  });
  return { earned, combo, placed, delayCut, remainingDelay: rechargeDelayMs - delayCut, hits, events };
}
