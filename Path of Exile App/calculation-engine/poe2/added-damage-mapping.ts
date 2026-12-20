import type { Poe2DamageType, Poe2Modifier } from './model.ts';

export interface Poe2RolledStat {
  readonly id: string;
  readonly value: number;
}

/** Resolve one item's rolled local affix line. Separate lines remain independent. */
export function mapLocalAddedDamageStats(stats: readonly Poe2RolledStat[]): {
  ranges: Partial<Record<Poe2DamageType, { min: number; max: number }>>;
  consumed: number[];
} {
  const ranges: Partial<Record<Poe2DamageType, { min: number; max: number }>> = {};
  const consumed: number[] = [];
  for (const type of ['physical', 'fire', 'cold', 'lightning', 'chaos'] as const) {
    const minimum = stats.flatMap((stat, index) =>
      stat.id === `local_minimum_added_${type}_damage` ? [index] : []);
    const maximum = stats.flatMap((stat, index) =>
      stat.id === `local_maximum_added_${type}_damage` ? [index] : []);
    if (minimum.length !== 1 || maximum.length !== 1) continue;
    const min = stats[minimum[0]!]!.value;
    const max = stats[maximum[0]!]!.value;
    if (!Number.isFinite(min) || !Number.isFinite(max) || min < 0 || max < min) continue;
    ranges[type] = { min, max };
    consumed.push(minimum[0]!, maximum[0]!);
  }
  return { ranges, consumed };
}

/** Map complete, unconditional endpoint pairs from one source line. */
export function mapAddedDamageStats(stats: readonly Poe2RolledStat[], sourceId: string): {
  modifiers: Poe2Modifier[];
  consumed: number[];
} {
  const pairs = new Map<string, {
    type: Poe2DamageType;
    recipient: string;
    minimum: number[];
    maximum: number[];
  }>();
  for (const [index, stat] of stats.entries()) {
    const match = /^(global|spell|attack|spell_and_attack)_(minimum|maximum)_added_(physical|fire|cold|lightning|chaos)_damage$/.exec(stat.id);
    if (!match || !Number.isFinite(stat.value) || stat.value < 0) continue;
    const key = `${match[1]}:${match[3]}`;
    const pair = pairs.get(key) ?? { type: match[3] as Poe2DamageType,
      recipient: match[1]!, minimum: [], maximum: [] };
    (match[2] === 'minimum' ? pair.minimum : pair.maximum).push(index);
    pairs.set(key, pair);
  }
  const modifiers: Poe2Modifier[] = [];
  const consumed: number[] = [];
  for (const [key, pair] of pairs) {
    // A missing or ambiguous endpoint cannot establish the added range.
    if (pair.minimum.length !== 1 || pair.maximum.length !== 1) continue;
    const minIndex = pair.minimum[0]!;
    const maxIndex = pair.maximum[0]!;
    const min = stats[minIndex]!.value;
    const max = stats[maxIndex]!.value;
    if (max < min) continue;
    const kinds = pair.recipient === 'spell_and_attack' ? ['spell', 'attack'] as const
      : pair.recipient === 'global' ? [undefined] : [pair.recipient as 'spell' | 'attack'];
    for (const skillKind of kinds) {
      modifiers.push({ id: `${sourceId}:${key}:${skillKind ?? 'global'}`,
        stat: `${pair.type}Damage`, kind: 'BASE', value: 0, scope: 'global',
        damageRange: { min, max }, ...(skillKind ? { skillKind } : {}) });
    }
    consumed.push(minIndex, maxIndex);
  }
  return { modifiers, consumed };
}
