import type { Poe2Modifier } from './model.ts';

/** Increased/reduced AccuracyPenalty scales the maximum range penalty. */
export function mapAccuracyPenalty(text: string, id: string): Poe2Modifier[] | undefined {
  const line = text.trim().replace(/\[([^\]|]+)(?:\|([^\]]+))?\]/g,
    (_match, key: string, display: string | undefined) => display ?? key)
    .replace(/[.,;]+$/, '').replace(/\s+/g, ' ');
  const match = /^(\d+(?:\.\d+)?)% (increased|reduced) penalty to Accuracy Rating at range$/i.exec(line);
  if (!match) return undefined;
  return [{ id, stat: 'accuracyPenalty', kind: 'INC',
    value: Number(match[1]) * (match[2]!.toLowerCase() === 'reduced' ? -1 : 1) }];
}
