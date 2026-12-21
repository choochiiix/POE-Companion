/**
 * Upfront flat Mana cost only. Follows pinned PoB2 CalcOffence.lua cost pass.
 * Inputs are already scoped to the selected skill. Conversion, reservation
 * becoming cost, percent costs and per-second costs require separate handling.
 */
export interface Poe2UpfrontManaCostInput {
  /** Granted-effect level cost after its resource divisor, before modifiers. */
  readonly base: number;
  readonly baseAddition?: number;
  readonly baseWithoutSupportMultiplier?: number;
  /** Individual support cost multipliers, expressed as factors (120% = 1.2). */
  readonly supportMultipliers?: readonly number[];
  readonly increasedManaCost?: number;
  readonly increasedGenericCost?: number;
  /** Products of individual more/less modifiers, expressed as factors. */
  readonly moreManaCost?: number;
  readonly moreGenericCost?: number;
  /** Combined calcLib.mod for ManaCostEfficiency and CostEfficiency. */
  readonly efficiencyFactor?: number;
  /** Flat BASE ManaCost and Cost additions, applied after efficiency rounding. */
  readonly flatCost?: number;
}

export function calculatePoe2UpfrontManaCost(input: Poe2UpfrontManaCostInput): number | undefined {
  const {
    base, baseAddition = 0, baseWithoutSupportMultiplier = 0,
    supportMultipliers = [], increasedManaCost = 0, increasedGenericCost = 0,
    moreManaCost = 1, moreGenericCost = 1, efficiencyFactor = 1, flatCost = 0,
  } = input;
  const values = [base, baseAddition, baseWithoutSupportMultiplier, increasedManaCost,
    increasedGenericCost, moreManaCost, moreGenericCost, efficiencyFactor, flatCost, ...supportMultipliers];
  if (values.some(value => !Number.isFinite(value)) || base < 0 ||
      moreManaCost < 0 || moreGenericCost < 0 || efficiencyFactor <= 0 ||
      supportMultipliers.some(value => value < 0)) return undefined;
  const multiplier = Math.floor(supportMultipliers.reduce((product, value) => product * value, 1) * 10000) / 10000;
  // The granted cost is rounded to two decimals before base additions.
  const roundedBase = Math.floor(base * 100 + 0.5) / 100;
  let cost = Math.floor((roundedBase + baseAddition) * multiplier + baseWithoutSupportMultiplier);
  const inc = 1 + (increasedManaCost + increasedGenericCost) / 100;
  const directionalRound = (value: number, factor: number) =>
    Math.max(0, factor < 1 ? Math.ceil(value) : Math.floor(value));
  cost = Math.max(0, inc < 1 ? Math.ceil(inc * cost) : Math.floor(inc * cost));
  cost = directionalRound(moreManaCost * cost, moreManaCost);
  cost = directionalRound(moreGenericCost * cost, moreGenericCost);
  cost = Math.floor(cost / efficiencyFactor + 0.5);
  return Math.max(0, cost + flatCost);
}
