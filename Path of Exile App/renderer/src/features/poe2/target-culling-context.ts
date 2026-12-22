export type TargetCullingChoice = 'unknown' | 'yes' | 'no';

export function targetCullingChoice(value: boolean | undefined): TargetCullingChoice {
  return value === true ? 'yes' : value === false ? 'no' : 'unknown';
}

/** Reject invalid UI or stored values by leaving the encounter state unknown. */
export function parseTargetCullingChoice(value: unknown): boolean | undefined {
  return value === 'yes' ? true : value === 'no' ? false : undefined;
}

export function validateTargetCullingContext(value: unknown): boolean | undefined {
  return typeof value === 'boolean' ? value : undefined;
}

/** The chain topology is unknown unless explicitly supplied. */
export const validateNoOtherTargetsContext = validateTargetCullingContext;
