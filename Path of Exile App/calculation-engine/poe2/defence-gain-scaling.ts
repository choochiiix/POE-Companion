import type { Poe2Modifier } from './model.ts';

/** Only the one-way Evasion-to-Armour gain is supported. */
export function mapDefenceGainScaling(text: string, id: string): Poe2Modifier[] | undefined {
  const line = text.trim().replace(/\[([^\]|]+)(?:\|([^\]]+))?\]/g,
    (_match, key: string, display: string | undefined) => display ?? key)
    .replace(/[.,;]+$/, '').replace(/\s+/g, ' ');
  const match = /^Gain (\d+(?:\.\d+)?)% of Evasion Rating as extra Armour$/i.exec(line);
  return match ? [{ id, stat: 'evasionGainAsArmour', kind: 'BASE', value: Number(match[1]) }] : undefined;
}
