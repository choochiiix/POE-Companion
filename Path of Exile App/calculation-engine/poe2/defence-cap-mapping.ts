import type { Poe2Modifier } from './model.ts';

/** MAX-valued source caps are represented by absolute BASE values. */
export function mapDefenceCap(text: string, id: string): Poe2Modifier[] | undefined {
  const line = text.trim().replace(/\[([^\]|]+)(?:\|([^\]]+))?\]/g,
    (_match, key: string, display: string | undefined) => display ?? key)
    .replace(/[.,;]+$/, '').replace(/\s+/g, ' ');
  const match = /^Maximum (Chance to Evade|Physical Damage Reduction) is (\d+)%$/i.exec(line);
  if (!match || Number(match[2]) > 100) return undefined;
  return [{ id, stat: match[1]!.toLowerCase() === 'chance to evade' ? 'evadeChanceMax' : 'physicalDamageReductionMax',
    kind: 'BASE', value: Number(match[2]) }];
}
