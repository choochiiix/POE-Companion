import type { Item, RolledModifier } from './engine.ts';

export const extraCraftRune = 'Metadata/Items/SoulCores/RuneWarpingAdditionalCraftedMod';
export const extraSuffixRune = 'Metadata/Items/SoulCores/RuneWarpingAdditionalSuffix';

export function isCrafted(mod: RolledModifier) {
  return mod.origin === 'essence' || mod.origin === 'emotion' ||
    (mod.origin === 'artifice' && !!mod.sourceId?.startsWith('Metadata/Items/Currency/CurrencyVerisiumAlloy'));
}
export function craftLimit(item: Item) {
  return 1 + Number(item.sockets.some(s => s?.id === extraCraftRune));
}
export function suffixBonus(item: Item) {
  return Number((item.rarity === 'rare' || item.rarity === 'magic') &&
    item.sockets.some(s => s?.id === extraSuffixRune));
}

/** The legacy pointer denotes the most recently added, still present crafted modifier. */
export function reconcileCrafts(item: Item): Item {
  const crafted = item.modifiers.filter(isCrafted);
  const latest = crafted.at(-1)?.id;
  const removeRetention = !!item.retainedCrafts && (crafted.length < 2 || craftLimit(item) > 1);
  if (item.craftedId === latest && !removeRetention) return item;
  const { craftedId: _id, retainedCrafts, ...rest } = item;
  return { ...rest, ...(latest && { craftedId: latest }),
    ...(!removeRetention && retainedCrafts && { retainedCrafts }) };
}

export function validCrafts(item: Item): string | null {
  const rows = item.modifiers.filter(isCrafted);
  const retained = item.retainedCrafts;
  if (retained !== undefined && (!Array.isArray(retained) || retained.length !== 2 || rows.length !== 2 ||
      item.rarity !== 'rare' || !item.sockets.length || craftLimit(item) > 1 ||
      !rows.every((m, i) => m.id === retained[i])))
    return 'The retained Astrid modifiers do not match the original two crafted rolls.';
  if (rows.length > craftLimit(item) && !retained) return 'Too many crafted modifiers on this item.';
  if (item.craftedId !== rows.at(-1)?.id)
    return 'The crafted modifier is missing its source.';
  return null;
}
