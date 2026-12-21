import type { Poe2Modifier } from './model.ts';

/** The pinned PoB parser expands this into the three ring slots and amulet. */
export function mapJewelleryBonusEffect(text: string, id: string): Poe2Modifier[] | undefined {
  const line = text.trim().replace(/\[([^\]|]+)(?:\|([^\]]+))?\]/g,
    (_match, key: string, display: string | undefined) => display ?? key)
    .replace(/[.,;]+$/, '').replace(/\s+/g, ' ');
  const match = /^(\d+(?:\.\d+)?)% increased bonuses gained from Equipped Rings and Amulets$/i.exec(line);
  if (!match || !Number.isFinite(Number(match[1]))) return undefined;
  return [{ id, stat: 'jewelleryEffect', kind: 'INC', value: Number(match[1]) }];
}
