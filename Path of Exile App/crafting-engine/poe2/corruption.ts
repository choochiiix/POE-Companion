import {
  definition, eligibleMods, jewelCorruptionPool, rollModifier, sameBase, validRoll,
  type ApplyResult, type Engine, type Item, type ModRecord, type Rng, type RolledModifier,
} from './engine.ts';
import type { PoolBranch } from './orb-controls.ts';
import { canonicalSocketCap, socketTargetClass } from './augments.ts';
import { corruptionRows } from './corruption-mods.generated.ts';

export type CorruptionDef = Pick<ModRecord, 'id' | 'domain' | 'text' | 'stats' | 'requiredLevel' |
  'spawnWeights' | 'groups' | 'tags'> & { readonly upgrade?: CorruptionDef };
export const vaal = 'Metadata/Items/Currency/CurrencyCorrupt';
export const architect = 'Metadata/Items/Currency/CurrencyIncursionDoubleCorrupt';
const sacrifice = 'Metadata/Items/Currency/CurrencyIncursionMutateCorruptionEnchant';
const sacrificeIds = ['Armour', 'Weapon', 'Jewel', 'Jewellery'].map(k => sacrifice + k);
export const corruptionIds = new Set([vaal, architect, ...sacrificeIds]);
export type VaalBranch = 'unchanged' | 'enchantment' | 'socket' | 'replaced' | 'jewel-added' | 'jewel-lost';
export interface CorruptionState {
  readonly outcome: VaalBranch | 'already-corrupted';
  readonly enchantments: readonly RolledModifier[];
  readonly twice?: true;
  readonly sacrificeId?: string;
  /** A Sacrifice can remove the Insanity suffix after it has created two enchantments. */
  readonly sacrificedInsanity?: RolledModifier;
  readonly addedId?: string;
}
export const vaalNote = 'Uniform sample across applicable outcomes, removal counts and eligible IDs. Actual corruption odds are unknown.';
export const architectNote = 'Simulation samples destruction or a second corruption enchantment equally. The game weights are unknown.';
const defs = new Map(corruptionRows.flatMap(row => row.upgrade
  ? [[row.id, row] as const, [row.upgrade.id, row.upgrade] as const] : [[row.id, row] as const]));
export function corruptionDefinition(id: string): CorruptionDef | undefined { return defs.get(id); }
function family(item: Item) {
  const { itemClass: cls, tags } = item.base;
  if (cls === 'Jewel') return 'Jewel';
  if (['Belt', 'Amulet', 'Ring'].includes(cls)) return 'Jewellery';
  if (tags.includes('armour')) return 'Armour';
  if (tags.includes('weapon') || ['Quiver', 'Sceptre', 'Staff', 'Wand'].includes(cls)) return 'Weapon';
}
function targetMatch(item: Item, record: CorruptionDef) {
  const category = family(item);
  return category && (category === 'Jewel' ? record.domain === 'misc' || record.id.startsWith('CorruptionUpgradeJewel') : record.domain === 'item' && !record.id.startsWith('CorruptionUpgradeJewel')) &&
    (record.requiredLevel ?? 0) <= item.itemLevel &&
    record.spawnWeights.find(w => w.tag === 'default' || item.base.tags.includes(w.tag))?.weight === 1;
}
/** These enchantments are deliberately kept outside the natural engine.byId pool. */
export function corruptionPool(item: Item, prior = item.corruption?.enchantments ?? []): readonly CorruptionDef[] {
  const groups = new Set(prior.flatMap(row => defs.get(row.id)?.groups ?? []));
  return corruptionRows.filter(m => targetMatch(item, m) && !m.groups.some(group => groups.has(group)) &&
    !prior.some(line => m.id === line.id));
}

function removable(item: Item) {
  return item.modifiers.filter(m => m.id !== item.fracturedId);
}
const forcedChange = (item: Item, omens: readonly string[]) => omens.includes('Omen of Corruption') ||
  item.sockets.some(s => !!s && /^Metadata\/Items\/SoulCores\/SoulCoreSpecial(?:29|3[012])$/.test(s.id));
const insanity = 'EssenceCorruptForTwoEnchantments1';
const insanityId = 'Metadata/Items/Currency/CurrencyCorruptedEssenceInsanity';
const isInsanity = (m: RolledModifier) => m?.id === insanity && m.origin === 'essence' && m.sourceId === insanityId;
export const doubleEnchant = (item: Item) => item.base.itemClass === 'Belt' && item.modifiers.some(isInsanity);
function upgrades(item: Item) {
  return (item.corruption?.enchantments ?? []).flatMap((m,index) => {
    const target = defs.get(m.id)?.upgrade;
    return target && targetMatch(item, target) ? [{index,target}] : [];
  });
}
export function vaalBranches(engine: Engine, item: Item, omens: readonly string[] = []): readonly VaalBranch[] {
  if (doubleEnchant(item)) return ['enchantment'];
  const branches: VaalBranch[] = [];
  if (!forcedChange(item, omens)) branches.push('unchanged');
  if (corruptionPool(item).length) branches.push('enchantment');
  if (canonicalSocketCap(item) && socketTargetClass(item.base) === item.base.itemClass) branches.push('socket');
  if (removable(item).length) branches.push('replaced');
  if (item.base.itemClass === 'Jewel') {
    if (jewelCorruptionPool(engine, item).length) branches.push('jewel-added');
    if (removable(item).length) branches.push('jewel-lost');
  }
  return branches;
}
function enchantmentRecord(def: CorruptionDef): ModRecord {
  return { ...def, affixType: 'implicit', name: null, levelRange: null, tier: null,
    sourceRecord: { mechanic: 'corruption' } };
}

/** Inspect each initial draw, including every possible set of 1–3 prior losses.
 * The random operation never accepts a branch index from this view. */
export function corruptionPaths(engine: Engine, item: Item, id: string,
  omens: readonly string[]): readonly PoolBranch[] {
  if (id !== vaal && id !== architect) {
    const mods = upgrades(item).map(row => enchantmentRecord(row.target));
    return removable(item).map(removed => ({
      label: 'Upgrade and remove ' + removed.id, mods, removed,
    }));
  }
  const result: PoolBranch[] = [];
  const branches = id === vaal ? vaalBranches(engine, item, omens) : ['enchantment'] as const;
  if (branches.some(b => b === 'enchantment')) result.push({
    label: id === architect ? 'Additional enchantment if the item survives' :
      doubleEnchant(item) ? 'First of two different enchantments' : 'Corruption enchantment',
    mods: corruptionPool(item).map(enchantmentRecord),
  });
  if (branches.some(b => b === 'jewel-added'))
    result.push({ label: 'Additional jewel affix', mods: jewelCorruptionPool(engine, item).map(m => m.mod) });
  if (branches.some(b => b === 'replaced')) {
    const allowed = removable(item);
    const collect = (start: number, removed: readonly RolledModifier[]) => {
      for (let i = start; i < allowed.length; i++) {
        const rows = [...removed, allowed[i]!];
        const staged = { ...item, modifiers: item.modifiers.filter(m => !rows.includes(m)) };
        result.push({ label: 'First roll after removing ' + rows.map(m => m.id).join(' + '), staged,
          mods: eligibleMods(engine, staged).map(m => m.mod) });
        if (rows.length < 3) collect(i + 1, rows);
      }
    };
    collect(0, []);
  }
  return result;
}

export function canCorrupt(engine: Engine, item: Item, id: string, omens: readonly string[] = []): string | null {
  if (!corruptionIds.has(id) || !sameBase(engine, item) || !family(item))
    return 'No equipment or Jewel corruption outcome pool exists on this base.';
  if (item.special?.destroyed || item.special?.mirrored || item.special?.sanctified || item.pending || item.forgemark)
    return 'The input is final or awaits another decision.';
  if (item.rarity === 'unique') return 'Unique-specific corruption outcomes and numeric scaling are not verified.';
  if (item.corruption?.twice && (id === architect || id === vaal)) return 'The item is already twice-corrupted.';
  if (id === vaal) {
    if (item.special?.corrupted) return 'This item is already corrupted.';
    if (!corruptionPool(item).length) return 'No verified corruption outcome pool exists on this base.';
    if (doubleEnchant(item)) {
      if (omens.includes('Omen of Corruption')) return 'Insanity already guarantees two enchantments. Disarm the Omen first.';
      const first = corruptionPool(item);
      return first.every(m => first.some(n => !m.groups.some(g => n.groups.includes(g)) && m.id !== n.id))
        ? null : 'This belt cannot receive two independent enchantments at its item level.';
    }
    if (item.modifiers.some(m => m.origin && m.origin !== 'natural'))
      return 'Replacement rules for this special-origin modifier are unresolved.';
    return vaalBranches(engine, item, omens).length ? null : 'There are no verified outcomes left.';
  }
  if (!item.special?.corrupted) return 'Requires an already corrupted item.';
  if (item.special.putrefied) return 'Further corruption of a putrefied item is unverified.';
  if (id === architect) return corruptionPool(item).length ? null : 'No independent corruption enchantment remains.';
  if (id !== sacrifice + family(item) || item.rarity !== 'rare')
    return 'Use the corresponding Orb of Sacrifice on a rare item of that class.';
  if (!item.corruption?.enchantments.length) return 'Requires a corruption enchantment.';
  if (item.corruption.addedId || item.corruption.outcome === 'replaced')
    return 'Sacrifice after a replaced or added corruption affix lacks verified removal rules.';
  if (!upgrades(item).length) return 'No unupgraded enchantment has a verified upgrade for this target.';
  if (!removable(item).length) return 'A removable explicit modifier is required.';
  return null;
}

const pick = <T>(values: readonly T[], rng: Rng): T => values[Math.floor(rng.next() * values.length)]!;
function enchant(mod: CorruptionDef, sourceId: string, rng: Rng): RolledModifier {
  return { ...rollModifier(mod, rng), origin: 'enchanted', sourceId };
}
function replace(engine: Engine, item: Item, rng: Rng): ApplyResult {
  const choices = [...removable(item)];
  const count = 1 + Math.floor(rng.next() * Math.min(3, choices.length));
  const remove = new Set<RolledModifier>();
  for (let i = 0; i < count; i++) remove.add(choices.splice(Math.floor(rng.next() * choices.length), 1)[0]!);
  let staged = { ...item, modifiers: item.modifiers.filter(m => !remove.has(m)) };
  for (let i = 0; i < count; i++) {
    const pool = eligibleMods(engine, staged);
    if (!pool.length) return { ok: false, reason: 'The replacement branch exhausted its legal pool.' };
    const chosen = pick(pool, rng).mod;
    staged = { ...staged, modifiers: [...staged.modifiers,
      { ...rollModifier(chosen, rng), origin: 'corrupted', sourceId: vaal }] };
  }
  return { ok: true, item: staged };
}

export function applyCorruption(engine: Engine, item: Item, id: string, rng: Rng,
  omens: readonly string[] = []): ApplyResult {
  const reason = canCorrupt(engine, item, id, omens);
  if (reason) return { ok: false, reason };
  const special = { ...item.special, corrupted: true };
  if (id === architect) {
    if (rng.next() < 0.5) return { ok: true, item: { ...item, special: { ...special, destroyed: true } } };
    const state = item.corruption ?? { outcome: 'already-corrupted', enchantments: [] };
    const added = enchant(pick(corruptionPool(item), rng), id, rng);
    return { ok: true, item: { ...item, special, corruption: {
      ...state, twice: true, enchantments: [...state.enchantments, added],
    } } };
  }
  if (id !== vaal) {
    const state = item.corruption!;
    const available = upgrades(item);
    const selected = available.length === 1 ? available[0]! : pick(available, rng);
    const removed = pick(removable(item), rng);
    return { ok: true, item: { ...item, modifiers: item.modifiers.filter(m => m !== removed),
      corruption: { ...state, ...(isInsanity(removed) && { sacrificedInsanity: removed }),
        sacrificeId: id, enchantments: state.enchantments.map((e, i) =>
          i === selected.index ? enchant(selected.target, id, rng) : e) } } };
  }
  const outcome = pick(vaalBranches(engine, item, omens), rng);
  const state: CorruptionState = { outcome, enchantments: [] };
  let next = item;
  let corruption = state;
  if (outcome === 'socket') next = { ...item, sockets: [...item.sockets, null] };
  else if (outcome === 'enchantment') {
    const first = enchant(pick(corruptionPool(item), rng), vaal, rng);
    corruption = { outcome, enchantments: doubleEnchant(item)
      ? [first, enchant(pick(corruptionPool(item, [first]), rng), vaal, rng)] : [first] };
  }
  else if (outcome === 'replaced') {
    const changed = replace(engine, item, rng);
    if (!changed.ok) return changed;
    next = changed.item;
  } else if (outcome === 'jewel-added') {
    const mod = pick(jewelCorruptionPool(engine, item), rng).mod;
    const rarity = item.rarity === 'normal' ? 'magic' :
      item.rarity === 'magic' && item.modifiers.some(m => definition(engine, m.id).affixType === mod.affixType)
        ? 'rare' : item.rarity;
    next = { ...item, rarity, modifiers: [...item.modifiers,
      { ...rollModifier(mod, rng), origin: 'corrupted', sourceId: vaal }] };
    corruption = { ...state, addedId: mod.id };
  } else if (outcome === 'jewel-lost') {
    const removed = pick(removable(item), rng);
    next = { ...item, modifiers: item.modifiers.filter(m => m !== removed) };
  }
  return { ok: true, item: { ...next, special, corruption } };
}

/** Authenticate the source category, upgrade lineage and exact numeric rolls on every import. */
export function validateCorruption(engine: Engine, item: Item): string | null {
  const state = item.corruption;
  const changed = item.modifiers.filter(m => m?.origin === 'corrupted');
  const invalid = 'Invalid corruption outcome, modifier identity or target.';
  if (state === undefined) return changed.length ? invalid : null;
  const priorInsanity = state?.sacrificedInsanity;
  if (priorInsanity !== undefined) {
    const source = engine.byId.get(insanity);
    if (!source || !isInsanity(priorInsanity) || !validRoll(source, priorInsanity) ||
        !state.sacrificeId || doubleEnchant(item) || item.base.itemClass !== 'Belt') return invalid;
  }
  const double = !!priorInsanity || doubleEnchant(item);
  const firstCount = state?.outcome === 'enchantment' ? (double ? 2 : 1) : 0;
  if (!state || typeof state !== 'object' || Object.keys(state).some(k =>
        !['outcome', 'twice', 'sacrificeId', 'sacrificedInsanity', 'addedId', 'enchantments'].includes(k)) ||
      !item.special?.corrupted || item.special.putrefied || !family(item) || item.rarity === 'unique' ||
      !Array.isArray(state.enchantments) ||
      !['enchantment', 'socket', 'replaced', 'unchanged', 'jewel-added', 'jewel-lost', 'already-corrupted'].includes(state.outcome) ||
      (state.twice !== undefined && state.twice !== true) ||
      (state.outcome === 'already-corrupted' && !state.twice) ||
      (state.outcome.startsWith('jewel-') && item.base.itemClass !== 'Jewel') ||
      // Cadigan can consume the extra Augment socket after corruption. The central
      // validator has already authenticated its source, class and final topology.
      (state.outcome === 'socket' && !item.socketTopology &&
        (!canonicalSocketCap(item) || !item.sockets.length || socketTargetClass(item.base) !== item.base.itemClass)) ||
      (double && state.outcome !== 'enchantment' && state.outcome !== 'already-corrupted') ||
      state.enchantments.length !== firstCount + Number(!!state.twice) ||
      (state.sacrificeId !== undefined &&
        (state.sacrificeId !== sacrifice + family(item) || item.rarity !== 'rare' ||
          !state.enchantments.some(m => m?.sourceId === state.sacrificeId))))
    return invalid;
  if (state.outcome === 'replaced' ? !changed.length || changed.length > 3 :
      state.outcome === 'jewel-added' ? changed.length !== 1 || changed[0]?.id !== state.addedId :
      changed.length || state.addedId !== undefined) return invalid;
  if (state.addedId !== undefined && (state.outcome !== 'jewel-added' || !engine.byId.has(state.addedId))) return invalid;
  const prior: RolledModifier[] = [];
  for (const [index, row] of state.enchantments.entries()) {
    const sourceId = state.sacrificeId && row?.sourceId === state.sacrificeId
      ? state.sacrificeId : index < firstCount ? vaal : architect;
    const candidates = corruptionPool(item, prior);
    const expected = sourceId === vaal || sourceId === architect
      ? candidates.find(m => m.id === row?.id)
      : candidates.find(m => m.upgrade?.id === row?.id)?.upgrade;
    if (!row || row.sourceId !== sourceId || row.origin !== 'enchanted' || !expected ||
        !targetMatch(item, expected) || !validRoll(expected, row)) return invalid;
    prior.push(row);
  }
  return null;
}
