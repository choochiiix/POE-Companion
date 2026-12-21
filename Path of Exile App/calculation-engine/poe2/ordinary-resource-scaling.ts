import type { Poe2Modifier } from './model.ts';

/** Life is a root resource. These targets cannot feed back into maximum Life. */
export function mapOrdinaryResourceScaling(text: string, id: string): Poe2Modifier[] | undefined {
  const line = text.trim().replace(/\[([^\]|]+)(?:\|([^\]]+))?\]/g,
    (_match, key: string, display: string | undefined) => display ?? key)
    .replace(/[.,;]+$/, '').replace(/\s+/g, ' ');
  const match = /^([+-]?\d+) to Maximum (Energy Shield|Mana|Spirit) per (\d+) Maximum Life$/i.exec(line);
  if (!match || Number(match[3]) <= 0) return undefined;
  const stat = match[2]!.toLowerCase() === 'energy shield' ? 'energyShield'
    : match[2]!.toLowerCase() === 'mana' ? 'mana' : 'spirit';
  return [{ id, stat, kind: 'BASE', value: Number(match[1]),
    perResource: { resource: 'life', divisor: Number(match[3]) } }];
}
