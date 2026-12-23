import { itemImplicits } from './belt.ts';
import { canCultivate, cultivate, cultivationGap, vaalCultivationOrb } from './cultivation.ts';
import { canSiphon, useSiphoner, vaalSiphoner } from './siphoner.ts';
import { mutationBlock, sameBase, type ApplyResult, type Engine, type Item, type Rng } from './engine.ts';

export const incursionIds = Object.freeze({
  coreDestabiliser: 'Metadata/Items/Currency/CurrencyIncursionModifySoulCore',
  ancientInfuser: 'Metadata/Items/Currency/CurrencyIncursionCorruptTablet',
  vaalCultivationOrb,
  vaalSiphoner,
  omenOfSanctification: 'Metadata/Items/Currency/OmenOnDivineSanctify',
});

export const incursionNames: ReadonlyMap<string, string> = new Map([
  [incursionIds.coreDestabiliser, 'Core Destabiliser'],
  [incursionIds.ancientInfuser, 'Ancient Infuser'],
  [incursionIds.vaalCultivationOrb, 'Vaal Cultivation Orb'],
  [incursionIds.vaalSiphoner, 'Vaal Siphoner'],
  [incursionIds.omenOfSanctification, 'Omen of Sanctification'],
]);

export interface IncursionSelection {
  readonly omens?: readonly string[];
}

export type SanctifiedRoll = {
  readonly scope: 'implicit' | 'explicit';
  readonly index: number;
  readonly modifierId: string;
  readonly values: Readonly<Record<string, number>>;
  readonly multiplierPercent: number;
};

/** Original rolls are retained. The multiplier is used only to derive effective/display values. */
export interface SanctificationState {
  readonly sourceId: typeof incursionIds.omenOfSanctification;
  readonly oddsModel: 'uniform-legal-sample';
  readonly rolls: readonly SanctifiedRoll[];
}

export type IncursionItem = Item & { readonly sanctification?: SanctificationState };

const blocked = Object.freeze({
  core: 'Core Destabiliser has no complete pinned Soul Core transformation pool and the item model does not represent standalone Soul Core outputs.',
  tablet: 'Ancient Infuser can add a random Tablet modifier, add up to ten uses, or transform to a random Tablet type and reroll its modifiers. The runtime lacks a Tablet-use field and canonical all-Tablet output routing, and the exact additional-use range is undocumented.',
  cultivation: cultivationGap,
});

function itemClass(item: Item): string {
  return item.base.itemClass.toLowerCase().replace(/[_-]/g, ' ').trim();
}

function state(item: Item): SanctificationState | undefined {
  return (item as IncursionItem).sanctification;
}

function rawRows(item: Item, engine: Engine): readonly Omit<SanctifiedRoll, 'multiplierPercent'>[] | string {
  const rows: Omit<SanctifiedRoll, 'multiplierPercent'>[] = [];
  const implicits = itemImplicits(item);
  if (item.implicitRolls !== undefined && item.implicitRolls.length !== implicits.length)
    return 'Implicit rolls do not match the base.';
  for (const [index, line] of implicits.entries()) {
    const rolled = item.implicitRolls?.[index];
    if (rolled && rolled.id !== line.id) return 'Implicit roll identity does not match the base.';
    const values: Record<string, number> = {};
    for (const stat of line.stats) {
      if (rolled) {
        const value = rolled.values[stat.id];
        if (typeof value !== 'number' || !Number.isSafeInteger(value) || stat.min === null || stat.max === null ||
            value < Math.min(stat.min, stat.max) || value > Math.max(stat.min, stat.max))
          return 'Implicit roll values must be valid known integers before Sanctification.';
        values[stat.id] = value;
      } else {
        if (stat.min === null || stat.max === null || stat.min !== stat.max)
          return 'A variable implicit must have its current roll recorded before Sanctification.';
        values[stat.id] = stat.min;
      }
    }
    if (line.stats.length) rows.push({ scope: 'implicit', index, modifierId: line.id, values });
  }
  for (const [index, rolled] of item.modifiers.entries()) {
    const mod = engine.byId.get(rolled.id);
    if (!mod || !mod.stats.length) return 'Every explicit modifier needs a resolved numeric definition.';
    const values: Record<string, number> = {};
    for (const stat of mod.stats) {
      const value = rolled.values[stat.id];
      if (typeof value !== 'number' || !Number.isSafeInteger(value) || stat.min === null || stat.max === null ||
          value < Math.min(stat.min, stat.max) || value > Math.max(stat.min, stat.max))
        return 'Explicit rolls must be valid pinned integers before Sanctification.';
      values[stat.id] = value;
    }
    rows.push({ scope: 'explicit', index, modifierId: rolled.id, values });
  }
  return rows.length ? rows : 'The item has no numeric modifier values to sanctify.';
}

function inputBlocked(item: Item): string | null {
  if (item.rarity !== 'rare') return 'Omen of Sanctification requires a Rare item.';
  if (item.special?.destroyed || item.special?.corrupted || item.special?.mirrored || item.special?.sanctified)
    return 'A destroyed, corrupted, mirrored, or already sanctified item cannot be sanctified.';
  const blockedByEngine = mutationBlock(item);
  return blockedByEngine;
}

function isSanctificationAction(name: string, selection?: IncursionSelection): boolean {
  return (name === 'Divine Orb' && selection?.omens?.includes('Omen of Sanctification') === true) ||
    name === 'Omen of Sanctification' || name === incursionIds.omenOfSanctification;
}

/** Returns null only for an exact supported action. `selection.omens` arms trigger Omens. */
export function canApplyIncursion(
  engine: Engine,
  item: Item,
  name: string,
  selection?: IncursionSelection,
): string | null {
  const action = incursionNames.get(name) ?? name;
  if (!sameBase(engine, item)) return 'Item and crafting engine have different base identities.';
  if (isSanctificationAction(name, selection)) {
    if (name !== 'Divine Orb') return 'Omen of Sanctification is a meta-craft consumed by the next Divine Orb.';
    if (selection?.omens?.includes('Omen of the Blessed'))
      return 'Combining Omen of Sanctification with Omen of the Blessed has no verified interaction rule.';
    const invalid = inputBlocked(item);
    if (invalid) return invalid;
    if (item.pending || item.forgemark) return 'Finish the pending craft decision before Sanctification.';
    if (state(item)) return 'This item already has Sanctification state.';
    const rows = rawRows(item, engine);
    return typeof rows === 'string' ? rows : null;
  }
  if (action === 'Core Destabiliser') {
    if (itemClass(item) !== 'soul core') return 'Core Destabiliser can only target a Soul Core.';
    return blocked.core;
  }
  if (action === 'Ancient Infuser') {
    if (item.base.itemClass.toLowerCase() !== 'toweraugmentation')
      return 'Ancient Infuser can only target a Tablet.';
    return blocked.tablet;
  }
  if (action === 'Vaal Cultivation Orb') return canCultivate(item);
  if (action === 'Vaal Siphoner') return canSiphon(engine, item);
  return 'This Incursion currency or action is unsupported.';
}

/** Uniformly samples a documented Sanctification multiplier, without claiming hidden odds. */
export function applyIncursion(
  engine: Engine,
  item: Item,
  name: string,
  rng: Rng,
  selection?: IncursionSelection,
): ApplyResult {
  const reason = canApplyIncursion(engine, item, name, selection);
  if (reason) return { ok: false, reason };
  if (name === 'Vaal Cultivation Orb' || name === vaalCultivationOrb) return cultivate(engine, item, rng);
  if (name === 'Vaal Siphoner' || name === vaalSiphoner) return useSiphoner(engine, item, rng);
  if (name !== 'Divine Orb') return { ok: false, reason: 'Omen of Sanctification requires a Divine Orb trigger.' };
  const rows = rawRows(item, engine);
  if (typeof rows === 'string') return { ok: false, reason: rows };
  const sanctification: SanctificationState = Object.freeze({
    sourceId: incursionIds.omenOfSanctification,
    oddsModel: 'uniform-legal-sample',
    rolls: Object.freeze(rows.map(row => Object.freeze({
      ...row,
      values: Object.freeze({ ...row.values }),
      multiplierPercent: 78 + Math.floor(rng.next() * 45),
    }))),
  });
  const next = {
    ...item,
    special: { ...item.special, sanctified: true, hinekoraLock: false },
    sanctification,
  } as IncursionItem;
  return { ok: true, item: Object.freeze(next) };
}

/** Derive displayed numeric values while keeping original validated rolls untouched. */
export function sanctifiedValues(
  item: Item,
  scope: SanctifiedRoll['scope'],
  index: number,
): Readonly<Record<string, number>> | null {
  const record = state(item)?.rolls.find(row => row.scope === scope && row.index === index);
  if (!record) return null;
  return Object.freeze(Object.fromEntries(Object.entries(record.values).map(([id, value]) =>
    [id, Math.round(value * record.multiplierPercent / 100)])));
}

/** Validate the separate multiplier record against the retained normal item rolls. */
export function validateSanctificationState(item: Item, engine: Engine): string | null {
  const sanctification = state(item);
  if (!sanctification) return item.special?.sanctified
    ? 'Sanctified item is missing its validated multiplier state.' : null;
  if (!item.special?.sanctified || item.rarity !== 'rare' || sanctification.sourceId !== incursionIds.omenOfSanctification ||
      sanctification.oddsModel !== 'uniform-legal-sample' || !Array.isArray(sanctification.rolls) ||
      !Array.isArray(item.modifiers) || !Array.isArray(item.base?.implicit))
    return 'Invalid Sanctification source or odds model.';
  const rows = rawRows({ ...item, special: { ...item.special, sanctified: false } }, engine);
  if (typeof rows === 'string') return rows;
  if (sanctification.rolls.length !== rows.length) return 'Sanctification multiplier count does not match the item.';
  const keys = new Set<string>();
  for (const row of sanctification.rolls) {
    if (!row || typeof row !== 'object' || !['implicit', 'explicit'].includes(row.scope) ||
        !Number.isSafeInteger(row.index) || row.index < 0 || typeof row.modifierId !== 'string' ||
        !row.values || typeof row.values !== 'object' || Array.isArray(row.values))
      return 'Sanctification state contains a malformed roll record.';
    const key = `${row.scope}:${row.index}`;
    const original = rows.find(candidate => candidate.scope === row.scope && candidate.index === row.index);
    if (keys.has(key) || !original || row.modifierId !== original.modifierId ||
        row.multiplierPercent < 78 || row.multiplierPercent > 122 || !Number.isSafeInteger(row.multiplierPercent) ||
        JSON.stringify(row.values) !== JSON.stringify(original.values))
      return 'Sanctification multipliers do not match the retained original rolls.';
    keys.add(key);
  }
  return null;
}

export const incursionBlockReasons = blocked;
