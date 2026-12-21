import type { Poe2Modifier } from './model.ts';

/** The two clauses jointly enable excess attack hit chance and its crit bonus. */
export function mapExcessHitCriticalChance(text: string, id: string): Poe2Modifier | undefined {
  const plain = text.replace(/\[([^\]|]+)(?:\|([^\]]+))?\]/g,
    (_, key: string, display: string | undefined) => display ?? key).replace(/\s+/g, ' ').trim().replace(/[.,;]+$/, '');
  const match = /^Chance to Hit with Attacks can exceed 100% Gain additional Critical Hit Chance equal to (\d+(?:\.\d+)?)% of excess chance to Hit with Attacks$/i.exec(plain);
  const value = match ? Number(match[1]) : NaN;
  return Number.isFinite(value) && value >= 0 && value <= 100
    ? { id, stat: 'excessAttackHitCriticalChance', kind: 'BASE', value, scope: 'global' } : undefined;
}
