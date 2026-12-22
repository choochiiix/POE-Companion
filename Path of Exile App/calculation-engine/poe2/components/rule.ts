/** A source coordinate always refers to one actual selected component. */
export type Section = 'static' | 'level' | 'quality' | 'alternate-quality';
export interface ComponentSource {
  readonly gemId: string;
  readonly gemType: 'active' | 'support' | 'spirit';
  readonly definitionId: string;
  readonly setId: string;
  readonly types: readonly string[];
  readonly level: number;
  readonly quality: number;
  readonly section: Section;
  readonly index: number;
  readonly ids: readonly string[];
  readonly text: string;
  /** Ordered, positional, pre-scaling source values. Never parse display text for numbers. */
  readonly raw: readonly number[];
  /** Same order, with quality coefficients scaled and truncated toward zero. */
  readonly values: readonly number[];
  /** Exact other static or level values on this stat set. Missing or conflicting values are absent. */
  readonly base: Readonly<Record<string, number | undefined>>;
}

export interface Parameter {
  readonly label: string;
  readonly min: number;
  readonly max: number;
  readonly integer: boolean;
}

export interface Equation {
  /** Stable operation name, e.g. 'increased', 'gain', 'charge-cap'. */
  readonly operation: string;
  /** Actor/metric and condition. The user confirms the condition before applying the term. */
  readonly scope: string;
  /** Explain the math, units and rounding. */
  readonly formula: string;
  readonly inputs: readonly Parameter[];
  /** One label including units for each returned value. */
  readonly outputs: readonly string[];
  /** Called only after all inputs have been validated. Return undefined for impossible combinations. */
  readonly run: (...values: number[]) => readonly number[] | undefined;
}
export type ComponentResolver = (source: ComponentSource) => Equation | undefined;

export function amount(label: string, min = 0, max = Number.MAX_SAFE_INTEGER): Parameter {
  return { label, min, max, integer: false };
}
export function count(label: string, min = 0, max = Number.MAX_SAFE_INTEGER): Parameter {
  return { label, min, max, integer: true };
}

export function equation(
  operation: string,
  scope: string,
  formula: string,
  inputs: readonly Parameter[],
  outputs: readonly string[],
  run: Equation['run'],
): Equation {
  return { operation, scope, formula, inputs, outputs, run };
}

/** One independent more/less factor on its eligible subtotal. */
export function more(scope: string, percent: number, unit: string): Equation | undefined {
  if (!Number.isFinite(percent) || percent < -100) return;
  return equation(
    'more',
    scope,
    'Eligible subtotal × (1 + ' + percent + ' / 100), before rounding',
    [amount('Eligible subtotal (' + unit + ')')],
    ['Modified subtotal (' + unit + ')'],
    (value) => [(value * (100 + percent)) / 100],
  );
}

/** One term in a shared increased/reduced pool. A negative total requires a stat-specific rule. */
export function increased(scope: string, percent: number, unit: string): Equation | undefined {
  if (!Number.isFinite(percent)) return;
  return equation(
    'increased',
    scope,
    'Base × (1 + (other increases + ' + percent + ') / 100), before rounding',
    [amount('Base (' + unit + ')'), amount('Other net increases (%)', -Number.MAX_SAFE_INTEGER)],
    ['Net increase (%)', 'Modified subtotal (' + unit + ')'],
    (value, other) =>
      other + percent >= -100
        ? [other + percent, (value * (100 + other + percent)) / 100]
        : undefined,
  );
}

export function evaluateEquation(
  rule: Equation,
  inputs: readonly number[],
): readonly number[] | undefined {
  if (
    !Array.isArray(inputs) ||
    rule.inputs.length !== inputs.length ||
    rule.inputs.some(({ min, max, integer }, index) => {
      const x = inputs[index];
      return (
        x === undefined ||
        !Number.isFinite(min) ||
        !Number.isFinite(max) ||
        !Number.isFinite(x) ||
        x < min ||
        x > max ||
        (integer && !Number.isSafeInteger(x))
      );
    })
  )
    return;
  const output = rule.run(...inputs);
  if (!Array.isArray(output) || !output.length || output.length !== rule.outputs.length) return;
  for (const n of output) if (!Number.isFinite(n) || Math.abs(n) > Number.MAX_SAFE_INTEGER) return;
  return output;
}
