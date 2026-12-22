import type { Poe2Modifier } from './model.ts';

/** Non-Minion efficiency is a more/less multiplier on the efficiency factor. */
export function mapReservationScope(text: string, id: string): Poe2Modifier[] | undefined {
  const line = text.trim().replace(/\[([^\]|]+)(?:\|([^\]]+))?\]/g,
    (_match, key: string, display: string | undefined) => display ?? key)
    .replace(/[.,;]+$/, '').replace(/\s+/g, ' ');
  const match = /^Non-Minion Skills have (\d+(?:\.\d+)?)% (more|less) Reservation Efficiency$/i.exec(line);
  if (match && !(match[2]!.toLowerCase() === 'less' && Number(match[1]) > 100)) {
    return [{ id, stat: 'nonMinionReservationEfficiency', kind: 'MORE',
      value: Number(match[1]) * (match[2]!.toLowerCase() === 'less' ? -1 : 1) }];
  }
  const types = { Minion: 'Minion', Companion: 'CreatesCompanion', Herald: 'Herald', Meta: 'Meta' } as const;
  const after = /^(\d+(?:\.\d+)?)% (increased|reduced|more|less) Reservation Efficiency of (non-)?(Minion|Companion|Herald|Meta) Skills$/i.exec(line);
  const before = /^(Minion|Companion|Herald|Meta) Skills have (\d+(?:\.\d+)?)% (increased|reduced|more|less) Reservation Efficiency$/i.exec(line);
  if (!after && !before) return undefined;
  const name = (after?.[4] ?? before?.[1] ?? '').toLowerCase();
  const key = (Object.keys(types) as (keyof typeof types)[]).find(type => type.toLowerCase() === name);
  const direction = (after?.[2] ?? before?.[3] ?? '').toLowerCase();
  const amount = Number(after?.[1] ?? before?.[2]);
  if (!key || (direction === 'less' && amount > 100)) return undefined;
  const more = direction === 'more' || direction === 'less';
  return [{ id, stat: more ? 'scopedReservationEfficiencyMore' : 'reservationEfficiency',
    kind: more ? 'MORE' : 'INC', value: amount * (direction === 'less' || direction === 'reduced' ? -1 : 1),
    reservationSkillType: types[key], ...(after?.[3] ? { reservationSkillTypeNegated: true } : {}) }];
}
