import type { ApplyResult, Engine, Item, Rng } from './engine.ts';
import { qualityCap } from './quality.ts';

export interface InfusionState {
  readonly sourceId: string;
  readonly maximumQuality: number;
  readonly qualityBefore: number;
  /** The simulated outcome sampled from the documented +1/+2 outcome set. */
  readonly qualityRoll: 1 | 2;
  readonly qualityAfter: number;
  /** `uniform-legal-sample` is not a claim about in-game odds. */
  readonly oddsModel: 'uniform-legal-sample';
  readonly corrupted: boolean;
  readonly qualityTypeBefore: string | null;
}

export const infuserNames: ReadonlyMap<string, string> = new Map([
  ['Metadata/Items/Currency/CurrencyIncursionWeaponOrArmourQualityHigh', "Vaal Armourer's Infuser"],
  ['Metadata/Items/Currency/CurrencyIncursionMartialWeaponQuality', "Vaal Blacksmith's Infuser"],
  ['Metadata/Items/Currency/CurrencyIncursionCasterWeaponQuality', "Vaal Arcanist's Infuser"],
  ['Metadata/Items/Currency/CurrencyIncursionJewelleryQuality', 'Vaal Catalysing Infuser'],
]);

type InfusedItem = Item & { readonly infusion?: InfusionState };

const armourClasses = new Set([
  'body armour', 'helmet', 'gloves', 'boots', 'shield', 'towershield', 'targe', 'crestshield',
  'buckler', 'focus',
]);
const martialClasses = new Set([
  'one hand axe', 'two hand axe', 'bow', 'claw', 'crossbow', 'dagger', 'flail', 'one hand mace',
  'two hand mace', 'warstaff', 'spear', 'one hand sword', 'two hand sword', 'talisman', 'traptool',
]);
const casterClasses = new Set(['wand', 'staff', 'sceptre']);

function classKey(item: Item): string {
  return item.base.itemClass.toLowerCase().replace(/[_-]/g, ' ').trim();
}

function maxQuality(engine: Engine | undefined, item: Item): number | null {
  const lines = item.base.implicit.map((line, index) => ({
    stats: line.stats,
    values: (item.implicitRolls ?? [])[index]?.values ?? {},
  }));
  if (!engine && item.modifiers.length) return null;
  for (const rolled of item.modifiers) {
    const mod = engine?.byId.get(rolled.id);
    if (!mod) return null;
    lines.push({ stats: mod.stats, values: rolled.values });
  }
  const flat = lines.flatMap(line => line.stats.map(stat => ({
    id: stat.id,
    value: line.values[stat.id] ?? stat.min ?? 0,
  })));
  const override = flat.filter(row => row.id === 'local_maximum_quality_is_%').at(-1)?.value;
  if (override !== undefined) return override;
  const additions = flat.filter(row => row.id === 'local_maximum_quality_+').reduce((sum, row) => sum + row.value, 0);
  return additions ? 20 + additions : qualityCap(item);
}

function matchesClass(item: Item, id: string): boolean {
  const cls = classKey(item);
  switch (id) {
    case 'Metadata/Items/Currency/CurrencyIncursionWeaponOrArmourQualityHigh': return armourClasses.has(cls);
    case 'Metadata/Items/Currency/CurrencyIncursionMartialWeaponQuality': return martialClasses.has(cls);
    case 'Metadata/Items/Currency/CurrencyIncursionCasterWeaponQuality': return casterClasses.has(cls);
    case 'Metadata/Items/Currency/CurrencyIncursionJewelleryQuality': return cls === 'ring' || cls === 'amulet';
    default: return false;
  }
}

function state(item: Item): InfusionState | undefined {
  return (item as InfusedItem).infusion;
}

function qualityOutcome(before: number, maximum: number, roll: 1 | 2): number {
  return Math.min(maximum + 10, before + roll);
}

export function canApplyInfuser(engine: Engine, item: Item, rawId: string): string | null {
  if (!infuserNames.has(rawId)) return 'This Infuser is unsupported.';
  if (!matchesClass(item, rawId)) return 'This Infuser cannot be used on this item class.';
  if (item.special?.corrupted) return 'This item is already Corrupted.';
  if (item.special?.destroyed || item.special?.mirrored || item.special?.sanctified || item.pending)
    return 'This item has a state that prevents Infuser use.';
  const cap = maxQuality(engine, item);
  const quality = item.quality ?? 0;
  if (cap === null) return 'The engine is required to validate maximum-quality modifiers.';
  if (!Number.isSafeInteger(cap) || cap < 0) return 'The item maximum quality is not supported.';
  if (quality < cap) return `The item must be at maximum quality (${cap}%).`;
  if (quality >= cap + 10) return 'The item is already at the maximum quality an Infuser can grant.';
  if (quality && !item.qualityType) return 'Maximum-quality item has no quality type recorded.';
  return null;
}

export function validateInfusedQuality(item: Item, engine?: Engine): string | null {
  const infusion = state(item);
  if (!infusion) return null;
  if (!infuserNames.has(infusion.sourceId)) return 'Infusion state has an unknown source currency.';
  if (infusion.oddsModel !== 'uniform-legal-sample') return 'Infusion state has an unsupported odds model.';
  if (infusion.qualityRoll !== 1 && infusion.qualityRoll !== 2) return 'Infusion state has an invalid quality outcome.';
  if (!matchesClass(item, infusion.sourceId)) return 'Infuser source is not legal for this item class.';
  if (!Number.isSafeInteger(infusion.maximumQuality) || infusion.maximumQuality < 20)
    return 'Infusion state has an invalid maximum-quality boundary.';
  const actualCap = maxQuality(engine, item);
  if (actualCap === null) return 'The engine is required to validate maximum-quality modifiers.';
  if (actualCap !== infusion.maximumQuality)
    return 'Infusion maximum quality does not match the item data.';
  const before = infusion.qualityBefore;
  const after = infusion.qualityAfter;
  const cap = infusion.maximumQuality;
  if (!Number.isSafeInteger(before) || !Number.isSafeInteger(after) || before < cap || before >= cap + 10 ||
      after !== Math.min(cap + 10, before + infusion.qualityRoll) || item.quality !== after)
    return 'Infusion state does not match the item quality.';
  if ((item.qualityType ?? null) !== infusion.qualityTypeBefore)
    return 'Infusion unexpectedly changed the item quality type.';
  // A later Vaal corruption or Putrefaction may corrupt an initially clean infused item.
  // But an Infuser's own successful corruption cannot be removed afterward.
  if (infusion.corrupted && !item.special?.corrupted)
    return 'Infusion corruption state does not match the item.';
  if (!infusion.corrupted && item.special?.corrupted && !item.corruption && !item.special.putrefied)
    return 'Later corruption is missing its corruption state.';
  return null;
}

export function applyInfuser(engine: Engine, item: Item, rawId: string, rng: Rng): ApplyResult {
  const reason = canApplyInfuser(engine, item, rawId);
  if (reason) return { ok: false, reason };
  const cap = maxQuality(engine, item);
  if (cap === null) return { ok: false, reason: 'The engine is required to validate maximum-quality modifiers.' };
  const before = item.quality ?? 0;
  const maximumQuality = cap;
  const roll = rng.next() < 0.5 ? 1 : 2;
  const after = qualityOutcome(before, cap, roll);
  const corrupted = rng.next() < 0.5;
  const infusion: InfusionState = Object.freeze({
    sourceId: rawId,
    maximumQuality,
    qualityBefore: before,
    qualityRoll: roll,
    qualityAfter: after,
    oddsModel: 'uniform-legal-sample',
    corrupted,
    qualityTypeBefore: item.qualityType ?? null,
  });
  const special = corrupted ? { ...item.special, corrupted: true } : item.special;
  return { ok: true, item: Object.freeze({ ...item, quality: after, ...(special ? { special } : {}), infusion }) as Item };
}
