import type { Poe2Modifier } from './model.ts';

/** Base player stats derived from the locally resolved equipped item rating. */
export function mapOrdinaryItemScaling(text: string, id: string): Poe2Modifier[] | undefined {
  const line = text.trim().replace(/\[([^\]|]+)(?:\|([^\]]+))?\]/g,
    (_match, key: string, display: string | undefined) => display ?? key)
    .replace(/[.,;]+$/, '').replace(/\s+/g, ' ');
  const spirit = /^\+?(\d+) to Spirit for every (\d+) (Item Energy Shield|Evasion Rating) on Equipped Body Armour$/i.exec(line);
  if (spirit && Number(spirit[2]) > 0) {
    return [{ id, stat: 'spirit', kind: 'BASE', value: Number(spirit[1]),
      perEquippedDefence: { itemClass: 'Body Armour', divisor: Number(spirit[2]),
        pools: [spirit[3]!.toLowerCase() === 'item energy shield' ? 'energyShield' : 'evasion'] } }];
  }
  const life = /^Gain additional maximum Life equal to (\d+)% of the Item Energy Shield on Equipped Body Armour$/i.exec(line);
  if (life) {
    // PercentStat in PoB2 multiplies the item rating before rounding up.
    const scale = { itemClass: 'Body Armour' as const, divisor: 1,
      pools: ['energyShield'] as const, percent: Number(life[1]) };
    return [{ id, stat: 'life', kind: 'BASE', value: 1, perEquippedDefence: scale }];
  }
  return undefined;
}
