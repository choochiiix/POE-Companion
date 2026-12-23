import {
  affixLimit, canApply, chooseMod, definition, eligibleModsForCurrency, hasVariableImplicit,
  modifierGroups, modifierLevel, rollImplicits, rollModifier,
  type Affix, type ApplyResult, type Currency, type Engine, type Item, type ModRecord, type Rng,
  type RolledModifier,
} from './engine.ts';
import { qualityMultiplier } from './quality.ts';
import { applyWaystoneOmen, targetOmenNames, waystonePool, waystoneReason } from './targets.ts';
import { canApplySanctificationOmen } from './special.ts';

export const catalysing = 'Omen of Catalysing Exaltation';
export type PoolBranch = {
  readonly label: string;
  readonly removed?: RolledModifier;
  readonly staged?: Item;
  readonly manual?: boolean;
  readonly side?: Affix;
  readonly mods: readonly ModRecord[];
};
export const orbFamily = (id: Currency) => id.replace(/^(greater|perfect)-/, '');

function controlSide(omens: readonly string[]): Affix | undefined {
  if (omens.some(s => s.includes('Sinistral'))) return 'prefix';
  if (omens.some(s => s.includes('Dextral'))) return 'suffix';
}

function removable(engine: Engine, item: Item, omens: readonly string[]) {
  const side = controlSide(omens);
  const light = omens.includes('Omen of Light');
  const rows = item.modifiers.filter(row => row.id !== item.fracturedId &&
    (!side || definition(engine, row.id).affixType === side) && (!light || row.origin === 'desecrated'));
  if (!omens.includes('Omen of Whittling')) return rows;
  const level = (m: RolledModifier) => modifierLevel(engine, definition(engine, m.id));
  const lowest = Math.min(...rows.map(level));
  return rows.filter(row => level(row) === lowest);
}

function additions(
  engine: Engine, item: Item, id: Currency, omens: readonly string[], side?: Affix,
): readonly ModRecord[] {
  const tags = omens.some(name => name.includes('Homogenising'))
    ? new Set(item.modifiers.flatMap(row => definition(engine, row.id).tags)) : null;
  return eligibleModsForCurrency(engine, item, id).map(({ mod }) => mod).filter(mod =>
    (!side || mod.affixType === side) && (!tags || mod.tags.some(tag => tags.has(tag))));
}

export function orbPoolBranches(
  engine: Engine, item: Item, id: Currency, omens: readonly string[],
): readonly PoolBranch[] {
  const family = orbFamily(id);
  if (family === 'chaos') {
    const waystone = omens.find(o => targetOmenNames.includes(o));
    if (waystone) {
      const staged = { ...item, modifiers: [] };
      return [{ label: 'First roll after replacing all Waystone modifiers', staged,
        mods: waystonePool(engine, staged, waystone) }];
    }
    return removable(engine, item, omens).map(removed => ({
      label: 'After removing ' + (definition(engine, removed.id).text ?? removed.id), removed,
      mods: additions(engine, { ...item, modifiers: item.modifiers.filter(m => m !== removed) }, id, omens),
    }));
  }
  if (!['transmutation', 'alchemy', 'regal', 'augmentation', 'exalted'].includes(family)) return [];
  const target: Item = family === 'regal' ? { ...item, rarity: 'rare' }
    : family === 'alchemy' ? { ...item, modifiers: [], rarity: 'rare' }
    : family === 'transmutation' ? { ...item, rarity: 'magic' } : item;
  const side = controlSide(omens);
  const mods = additions(engine, target, id, omens, side);
  return [{ label: family === 'alchemy' ? 'First of four new modifiers' : 'Next eligible modifier', mods, staged: target,
    ...(side && { side }) }];
}

function chooseWithCatalyst(item: Item, pool: readonly ModRecord[], rng: Rng): ModRecord {
  // Community experiment model. Binary spawn flags never supply weights.
  const weights = pool.map(m => qualityMultiplier(item, m) > 1 ? 1 + 0.2 * (item.quality ?? 0) : 1);
  let roll = rng.next() * weights.reduce((a, b) => a + b, 0);
  for (const [index, weight] of weights.entries()) {
    roll -= weight;
    if (roll < 0) return pool[index]!;
  }
  return pool[pool.length - 1]!;
}

/** A side-aware group check without advancing the random stream or making preview rolls. */
function canFill(engine: Engine, rows: readonly ModRecord[], slots: readonly (Affix | undefined)[],
  prefixes: number, suffixes: number): boolean {
  if (!slots.length) return true;
  if (prefixes + suffixes < slots.length || rows.length < slots.length) return false;
  const wanted = slots[0];
  const tried = new Set<string>();
  for (const mod of rows) {
    if ((wanted && mod.affixType !== wanted) ||
        (mod.affixType === 'prefix' ? prefixes : suffixes) < 1) continue;
    const groups = modifierGroups(engine, mod);
    const key = mod.affixType + groups.join('|');
    if (tried.has(key)) continue;
    tried.add(key);
    if (slots.length === 1) return true;
    const next = rows.filter(m => m !== mod && !modifierGroups(engine, m).some(g => groups.includes(g)));
    if (canFill(engine, next, slots.slice(1), prefixes - Number(mod.affixType === 'prefix'),
        suffixes - Number(mod.affixType === 'suffix'))) return true;
  }
  return false;
}

export function controlledOrb(
  engine: Engine, item: Item, id: Currency, omens: readonly string[], rng?: Rng,
): ApplyResult {
  const family = orbFamily(id);
  const reject = (reason: string): ApplyResult => ({ ok: false, reason });
  if (family === 'divine') {
    const blocker = canApplySanctificationOmen(item, 'Divine Orb', omens);
    if (blocker) return reject(blocker);
    if (!hasVariableImplicit(item)) return reject('There is no variable implicit modifier to reroll.');
    return { ok: true, item: rng ? rollImplicits(item, rng) : item };
  }
  if (family === 'chaos' && omens.some(o => targetOmenNames.includes(o))) {
    const problem = waystoneReason(engine, item, omens);
    if (problem) return reject(problem);
    return rng ? applyWaystoneOmen(engine, item, id, rng, omens) : { ok: true, item };
  }
  const twice = omens.some(s => s.startsWith('Omen of Greater '));
  const side = controlSide(omens);
  let staged = item;
  if (family === 'annulment' || family === 'chaos') {
    if (item.rarity !== 'rare' && (family === 'chaos' || item.rarity !== 'magic'))
      return reject(family === 'chaos' ? 'Chaos requires a rare item.' : 'Annulment requires a magic or rare item.');
    const rows = removable(engine, item, omens);
    const count = twice ? 2 : 1;
    if (rows.length < count) return reject('Too few removable modifiers for the armed Omens.');
    if (family === 'chaos' && orbPoolBranches(engine, item, id, omens).some(b => !b.mods.length))
      return reject('A possible removal leaves no eligible replacement modifier.');
    if (!rng) return { ok: true, item };
    const removed = new Set<RolledModifier>();
    for (let i = 0; i < count; i++) removed.add(rows.splice(Math.floor(rng.next() * rows.length), 1)[0]!);
    staged = { ...item, modifiers: item.modifiers.filter(m => !removed.has(m)) };
    if (family === 'annulment') return { ok: true, item: staged };
  } else {
    const gate = canApply(engine, item, id);
    if (!gate.ok) return gate;
    if (family === 'regal') staged = { ...item, rarity: 'rare' };
    if (family === 'alchemy') staged = { ...item, rarity: 'rare', modifiers: [] };
  }
  const count = family === 'alchemy' ? 4 : twice ? 2 : 1;
  const cap = affixLimit(staged, side ?? 'prefix');
  const slots = Array.from({ length: count }, (_, i): Affix | undefined =>
    family === 'chaos' ? undefined : family === 'alchemy' && side && i >= cap ?
      (side === 'prefix' ? 'suffix' : 'prefix') : side);
  const catalyst = omens.includes(catalysing);
  if (catalyst && (!['Ring', 'Amulet'].includes(item.base.itemClass) || !item.quality || !item.qualityType))
    return reject('Catalysing Exaltation needs Catalyst quality on a ring or amulet.');
  if (!rng) {
    const pool = additions(engine, staged, id, omens);
    const prefixes = staged.modifiers.filter(m => definition(engine, m.id).affixType === 'prefix').length;
    if (!canFill(engine, pool, slots, affixLimit(staged, 'prefix') - prefixes,
        affixLimit(staged, 'suffix') - (staged.modifiers.length - prefixes)))
      return reject('No complete legal set of modifiers matches the armed Omens and item level.');
    if (catalyst && !pool.some(m => (!side || m.affixType === side) && qualityMultiplier(item, m) > 1))
      return reject('No eligible modifier matches the current Catalyst quality.');
    return { ok: true, item };
  }
  for (const slot of slots) {
    const pool = additions(engine, staged, id, omens, slot);
    if (!pool.length) return reject('The selected sequence ran out of legal modifiers.');
    const mod = catalyst ? chooseWithCatalyst(item, pool, rng) : chooseMod(pool, rng);
    staged = { ...staged, modifiers: [...staged.modifiers, rollModifier(mod, rng)] };
  }
  if (catalyst) {
    const { qualityType: _consumed, ...rest } = staged;
    staged = { ...rest, quality: 0 };
  }
  return { ok: true, item: staged };
}
