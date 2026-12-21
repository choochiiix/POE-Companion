import type { Poe2Modifier } from './model.ts';

/** Exact PoB2 Spirit flags. Equipment suppression retains percentage modifiers. */
export function mapSpiritSourceFlag(text: string, id: string): Poe2Modifier[] | undefined {
  const line = text.trim().replace(/\[([^\]|]+)(?:\|([^\]]+))?\]/g,
    (_match, key: string, display: string | undefined) => display ?? key)
    .replace(/[.,;]+$/, '').replace(/\s+/g, ' ');
  if (/^Cannot gain Spirit from Equipment$/i.test(line))
    return [{ id, stat: 'cannotGainSpiritFromEquipment', kind: 'BASE', value: 1 }];
  if (/^You have no Spirit$/i.test(line))
    return [{ id, stat: 'noSpiritOverride', kind: 'BASE', value: 1 }];
  return undefined;
}
