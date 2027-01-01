import { calculatePoe2 } from './engine.ts';
import type { Poe2CalculationInput, Poe2CalculationResult } from './model.ts';

/** Identity and limits for the sole independent production calculation engine. */
export interface Poe2CalculationProvider {
  readonly id: 'companion-subset';
  readonly version: 2;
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
  version: 2,
  reference: 'PathOfBuildingCommunity/PathOfBuilding-PoE2@v0.26.0',
  mode: 'independent-typescript',
  parity: 'selected-reference-cases-only',
  implemented: Object.freeze([
    'Class-base attributes, level progression, Strength-based Life, and Intelligence-based Mana',
    'Source-attributed modifier stacking and equipment-local armour, evasion, Energy Shield, and weapon damage',
    'Equipment and gem requirement status with self-contribution uncertainty',
    'Capped player resistances and physical Armour mitigation for explicit hits',
    'Directional attack hit chance from explicit attacker Accuracy and target Evasion',
    'Exact selected gem level/stat-set hit damage, activation speed, critical expectation, and five-type breakdowns',
    'Enabled active-set persistent skill Spirit reservations from exact gem levels',
  ]),
  externallyCompared: Object.freeze([
    'Life', 'Mana', 'Spirit', 'EnergyShield', 'Armour', 'Evasion',
    'FireResist', 'ColdResist', 'LightningResist', 'ChaosResist',
  ]),
  limitations: Object.freeze([
    'Partial mechanical subset; full Path of Building parity is not claimed.',
    'Unsupported or unresolved effects remain explicit diagnostics.',
    'Missing target evasion, enemy resistance, critical chance, or critical multiplier blocks fully comparable offence.',
    'Damage over time is limited to the initial supported Contagion debuff. No combined Decay, spread or sustained damage is inferred.',
    'Ailment, trigger, conversion, penetration, recovery and minion coverage is partial.',
  ]),
});

/** Runs POE Companion's independent TypeScript engine and labels its coverage. */
export function evaluatePoe2(input: Poe2CalculationInput): Poe2ProviderEvaluation {
  return { result: calculatePoe2(input), provider: poe2CalculationProvider };
}
