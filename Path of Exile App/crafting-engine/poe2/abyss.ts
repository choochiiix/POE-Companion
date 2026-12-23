import {
  affixLimit, affixCount, definition, eligibleMods, modifierFamily, modifierGroups, modifierLevel,
  mutationBlock, rollModifier, sameBase, validRoll, validateItem,
  type Affix, type ApplyResult, type Engine, type Item, type ModRecord, type Rng, type RolledModifier,
} from './engine.ts';
import { reconcileCrafts } from './limits.ts';
import { abyssRecords } from './abyss-mods.ts';
import { currencyNames } from './identities.ts';

export type AbyssSide = Affix;
type Lich = 'Amanamu' | 'Kurgal' | 'Ulaman';
export interface AbyssOption {
  readonly id: string;
  readonly modId: string;
  readonly side: Affix;
  /** Stay out of previews and recipe exports. Only the chosen roll is displayed. */
  readonly values: Readonly<Record<string, number>>;
}
export interface AbyssPending {
  readonly offerId: string;
  readonly boneId: string;
  readonly sourceId: string;
  readonly lockedSide: Affix;
  readonly options: readonly AbyssOption[];
  readonly rerollsUsed: number;
  readonly guaranteedFaction?: Lich;
  readonly echoes?: true;
  /** Putrefaction reserves every remaining slot, excluding the fracture. */
  readonly remainingSides?: readonly Affix[];
}
const currencyRoot = 'Metadata/Items/Currency/';
export const boneNames: ReadonlyMap<string, string> = new Map(
  [...currencyNames].filter(([key]) => key.startsWith(currencyRoot + 'AbyssalBenchTicket'))
    .map(([key, name]) => [key.slice(currencyRoot.length), name]),
);
const lichOmens = new Map<string, Lich>([
  ['Omen of the Sovereign', 'Ulaman'], ['Omen of the Liege', 'Amanamu'],
  ['Omen of the Blackblooded', 'Kurgal'],
]);
const left = 'Omen of Sinistral Necromancy';
const right = 'Omen of Dextral Necromancy';
const putrefaction = 'Omen of Putrefaction';
const echoes = 'Omen of Abyssal Echoes';
export const abyssOmenNames = Object.freeze([
  echoes, ...lichOmens.keys(), putrefaction, 'Omen of Light', left, right,
]);
export function abyssTrigger(omen: string): 'bone' | 'reveal' | 'annulment' | undefined {
  if (omen === echoes) return 'reveal';
  if (omen === 'Omen of Light') return 'annulment';
  if (abyssOmenNames.includes(omen)) return 'bone';
}
const sides: readonly Affix[] = ['prefix', 'suffix'];
const weapon = new Set([
  'One Hand Sword', 'Two Hand Sword', 'One Hand Axe', 'Two Hand Axe', 'One Hand Mace',
  'Two Hand Mace', 'Spear', 'Dagger', 'Claw', 'Flail', 'Warstaff', 'Bow', 'Crossbow',
  'Wand', 'Staff', 'Sceptre', 'Talisman', 'TrapTool',
]);
const armour = new Set(['Body Armour','Helmet','Gloves','Boots','TowerShield','Targe','CrestShield','Buckler','Focus']);
const jewellery = new Set(['Amulet', 'Ring', 'Belt']);

function boneTarget(item: Item, id: string): boolean {
  if (!boneNames.has(id) || (id.endsWith('Low') && item.itemLevel > 64)) return false;
  const cls = item.base.itemClass;
  if (id.includes('Weapon')) return weapon.has(cls) || cls === 'Quiver';
  if (id.includes('Armour')) return armour.has(cls);
  if (id.includes('Jewellery') || id.endsWith('Breach')) return jewellery.has(cls);
  if (id.endsWith('Jewel')) return cls === 'Jewel';
  return id.endsWith('Waystone') && cls === 'Map';
}

function matchesSource(mod: ModRecord, tags: readonly string[], breach: boolean): boolean {
  // A zero before breach_desecration is a class veto. Faction tags after default
  // describe the Lich, never the item's spawn tags.
  return !!mod.text && (mod.affixType === 'prefix' || mod.affixType === 'suffix') &&
    mod.spawnWeights.find(w => w.tag === 'default' || tags.includes(w.tag) ||
      (breach && w.tag === 'breach_desecration'))?.weight === 1;
}

const poolByTags = new Map<string, readonly ModRecord[]>();
export function desecratedModsForBase({ base }: Engine): readonly ModRecord[] {
  const key = JSON.stringify([base.itemClass, base.tags]);
  let pool = poolByTags.get(key);
  if (!pool) {
    pool = Object.freeze(abyssRecords.filter(m =>
      matchesSource(m, base.tags, jewellery.has(base.itemClass))));
    poolByTags.set(key, pool);
  }
  return pool;
}

function openItem(item: Item): Item {
  const { pending: _reserved, special: _finalState, forgemark: _mark, ...rest } = item;
  return rest;
}
function factionMatches(mod: ModRecord, faction: Lich): boolean {
  return mod.domain === 'desecrated' && mod.tags.includes(faction.toLowerCase() + '_mod');
}

/** Candidate rows, never odds. Each row is joined to the exact base before level filtering. */
export function eligibleAbyssMods(
  engine: Engine, item: Item, side: Affix, boneId: string, ordinaryOnly = !!item.pending?.remainingSides,
): readonly ModRecord[] {
  if (!sameBase(engine, item) || !boneTarget(item, boneId) || item.rarity !== 'rare' ||
      item.modifiers.some(row => !engine.byId.has(row.id))) return [];
  const clean = openItem(item);
  if (affixCount(engine, clean, side) >= affixLimit(clean, side)) return [];
  const pool = eligibleMods(engine, clean).map(row => row.mod).filter(m => m.affixType === side);
  const groups = new Set(clean.modifiers.flatMap(row => modifierGroups(engine, definition(engine, row.id))));
  if (!ordinaryOnly) {
    for (const m of desecratedModsForBase(engine)) {
      if (m.affixType === side && modifierLevel(engine, m) <= item.itemLevel &&
          matchesSource(m, item.base.tags, boneId.endsWith('Breach')) &&
          !modifierGroups(engine, m).some(g => groups.has(g))) pool.push(m);
    }
  }
  // Ancient bones carry the same "Minimum Modifier Level" keyword as enhanced orbs.
  if (!boneId.endsWith('High')) return pool;
  const highest = new Map<string, number>();
  for (const m of pool) {
    const family = modifierFamily(engine, m);
    highest.set(family, Math.max(highest.get(family) ?? 0, modifierLevel(engine, m)));
  }
  return pool.filter(m => modifierLevel(engine, m) >= 40 ||
    highest.get(modifierFamily(engine, m)) === modifierLevel(engine, m));
}

export function validateAbyssRoll(engine: Engine, item: Item, roll: RolledModifier): string | null {
  const mod = engine.byId.get(roll.id);
  if (!mod || (mod.affixType !== 'prefix' && mod.affixType !== 'suffix') ||
      !roll.sourceId?.startsWith(currencyRoot) || roll.origin !== 'desecrated' ||
      roll.id === item.fracturedId || !validRoll(mod, roll))
    return 'The Desecrated modifier or bone identity is invalid.';
  const id = roll.sourceId.slice(currencyRoot.length);
  const before = { ...item, modifiers: item.modifiers.filter(m => m.id !== roll.id) };
  const multi = !!item.special?.putrefied;
  if (multi && (!item.special?.corrupted || id.endsWith('High') || id.endsWith('Breach')))
    return 'Unverified Putrefaction source or state.';
  return eligibleAbyssMods(engine, before, mod.affixType, id, multi).some(m => m.id === roll.id)
    ? null : 'The Desecrated effect does not match its bone, side or target.';
}

interface AbyssBranch {
  readonly side: Affix;
  readonly afterRemoval: Item;
  readonly removed?: RolledModifier;
  readonly remainingSides?: readonly Affix[];
  readonly faction?: Lich;
}
interface AbyssPlan {
  readonly branches: readonly AbyssBranch[];
  readonly reason: string | null;
}
const reject = (reason: string): AbyssPlan => ({ branches: [], reason });

function viability(
  engine: Engine, pool: readonly ModRecord[], faction?: Lich, required = 3,
): string | null {
  if (new Set(pool.map(m => modifierFamily(engine, m))).size < required)
    return 'Too few distinct legal modifier families for three Well of Souls choices.';
  if (faction && !pool.some(m => factionMatches(m, faction)))
    return 'No legal ' + faction + ' choice remains on this side. Check item level 65 and existing families.';
  return null;
}

export function abyssPlan(engine: Engine, item: Item, id: string, omens: readonly string[] = []): AbyssPlan {
  if (!boneNames.has(id)) return reject('Unknown Abyssal bone.');
  const invalid = validateItem(engine, item) ?? mutationBlock(item);
  if (invalid) return reject(invalid);
  if (item.rarity !== 'rare') return reject('Desecration requires a rare item.');
  if (!boneTarget(item, id)) return reject(id.endsWith('Low') && item.itemLevel > 64
    ? 'Gnawed bones require item level 64 or below.' : 'This bone cannot desecrate this item class.');
  if (item.modifiers.some(m => m.origin === 'desecrated'))
    return reject('Remove the existing Desecrated modifier before using another bone.');
  const factions = omens.flatMap(name => lichOmens.get(name) ?? []);
  if (factions.length > 1) return reject('Only one Lich Omen can control a desecration.');
  const faction = factions[0];
  if (faction && !weapon.has(item.base.itemClass) && !jewellery.has(item.base.itemClass))
    return reject('Lich Omens target weapons and jewellery only.');
  if (omens.includes(left) && omens.includes(right))
    return reject('Choose one side for Necromancy.');
  const forced = omens.includes(left) ? 'prefix' : omens.includes(right) ? 'suffix' : undefined;
  const mark = item.modifiers.find(m => m.origin === 'essence' && /^EssenceAbyss/.test(m.id));
  if (omens.includes(putrefaction)) {
    if (faction || forced || mark || id.endsWith('High') || id.endsWith('Breach'))
      return reject('Putrefaction uses an ordinary bone without a Lich, mark, special tier or forced side.');
    const kept = item.modifiers.filter(m => m.id === item.fracturedId);
    const stripped = afterRemoval(item, kept);
    const reserve: Affix[] = [];
    for (const side of sides) {
      const count = affixLimit(item, side) - affixCount(engine, stripped, side);
      const problem = viability(engine, eligibleAbyssMods(engine, stripped, side, id, true), undefined, count + 2);
      if (problem) return reject(problem);
      for (let i = 0; i < count; i++) reserve.push(side);
    }
    return { branches: [{ side: reserve[0]!, afterRemoval: stripped, remainingSides: reserve.slice(1) }], reason: null };
  }
  const free = sides.filter(s => affixCount(engine, item, s) < affixLimit(item, s));
  const branches: AbyssBranch[] = [];
  const add = (side: Affix, removed?: RolledModifier) => {
    if (forced && side !== forced) return;
    const staged = removed ? afterRemoval(item, item.modifiers.filter(m => m !== removed)) : item;
    branches.push({ side, afterRemoval: staged, ...(removed && { removed }), ...(faction && { faction }) });
  };
  if (mark || !free.length) {
    if (forced && !mark) return reject('The removal side on a full item with Necromancy is unverified. Free a slot or disarm the Omen.');
    for (const row of item.modifiers) {
      if (row.id === item.fracturedId || (mark && row !== mark)) continue;
      add(definition(engine, row.id).affixType as Affix, row);
    }
  } else for (const side of free) add(side);
  if (!branches.length) return reject('The selected side has no available slot or replaceable mark.');
  for (const branch of branches) {
    const problem = viability(engine, eligibleAbyssMods(engine, branch.afterRemoval, branch.side, id), faction);
    if (problem) return reject(problem);
  }
  return { branches, reason: null };
}

function afterRemoval(item: Item, modifiers: readonly RolledModifier[]): Item {
  return reconcileCrafts({ ...item, modifiers: Object.freeze(modifiers) });
}

export function abyssReason(engine: Engine, item: Item, id: string, omens: readonly string[] = []): string | null {
  if (id !== 'reveal' && id !== 'reroll') return abyssPlan(engine, item, id, omens).reason;
  const problem = validateItem(engine, item);
  if (problem) return problem;
  const p = item.pending;
  if (!p) return 'No unrevealed Desecrated modifier is pending.';
  if (id === 'reveal') return p.options.length ? 'The pending reveal already has choices.' : null;
  if (!p.options.length) return 'Reveal the modifier before rerolling.';
  if (p.rerollsUsed) return 'These choices were already rerolled.';
  if (!p.echoes) return 'Arm Omen of Abyssal Echoes before revealing to unlock one reroll.';
  return null;
}
const optionKey = (p: AbyssPending, i: number, modId: string) =>
  p.offerId + ':' + p.rerollsUsed + ':' + i + ':' + modId;

export function validatePending(engine: Engine, item: Item): string | null {
  const p = item.pending;
  if (!p || !sameBase(engine, item)) return 'No matching pending item.';
  if (!sides.includes(p.lockedSide) || item.rarity !== 'rare') return 'Pending side or rarity is invalid.';
  if (!boneTarget(item, p.boneId) || p.sourceId !== currencyRoot + p.boneId)
    return 'Pending bone or target identity is invalid.';
  if (typeof p.offerId !== 'string' || !/^abyss-[a-z0-9-]{1,96}$/.test(p.offerId) ||
      item.modifiers.some(m => m.instanceId === p.offerId)) return 'Invalid or reused Well of Souls offer.';
  if (!Array.isArray(p.options) || ![0, 3].includes(p.options.length) ||
      ![0, 1].includes(p.rerollsUsed) || (p.echoes !== undefined && p.echoes !== true) ||
      (p.rerollsUsed && !p.echoes) || (p.echoes && !p.options.length))
    return 'Invalid reveal or Echoes state.';
  if (p.guaranteedFaction && (![...lichOmens.values()].includes(p.guaranteedFaction) ||
      (!weapon.has(item.base.itemClass) && !jewellery.has(item.base.itemClass))))
    return 'Invalid Lich guarantee for the pending target.';
  if (p.remainingSides !== undefined) {
    if (!item.special?.putrefied || !item.special.corrupted || p.guaranteedFaction ||
        p.boneId.endsWith('High') || p.boneId.endsWith('Breach') ||
        !Array.isArray(p.remainingSides) || p.remainingSides.length > 6 ||
        p.remainingSides.some(s => !sides.includes(s)) ||
        sides.some(s => affixCount(engine, item, s) !== affixLimit(item, s)))
      return 'Incorrect Putrefaction slot reservation.';
  } else if (item.special?.putrefied) return 'Missing Putrefaction queue.';
  const pool = eligibleAbyssMods(engine, item, p.lockedSide, p.boneId);
  const reason = viability(engine, pool, p.guaranteedFaction);
  if (reason) return reason;
  const families = new Set<string>();
  let guaranteed = !p.guaranteedFaction;
  for (const [index, option] of p.options.entries()) {
    const mod = option && pool.find(m => m.id === option.modId);
    if (!mod || option.id !== optionKey(p, index, mod.id) || option.side !== p.lockedSide ||
        !validRoll(mod, { id: mod.id, values: option.values }))
      return 'A choice has an invalid identity, side, level or numeric roll.';
    const family = modifierFamily(engine, mod);
    if (families.has(family)) return 'The same modifier family was offered twice.';
    families.add(family);
    if (p.guaranteedFaction && factionMatches(mod, p.guaranteedFaction)) guaranteed = true;
  }
  return p.options.length && !guaranteed ? 'The guaranteed Lich is missing from the choices.' : null;
}

function withPending(item: Item, pending: AbyssPending): Item {
  return Object.freeze({ ...item, pending: Object.freeze(pending) });
}
function sample<T>(rows: readonly T[], rng: Rng): T {
  return rows.length === 1 ? rows[0]! : rows[Math.floor(rng.next() * rows.length)]!;
}

export function beginAbyss(
  engine: Engine, item: Item, boneId: string, rng: Rng, omens: readonly string[] = [],
): ApplyResult {
  const plan = abyssPlan(engine, item, boneId, omens);
  if (plan.reason) return { ok: false, reason: plan.reason };
  const { side, afterRemoval: staged, faction, remainingSides } = sample(plan.branches, rng);
  const pending: AbyssPending = {
    offerId: 'abyss-' + Math.floor(rng.next() * 0x100000000).toString(36),
    boneId, sourceId: currencyRoot + boneId, lockedSide: side, options: Object.freeze([]), rerollsUsed: 0,
    ...(faction && { guaranteedFaction: faction }),
    ...(remainingSides && { remainingSides: Object.freeze(remainingSides) }),
  };
  const base = remainingSides ? {
    ...staged, special: Object.freeze({ ...staged.special, corrupted: true, putrefied: true }),
  } : staged;
  return { ok: true, item: withPending(base, pending) };
}

function offer(engine: Engine, item: Item, rng: Rng, p: AbyssPending): ApplyResult {
  const eligible = eligibleAbyssMods(engine, item, p.lockedSide, p.boneId);
  let rows = eligible;
  const choices: AbyssOption[] = [];
  for (let i = 0; i < 3; i++) {
    const candidates = i === 0 && p.guaranteedFaction
      ? rows.filter(m => factionMatches(m, p.guaranteedFaction!)) : rows;
    if (!candidates.length) return { ok: false, reason: 'Too few legal choices at the Well of Souls.' };
    const mod = sample(candidates, rng);
    const family = modifierFamily(engine, mod);
    rows = rows.filter(m => modifierFamily(engine, m) !== family);
    choices.push(Object.freeze({
      id: optionKey(p, i, mod.id), modId: mod.id, side: p.lockedSide, values: rollModifier(mod, rng).values,
    }));
  }
  return { ok: true, item: withPending(item, { ...p, options: Object.freeze(choices) }) };
}

export function revealAbyss(
  engine: Engine, item: Item, rng: Rng, omens: readonly string[] = [],
): ApplyResult {
  const reason = abyssReason(engine, item, 'reveal');
  return reason ? { ok: false, reason } : offer(engine, item, rng, {
    ...item.pending!, ...(omens.includes(echoes) && { echoes: true }),
  });
}

export function rerollAbyss(engine: Engine, item: Item, rng: Rng): ApplyResult {
  const reason = abyssReason(engine, item, 'reroll');
  return reason ? { ok: false, reason } : offer(engine, item, rng, { ...item.pending!, rerollsUsed: 1 });
}

export function chooseAbyss(engine: Engine, item: Item, optionId: string): ApplyResult {
  const invalid = validateItem(engine, item);
  if (invalid) return { ok: false, reason: invalid };
  const { pending: p, ...rest } = item;
  const choice = p?.options.find(o => o.id === optionId);
  if (!p || !choice) return { ok: false, reason: 'That Well of Souls choice is stale or unavailable.' };
  const row: RolledModifier = Object.freeze({
    id: choice.modId, values: choice.values, instanceId: p.offerId, origin: 'desecrated', sourceId: p.sourceId,
  });
  let result: Item = Object.freeze({ ...rest, modifiers: Object.freeze([...rest.modifiers, row]) });
  if (p.remainingSides?.length) {
    result = withPending(result, {
      offerId: p.offerId + '-n', boneId: p.boneId, sourceId: p.sourceId, lockedSide: p.remainingSides[0]!,
      remainingSides: Object.freeze(p.remainingSides.slice(1)), options: Object.freeze([]), rerollsUsed: 0,
    });
  }
  const problem = validateItem(engine, result);
  return problem ? { ok: false, reason: problem } : { ok: true, item: result };
}
