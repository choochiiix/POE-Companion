import type { Poe2Modifier } from './model.ts';

/** Non-Minion efficiency is a more/less multiplier on the efficiency factor. */
export function mapReservationScope(text: string, id: string): Poe2Modifier[] | undefined {
  const line = text.trim().replace(/\[([^\]|]+)(?:\|([^\]]+))?\]/g,
    (_match, key: string, display: string | undefined) => display ?? key)
    .replace(/[.,;]+$/, '').replace(/\s+/g, ' ');
  const match = /^Non-Minion Skills have (\d+(?:\.\d+)?)% (more|less) Reservation Efficiency$/i.exec(line);
  if (!match || (match[2]!.toLowerCase() === 'less' && Number(match[1]) > 100)) return undefined;
  return [{ id, stat: 'nonMinionReservationEfficiency', kind: 'MORE',
    value: Number(match[1]) * (match[2]!.toLowerCase() === 'less' ? -1 : 1) }];
}
