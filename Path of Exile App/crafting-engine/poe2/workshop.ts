import {
  CURRENCIES, applyCurrency, canApply, mutationBlock, validateItem, siblingEngine,
  type Currency, type Engine, type Item, type Rng, type ApplyResult, type RolledModifier,
} from './engine.ts';
import { essenceInventoryNames, essenceNames, canApplyEssence, applyEssence, isRareEssence,
  essenceOmenNames, essencePoolPaths } from './essences.ts';
import { qualityNames, canApplyQuality, applyQuality } from './quality.ts';
import { currencyCategories, currencyIdentity, currencyNames, WORKSHOP_RULES } from './identities.ts';
import { abyssOmenNames, abyssPlan, abyssReason, abyssTrigger, beginAbyss, boneNames, chooseAbyss,
  eligibleAbyssMods, rerollAbyss, revealAbyss } from './abyss.ts';
import { canApplyVaalTarget, vaalTargetIds } from './vaal-targets.ts';
import { applyRuneforge, canRuneforge, getRuneforgeRecipe, runeforgingIds } from './runeforge.ts';
import { currencyEvidence, unavailableReason } from './support.ts';
import { reconcileCrafts } from './limits.ts';
import { coreProblem, destabiliseCore, destabiliser } from './cores.ts';
import { cultivationNote, vaalCultivationOrb } from './cultivation.ts';
import { canSiphon, useSiphoner, finishSiphon, siphonNote, vaalSiphoner } from './siphoner.ts';
import { canApplyIncursion, applyIncursion, incursionNames } from './incursion.ts';
import { getWorkshopTargetKind } from './targets.ts';
import { infuserNames } from './infusers.ts';
import { doubleEnchant, vaal, vaalNote, architect, architectNote, corruptionIds, corruptionPaths } from './corruption.ts';
import { ancientsOmen, ancientsReason, canApplySpecial, applySpecial, specialNames, chancePoolForBase, clearHinekoraLock } from './special.ts';
import { targetNames, targetOmenNames, canApplyTarget, applyTarget } from './targets.ts';
import { canApplyArtifice, applyArtifice, artificeNames, artificePoolPaths } from './artifice.ts';
import { applyForgemark, applyReforgingBench, canApplyForgemark, forgemarkNames, validateForgemark, markPoolPaths, reforgingPool } from './benches.ts';
import { applyEmotionJewel, applyInstill, canCraftEmotionJewel, canInstill, emotionCurrencies, emotionPoolPaths } from './distillation.ts';
import { catalysing, controlledOrb, orbFamily, orbPoolBranches, type PoolBranch } from './orb-controls.ts';

export const fracture = 'Fracturing Orb';
export const reveal = 'well:reveal';
export const reroll = 'well:reroll';
export const choose = 'well:choose';
export const reforge = 'bench:reforge';
export const recombine = 'bench:recombine';
export const instill = 'bench:instill';
const operations = new Map<string, string>([
  [finishSiphon, 'Complete Vaal Siphoner'],
  [reveal, 'Reveal at Well of Souls'], [reroll, 'Reroll choices'], [choose, 'Choose modifier'],
  [reforge, 'Reforging Bench'], [recombine, 'Recombination'], [instill, 'Instil notable'],
]);
const bones = new Map([...boneNames].map(([id, name]) => [name, id]));
const orbs = new Map(CURRENCIES.map(row => [row.name, row.id]));
const emotionIds = new Set(emotionCurrencies.map(row => row.id));
const ordinaryIds = new Map<string, string>(CURRENCIES.map(row => [row.id, currencyIdentity(row.name)!]));
export const omenTargets = new Map<string, string>();
for (const [name, target] of Object.entries({
  Alchemy: 'alchemy', Coronation: 'regal', Exaltation: 'exalted', Erasure: 'chaos', Annulment: 'annulment',
})) for (const side of ['Sinistral', 'Dextral']) omenTargets.set('Omen of ' + side + ' ' + name, target);
for (const [name, target] of Object.entries({
  'Greater Exaltation': 'exalted', 'Greater Annulment': 'annulment', 'the Blessed': 'divine',
  Whittling: 'chaos', 'Homogenising Coronation': 'regal', 'Homogenising Exaltation': 'exalted',
  'Catalysing Exaltation': 'exalted', Chance: 'Orb of Chance', 'the Ancients': 'Orb of Chance',
  Corruption: 'Vaal Orb', Sanctification: 'divine', Recombination: recombine,
})) omenTargets.set('Omen of ' + name, target);
for (const name of abyssOmenNames) omenTargets.set(name, abyssTrigger(name) === 'reveal' ? reveal : abyssTrigger(name)!);
for (const name of essenceOmenNames) omenTargets.set(name, 'crystallisation');
for (const name of targetOmenNames) omenTargets.set(name, 'chaos');

export const SAMPLING_NOTE = 'Uniform eligible IDs and integer rolls unless specified. Game odds are unknown.';
export const CATALYST_NOTE = 'Experimental weighting uses 1 + 0.2 × quality for matching tags. The game multiplier is unknown.';
export const QUALITY_NOTE = 'This quality gain is a simulation assumption. The exact level-dependent increment is unknown.';

export type WorkshopSelection = string | readonly [string, string, string];
export type Armed = string | readonly string[] | undefined;
export type ReasonCode = 'unknown-action' | 'invalid-item' | 'pending-decision' | 'incompatible-omen'
  | 'invalid-selection' | 'unavailable' | 'immutable' | 'unsupported' | 'invalid-outcome';
export interface WorkshopPreview {
  readonly rules: typeof WORKSHOP_RULES;
  readonly id: string;
  readonly name: string;
  readonly code?: ReasonCode;
  readonly reason: string | null;
  readonly omens: readonly string[];
  readonly costs: readonly string[];
  readonly amounts?: Readonly<Record<string, number>>;
  readonly risk?: string;
  readonly assumption?: string;
}

/** Resolve only canonical IDs, known built-in operations and unambiguous legacy names. */
export function actionIdentity(key: string): string | undefined {
  return operations.has(key) ? key : ordinaryIds.get(key) ?? currencyIdentity(key);
}
export function orbName(key: string): string {
  return operations.get(key) ?? currencyNames.get(actionIdentity(key) ?? '') ?? key;
}
/** Keep legacy history labels and spending keys for existing recipes and consumers. */
export function actionKey(id: string): string {
  const name = orbName(id);
  return orbs.get(name) ?? (operations.has(id) ? id : name);
}
export function matchesOmen(key: string, omen: string): boolean {
  const trigger = omenTargets.get(orbName(omen));
  const name = orbName(key);
  if (trigger === 'bone') return bones.has(name);
  if (trigger === 'crystallisation') {
    return (essenceInventoryNames.includes(name) && isRareEssence(name)) ||
      currencyCategories.get(actionIdentity(key) ?? '') === 'Alloys';
  }
  const orb = orbs.get(name);
  return !!trigger && (orb ? trigger === orbFamily(orb) : trigger === key || trigger === name);
}

export function omenReason(omen: string, armed: readonly string[] = [], item?: Item): string | null {
  const name = orbName(omen);
  const family = omenTargets.get(name);
  if (!family) return 'This item is not a supported Omen.';
  if (armed.includes(name)) return 'That Omen is already armed.';
  const missing = unavailableReason(currencyIdentity(name) ?? '');
  if (missing) return missing;
  if (item && (item.special?.destroyed || item.special?.mirrored || item.special?.sanctified ||
      (item.special?.corrupted && !item.pending))) return 'This final item cannot use more Omens.';
  if (item?.pending && (family !== reveal || item.pending.options.length))
    return 'Finish the current Well of Souls choice first. Echoes must be armed before revealing.';
  if (item?.forgemark) return 'Finish the Reforging Bench step first.';
  if (item && name === ancientsOmen) {
    const reason = ancientsReason(item);
    if (reason) return reason;
  }
  const others = armed.filter(previous => omenTargets.get(previous) === family);
  if (!others.length) return null;
  if (family === 'Orb of Chance') return 'Chance protection and the guaranteed unique cannot be combined.';
  if (family === 'divine') return 'Blessed and Sanctification cannot be combined without a verified trigger order.';
  const directional = (s: string) => /Sinistral|Dextral/.test(s);
  if (directional(name) && others.some(directional)) return 'Only one side can be forced on the same operation.';
  if (family === 'bone') {
    if ([name, ...others].includes('Omen of Putrefaction')) return 'Putrefaction replaces both sides and cannot use other bone controls.';
    if (!directional(name) && others.some(s => !directional(s))) return 'Only one Lich guarantee can be armed.';
  }
  if (family === 'chaos' && [name, ...others].some(s => targetOmenNames.includes(s)))
    return 'A Waystone reroll replaces the Chaos operation. Arm only one Waystone Omen.';
  if (family === 'annulment' && [name, ...others].includes('Omen of Light'))
    return 'Light targets a single Desecrated modifier. Other Annulment controls are incompatible.';
  if (family === 'exalted' && [name, ...others].includes(catalysing) &&
      [name, ...others].some(s => s.includes('Homogenising')))
    return 'Catalysing and Homogenising weighting together is unverified.';
  return null;
}

function fractureCandidates(item: Item): readonly RolledModifier[] {
  return item.modifiers.filter(m => m.origin === undefined || m.origin === 'natural');
}

function diagnose(engine: Engine, item: Item, id: string, name: string, omens: readonly string[],
  selection?: WorkshopSelection): [ReasonCode, string] | null {
  const invalid = validateItem(engine, item);
  if (invalid) return ['invalid-item', invalid];
  const fail = (r: string | null, code: ReasonCode = 'unavailable'): [ReasonCode, string] | null =>
    r ? [code, r] : null;
  if (id === finishSiphon) return selection !== undefined
    ? ['invalid-selection', 'The siphoned modifier is selected at random.']
    : fail(canSiphon(engine, item, true), 'pending-decision');
  if (item.siphon?.stage === 'incubating')
    return ['pending-decision', 'Complete the Vaal Siphoner kill step before using more currency.'];
  if (runeforgingIds.has(id))
    return fail(canRuneforge(engine, item, id, selection), selection ? 'unavailable' : 'invalid-selection');
  if (id === destabiliser) {
    if (item.special?.hinekoraLock)
      return ['unavailable', "Use the locked item's forecasted currency operation before destabilising a separate Soul Core."];
    return fail(coreProblem(item, selection), 'invalid-selection');
  }
  if (selection !== undefined && id !== choose && id !== instill && !forgemarkNames.includes(name))
    return ['invalid-selection', 'This action takes no extra selection.'];
  if (id === reveal || id === reroll)
    return fail(abyssReason(engine, item, id === reveal ? 'reveal' : 'reroll', omens), 'pending-decision');
  if (id === choose)
    return fail(item.pending?.options.some(o => o.id === selection) ? null :
      'Choose one of the current offers. An earlier choice cannot be reused.', 'invalid-selection');
  if (id === reforge) return fail(item.forgemark ? validateForgemark(engine, item) :
    'Mark an eligible modifier before using the Reforging Bench.', 'pending-decision');
  if (omens.includes('Omen of Sanctification') || (incursionNames.has(id) && !omenTargets.has(name)))
    return fail(canApplyIncursion(engine, item, name, { omens }));
  if (id === vaalTargetIds.crystallisedCorruption || id === vaalTargetIds.ancientInfuser ||
      (id === vaal && !['equipment', 'other'].includes(getWorkshopTargetKind(item))))
    return fail(canApplyVaalTarget(engine, item, id, omens), 'unsupported');
  if (corruptionIds.has(id)) return fail(canApplySpecial(engine, item, id, omens));
  const missing = unavailableReason(id);
  if (missing) return fail(missing, 'unsupported');
  const uniqueAction = name === "Artificer's Orb" ||
    (item.grantedSkills && (name.includes("Jeweller's Orb") || name === 'Perfect Flux'));
  const locked = mutationBlock(uniqueAction && item.rarity === 'unique'
    ? { ...item, rarity: 'normal' } : item);
  if (locked) return [item.pending || item.forgemark ? 'pending-decision' : 'immutable', locked];
  if (id === instill) {
    return fail(typeof selection !== 'string' && Array.isArray(selection) && selection.length === 3 &&
      selection.every(s => typeof s === 'string' && emotionIds.has(s))
      ? canInstill(item, selection as readonly [string, string, string]) : 'Select three liquid emotions in recipe order.',
      'invalid-selection');
  }
  if (id === recombine) return ['invalid-selection', 'Choose a second copy and select modifiers from both items.'];
  if (omenTargets.has(name)) return ['invalid-selection', 'Arm this Omen for its next matching action.'];
  if (name === fracture) {
    if (item.fracturedId) return ['unavailable', 'This item already has a fractured modifier.'];
    return fail(item.rarity === 'rare' && fractureCandidates(item).length >= 4 ? null :
      'Requires a rare item with four fracturable ordinary modifiers.');
  }
  const bone = bones.get(name);
  if (bone) return fail(abyssReason(engine, item, bone, omens));
  if (qualityNames.includes(name)) return fail(canApplyQuality(engine, item, name));
  if (essenceInventoryNames.includes(name)) return fail(canApplyEssence(engine, item, name, omens),
    essenceNames.includes(name) ? 'unavailable' : 'unsupported');
  if (targetNames.has(id)) return fail(canApplyTarget(engine, item, id, omens));
  if (artificeNames.has(id)) return fail(canApplyArtifice(engine, item, id, omens));
  if (specialNames.has(id)) return fail(canApplySpecial(engine, item, id, omens, chancePoolForBase(item.base)));
  if (emotionIds.has(id)) return fail(canCraftEmotionJewel(engine, item, id));
  if (forgemarkNames.includes(name)) return fail(canApplyForgemark(engine, item, id,
    typeof selection === 'string' ? selection : undefined), selection ? 'unavailable' : 'invalid-selection');
  const orb = orbs.get(name);
  if (!orb) return ['unsupported', name === 'Crystallised Corruption'
    ? 'The Vaal bench input has no verified stand-alone outcome on this target.'
    : 'No verified operation is available for this source identity.'];
  const result = omens.length ? controlledOrb(engine, item, orb, omens) : canApply(engine, item, orb);
  return result.ok ? null : ['unavailable', result.reason];
}

function riskFor(item: Item, name: string, omens: readonly string[]): string | undefined {
  if (omens.includes('Omen of Sanctification')) return 'Sanctifies the item permanently and scales existing rolls.';
  if (omens.includes('Omen of Putrefaction')) return 'Replaces all unlocked modifiers, then corrupts the item. Only the reserved reveals remain.';
  if (omens.includes(catalysing)) return 'Consumes all Catalyst quality.';
  if (name === 'Orb of Chance' && omens.includes(ancientsOmen))
    return 'Replaces the base with a random Unique of the same class. Both the Orb and Omen are spent.';
  if (name === 'Orb of Chance') return omens.includes('Omen of Chance')
    ? 'A failed attempt keeps the base and consumes both items.' : 'Failure destroys this session item.';
  if (name.startsWith('Vaal ') && name.endsWith('Infuser'))
    return 'Adds 1 or 2 quality, up to 10 above the cap. Corruption can end ordinary crafting.';
  if (name === 'Vaal Orb' && doubleEnchant(item))
    return 'Insanity guarantees two different corruption enchantments and ends ordinary crafting.';
  if (name === 'Vaal Orb') return 'Corrupts this item. Ordinary crafting ends and up to three modifiers may be replaced.';
  if (name === "Architect's Orb") return 'Destroys the item or adds a second corruption enchantment.';
  if (name.endsWith('Orb of Sacrifice')) return 'Upgrades this corruption enchantment and removes one unlocked modifier.';
  if (name === 'Vaal Cultivation Orb')
    return 'Replaces the single original modifier. The outcome can be a penalty.';
  if (name === 'Vaal Siphoner' || name === 'Complete Vaal Siphoner')
    return 'After the kill requirement, a random explicit loses one tier if possible. Other values may rise to 110% of their maximum.';
  if (name === 'Orb of Extraction') return 'Destroys the item and returns only unbound augments.';
  if (name === 'Orb of Alchemy' && item.modifiers.length) return 'Replaces every existing explicit modifier.';
  if (bones.has(name) && (item.modifiers.length >= (item.base.itemClass === 'Jewel' ? 4 : 6) ||
      item.modifiers.some(m => m.id.startsWith('EssenceAbyss')))) return 'Removes one unlocked modifier and reserves that side.';
  if (forgemarkNames.includes(name)) return 'Commits the selected modifier to the Reforging Bench.';
  if (name === 'Orb of Annulment' || name.endsWith('Chaos Orb') ||
      (essenceInventoryNames.includes(name) && isRareEssence(name)) || name.includes('Alloy'))
    return 'Removes an eligible explicit modifier. Fractured modifiers stay locked.';
  if (name === 'Reroll choices') return 'Replaces all three choices. This reroll can be used once.';
  if (qualityNames.includes(name) && item.quality && item.qualityType !== name)
    return 'Replaces the previous quality type and resets its progress.';
}

/** Shared with portable recipes and the worker. No roll or item mutation is needed. */
export function actionAssumption(id: string, omens: readonly string[], selection?: WorkshopSelection): string {
  const name = orbName(id);
  const recipe = getRuneforgeRecipe(id, selection);
  if (recipe) return recipe.from
    ? 'The selected recipe fixes the base. New implicit ranges are sampled uniformly.'
    : 'Uses the session item level as a simulation input. Unique ranges use uniform integer rolls.';
  if (id === vaalCultivationOrb) return cultivationNote;
  if (id === finishSiphon || id === vaalSiphoner) return siphonNote;
  if (id === destabiliser) return 'Four uniformly sampled outcomes, then uniform eligible cores. Game odds are unknown.';
  if (omens.includes('Omen of Sanctification')) return 'Uniform 78–122% per modifier. Exact odds and half-value rounding are unverified.';
  if (infuserNames.has(id)) return 'Both quality gains and corruption are sampled uniformly. Actual odds are unknown.';
  if (id === vaal) return vaalNote;
  if (id === architect) return architectNote;
  if (omens.includes(catalysing)) return CATALYST_NOTE;
  if (qualityNames.includes(name) && name !== "Gemcutter's Prism") return QUALITY_NOTE;
  if (name === 'Orb of Chance' && omens.includes(ancientsOmen))
    return 'Guaranteed Unique. The reviewed same-class outcomes are sampled uniformly. Game weights are unknown.';
  if (name === 'Orb of Chance') return 'Uniform sample across verified uniques and one failure branch. Game odds are unknown.';
  if (id === recombine) return 'Samples success and failure equally. Actual odds and Artifact costs are unknown.';
  if (id === reveal || id === reroll || bones.has(name)) return 'Uniform legal side or removal, then uniform eligible IDs without conflicting families. Actual Well odds are unknown.';
  if (name === 'Void Flux') return 'Uses an inferred pure-resistance tier mapping. Target values are sampled uniformly. Exact game behavior is unverified.';
  if (id === choose || id === instill || currencyEvidence(id)?.status === 'verified')
    return 'The selected action has a fixed result.';
  return SAMPLING_NOTE;
}

export function previewWorkshop(engine: Engine, item: Item, key: string, armed?: Armed,
  selection?: WorkshopSelection): WorkshopPreview {
  const id = actionIdentity(key);
  const name = orbName(key);
  const base = { rules: WORKSHOP_RULES, id: id ?? key, name, omens: [], costs: [] };
  if (!id) return { ...base, code: 'unknown-action', reason: 'Unknown or ambiguous currency identity.' };
  if (armed !== undefined && typeof armed !== 'string' && !Array.isArray(armed))
    return { ...base, code: 'incompatible-omen', reason: 'Invalid armed Omen list.' };
  const active = typeof armed === 'string' ? [armed] : armed ?? [];
  const previous: string[] = [];
  for (const entry of active) {
    const reason = omenReason(entry, previous);
    if (reason) return { ...base, code: 'incompatible-omen', reason };
    previous.push(orbName(entry));
  }
  const omens = previous.filter(o => matchesOmen(id, o));
  const error = diagnose(engine, item, id, name, omens, selection);
  if (id === destabiliser) return { ...base, omens, reason: error?.[1] ?? null, ...(error && { code: error[0] }),
    costs: typeof selection === 'string' && !error ? [id, selection] : [],
    risk: 'Consumes the separate core. It can be doubled, changed to another of its tier, turned into a Thesis or destroyed. The current item stays unchanged.',
    assumption: actionAssumption(id, omens, selection) };
  const recipe = getRuneforgeRecipe(id, selection);
  if (recipe) {
    return { ...base, omens, reason: error?.[1] ?? null, ...(error && { code: error[0] }),
      costs: recipe.costs.map(([key]) => key), amounts: Object.fromEntries(recipe.costs),
      risk: recipe.from ? 'Replaces this base. Existing legal explicit modifiers, quality and sockets carry over.'
        : 'Uses the ore only. The unique appears as a separate output in History.',
      assumption: actionAssumption(id, omens, selection) };
  }
  const costs = [
    ...(id === instill && Array.isArray(selection) ? selection : operations.has(id) ? [] : [id]),
    ...omens.map(o => currencyIdentity(o)!),
  ];
  const bone = bones.get(name);
  const waystoneDesecration = !!bone && bone.endsWith('Waystone') && getWorkshopTargetKind(item) === 'waystone';
  const risk = waystoneDesecration
    ? 'Waystone eligibility for Desecration is unresolved in the pinned evidence. Treat this action as experimental; do not rely on it as an available game operation.'
    : item?.base && Array.isArray(item.modifiers) ? riskFor(item, name, omens) : undefined;
  const assumption = actionAssumption(id, omens, selection);
  return { ...base, omens, costs, reason: error?.[1] ?? null, ...(error && { code: error[0] }),
    ...(risk && { risk }), assumption: waystoneDesecration
      ? 'Eligibility is disputed; the simulated choices and odds do not establish that Waystones can be Desecrated.'
      : assumption };
}

export function workshopReason(engine: Engine, item: Item, key: string, armed?: Armed,
  choice?: WorkshopSelection): string | null {
  return previewWorkshop(engine, item, key, armed, choice).reason;
}

/** Used by the inspector. Selecting a branch is explanatory and cannot steer removal. */
export function workshopBranches(engine: Engine, item: Item, key: string, armed?: Armed): readonly PoolBranch[] {
  const preview = previewWorkshop(engine, item, key, armed);
  const { id, name, omens } = preview;
  if (preview.code === 'invalid-item') return [];
  if (item.forgemark) {
    const { modifierId, side, kind } = item.forgemark;
    const removed = item.modifiers.find(row => row.id === modifierId);
    return [{ label: kind === 'upgrade' ? 'Next eligible tier for ' + modifierId :
      kind === 'bloodmark' ? 'Bloodforged suffix at the Reforging Bench' :
      'Fractured ' + side + ' at the Reforging Bench', side,
      ...(removed && { removed }), mods: reforgingPool(engine, item).map(row => row.mod) }];
  }
  if (item.pending) return [{
    label: 'Possible ' + item.pending.lockedSide + ' modifiers at the Well', side: item.pending.lockedSide,
    mods: eligibleAbyssMods(engine, item, item.pending.lockedSide, item.pending.boneId),
  }];
  const describe = (m: RolledModifier) => engine.byId.get(m.id)?.text ?? m.id;
  if (forgemarkNames.includes(name)) {
    return markPoolPaths(engine, item, id).map(path => ({
      ...path, manual: true, label: 'If you mark ' + describe(path.removed),
    }));
  }
  if (preview.reason) return [];
  const bone = bones.get(name);
  if (bone) return abyssPlan(engine, item, bone, omens).branches.map(b => ({
    label: b.removed ? 'After removing ' + (engine.byId.get(b.removed.id)?.text ?? b.removed.id)
      : 'Open ' + b.side,
    side: b.side, staged: b.afterRemoval, ...(b.removed && { removed: b.removed }),
    mods: eligibleAbyssMods(engine, b.afterRemoval, b.side, bone, !!b.remainingSides),
  }));
  if (essenceNames.includes(name)) return essencePoolPaths(engine, item, name, omens).map(path => ({
    ...path, label: path.removed ? 'After removing ' + describe(path.removed) : 'Guaranteed Essence pool',
    staged: { ...item, rarity: 'rare', modifiers: item.modifiers.filter(m => m !== path.removed) },
  }));
  if (corruptionIds.has(id)) return corruptionPaths(engine, item, id, omens);
  if (emotionIds.has(id) || artificeNames.has(id)) {
    const paths = emotionIds.has(id) ? emotionPoolPaths(engine, item, id)
      : artificePoolPaths(engine, item, id, omens);
    return paths.map(path => ({ ...path, label: 'After replacing ' + describe(path.removed) }));
  }
  const orb = orbs.get(name);
  return !preview.reason && orb ? orbPoolBranches(engine, item, orb, omens) : [];
}

function execute(engine: Engine, item: Item, { id, name, omens }: WorkshopPreview, rng: Rng,
  selection?: WorkshopSelection): ApplyResult {
  if (id === finishSiphon) return useSiphoner(engine, item, rng, true);
  if (id === destabiliser) return destabiliseCore(item, selection, rng);
  if (omens.includes('Omen of Sanctification') || incursionNames.has(id))
    return applyIncursion(engine, item, name, rng, { omens });
  if (runeforgingIds.has(id)) return applyRuneforge(engine, item, id, selection, rng);
  if (id === reveal) return revealAbyss(engine, item, rng, omens);
  if (id === reroll) return rerollAbyss(engine, item, rng);
  if (id === choose) return chooseAbyss(engine, item, selection as string);
  if (id === reforge) return applyReforgingBench(engine, item, rng);
  if (id === instill) return applyInstill(item, selection as readonly [string, string, string]);
  if (name === fracture) {
    const candidates = fractureCandidates(item);
    const fracturedId = candidates[Math.floor(rng.next() * candidates.length)]!.id;
    return { ok: true, item: { ...item, fracturedId } };
  }
  const bone = bones.get(name);
  if (bone) return beginAbyss(engine, item, bone, rng, omens);
  if (qualityNames.includes(name)) return applyQuality(engine, item, name, rng);
  if (essenceNames.includes(name)) return applyEssence(engine, item, name, rng, omens);
  if (targetNames.has(id)) return applyTarget(engine, item, id, rng, omens);
  if (artificeNames.has(id)) return applyArtifice(engine, item, id, rng, omens);
  if (specialNames.has(id)) return applySpecial(engine, item, id, rng, omens, chancePoolForBase(item.base));
  if (emotionIds.has(id)) return applyEmotionJewel(engine, item, id, rng);
  if (forgemarkNames.includes(name)) return applyForgemark(engine, item, id, rng, selection as string);
  const orb = orbs.get(name);
  if (!orb) return { ok: false, reason: 'This operation is unavailable.', code: 'unsupported' };
  return omens.length ? controlledOrb(engine, item, orb, omens, rng) : applyCurrency(engine, item, orb, rng);
}

function finalize(engine: Engine, before: Item, result: Extract<ApplyResult, { ok: true }>,
  action: WorkshopPreview, step: number): ApplyResult {
  let next = result.item;
  if (action.id === destabiliser) return result;
  if (before.special?.hinekoraLock) next = clearHinekoraLock(next);
  if (before.special?.chanceOutcome === 'protected-failure' && action.name !== 'Orb of Chance' && next.special) {
    const { chanceOutcome: _expired, ...special } = next.special;
    next = { ...next, special };
  }
  next = reconcileCrafts(next);
  if (before.infusion && next.infusion === before.infusion && next.quality !== before.quality) {
    const { infusion: _old, ...rest } = next;
    next = rest;
  }
  const known = new Set(before.modifiers.map(m => m.instanceId));
  const source = orbs.get(action.name);
  const modifiers = next.modifiers.map((row, index) => {
    if (before.modifiers.includes(row) || row.instanceId) return row;
    const previous = source === 'divine' ? before.modifiers[index] : undefined;
    const natural = !row.origin && source && !['divine', 'artificer', 'annulment'].includes(source);
    let instanceId = 'craft-' + step + '-' + index;
    while (known.has(instanceId)) instanceId += '-n';
    return Object.freeze({ ...row, instanceId: previous?.instanceId ?? instanceId,
      ...(natural && { origin: 'natural' as const, sourceId: action.id }) });
  });
  const item = Object.freeze({ ...next, modifiers: Object.freeze(modifiers) });
  const validate = (out: Item) => {
    const target = runeforgingIds.has(action.id) || action.omens.includes(ancientsOmen)
      ? siblingEngine(engine, out.base.id) : engine;
    return target ? validateItem(target, out) : 'Missing output base in the pinned catalog.';
  };
  const invalid = validate(item) ?? result.secondary?.map(validate).find(Boolean);
  if (invalid) return { ok: false, code: 'invalid-outcome', reason: invalid };
  if (before.fracturedId && !item.special?.destroyed &&
      !item.modifiers.some(m => m.id === before.fracturedId &&
        JSON.stringify(m) === JSON.stringify(before.modifiers.find(x => x.id === before.fracturedId))))
    return { ok: false, code: 'invalid-outcome', reason: 'The operation would change a fractured modifier.' };
  return { ...result, item };
}

/** A session supplies a private working stream and commits it only after validation. */
export function useWorkshop(engine: Engine, item: Item, key: string, rng: Rng, armed?: Armed,
  selection?: WorkshopSelection, step = 1): ApplyResult {
  const preview = previewWorkshop(engine, item, key, armed, selection);
  if (preview.reason) return { ok: false, reason: preview.reason, code: preview.code ?? 'unavailable' };
  const result = execute(engine, item, preview, rng, selection);
  return result.ok ? finalize(engine, item, result, preview, step) : result;
}
