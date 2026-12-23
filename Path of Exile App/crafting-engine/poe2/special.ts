import { withGrantedSkills } from './granted-skills.ts';
import { beltSlotsKnown } from './belt.ts';
import { createItem, siblingEngine, hasVariableImplicit, rollImplicits, type Augment, type BaseRecord, type Engine, type Item, type Rng } from './engine.ts';
import { applyInfuser, canApplyInfuser, infuserNames } from './infusers.ts';
import { applyCorruption, canCorrupt, corruptionIds } from './corruption.ts';
import { generatedChanceUniques, generatedAncientsPools } from './special-pools.generated.ts';

/** State that ordinary affix rolls cannot represent. It is deliberately explicit. */
export interface SpecialState {
  readonly corrupted?: boolean;
  readonly mirrored?: boolean;
  readonly sanctified?: boolean;
  readonly destroyed?: boolean;
  readonly hinekoraLock?: boolean;
  readonly uniqueId?: string;
  readonly uniqueRecipe?: string;
  readonly uniqueModifiers?: readonly string[];
  readonly putrefied?: boolean;
  readonly ancientsBaseId?: string;
  readonly chanceOutcome?: 'unique' | 'destroyed' | 'protected-failure';
}
export interface ChanceUnique {
  readonly id: string;
  readonly name: string;
  readonly baseId: string;
  readonly itemClass: string;
  readonly rarity: string;
  readonly chanceable: true;
  readonly sockets?: number;
  readonly modifiers: readonly string[];
}

export interface AncientsPool {
  readonly itemClass: string;
  readonly minimumReviewedLevel: number;
  readonly inputs: readonly string[];
  readonly outcomes: readonly string[];
}

export const ancientsOmen = 'Omen of the Ancients';

export function ancientsPool(base: BaseRecord) {
  return generatedAncientsPools.find(pool => pool.itemClass === base.itemClass && pool.inputs.includes(base.id));
}

export function ancientsReason(item: Item): string | null {
  const pool = ancientsPool(item.base);
  if (!pool)
    return 'A complete class-wide unique pool is only reviewed for ordinary Foci. Runeforged bases are unverified.';
  if (item.rarity !== 'normal') return 'Omen of the Ancients requires a Normal item.';
  if (item.itemLevel < pool.minimumReviewedLevel)
    return 'Lower-level pools are unresolved. Use item level ' + pool.minimumReviewedLevel + ' or higher.';
  if (item.quality || item.qualityType || item.sockets.length || item.socketTopology || item.infusion)
    return 'Socket and quality transfer are unverified. Use an unmodified base without sockets or quality.';
  return null;
}

/** Chance pool includes only individually verified non-restricted unique outcomes. */
export function chancePoolForBase(base: BaseRecord): readonly ChanceUnique[] {
  return generatedChanceUniques.filter(unique => unique.baseId === base.id);
}

function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const templateRange = /(\+?)\(([+-]?\d+(?:\.\d+)?)\s*[–-]\s*([+-]?\d+(?:\.\d+)?)\)(% (?:increased|reduced)\b)?/g;

// Use the finest printed precision as the simulation step. Integer arithmetic
// keeps inclusive endpoints reachable even for ranges such as 0.06 to 0.1.
function scaledRange(low: string, high: string) {
  const precision = Math.max(low.split('.')[1]?.length ?? 0, high.split('.')[1]?.length ?? 0);
  const scale = 10 ** precision;
  const a = Math.round(Number(low) * scale);
  const b = Math.round(Number(high) * scale);
  const min = Math.min(a, b);
  const max = Math.max(a, b);
  if (![scale, a, b, max - min + 1].every(Number.isSafeInteger))
    throw Error('The modifier range exceeds safe decimal precision.');
  return { min, max, scale };
}

// Preserve printed precision and express a negative percentage as the opposite
// direction. For example a negative resistance is "-15%", never "+-15%".
function rangeToken(value: number, plus: string, direction: string) {
  if (value < 0 && direction)
    return String(-value) + (direction === '% increased' ? '% reduced' : '% increased');
  return (value < 0 ? '' : plus) + value + direction;
}

export function rollModifierText(text: string, rng: Rng): string {
  return text.replace(templateRange, (_match, plus, low, high, direction = '') => {
    const { min, max, scale } = scaledRange(low, high);
    return rangeToken((min + Math.floor(rng.next() * (max - min + 1))) / scale, plus, direction);
  });
}

export function validRolledModifier(template: string, actual: string): boolean {
  const ranges = [];
  let pattern = '';
  let cursor = 0;
  for (const match of template.matchAll(templateRange)) {
    const index = match.index!;
    const direction = match[4] ?? '';
    pattern += escapeRegex(template.slice(cursor, index)) +
      '([+-]?\\d+(?:\\.\\d+)?' + (direction ? '% (?:increased|reduced)' : '') + ')';
    ranges.push({ ...scaledRange(match[2]!, match[3]!), plus: match[1]!, direction });
    cursor = index + match[0].length;
  }
  pattern += escapeRegex(template.slice(cursor));
  const result = actual.match(new RegExp('^' + pattern + '$'));
  if (!result || result[0] !== actual) return false;
  return ranges.every(({ min, max, scale, plus, direction }, index) => {
    const token = result[index + 1]!;
    const value = parseFloat(token) * (direction && !token.endsWith(direction) ? -1 : 1);
    const units = Math.round(value * scale);
    return Number.isSafeInteger(units) && units >= min && units <= max &&
      rangeToken(units / scale, plus, direction) === token;
  });
}

/** Validate unique outcomes against the canonical pinned catalog and rolled text ranges. */
export function validateChanceResult(item: Item, engine?: Engine): string | null {
  const s = state(item);
  if (item.base.itemClass === 'Belt' && !beltSlotsKnown(item))
    return 'A Chance result on a belt requires its exact Charm Slot implicit.';
  if (s.ancientsBaseId !== undefined) {
    const pool = generatedAncientsPools.find(p => p.inputs.includes(s.ancientsBaseId!));
    const source = engine && siblingEngine(engine, s.ancientsBaseId);
    if (s.chanceOutcome !== 'unique' || !s.uniqueId || !pool?.outcomes.includes(s.uniqueId) ||
        item.itemLevel < pool.minimumReviewedLevel || pool.itemClass !== item.base.itemClass ||
        (engine && (!source || (source.base.dropLevel ?? 1) > item.itemLevel)))
      return 'Invalid Omen of the Ancients input or output.';
  }
  if (s.chanceOutcome === 'destroyed' || s.chanceOutcome === 'protected-failure') {
    if (item.rarity !== 'normal' || s.uniqueId || s.uniqueModifiers ||
        !!s.destroyed !== (s.chanceOutcome === 'destroyed') || !chancePoolForBase(item.base).length)
      return 'Invalid Chance failure state for this base.';
    return null;
  }
  if (s.chanceOutcome !== 'unique') return 'Missing Chance outcome.';
  if (item.rarity !== 'unique' || !s.uniqueId) return 'Chance result is missing its unique rarity or catalog identity.';
  const canonical = generatedChanceUniques.find(unique => unique.id === s.uniqueId);
  if (!canonical || canonical.baseId !== item.base.id ||
      canonical.itemClass.toLowerCase() !== item.base.itemClass.toLowerCase())
    return 'Chance result unique ID does not match this base and item class.';
  const rolled = s.uniqueModifiers;
  if (!rolled || rolled.length !== canonical.modifiers.length ||
      !rolled.every((line, index) => validRolledModifier(canonical.modifiers[index]!, line)))
    return 'Chance result modifier text does not match canonical unique templates and roll ranges.';
  return null;
}

type SpecialItem = Item & { readonly special?: SpecialState };

const rawNames: Readonly<Record<string, string>> = Object.freeze({
  'Metadata/Items/Currency/CurrencyUpgradeRandomly': 'Orb of Chance',
  'Metadata/Items/Currency/CurrencyCorrupt': 'Vaal Orb',
  'Metadata/Items/Currency/CurrencyDuplicate': 'Mirror of Kalandra',
  'Metadata/Items/Currency/CurrencyHinekorasLock': "Hinekora's Lock",
  'Metadata/Items/Currency/CurrencyIncursionExtractAllSocketablesCurrency': 'Orb of Extraction',
  'Metadata/Items/Currency/CurrencyIncursionModifySoulCore': 'Core Destabiliser',
  'Metadata/Items/Currency/CurrencyIncursionDoubleCorrupt': "Architect's Orb",
  'Metadata/Items/Currency/CurrencyIncursionMutateUnique': 'Vaal Cultivation Orb',
  'Metadata/Items/Currency/CurrencyIncursionWeaponOrArmourQualityHigh': "Vaal Armourer's Infuser",
  'Metadata/Items/Currency/CurrencyIncursionMartialWeaponQuality': "Vaal Blacksmith's Infuser",
  'Metadata/Items/Currency/CurrencyIncursionCasterWeaponQuality': "Vaal Arcanist's Infuser",
  'Metadata/Items/Currency/CurrencyIncursionJewelleryQuality': 'Vaal Catalysing Infuser',
  'Metadata/Items/Currency/CurrencyIncursionMutateCorruptionEnchantWeapon': "Yaomac's Orb of Sacrifice",
  'Metadata/Items/Currency/CurrencyIncursionMutateCorruptionEnchantArmour': "Kopec's Orb of Sacrifice",
  'Metadata/Items/Currency/CurrencyIncursionMutateCorruptionEnchantJewellery': "Kamasa's Orb of Sacrifice",
  'Metadata/Items/Currency/CurrencyIncursionMutateCorruptionEnchantJewel': "Yugul's Orb of Sacrifice",
  'Metadata/Items/Currency/CurrencyIncursionCorruptTablet': 'Ancient Infuser',
});
export const specialNames: ReadonlyMap<string, string> = new Map(Object.entries(rawNames));

export const specialOmenNames = Object.freeze([
  'Omen of Chance', 'Omen of the Ancients', 'Omen of Corruption', 'Omen of Sanctification', 'Omen of the Blessed',
]);

const omenTriggers: Readonly<Record<string, string>> = Object.freeze({
  'Omen of Chance': 'Orb of Chance',
  'Omen of the Ancients': 'Orb of Chance',
  'Omen of Corruption': 'Vaal Orb',
  'Omen of Sanctification': 'Divine Orb',
  'Omen of the Blessed': 'Divine Orb',
});

const mirrorClasses = new Set([
  'amulet', 'belt', 'body armour', 'boots', 'gloves', 'helmet', 'quiver', 'ring',
  'shield', 'towershield', 'tower shield', 'traptool', 'focus', 'talisman', 'charm', 'life flask', 'mana flask', 'wand', 'staff', 'sceptre', 'bow', 'crossbow', 'claw',
  'dagger', 'flail', 'one hand axe', 'one hand mace', 'one hand sword', 'spear', 'warstaff',
  'two hand axe', 'two hand mace', 'two hand sword', 'targe', 'crestshield', 'buckler',
]);
const cls = (item: Item) => item.base.itemClass.toLowerCase().replace(/[_-]/g, ' ').trim();
const state = (item: Item) => (item as SpecialItem).special ?? {};
/** Returns null when supported and legal; unknown results stay blocked. */
export function canApplySpecial(
  _engine: Engine,
  item: Item,
  id: string,
  omens: readonly string[] = [],
  uniques: readonly ChanceUnique[] = [],
): string | null {
  const name = specialNames.get(id);
  if (!name) return 'Unknown special currency.';
  if (infuserNames.has(id)) return canApplyInfuser(_engine, item, id);
  if (corruptionIds.has(id)) return canCorrupt(_engine, item, id, omens);
  const s = state(item);
  if (s.destroyed) return 'This item was destroyed.';
  if (s.corrupted) return 'Corrupted items cannot be modified again.';
  if (s.mirrored) return 'Mirrored items cannot be modified.';
  if (s.sanctified) return 'Sanctified items cannot be modified.';
  if (name === 'Mirror of Kalandra') {
    if (item.rarity === 'unique') return 'Mirror of Kalandra cannot target a unique item.';
    if (!mirrorClasses.has(cls(item))) return 'Mirror of Kalandra requires an equipable item.';
    return null;
  }
  if (name === "Hinekora's Lock") {
    if (s.hinekoraLock) return 'This item already has an active Hinekora\'s Lock forecast.';
    return null;
  }
  if (name === 'Orb of Chance') {
    if (item.rarity !== 'normal') return 'Orb of Chance requires a normal item.';
    if (omens.includes(ancientsOmen)) {
      if (omens.includes('Omen of Chance')) return 'Choose only one Chance Omen.';
      const reason = ancientsReason(item);
      if (reason) return reason;
      const pool = ancientsPool(item.base)!;
      for (const uniqueId of pool.outcomes) {
        const unique = generatedChanceUniques.find(u => u.id === uniqueId);
        const output = unique && siblingEngine(_engine, unique.baseId);
        if (!output || output.base.itemClass !== pool.itemClass || (output.base.dropLevel ?? 1) > item.itemLevel)
          return 'A required unique base is missing from the local catalog or unavailable at this level.';
      }
      return null;
    }
    if (item.base.itemClass === 'Belt' && !beltSlotsKnown(item))
      return 'This older belt has no recorded Charm Slot roll. Start a new belt to use Chance.';
    const pool = chanceCandidates(item, uniques);
    if (!pool.length) return 'No evidence-verified chanceable unique candidate exists for this item.';
    return null;
  }
  if (name === 'Orb of Extraction') {
    if (!mirrorClasses.has(cls(item))) return 'Orb of Extraction requires an equipment item.';
    if (!item.sockets.some(augment => augment && !augment.socketBound)) return 'No non-socket-bound Augment can be returned.';
    return null;
  }
  if (name === 'Core Destabiliser') return 'Soul Core modification and destruction outcomes are not represented by the pinned runtime model.';
  if (name === 'Vaal Cultivation Orb') return 'Cultivated unique modifier pools and replacement outcomes are not represented.';
  if (name === 'Ancient Infuser') return 'Tablet corruption outcome pool is not represented by the pinned runtime model.';
  return 'Unsupported special currency.';
}

/** Applies only exact state transitions supported by the current model. */
export function applySpecial(
  engine: Engine,
  item: Item,
  id: string,
  _rng: Rng,
  omens: readonly string[] = [],
  uniques: readonly ChanceUnique[] = [],
): { readonly ok: true; readonly item: Item; readonly secondary?: readonly Item[]; readonly secondaryAugments?: readonly Augment[] } | { readonly ok: false; readonly reason: string } {
  if (infuserNames.has(id)) return applyInfuser(engine, item, id, _rng);
  if (corruptionIds.has(id)) return applyCorruption(engine, item, id, _rng, omens);
  const reason = canApplySpecial(engine, item, id, omens, uniques);
  if (reason) return { ok: false, reason };
  const name = specialNames.get(id)!;
  if (name === 'Mirror of Kalandra') {
    const copy = { ...item, special: { ...state(item), mirrored: true, hinekoraLock: false } } as Item;
    const primary = clearHinekoraLock(item);
    return { ok: true, item: primary, secondary: [copy] };
  }
  if (name === "Hinekora's Lock")
    return { ok: true, item: { ...item, special: { ...state(item), hinekoraLock: true } } as Item };
  if (name === 'Orb of Chance') {
    if (omens.includes(ancientsOmen)) {
      const pool = ancientsPool(item.base)!;
      const id = pool.outcomes[Math.floor(_rng.next() * pool.outcomes.length)]!;
      const unique = generatedChanceUniques.find(u => u.id === id)!;
      const base = siblingEngine(engine, unique.baseId)!.base;
      const fresh = createItem(base, item.itemLevel);
      return { ok: true, item: upgradeToUnique(fresh, unique, _rng, item.base.id) };
    }
    const pool = chanceCandidates(item, uniques);
    const result = applyChance(item, _rng, pool, omens.includes('Omen of Chance'));
    return result;
  }
  if (name === 'Orb of Extraction') {
    const secondaryAugments = item.sockets.filter((augment): augment is Augment => !!augment && !augment.socketBound);
    return {
      ok: true,
      item: { ...item, sockets: item.sockets.map(augment => augment?.socketBound ? augment : null), special: { ...state(item), destroyed: true, hinekoraLock: false } } as Item,
      secondaryAugments,
    };
  }
  return { ok: false, reason: 'No exact supported result is available.' };
}

/** Trigger is known, but the numeric transformation is not safe to commit from current evidence. */
export function canApplySanctificationOmen(item: Item, currencyName: string, omens: readonly string[]): string | null {
  if (currencyName !== 'Divine Orb' || !omens.includes('Omen of Sanctification')) return null;
  if (item.rarity !== 'rare') return 'Omen of Sanctification requires a rare item.';
  if (state(item).corrupted || state(item).mirrored || state(item).destroyed)
    return 'This item cannot be sanctified in its current state.';
  return 'Sanctification modifier scaling and per-stat rounding are not represented; no state was committed.';
}

/** Any committed modification consumes Hinekora's Lock forecasting state. */
export function clearHinekoraLock(item: Item): Item {
  if (!state(item).hinekoraLock) return item;
  return { ...item, special: { ...state(item), hinekoraLock: false } } as Item;
}

/** Exact-base Chance candidates from the local uniques catalog, after caller evidence filtering. */
export function chanceCandidates(item: Item, uniques: readonly ChanceUnique[]): readonly ChanceUnique[] {
  const requestedIds = new Set(uniques.map(unique => unique.id));
  const pool = chancePoolForBase(item.base);
  // A caller can supply identities, but cannot narrow the roll to the desired Unique.
  return pool.every(u => requestedIds.has(u.id) && u.itemClass === item.base.itemClass) ? pool : [];
}

/** Chance result requires an externally curated chanceable candidate list. Rates remain unknown. */
export function applyChance(
  item: Item,
  rng: Rng,
  candidates: readonly ChanceUnique[],
  omenOfChance = false,
): { readonly ok: true; readonly item: Item } | { readonly ok: false; readonly reason: string } {
  if (item.rarity !== 'normal') return { ok: false, reason: 'Orb of Chance requires a normal item.' };
  if (item.base.itemClass === 'Belt' && !beltSlotsKnown(item))
    return { ok: false, reason: 'Missing belt Charm Slot implicit.' };
  const verified = chanceCandidates(item, candidates);
  if (!verified.length) return { ok: false, reason: 'No evidence-verified chanceable unique candidate exists for this item.' };
  const choice = Math.floor(rng.next() * (verified.length + 1));
  if (choice === verified.length && omenOfChance)
    return { ok: true, item: { ...item, special: { ...state(item), chanceOutcome: 'protected-failure', hinekoraLock: false } } as Item };
  if (choice === verified.length)
    return { ok: true, item: { ...item, special: { ...state(item), destroyed: true, chanceOutcome: 'destroyed', hinekoraLock: false } } as Item };
  return { ok: true, item: upgradeToUnique(item, verified[choice]!, rng) };
}

function upgradeToUnique(item: Item, unique: ChanceUnique, rng: Rng, ancientsBaseId?: string): Item {
  return withGrantedSkills({
    ...item, rarity: 'unique', modifiers: [],
    sockets: [...item.sockets, ...Array(Math.max(0, (unique.sockets ?? 0) - item.sockets.length)).fill(null)],
    special: {
      ...state(item), uniqueId: unique.id, chanceOutcome: 'unique', hinekoraLock: false,
      ...(ancientsBaseId && { ancientsBaseId }),
      uniqueModifiers: unique.modifiers.map(text => rollModifierText(text, rng)),
    },
  }, rng);
}

/**
 * An Omen only triggers when its exact currency name is used. This helper is
 * informational so callers can preserve unrelated active Omens.
 */
export function triggeredSpecialOmens(currencyName: string, omens: readonly string[]): readonly string[] {
  return omens.filter(omen => omenTriggers[omen] === currencyName);
}

export function canApplyBlessedOmen(item: Item, currencyName: string, omens: readonly string[]): string | null {
  if (currencyName !== 'Divine Orb' || !omens.includes('Omen of the Blessed')) return null;
  if (state(item).destroyed || state(item).corrupted || state(item).mirrored || state(item).sanctified)
    return 'This item cannot be modified in its current state.';
  if (!hasVariableImplicit(item)) return 'There is no variable implicit modifier to reroll.';
  return null;
}

/** Omen of the Blessed narrows a Divine action to variable implicits only. */
export function applyBlessedOmen(item: Item, currencyName: string, rng: Rng, omens: readonly string[]): Item | { readonly error: string } {
  const reason = canApplyBlessedOmen(item, currencyName, omens);
  if (reason) return { error: reason };
  if (currencyName !== 'Divine Orb' || !omens.includes('Omen of the Blessed')) return item;
  return clearHinekoraLock(rollImplicits(item, rng));
}

/** Hinekora's Lock does not consume a roll; forecast on a cloned stream. */
export function forecastNextCurrency<T>(rng: Rng, roll: (previewRng: Rng) => T): T {
  return roll(rng.clone());
}
