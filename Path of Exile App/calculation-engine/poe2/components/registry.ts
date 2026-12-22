import {
  evaluateEquation,
  type ComponentResolver,
  type ComponentSource,
  type Equation,
} from './rule.ts';
import { resolveComponent as status } from './status.ts';
import { resolveComponent as actors } from './actors.ts';
import { resolveComponent as ailment } from './ailment.ts';
import { resolveComponent as events } from './events.ts';
import { resolveComponent as sequences } from './sequences.ts';
import { resolveComponent as triggers } from './triggers.ts';
import { resolveComponent as benefits } from './benefits.ts';
import { resolveComponent as exchange } from './exchange.ts';
import { resolveComponent as impact } from './impact.ts';
import { resolveComponent as limits } from './limits.ts';
import { resolveComponent as resource } from './resource.ts';
import { resolveComponent as tempo } from './tempo.ts';
import { resolveComponent as timing } from './timing.ts';
import { resolveComponent as trajectories } from './trajectories.ts';

// These operations use the selected stat as a complete rate, threshold or
// multiplier. Adding a second "more" factor would compound it incorrectly.
// Other operations intentionally expose a delta, request the prior value,
// or already combine the columns in their own unit-specific calculations.
const usesLevelAndQuality = new Set([
  'actor-cap',
  'actor-count-per-use',
  'additional-remnant-chance',
  'additional-ward-spent',
  'barrier-capacity-from-defences',
  'block-distance',
  'blood-loss-from-physical-hit',
  'blood-tendril-target-cap',
  'chance-per-event',
  'circle-projectile-count',
  'conditional-additional-bolts',
  'conditional-more-area',
  'cooldown-recovery-increase',
  'critical-damage-bonus-addition',
  'culling-presence-time-gate',
  'damage-transfer',
  'distance-limit',
  'effective-pierce-count',
  'elemental-damage-per-power-charge',
  'empowered-attack-count',
  'eviscerate-flickers-per-frenzy-charge',
  'expected-additional-power-charge-on-cull',
  'fire-damage-from-minion-life',
  'fixed-mana-leech',
  'floating-sword-cap',
  'follow-up-hit-count',
  'fragment-count',
  'glory-per-ailment',
  'grim-remnant-storage',
  'guard-from-life-per-jade',
  'heat-cap',
  'increased',
  'increased-resource-regeneration-per-intelligence-mote',
  'mark-nearby-enemy-increased',
  'minion-life-sacrifice-chaos-hit',
  'more',
  'more-and-threshold',
  'more-by-distance',
  'more-per-count',
  'more-per-extracted-impale',
  'more-per-stage',
  'per-count-more-factor',
  'pin-effective-damage',
  'power-charge-chance-per-monster-power',
  'rage-per-attack-hit',
  'rage-per-enemy-power',
  'rage-per-remnant',
  'remaining-capacity',
  'remnant-chance-per-monster-power',
  'remnant-recovery',
  'remnant-spawn-chance',
  'resistance-change',
  'runic-ward-from-sacrificed-life',
  'ruptured-bleeding-from-hit',
  'shearing-empowered-attack-count',
  'sirens-scales-flat-hit-damage',
  'squire-attribute-grant',
  'stack-limit-capacity',
  'stage-cap',
  'surpassing-remnant-count',
  'trigger-probability',
]);

function withSelectedLevel(resolve: ComponentResolver): ComponentResolver {
  return (source) => {
    const term = resolve(source);
    if (!term || !source.section.endsWith('quality') || !usesLevelAndQuality.has(term.operation)) {
      return term;
    }
    const sums: string[] = [];
    const values = source.ids.map((id, i) => {
      const base = source.base[id];
      const adjustment = source.values[i]!;
      if (base === undefined) return adjustment;
      const total = base + adjustment;
      sums.push(base + (adjustment < 0 ? ' − ' : ' + ') + Math.abs(adjustment) + ' = ' + total);
      return total;
    });
    if (!sums.length) return term;
    if (!values.every(Number.isSafeInteger)) return;
    const combined = resolve({ ...source, values });
    if (combined?.operation !== term.operation) return;
    return {
      ...combined,
      formula: 'Level and quality in source units · ' + sums.join(', ') + '. ' + combined.formula,
    };
  };
}

export const resolvers: Readonly<Record<string, ComponentResolver>> = {
  actors: withSelectedLevel(actors),
  ailment: withSelectedLevel(ailment),
  benefits,
  status,
  triggers,
  sequences,
  events,
  exchange,
  impact: withSelectedLevel(impact),
  limits: withSelectedLevel(limits),
  resource: withSelectedLevel(resource),
  tempo: withSelectedLevel(tempo),
  timing,
  trajectories: withSelectedLevel(trajectories),
};

export interface ComponentCalculation {
  readonly source: ComponentSource;
  readonly domain: string;
  readonly equation: Equation;
}

export function matchComponent(source: ComponentSource): ComponentCalculation | undefined {
  if (
    !source.ids.length ||
    source.ids.length !== source.values.length ||
    source.ids.length !== source.raw.length ||
    new Set(source.ids).size !== source.ids.length ||
    !Array.from(source.ids).every((id) => typeof id === 'string' && id.length > 0) ||
    !Array.from(source.raw).every(Number.isSafeInteger) ||
    !Array.from(source.values).every(Number.isSafeInteger)
  )
    return;
  let selected: ComponentCalculation | undefined;
  for (const [domain, resolve] of Object.entries(resolvers)) {
    const equation = resolve(source);
    if (!equation) continue;
    // Fail closed on a collision. The offline check diagnoses both rule owners.
    if (selected) return;
    selected = { source, domain, equation };
  }
  return selected;
}

export type ComponentResult =
  | { state: 'unconfirmed' | 'inactive' | 'invalid' }
  | { state: 'calculated'; values: readonly number[] };

/** An isolated component never upgrades a whole-build comparison by itself. */
export function evaluateComponent(
  calculation: ComponentCalculation,
  applies: boolean | undefined,
  inputs: readonly number[],
): ComponentResult {
  if (applies === false) return { state: 'inactive' };
  if (applies !== true) return { state: 'unconfirmed' };
  const values = evaluateEquation(calculation.equation, inputs);
  return values ? { state: 'calculated', values } : { state: 'invalid' };
}
