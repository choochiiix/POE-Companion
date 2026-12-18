import { calculatePoe2 } from './engine.ts';
import type { Poe2CalculationInput, Poe2CalculationResult } from './model.ts';

/** Provider identity makes the limited local fallback explicit to every caller. */
export interface Poe2CalculationProvider {
  readonly id: 'companion-subset';
  readonly version: 1;
  readonly reference: 'PathOfBuildingCommunity/PathOfBuilding-PoE2@v0.26.0';
  readonly mode: 'independent-typescript';
  readonly parity: 'selected-reference-cases-only';
  readonly implemented: readonly string[];
  readonly externallyCompared: readonly string[];
  readonly limitations: readonly string[];
}

export interface Poe2ProviderEvaluation {
  readonly result: Poe2CalculationResult;
  readonly provider: Poe2CalculationProvider;
}

export const poe2CalculationProvider: Poe2CalculationProvider = Object.freeze({
  id: 'companion-subset',
  version: 1,
  reference: 'PathOfBuildingCommunity/PathOfBuilding-PoE2@v0.26.0',
  mode: 'independent-typescript',
  parity: 'selected-reference-cases-only',
  implemented: Object.freeze([
    'Selected resource and resistance totals',
    'Physical armour mitigation for an incoming hit',
    'Attack hit chance from supplied accuracy and evasion',
    'Selected hit-based damage, speed, and critical calculations',
  ]),
  externallyCompared: Object.freeze(['Armour mitigation', 'Attack hit chance']),
  limitations: Object.freeze([
    'Partial mechanical subset; full Path of Building parity is not claimed.',
    'Unsupported or unresolved effects remain explicit diagnostics.',
    'Damage over time, ailments, triggers, and broad minion mechanics are outside this provider coverage.',
  ]),
});

/** Runs POE Companion's independent TypeScript engine and labels its coverage. */
export function evaluatePoe2(input: Poe2CalculationInput): Poe2ProviderEvaluation {
  return { result: calculatePoe2(input), provider: poe2CalculationProvider };
}
