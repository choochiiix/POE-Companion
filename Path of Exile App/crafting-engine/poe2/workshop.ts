import {
  CURRENCIES, hasVariableImplicit, rollImplicits, applyCurrency, canApply, chooseMod, definition, eligibleModsForCurrency, rollModifier,
  type Currency, type Engine, type Item, type Rng, type ApplyResult,
} from './engine.ts';
import { essenceNames, canApplyEssence, applyEssence } from './essences.ts';
import { qualityNames, canApplyQuality, applyQuality } from './quality.ts';

export const fracture = 'Fracturing Orb';
export const omenTargets = new Map<string, Currency>();
for (const [name, target] of Object.entries({
  Alchemy: 'alchemy', Coronation: 'regal', Exaltation: 'exalted', Erasure: 'chaos', Annulment: 'annulment',
} as const)) {
  for (const side of ['Sinistral', 'Dextral']) omenTargets.set('Omen of ' + side + ' ' + name, target);
}
omenTargets.set('Omen of Greater Exaltation', 'exalted');
omenTargets.set('Omen of Greater Annulment', 'annulment');
omenTargets.set('Omen of the Blessed', 'divine');
omenTargets.set('Omen of Whittling', 'chaos');
omenTargets.set('Omen of Homogenising Coronation', 'regal');
omenTargets.set('Omen of Homogenising Exaltation', 'exalted');

export const orbName = (id: string) => CURRENCIES.find(row => row.id === id)?.name ?? id;
export const matchesOmen = (id: string, omen: string) =>
  omenTargets.has(omen) && id.replace(/^(greater|perfect)-/, '') === omenTargets.get(omen);

function removable(engine: Engine, item: Item, omen: string) {
  const side = omen.includes('Sinistral') ? 'prefix' : omen.includes('Dextral') ? 'suffix' : null;
  const rows = item.modifiers.filter(row => row.id !== item.fracturedId &&
    (!side || definition(engine, row.id).affixType === side));
  if (omen !== 'Omen of Whittling') return rows;
  const level = (id: string) => engine.requiredItemLevelById.get(id) ??
    definition(engine, id).levelRange?.min ?? definition(engine, id).requiredLevel ?? Infinity;
  const lowest = Math.min(...rows.map(row => level(row.id)));
  return Number.isFinite(lowest) ? rows.filter(row => level(row.id) === lowest) : [];
}

// Preview with no RNG. A failed sequence is rolled back by CraftSession.
function targeted(engine: Engine, item: Item, id: Currency, omen: string, rng?: Rng): ApplyResult {
  const family = omenTargets.get(omen);
  const twice = omen.includes('Greater');
  const reject = (reason: string): ApplyResult => ({ok: false, reason});
  if (family === 'divine') {
    if (!hasVariableImplicit(item)) return reject('There is no variable implicit modifier to reroll.');
    return { ok: true, item: rng ? rollImplicits(item, rng) : item };
  }
  let result = item;
  if (family === 'annulment' || family === 'chaos') {
    const rows = removable(engine, item, omen);
    const count = twice ? 2 : 1;
    if (rows.length < count) return reject('Too few removable modifiers for this Omen.');
    if (!rng) return {ok: true, item};
    const removed = new Set<typeof rows[number]>();
    for (let i = 0; i < count; i++) removed.add(rows.splice(Math.floor(rng.next() * rows.length), 1)[0]!);
    result = { ...item, modifiers: item.modifiers.filter(row => !removed.has(row)) };
    if (family === 'annulment') return {ok: true, item: result};
  }
  if (family === 'regal') result = { ...item, rarity: 'rare' };
  if (family === 'alchemy') result = { ...item, rarity: 'rare', modifiers: [] };
  const tags = new Set(item.modifiers.flatMap(row => definition(engine, row.id).tags));
  const side = omen.includes('Sinistral') ? 'prefix' : omen.includes('Dextral') ? 'suffix' : null;
  const count = family === 'alchemy' ? 4 : twice ? 2 : 1;
  const cap = item.base.itemClass === 'Jewel' ? 2 : 3;
  for (let i = 0; i < count; i++) {
    const expected = family === 'alchemy' && i >= cap ? (side === 'prefix' ? 'suffix' : 'prefix') : side;
    const pool = eligibleModsForCurrency(engine, result, id).map(row => row.mod).filter(mod =>
      (family === 'chaos' || !expected || mod.affixType === expected) &&
      (!omen.includes('Homogenising') || mod.tags.some(tag => tags.has(tag))));
    if (!pool.length) return reject('No eligible modifier matches this Omen and item level.');
    if (!rng) {
      if (twice && (item.modifiers.length + 2 > cap * 2 || pool.length < 2))
        return reject('Two open affix slots and two eligible modifiers are required.');
      break;
    }
    result = { ...result, modifiers: [...result.modifiers, rollModifier(chooseMod(pool, rng), rng)] };
  }
  return {ok: true, item: result};
}

export function workshopReason(engine: Engine, item: Item, id: string, omen?: string): string | null {
  if (id === fracture) {
    if (item.fracturedId) return 'This item already has a fractured modifier.';
    return item.rarity === 'rare' && item.modifiers.length >= 4 ? null : 'Requires a rare item with four fracturable modifiers.';
  }
  if (qualityNames.includes(id)) return canApplyQuality(engine, item, id);
  if (essenceNames.includes(id)) return canApplyEssence(engine, item, id);
  const orb = CURRENCIES.find(row => row.id === id);
  if (!orb) return 'This operation is unavailable.';
  const allowed = canApply(engine, item, orb.id);
  if (!allowed.ok) return allowed.reason;
  if (omen && matchesOmen(id, omen)) {
    const result = targeted(engine, item, orb.id, omen);
    if (!result.ok) return result.reason;
  }
  return null;
}

export function useWorkshop(engine: Engine, item: Item, id: string, rng: Rng, omen?: string): ApplyResult {
  const reason = workshopReason(engine, item, id, omen);
  if (reason) return {ok: false, reason};
  if (id === fracture) {
    const fracturedId = item.modifiers[Math.floor(rng.next() * item.modifiers.length)]!.id;
    return {ok: true, item: { ...item, fracturedId }};
  }
  if (qualityNames.includes(id)) return applyQuality(engine, item, id, rng);
  if (essenceNames.includes(id)) return applyEssence(engine, item, id, rng);
  if (omen && matchesOmen(id, omen)) return targeted(engine, item, id as Currency, omen, rng);
  return applyCurrency(engine, item, id as Currency, rng);
}
