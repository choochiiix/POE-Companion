import type { Poe2Modifier } from './model.ts';

/** Body-armour rating scaling granted by the Runeforging target. */
export function mapRuneforgingWard(text: string, id: string): Poe2Modifier[] | undefined {
  const line = text.trim().replace(/\[([^\]|]+)(?:\|([^\]]+))?\]/g,
    (_, key: string, display?: string) => display ?? key)
    .replace(/^•\s*/, '').replace(/\s+/g, ' ');
  const armour = /^\+1 to maximum Runic Ward per 5 Armour and Evasion on Equipped Body Armour$/i.test(line);
  const shield = /^\+2 to maximum Runic Ward per 5 Energy Shield on Equipped Body Armour$/i.test(line);
  if (!armour && !shield) return undefined;
  return [{ id, stat: 'ward', kind: 'BASE', value: armour ? 1 : 2,
    perEquippedDefence: { itemClass: 'Body Armour', divisor: 5,
      pools: armour ? ['armour', 'evasion'] : ['energyShield'] } }];
}
