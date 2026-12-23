import { BLOODFORGED_RECORDS } from './bloodforged.generated.ts';
import type { Engine, Item, Rng } from './engine.ts';
import { affixLimit, definition, eligibleMods, modifierFamily, modifierGroups, modifierLevel,
  mutationBlock, rollModifier, validRoll, validateItem, type ModRecord, type RolledModifier } from './engine.ts';
import { reconcileCrafts } from './limits.ts';

export interface BenchAffixChoice {
  readonly input: 'primary' | 'secondary';
  readonly index: number;
  readonly modifierId: string;
  readonly affix: 'prefix' | 'suffix' | 'other';
  readonly displayName: string | null;
  readonly selected: boolean;
}

export interface RecombinationSelection {
  readonly primary: readonly number[];
  readonly secondary: readonly number[];
}

export interface ForgemarkState {
  readonly kind: 'replace' | 'upgrade' | 'bloodmark';
  readonly currencyId: string;
  readonly modifierId: string;
  readonly side: 'prefix' | 'suffix';
  readonly minimumLevel: number;
  readonly upgraded: boolean;
}

type MarkedItem = Item & { readonly forgemark?: ForgemarkState };

const currencyPrefix = 'Metadata/Items/Currency/';
const markRules: Readonly<Record<string, { readonly name: string; readonly floor: number }>> = {
  [`${currencyPrefix}ConquerorsReforgeWeaponLow`]: { name: 'Crimson Iron', floor: 0 },
  [`${currencyPrefix}ConquerorsReforgeWeapon`]: { name: 'Sanguine Iron', floor: 35 },
  [`${currencyPrefix}ConquerorsReforgeWeaponHigh`]: { name: 'Sovereign Iron', floor: 50 },
  [`${currencyPrefix}ConquerorsReforgeArmourLow`]: { name: 'Scarlet Hide', floor: 0 },
  [`${currencyPrefix}ConquerorsReforgeArmour`]: { name: 'Incurable Hide', floor: 35 },
  [`${currencyPrefix}ConquerorsReforgeArmourHigh`]: { name: 'Undying Hide', floor: 50 },
  [`${currencyPrefix}ConquerorsReforgeJewelleryLow`]: { name: 'Vermilion Gold', floor: 0 },
  [`${currencyPrefix}ConquerorsReforgeJewellery`]: { name: 'Auric Gold', floor: 35 },
  [`${currencyPrefix}ConquerorsReforgeJewelleryHigh`]: { name: 'Eternal Gold', floor: 50 },
  [`${currencyPrefix}ConquerorsReforgeJewel`]: { name: 'Raw Bloodstone', floor: 0 },
};
const upgradeRules: Readonly<Record<string, { readonly name: string }>> = {
  [`${currencyPrefix}ConquerorsReforgeWeaponModTier`]: { name: 'Crimson Copper' },
  [`${currencyPrefix}ConquerorsReforgeArmourModTier`]: { name: 'Crimson Leather' },
  [`${currencyPrefix}ConquerorsReforgeJewelleryModTier`]: { name: 'Crimson Silver' },
};
const bloodmarkRules: Readonly<Record<string, { readonly name: string }>> = {
  [`${currencyPrefix}ConquerorsReforgeKarui`]: { name: 'Bloodvial of Komaki' },
  [`${currencyPrefix}ConquerorsReforgeEzomyte`]: { name: 'Bloodvial of Eldra' },
  [`${currencyPrefix}ConquerorsReforgeMaraketh`]: { name: 'Bloodvial of Rithva' },
  [`${currencyPrefix}ConquerorsReforgeVampireJewellery`]: { name: 'Bloodvial of Sevira' },
};
export const forgemarkNames = [...Object.values(markRules), ...Object.values(upgradeRules), ...Object.values(bloodmarkRules)].map(row => row.name);
export const bloodmarkNames = Object.values(bloodmarkRules).map(row => row.name);

function currencyTargetMatches(id: string, base: Item['base']): boolean {
  const tags = new Set(base.tags);
  const key = id.slice(currencyPrefix.length);
  const has = (...values: string[]) => values.some(tag => tags.has(tag));
  if (/^ConquerorsReforgeWeapon(?:Low|High|ModTier)?$/.test(key) || key === 'ConquerorsReforgeKarui')
    return has('weapon', 'wand', 'staff', 'sceptre', 'quiver');
  if (/^ConquerorsReforgeArmour(?:Low|High|ModTier)?$/.test(key) || key === 'ConquerorsReforgeEzomyte')
    return has('armour', 'armor', 'belt');
  if (/^ConquerorsReforgeJewellery(?:Low|High|ModTier)?$/.test(key) || key === 'ConquerorsReforgeMaraketh')
    return has('amulet', 'ring');
  if (key === 'ConquerorsReforgeJewel') return base.itemClass === 'Jewel';
  if (key === 'ConquerorsReforgeVampireJewellery') return has('amulet', 'belt');
  return false;
}

type BloodforgedRow = { readonly id: string; readonly currencyIds: readonly string[]; readonly targetTags: readonly string[]; readonly mod: ModRecord };
const bloodforgedRows = BLOODFORGED_RECORDS as unknown as readonly BloodforgedRow[];

function normalizedTargetTags(base: Item['base']): ReadonlySet<string> {
  const tags = new Set(base.tags);
  // The pinned mod tag is American-spelled; pinned Sceptre bases are British-spelled.
  if (base.itemClass === 'Sceptre') tags.add('scepter');
  return tags;
}

function bloodforgedWeight(base: Item['base'], row: BloodforgedRow): number {
  const tags = normalizedTargetTags(base);
  const match = row.mod.spawnWeights.find(weight => tags.has(weight.tag) || weight.tag === 'default');
  return Math.max(0, match?.weight ?? 0);
}

/** Exact active `conquerors` definitions with a positive pinned target weight. */
export function bloodforgedMods(engine: Engine, base: Item['base']): readonly ModRecord[] {
  if (engine.base.id !== base.id) return [];
  return Object.freeze(bloodforgedRows.filter(row => bloodforgedWeight(base, row) > 0)
    .map(row => Object.freeze({
      ...row.mod,
      sourceRecord: Object.freeze({ ...row.mod.sourceRecord, currencyIds: row.currencyIds,
        identityKind: 'pinned-mod-id', mechanic: 'bloodforged' }),
    })));
}

function bloodforgedRowsFor(engine: Engine, base: Item['base'], currencyId: string): BloodforgedRow[] {
  if (engine.base.id !== base.id) return [];
  return bloodforgedRows.filter(row => row.currencyIds.includes(currencyId) && bloodforgedWeight(base, row) > 0);
}

export function validateBloodforgedRoll(engine: Engine, item: Item, row: RolledModifier): string | null {
  if (row.origin !== 'bloodforged' || !row.sourceId) return 'Modifier is not a recorded Bloodvial outcome.';
  const mod = bloodforgedMods(engine, item.base).find(candidate => candidate.id === row.id);
  if (!mod || !Array.isArray(mod.sourceRecord.currencyIds) || !mod.sourceRecord.currencyIds.includes(row.sourceId))
    return 'Bloodforged modifier does not match this pinned item family and Bloodvial.';
  if (!validRoll(mod, row)) return 'Bloodforged values do not match the pinned modifier stat ranges.';
  if (item.rarity !== 'rare' || item.fracturedId !== row.id || item.craftedId === row.id)
    return 'Bloodforged outcomes must be fractured modifiers on a Rare item.';
  if (item.modifiers.filter(modifier => modifier.origin === 'bloodforged').length !== 1 ||
      !item.modifiers.some(modifier => modifier.id === row.id && modifier.sourceId === row.sourceId))
    return 'Bloodforged provenance does not match the item modifier list.';
  return null;
}

/** Build a pending mark without consuming anything. The bench, inspector and eligibility
 * checks all use this same staged item, including the chosen removal. */
function projectMark(engine: Engine, item: Item, id: string, selected: RolledModifier): Item {
  const source = definition(engine, selected.id);
  const upgrade = Boolean(upgradeRules[id]);
  const blood = Boolean(bloodmarkRules[id]);
  const mark: ForgemarkState = {
    kind: upgrade ? 'upgrade' : blood ? 'bloodmark' : 'replace',
    currencyId: id, modifierId: selected.id, side: source.affixType as 'prefix' | 'suffix',
    minimumLevel: upgrade ? modifierLevel(engine, source) : blood ? 65 : markRules[id]!.floor,
    upgraded: upgrade,
  };
  return Object.freeze(reconcileCrafts({ ...item, forgemark: Object.freeze(mark), modifiers: upgrade
    ? item.modifiers : Object.freeze(item.modifiers.filter(row => row !== selected)) }));
}

/** The full pool with its actual relative weights. Ordinary tiers are sampled uniformly. */
export function reforgingPool(engine: Engine, item: Item): { mod: ModRecord; weight: number }[] {
  const { forgemark, ...unmarked } = item;
  if (!forgemark || engine.base.id !== item.base.id || mutationBlock(unmarked)) return [];
  const { kind, side, currencyId, minimumLevel, modifierId } = forgemark;
  const original = engine.byId.get(modifierId);
  if (!original) return [];
  if (kind === 'bloodmark') {
    const held = item.modifiers.map(m => definition(engine, m.id));
    if (held.filter(m => m.affixType === 'suffix').length >= affixLimit(item, 'suffix')) return [];
    const groups = new Set(held.flatMap(m => modifierGroups(engine, m)));
    return bloodforgedRowsFor(engine, item.base, currencyId).flatMap(row => {
      const mod = definition(engine, row.id);
      const weight = bloodforgedWeight(item.base, row);
      return mod.affixType === 'suffix' && mod.requiredLevel !== null && mod.requiredLevel <= item.itemLevel &&
        !modifierGroups(engine, mod).some(group => groups.has(group)) && !held.includes(mod) && weight > 0
        ? [{ mod, weight }] : [];
    });
  }
  const staged = kind === 'upgrade'
    ? { ...unmarked, modifiers: item.modifiers.filter(m => m.id !== modifierId) } : unmarked;
  const pool = eligibleMods(engine, staged).map(row => row.mod)
    .filter(m => m.affixType === side && (kind === 'upgrade' ?
      modifierFamily(engine, m) === modifierFamily(engine, original) && modifierLevel(engine, m) > minimumLevel
      : modifierLevel(engine, m) >= minimumLevel));
  const next = kind === 'upgrade' ? Math.min(...pool.map(m => modifierLevel(engine, m))) : null;
  return pool.filter(m => next === null || modifierLevel(engine, m) === next).map(mod => ({ mod, weight: 1 }));
}

export function canApplyForgemark(engine: Engine, item: Item, id: string, selectedModifierId?: string): string | null {
  const rule = markRules[id];
  const upgrade = upgradeRules[id];
  const bloodmark = bloodmarkRules[id];
  if (!rule && !upgrade && !bloodmark) return 'This Forgemark currency is unsupported.';
  if (engine.base.id !== item.base.id) return 'This item does not match the selected PoE2 engine base.';
  const malformed = validateItem(engine, item);
  if (malformed) return malformed;
  if (mutationBlock(item)) return mutationBlock(item);
  if (!currencyTargetMatches(id, item.base)) return 'This Forgemark does not target this item class.';
  if (item.rarity !== 'rare') return 'Forgemarks require a Rare item.';
  if (item.fracturedId) return 'Items with a fractured modifier cannot receive another Forgemark or Bloodmark.';
  const marked = (item as MarkedItem).forgemark;
  if (upgrade) {
    if (marked) return 'Resolve the current Forgemark before applying an upgrading mark.';
    if (item.itemLevel > 35) return 'Upgrading Forgemarks require item level 35 or lower.';
    if (!selectedModifierId || !item.modifiers.some(row => row.id === selectedModifierId && row.id !== item.fracturedId))
      return 'Choose an existing, unfractured explicit modifier to upgrade.';
    const mod = definition(engine, selectedModifierId);
    if (mod.affixType !== 'prefix' && mod.affixType !== 'suffix') return 'Only ordinary prefixes and suffixes can be upgraded.';
    if (!reforgingPool(engine, projectMark(engine, item, id,
      item.modifiers.find(m => m.id === selectedModifierId)!)).length)
      return 'No stronger eligible tier is recorded for this modifier and item level.';
    return null;
  }
  if (marked) return 'This item already has an unresolved Forgemark.';
  if (!selectedModifierId) return 'Choose an explicit modifier to replace with the Forgemark.';
  const modifier = item.modifiers.find(row => row.id === selectedModifierId);
  if (!modifier || modifier.id === item.fracturedId) return 'Choose an existing, unfractured explicit modifier.';
  const mod = definition(engine, modifier.id);
  if (bloodmark && mod.affixType !== 'suffix') return 'Bloodmarks can replace only a suffix.';
  if (bloodmark && item.itemLevel < 65) return 'Bloodvial outcomes require item level 65 or higher.';
  if (bloodmark && !bloodforgedRowsFor(engine, item.base, id).length)
    return 'No positive-weight, text-resolved Bloodforged outcome is pinned for this base and Bloodvial.';
  if (!bloodmark && mod.affixType !== 'prefix' && mod.affixType !== 'suffix') return 'Forgemarks can replace only an ordinary prefix or suffix.';
  if (rule && item.itemLevel < rule.floor) return `This Forgemark requires item level ${rule.floor} or higher.`;
  if (!reforgingPool(engine, projectMark(engine, item, id, modifier)).length)
    return 'No legal replacement modifier is available after removing the selected modifier.';
  return null;
}

export function markPoolPaths(engine: Engine, item: Item, id: string) {
  return item.modifiers.flatMap(removed => {
    if (canApplyForgemark(engine, item, id, removed.id)) return [];
    const marked = projectMark(engine, item, id, removed);
    return [{ removed, mods: reforgingPool(engine, marked).map(row => row.mod) }];
  });
}

export function applyForgemark(engine: Engine, item: Item, id: string, _rng: Rng, selectedModifierId?: string): { readonly ok: true; readonly item: Item & { readonly forgemark?: ForgemarkState } } | { readonly ok: false; readonly reason: string } {
  const reason = canApplyForgemark(engine, item, id, selectedModifierId);
  if (reason) return { ok: false, reason };
  return { ok: true, item: projectMark(engine, item, id, item.modifiers.find(m => m.id === selectedModifierId)!) };
}

export function validateForgemark(engine: Engine, item: Item): string | null {
  const marked = (item as MarkedItem).forgemark;
  if (!marked) return null;
  if (engine.base.id !== item.base.id) return 'Forgemark state does not match the selected PoE2 engine base.';
  if (marked.kind !== 'replace' && marked.kind !== 'upgrade' && marked.kind !== 'bloodmark') return 'Forgemark state has an invalid kind.';
  if (marked.kind === 'replace' && !markRules[marked.currencyId]) return 'Forgemark state references an unsupported mark currency.';
  if (marked.kind === 'upgrade' && !upgradeRules[marked.currencyId]) return 'Forgemark state references an unsupported upgrade currency.';
  if (marked.kind === 'bloodmark' && !bloodmarkRules[marked.currencyId]) return 'Forgemark state references an unsupported Bloodmark currency.';
  if (marked.side !== 'prefix' && marked.side !== 'suffix') return 'Forgemark state has an invalid affix side.';
  if (!Number.isSafeInteger(marked.minimumLevel) || marked.minimumLevel < 0) return 'Forgemark state has an invalid tier floor.';
  const original = engine.byId.get(marked.modifierId);
  if (!original) return 'Forgemark state references an unknown source modifier.';
  if (marked.kind === 'bloodmark' && (marked.upgraded || marked.side !== 'suffix' || original.affixType !== 'suffix' ||
      marked.minimumLevel !== 65 || item.itemLevel < 65 || !currencyTargetMatches(marked.currencyId, item.base) ||
      item.modifiers.some(row => row.id === marked.modifierId) || !bloodforgedRowsFor(engine, item.base, marked.currencyId).length))
    return 'Unresolved Bloodmark state does not match a removed suffix and a resolvable pinned outcome pool.';
  if (marked.kind === 'upgrade' && (!marked.upgraded || !upgradeRules[marked.currencyId] ||
      !currencyTargetMatches(marked.currencyId, item.base) || !item.modifiers.some(row => row.id === marked.modifierId) ||
      original.affixType !== marked.side || marked.minimumLevel !==
        modifierLevel(engine, original)))
    return 'Upgrading Forgemark state does not match a present modifier and currency.';
  if (marked.kind === 'upgrade' && item.itemLevel > 35)
    return 'Upgrading Forgemark state exceeds the pinned item level 35 limit.';
  if (marked.kind === 'replace' && (marked.upgraded || !markRules[marked.currencyId] ||
      !currencyTargetMatches(marked.currencyId, item.base) || item.modifiers.some(row => row.id === marked.modifierId) ||
      original.affixType !== marked.side || marked.minimumLevel !== markRules[marked.currencyId]!.floor))
    return 'Forgemark state does not match a removed modifier and currency.';
  if (item.fracturedId) return 'An unresolved Forgemark conflicts with a fractured modifier.';
  if (item.rarity !== 'rare' || modifierLevel(engine, original) > item.itemLevel ||
      !reforgingPool(engine, item).length)
    return 'The marked modifier has no legal Reforging Bench outcome on this item.';
  return null;
}

export function applyReforgingBench(engine: Engine, item: Item, rng: Rng): { readonly ok: true; readonly item: Item; readonly sampledUniformly: true } | { readonly ok: true; readonly item: Item; readonly sampledUniformly: true; readonly sampledByPinnedWeights: true } | { readonly ok: false; readonly reason: string } {
  const marked = (item as MarkedItem).forgemark;
  const invalid = validateItem(engine, item);
  if (invalid) return { ok: false, reason: invalid };
  if (!marked) return { ok: false, reason: 'The item has no unresolved Forgemark.' };
  const pool = reforgingPool(engine, item);
  if (!pool.length) return { ok: false, reason: 'No eligible modifier matches the mark.' };
  let ticket = rng.next() * pool.reduce((sum, row) => sum + row.weight, 0);
  const selected = pool.find(row => (ticket -= row.weight) < 0)!.mod;
  const rolled = rollModifier(selected, rng);
  const { forgemark: _pending, ...resolved } = item;
  if (marked.kind === 'upgrade') {
    const modifiers = item.modifiers.map(m => m.id === marked.modifierId ? rolled : m);
    return { ok: true, item: Object.freeze(reconcileCrafts({ ...resolved, modifiers: Object.freeze(modifiers) })),
      sampledUniformly: true };
  }
  const added: RolledModifier = marked.kind === 'bloodmark'
    ? Object.freeze({ ...rolled, origin: 'bloodforged', sourceId: marked.currencyId }) : rolled;
  return { ok: true, item: Object.freeze({ ...resolved, modifiers: Object.freeze([...item.modifiers, added]),
    fracturedId: selected.id }), sampledUniformly: true,
    ...(marked.kind === 'bloodmark' && { sampledByPinnedWeights: true as const }) };
}

export interface RecombinationPreview {
  readonly ok: boolean;
  readonly reason: string | null;
  readonly choices: readonly BenchAffixChoice[];
  readonly selected: RecombinationSelection;
  readonly successChance: null;
  readonly artifactCost: null;
  readonly samplingModel: 'uniform-success-failure';
  readonly warning: string;
}

const warning = 'The pinned item export has no recombination weight table or Artifact-cost schedule; odds and cost are unknown.';

function choices(engine: Engine, item: Item, input: 'primary' | 'secondary', selected: readonly number[]) {
  return item.modifiers.map((row, index) => {
    const mod = engine.byId.get(row.id);
    return Object.freeze({
      input, index, modifierId: row.id,
      affix: mod?.affixType === 'prefix' || mod?.affixType === 'suffix' ? mod.affixType : 'other' as const,
      displayName: mod?.name ?? null, selected: selected.includes(index),
    });
  });
}

/** Validate a recombination without consuming RNG or mutating either input. */
export function previewRecombination(
  primaryEngine: Engine,
  primary: Item,
  secondaryEngine: Engine,
  secondary: Item,
  selected: RecombinationSelection,
): RecombinationPreview {
  const fail = (reason: string): RecombinationPreview => Object.freeze({
    ok: false, reason, choices: Object.freeze([
      ...choices(primaryEngine, primary, 'primary', selected.primary),
      ...choices(secondaryEngine, secondary, 'secondary', selected.secondary),
    ]), selected, successChance: null, artifactCost: null, samplingModel: 'uniform-success-failure', warning,
  });
  if (primary.rarity === 'normal' || secondary.rarity === 'normal') return fail('Both inputs must be Magic or Rare equipment.');
  if (primary.base.id !== primaryEngine.base.id || secondary.base.id !== secondaryEngine.base.id)
    return fail('Each item must match its selected PoE2 engine base.');
  const primaryProblem = validateItem(primaryEngine, primary);
  const secondaryProblem = validateItem(secondaryEngine, secondary);
  if (primaryProblem || secondaryProblem) return fail(primaryProblem ?? secondaryProblem!);
  if (primary.modifiers.some(row => !primaryEngine.byId.has(row.id)) || secondary.modifiers.some(row => !secondaryEngine.byId.has(row.id)))
    return fail('One or more input modifiers are missing from the selected PoE2 catalog.');
  if (mutationBlock(primary) || mutationBlock(secondary)) return fail(mutationBlock(primary) ?? mutationBlock(secondary)!);
  if (primary.base.itemClass !== secondary.base.itemClass) return fail('Both inputs must have the same item class.');
  if (primary.base.category !== secondary.base.category) return fail('Both inputs must be equipment in the same category.');
  if (primary.base.id !== secondary.base.id || primary.itemLevel !== secondary.itemLevel)
    return fail('The local uniform sample only supports the same exact base and item level on both inputs.');
  if (!/^(one hand axe|one hand mace|one hand sword|two hand axe|two hand mace|two hand sword|bow|crossbow|claw|dagger|flail|spear|warstaff|staff|wand|sceptre|talisman|quiver|helmet|body armour|gloves|boots|buckler|crestshield|targe|towershield|focus|belt|ring|amulet|traptool)$/i.test(primary.base.itemClass))
    return fail('Only weapons, armour, quivers and jewellery are supported by this recombination sample.');
  if (primary.fracturedId || secondary.fracturedId || primary.quality || secondary.quality ||
      primary.sockets.length || secondary.sockets.length || primary.craftedId || secondary.craftedId ||
      primary.instilledNotable || secondary.instilledNotable ||
      primary.modifiers.some(row => row.origin && row.origin !== 'natural') || secondary.modifiers.some(row => row.origin && row.origin !== 'natural'))
    return fail('Fractured, quality-modified, socketed or special-origin inputs are not supported by this sample.');
  if (!selected.primary.length || !selected.secondary.length) return fail('Select at least one modifier from each input.');
  if (new Set(selected.primary).size !== selected.primary.length || new Set(selected.secondary).size !== selected.secondary.length)
    return fail('A modifier cannot be selected more than once.');
  for (const [item, indices] of [[primary, selected.primary], [secondary, selected.secondary]] as const) {
    if (indices.some(index => !Number.isSafeInteger(index) || index < 0 || index >= item.modifiers.length))
      return fail('A selected modifier is stale or unavailable.');
    const rows = indices.map(index => item.modifiers[index]!);
    if (rows.some(row => !['prefix', 'suffix'].includes(definition(item === primary ? primaryEngine : secondaryEngine, row.id).affixType)))
      return fail('Only ordinary explicit prefixes and suffixes are supported.');
  }
  const all = [...selected.primary.map(i => primary.modifiers[i]!), ...selected.secondary.map(i => secondary.modifiers[i]!)];
  if (new Set(all.map(row => row.id)).size !== all.length)
    return fail('The selected inputs contain a duplicate modifier identity; this sample will not silently discard a selection.');
  const cap = primary.base.itemClass.toLowerCase() === 'jewel' ? 2 : 3;
  if (all.filter(row => definition(primaryEngine, row.id).affixType === 'prefix').length > cap ||
      all.filter(row => definition(primaryEngine, row.id).affixType === 'suffix').length > cap)
    return fail('The combined selection exceeds the output affix limit.');
  let candidate: Item = { ...primary, rarity: 'rare', modifiers: [] };
  for (const row of all) {
    if (!eligibleMods(primaryEngine, candidate).some(({ mod }) => mod.id === row.id))
      return fail('A selected modifier conflicts with the output base, item level or another selected modifier.');
    candidate = { ...candidate, modifiers: [...candidate.modifiers, row] };
  }
  return Object.freeze({ ok: true, reason: null, choices: Object.freeze([
    ...choices(primaryEngine, primary, 'primary', selected.primary),
    ...choices(secondaryEngine, secondary, 'secondary', selected.secondary),
  ]), selected, successChance: null, artifactCost: null, samplingModel: 'uniform-success-failure', warning });
}

export function applyRecombination(
  primaryEngine: Engine,
  primary: Item,
  secondaryEngine: Engine,
  secondary: Item,
  selected: RecombinationSelection,
  rng: Rng,
): { readonly ok: false; readonly reason: string; readonly consumedInputs: false } | { readonly ok: true; readonly outcome: 'failure'; readonly item: null; readonly consumedInputs: true; readonly artifactCost: null; readonly samplingModel: 'uniform-success-failure' } | { readonly ok: true; readonly outcome: 'success'; readonly item: Item; readonly consumedInputs: true; readonly artifactCost: null; readonly samplingModel: 'uniform-success-failure' } {
  const preview = previewRecombination(primaryEngine, primary, secondaryEngine, secondary, selected);
  if (!preview.ok) return Object.freeze({ ok: false, reason: preview.reason!, consumedInputs: false });
  if (rng.next() < 0.5) return Object.freeze({ ok: true, outcome: 'failure', item: null, consumedInputs: true, artifactCost: null, samplingModel: preview.samplingModel });
  const mods = [...selected.primary.map(i => primary.modifiers[i]!), ...selected.secondary.map(i => secondary.modifiers[i]!)];
  const unique = [...new Map(mods.map(row => [row.id, row])).values()];
  return Object.freeze({ ok: true, outcome: 'success', item: Object.freeze({ ...primary, rarity: 'rare', modifiers: Object.freeze(unique) }), consumedInputs: true, artifactCost: null, samplingModel: preview.samplingModel });
}
