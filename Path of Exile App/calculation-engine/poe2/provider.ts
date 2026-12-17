import { calculatePoe2 } from './engine.ts';
import type { Poe2CalculationInput, Poe2CalculationResult } from './model.ts';

/** Provider identity makes the limited local fallback explicit to every caller. */
export interface Poe2CalculationProvider {
  readonly id: 'companion-subset';
  readonly version: 1;
  readonly reference: 'PathOfBuildingCommunity/PathOfBuilding-PoE2@v0.26.0';
  readonly mode: 'limited-typescript-fallback';
  readonly parity: 'defence-primitives-only';
}

export interface Poe2ProviderEvaluation {
  readonly result: Poe2CalculationResult;
  readonly provider: Poe2CalculationProvider;
}

export const poe2CalculationProvider: Poe2CalculationProvider = Object.freeze({
  id: 'companion-subset',
  version: 1,
  reference: 'PathOfBuildingCommunity/PathOfBuilding-PoE2@v0.26.0',
  mode: 'limited-typescript-fallback',
  parity: 'defence-primitives-only',
});

/** Runs the current partial engine and labels its provenance and parity limits. */
export function evaluatePoe2(input: Poe2CalculationInput): Poe2ProviderEvaluation {
  return { result: calculatePoe2(input), provider: poe2CalculationProvider };
}
