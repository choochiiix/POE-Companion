import type { Poe2CalculationInput } from './model.ts';
import { poe2Rules } from './rules.ts';

/**
 * Small executable reference cases for the separately versioned PoE2 rules.
 * Expected values are hand-derived from the documented formulas and are not a
 * claim that a whole build matches Path of Building.
 */
export const poe2ReferenceFixtures: readonly {
  readonly id: string;
  readonly input: Poe2CalculationInput;
  readonly expected: { readonly armourReduction?: number; readonly fireResistance?: number; readonly dps?: number };
}[] = [
  {
    id: 'armour-hit-1000-vs-100',
    input: {
      version: 1,
      ruleset: poe2Rules.id,
      sources: [],
      pools: { life: 1000, armour: 1000 },
      incomingHit: { damage: { physical: 100 } },
    },
    expected: { armourReduction: 50 },
  },
  {
    id: 'fire-resistance-caps-at-base-maximum',
    input: {
      version: 1,
      ruleset: poe2Rules.id,
      sources: [{
        id: 'fixture:gear', kind: 'equipment', modifiers: [
          { id: 'fire-resistance', stat: 'fireResistance', kind: 'BASE', value: 100 },
        ],
      }],
      pools: { life: 1000 },
    },
    expected: { fireResistance: 75 },
  },
  {
    id: 'single-skill-increased-more-speed-and-crit',
    input: {
      version: 1,
      ruleset: poe2Rules.id,
      sources: [{
        id: 'fixture:tree', kind: 'passive', modifiers: [
          { id: 'global-damage', stat: 'damage', kind: 'INC', value: 50 },
          { id: 'fire-more', stat: 'fireDamage', kind: 'MORE', value: 100 },
          { id: 'attack-speed', stat: 'attackSpeed', kind: 'INC', value: 50 },
          { id: 'crit', stat: 'critChance', kind: 'BASE', value: 5 },
        ],
      }],
      pools: { life: 1000 },
      skill: {
        id: 'fixture:skill', kind: 'attack', baseTime: 0.5, baseCritChance: 15,
        critMultiplier: 2, accuracy: 1000, damage: { physical: { min: 10, max: 20 }, fire: { min: 20, max: 30 } },
      },
    },
    expected: { dps: 351 },
  },
];
