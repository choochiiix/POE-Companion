import { validateGrantedSkills, workshopEquipment, type GrantedSkills } from './granted-skills.ts';
import { implicitDefinitions, itemImplicits } from './belt.ts';
import { craftLimit, extraCraftRune, isCrafted, reconcileCrafts, suffixBonus, validCrafts } from './limits.ts';
import { previewRuneConversion, conversionDefinitions, validateConversionRoll } from './augment-conversion.ts';
import { validateCultivation, type CultivationState } from './cultivation.ts';
import { validateSiphon, type SiphonState } from './siphoner.ts';
import { validateSanctificationState, type SanctificationState } from './incursion.ts';
import { getAugmentSpecialRule, specialSocketTransformation, type AugmentSocketTopology } from './augment-special.ts';
import { canonicalAugment, matchesSocketTarget, minimumSockets, nativeSockets, socketEffectProblem } from './augments.ts';
import { uniqueTemplates, validateUnique, type UniqueTemplate } from './runeforge.ts';
import { desecratedModsForBase, validateAbyssRoll, validatePending, type AbyssPending } from './abyss.ts';
import { emotionAllowance, emotionForcedMods, emotionRange, sampleEmotionValue, validateEmotionRoll, validateInstill } from './distillation.ts';
import { artificeForcedMods, validateArtificeRoll, validatePerfectFlux, type PerfectFluxState } from './artifice.ts';
import { hasInfluence, warpingDefinitions, warpingTags } from './warping.ts';
import { essenceForcedMods, isValidEssenceRoll } from './essences.ts';
import { vaal, validateCorruption, type CorruptionState } from './corruption.ts';
import { canonicalSocketCap, socketCanonicalAugment, validateCanonicalAugmentTarget } from './augments.ts';
import { validateInfusedQuality, type InfusionState } from './infusers.ts';
import { canApplyQuality, qualityCap } from './quality.ts';
import { validateChanceResult, type SpecialState } from './special.ts';
import { bloodforgedMods, validateBloodforgedRoll, validateForgemark, type ForgemarkState } from './benches.ts';
import { currencyCategories, currencyNames } from './identities.ts';
import { getWorkshopTargetKind, targetCapacity } from './targets.ts';

export type Rarity = 'normal' | 'magic' | 'rare' | 'unique';
export type Affix = 'prefix' | 'suffix';
export type Currency =
  | 'transmutation'
  | 'augmentation'
  | 'regal'
  | 'alchemy'
  | 'artificer'
  | 'exalted'
  | 'chaos'
  | 'annulment'
  | 'divine'
  | 'greater-transmutation'
  | 'perfect-transmutation'
  | 'greater-augmentation'
  | 'perfect-augmentation'
  | 'greater-regal'
  | 'perfect-regal'
  | 'greater-exalted'
  | 'perfect-exalted'
  | 'greater-chaos'
  | 'perfect-chaos';

export interface StatRange {
  readonly id: string;
  readonly min: number | null;
  readonly max: number | null;
}

export interface ModRecord {
  readonly family?: string;
  readonly id: string;
  readonly name: string | null;
  readonly text: string | null;
  readonly domain: string | null;
  readonly affixType: 'prefix' | 'suffix' | 'implicit' | 'unique' | 'other' | 'unknown';
  readonly groups: readonly string[];
  readonly tags: readonly string[];
  readonly requiredLevel: number | null;
  readonly spawnWeights: readonly { readonly tag: string; readonly weight: number }[];
  readonly levelRange: { readonly min: number | null; readonly max: number | null } | null;
  readonly tier: string | null;
  readonly stats: readonly StatRange[];
  readonly sourceRecord: Readonly<Record<string, unknown>>;
}

export interface ModLine {
  readonly tags?: readonly string[];
  readonly id: string;
  readonly text: string;
  readonly stats: readonly StatRange[];
}

export interface BaseRecord {
  readonly id: string;
  readonly name: string;
  readonly baseType: string;
  readonly itemClass: string;
  readonly category: string;
  readonly rarity: string;
  readonly tags: readonly string[];
  readonly level: number | null;
  readonly dropLevel: number | null;
  readonly requirements: Readonly<Record<string, number | null>>;
  readonly allowedSlots: readonly string[];
  readonly baseStats: Readonly<Record<string, number | string>>;
  readonly implicit: readonly ModLine[];
  readonly explicit: readonly ModLine[];
  readonly modPool: readonly string[];
  readonly modPoolLinks?: readonly ModPoolLink[];
  readonly icon: string | null;
  readonly source: Readonly<Record<string, unknown>>;
}

export interface ModPoolLink {
  readonly id: string;
  readonly requiredItemLevel: number | null;
  readonly affixType?: 'prefix' | 'suffix';
  readonly family?: string;
}

export interface Catalog {
  readonly uniques?: readonly UniqueTemplate[];
  readonly game: 'poe2';
  readonly patch: string;
  readonly bases: readonly BaseRecord[];
  readonly mods: readonly ModRecord[];
}

export interface RolledModifier {
  readonly id: string;
  readonly values: Readonly<Record<string, number>>;
  readonly instanceId?: string;
  readonly literalValue?: number;
  readonly convertedFrom?: RolledModifier;
  readonly origin?: 'converted' | 'natural' | 'essence' | 'artifice' | 'emotion' | 'bloodforged' | 'desecrated' | 'corrupted' | 'enchanted' | 'unique' | 'implicit';
  readonly sourceId?: string;
}

export interface Item {
  readonly base: BaseRecord;
  readonly itemLevel: number;
  readonly rarity: Rarity;
  readonly modifiers: readonly RolledModifier[];
  readonly sockets: readonly (Augment | null)[];
  readonly socketTopology?: AugmentSocketTopology;
  readonly quality?: number;
  readonly qualityType?: string;
  readonly implicitRolls?: readonly RolledModifier[];
  readonly fracturedId?: string;
  readonly craftedId?: string;
  readonly retainedCrafts?: readonly [string, string];
  readonly pending?: AbyssPending;
  readonly special?: SpecialState;
  readonly corruption?: CorruptionState;
  readonly infusion?: InfusionState;
  readonly perfectFlux?: PerfectFluxState;
  readonly grantedSkills?: GrantedSkills;
  readonly sanctification?: SanctificationState;
  readonly siphon?: SiphonState;
  readonly cultivation?: CultivationState;
  readonly skillGemLevel?: number;
  readonly instilledNotable?: {
    readonly id: string;
    readonly name: string;
    readonly emotions: readonly [string, string, string];
  };
  readonly supportSockets?: number;
  readonly forgemark?: ForgemarkState;
}

export interface Augment {
  readonly id: string;
  readonly name: string;
  readonly effects: readonly string[];
  readonly icon: string | null;
  readonly limit?: string;
  readonly level?: number;
  readonly socketBound?: boolean;
}

export interface Engine {
  readonly uniques?: readonly UniqueTemplate[];
  readonly patch: string;
  readonly base: BaseRecord;
  readonly mods: readonly ModRecord[];
  readonly byId: ReadonlyMap<string, ModRecord>;
  readonly requiredItemLevelById: ReadonlyMap<string, number | null>;
  readonly familyById: ReadonlyMap<string, string>;
}

export interface Rng {
  next(): number;
  clone(): Rng;
}

export class SeededRng implements Rng {
  private state: number;

  constructor(seed: number) {
    if (!Number.isSafeInteger(seed) || seed < 0 || seed > 0xffffffff)
      throw new Error('Seed must be an integer from 0 to 4294967295.');
    this.state = seed >>> 0;
  }

  next(): number {
    let value = (this.state += 0x6d2b79f5);
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  }

  clone(): SeededRng {
    return new SeededRng(this.state >>> 0).copyState(this.state >>> 0);
  }

  private copyState(state: number): this {
    this.state = state;
    return this;
  }
}

export interface CurrencyDefinition {
  readonly id: Currency;
  readonly name: string;
  readonly action: string;
  readonly operation: string;
}

export const CURRENCIES: readonly CurrencyDefinition[] = Object.freeze([
  {
    id: 'transmutation',
    name: 'Orb of Transmutation',
    action: 'Normal → Magic · adds one random affix',
    operation: 'Upgrade a normal item to magic and add one eligible affix.',
  },
  {
    id: 'augmentation',
    name: 'Orb of Augmentation',
    action: 'Magic · adds one random affix',
    operation: 'Add one eligible affix to a magic item with an open affix slot.',
  },
  {
    id: 'regal',
    name: 'Regal Orb',
    action: 'Magic → Rare · adds one random affix',
    operation: 'Upgrade a magic item to rare and add one eligible affix.',
  },
  {
    id: 'alchemy',
    name: 'Orb of Alchemy',
    action: 'Normal or Magic → Rare · replaces modifiers with four',
    operation: 'Upgrade a normal or magic item to rare with four new random affixes.',
  },
  {
    id: 'artificer',
    name: "Artificer's Orb",
    action: 'Adds one Augment socket',
    operation: 'Add one Augment socket to a supported weapon or armour item.',
  },
  {
    id: 'exalted',
    name: 'Exalted Orb',
    action: 'Rare · adds one random affix',
    operation: 'Add one eligible affix to a rare item with an open affix slot.',
  },
  {
    id: 'chaos',
    name: 'Chaos Orb',
    action: 'Rare · removes one affix and adds one',
    operation: 'Remove one random explicit affix and add one eligible affix.',
  },
  {
    id: 'annulment',
    name: 'Orb of Annulment',
    action: 'Magic or Rare · removes one random affix',
    operation: 'Remove one random explicit affix; item rarity is retained.',
  },
  {
    id: 'divine',
    name: 'Divine Orb',
    action: 'Reroll implicit and unlocked explicit values',
    operation: 'Reroll implicit and unlocked explicit values within their ranges. The Blessed limits this to implicits.',
  },
  ...([
    ['transmutation', 'Orb of Transmutation', 'Normal → Magic · adds one affix', 44, 70],
    ['augmentation', 'Orb of Augmentation', 'Magic · adds one affix', 44, 70],
    ['regal', 'Regal Orb', 'Magic → Rare · adds one affix', 35, 50],
    ['exalted', 'Exalted Orb', 'Rare · adds one affix', 35, 50],
    ['chaos', 'Chaos Orb', 'Rare · replaces one affix', 35, 50],
  ] as const).flatMap(([base, name, action, greater, perfect]): CurrencyDefinition[] =>
    (['greater', 'perfect'] as const).map((tier) => {
      const level = tier === 'greater' ? greater : perfect;
      return {
        id: `${tier}-${base}`,
        name: `${tier === 'greater' ? 'Greater' : 'Perfect'} ${name}`,
        action: `${action} · minimum modifier level ${level}`,
        operation: `Uses the ${name} effect with minimum modifier level ${level}. The highest available tier of each modifier type can always roll.`,
      };
    })),
]);

type BaseCurrency = 'transmutation' | 'augmentation' | 'regal' | 'alchemy' | 'artificer' | 'exalted' | 'chaos' | 'annulment' | 'divine';

export function minimumLevel(currency: Currency): number {
  if (!currency.startsWith('greater-') && !currency.startsWith('perfect-')) return 0;
  const [tier, base] = currency.split('-');
  return base === 'transmutation' || base === 'augmentation'
    ? tier === 'greater' ? 44 : 70
    : tier === 'greater' ? 35 : 50;
}

function baseCurrency(currency: Currency): BaseCurrency {
  return currency.replace(/^(greater|perfect)-/, '') as BaseCurrency;
}

function record(value: unknown, path: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error(`${path}: expected an object`);
  return value as Record<string, unknown>;
}

function string(value: unknown, path: string): string {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`${path}: expected a nonempty string`);
  return value;
}

function strings(value: unknown, path: string): readonly string[] {
  if (!Array.isArray(value)) throw new Error(`${path}: expected an array`);
  return value.map((entry, index) => string(entry, `${path}[${index}]`));
}

function numberOrNull(value: unknown, path: string): number | null {
  if (value === null) return null;
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(`${path}: expected a finite number or null`);
  return value;
}

function parseStats(value: unknown, path: string): readonly StatRange[] {
  if (!Array.isArray(value)) throw new Error(`${path}: expected an array`);
  return value.map((input, index) => {
    const row = record(input, `${path}[${index}]`);
    const id = string(row.id, `${path}[${index}].id`);
    const min = numberOrNull(row.min, `${path}[${index}].min`);
    const max = numberOrNull(row.max, `${path}[${index}].max`);
    return { id, min, max };
  });
}

function parseModLine(value: unknown, path: string): ModLine {
  const row = record(value, path);
  return {
    id: string(row.id, `${path}.id`),
    text: typeof row.text === 'string' ? row.text : '',
    tags: strings(row.tags ?? [], path + '.tags'),
    stats: parseStats(row.stats ?? [], `${path}.stats`),
  };
}

function parseBase(value: unknown, path: string): BaseRecord {
  const row = record(value, path);
  const requirements = record(row.requirements ?? {}, `${path}.requirements`);
  const parsedRequirements: Record<string, number | null> = {};
  for (const [key, requirement] of Object.entries(requirements))
    parsedRequirements[key] = numberOrNull(requirement, `${path}.requirements.${key}`);
  const icon = row.icon;
  if (icon !== null && icon !== undefined && typeof icon !== 'string') throw new Error(`${path}.icon: expected string or null`);
  const source = row.source && typeof row.source === 'object' && !Array.isArray(row.source) ? row.source : {};
  const modPool = strings(row.modPool, `${path}.modPool`);
  let modPoolLinks: ModPoolLink[] | undefined;
  if (row.modPoolLinks !== undefined) {
    if (!Array.isArray(row.modPoolLinks)) throw new Error(`${path}.modPoolLinks: expected an array`);
    modPoolLinks = row.modPoolLinks.map((input, index) => {
      const link = record(input, `${path}.modPoolLinks[${index}]`);
      const affixType = link.affixType;
      if (affixType !== undefined && affixType !== 'prefix' && affixType !== 'suffix')
        throw new Error(`${path}.modPoolLinks[${index}].affixType: expected prefix or suffix`);
      if (link.family !== undefined && (typeof link.family !== 'string' || !link.family.trim()))
        throw new Error(`${path}.modPoolLinks[${index}].family: expected a nonempty string`);
      return {
        id: string(link.id, `${path}.modPoolLinks[${index}].id`),
        requiredItemLevel: numberOrNull(link.requiredItemLevel, `${path}.modPoolLinks[${index}].requiredItemLevel`),
        ...(affixType ? { affixType } : {}),
        ...(typeof link.family === 'string' ? { family: link.family } : {}),
      };
    });
    const linkIds = new Set<string>();
    for (const link of modPoolLinks) {
      if (linkIds.has(link.id)) throw new Error(`${path}.modPoolLinks: duplicate modifier link ${link.id}`);
      linkIds.add(link.id);
      if (!modPool.includes(link.id)) throw new Error(`${path}.modPoolLinks references ${link.id} outside modPool`);
    }
  }
  return {
    id: string(row.id, `${path}.id`),
    name: string(row.name, `${path}.name`),
    baseType: string(row.baseType, `${path}.baseType`),
    itemClass: string(row.itemClass, `${path}.itemClass`),
    category: typeof row.category === 'string' ? row.category : 'Equipment',
    rarity: typeof row.rarity === 'string' ? row.rarity : 'normal',
    tags: strings(row.tags ?? [], `${path}.tags`),
    level: numberOrNull(row.level ?? null, `${path}.level`),
    dropLevel: numberOrNull(row.dropLevel ?? null, `${path}.dropLevel`),
    requirements: Object.freeze(parsedRequirements),
    allowedSlots: strings(row.allowedSlots ?? [], `${path}.allowedSlots`),
    baseStats: Object.freeze({ ...record(row.baseStats ?? {}, `${path}.baseStats`) }) as Readonly<Record<string, number | string>>,
    implicit: Array.isArray(row.implicit) ? row.implicit.map((line, index) => parseModLine(line, `${path}.implicit[${index}]`)) : [],
    explicit: Array.isArray(row.explicit) ? row.explicit.map((line, index) => parseModLine(line, `${path}.explicit[${index}]`)) : [],
    modPool,
    ...(modPoolLinks ? { modPoolLinks } : {}),
    icon: typeof icon === 'string' ? icon : null,
    source: Object.freeze({ ...record(source, `${path}.source`) }),
  };
}

function parseMod(value: unknown, path: string): ModRecord {
  const row = record(value, path);
  const affixType = string(row.affixType, `${path}.affixType`);
  if (!['prefix', 'suffix', 'implicit', 'unique', 'other', 'unknown'].includes(affixType))
    throw new Error(`${path}.affixType: unknown value ${affixType}`);
  const spawnWeightsRaw = row.spawnWeights;
  if (!Array.isArray(spawnWeightsRaw)) throw new Error(`${path}.spawnWeights: expected an array`);
  const spawnWeights = spawnWeightsRaw.map((weight, index) => {
    const entry = record(weight, `${path}.spawnWeights[${index}]`);
    const parsedWeight = numberOrNull(entry.weight, `${path}.spawnWeights[${index}].weight`);
    if (parsedWeight === null || parsedWeight < 0) throw new Error(`${path}.spawnWeights[${index}].weight: expected a nonnegative number`);
    return { tag: string(entry.tag, `${path}.spawnWeights[${index}].tag`), weight: parsedWeight };
  });
  const rangeRaw = row.levelRange;
  let levelRange: ModRecord['levelRange'] = null;
  if (rangeRaw !== null && rangeRaw !== undefined) {
    const range = record(rangeRaw, `${path}.levelRange`);
    levelRange = {
      min: numberOrNull(range.min, `${path}.levelRange.min`),
      max: numberOrNull(range.max, `${path}.levelRange.max`),
    };
    if (levelRange.min !== null && levelRange.max !== null && levelRange.max < levelRange.min)
      throw new Error(`${path}.levelRange: max is below min`);
  }
  const source = record(row.sourceRecord ?? {}, `${path}.sourceRecord`);
  return {
    id: string(row.id, `${path}.id`),
    name: typeof row.name === 'string' ? row.name : null,
    ...(typeof row.family === 'string' && row.family ? { family: row.family } : {}),
    text: typeof row.text === 'string' ? row.text : null,
    domain: typeof row.domain === 'string' ? row.domain : null,
    affixType: affixType as ModRecord['affixType'],
    groups: strings(row.groups ?? [], `${path}.groups`),
    tags: strings(row.tags ?? [], `${path}.tags`),
    requiredLevel: numberOrNull(row.requiredLevel ?? null, `${path}.requiredLevel`),
    spawnWeights,
    levelRange,
    tier: typeof row.tier === 'string' ? row.tier : null,
    stats: parseStats(row.stats ?? [], `${path}.stats`),
    sourceRecord: Object.freeze({ ...source }),
  };
}

/** Validate the generated, local catalog at its data boundary before creating a session. */
export function parseCatalog(value: unknown): Catalog {
  const bundle = record(value, 'catalog');
  if (bundle.game !== 'poe2') throw new Error('Expected a PoE2 item catalog.');
  const patch = string(bundle.patch, 'catalog.patch');
  if (!Array.isArray(bundle.bases) || !Array.isArray(bundle.mods))
    throw new Error('PoE2 item catalog must include bases and modifier records.');
  const bases = bundle.bases.map((base, index) => parseBase(base, `catalog.bases[${index}]`));
  const mods = bundle.mods.map((mod, index) => parseMod(mod, `catalog.mods[${index}]`));
  return validatedCatalog(patch, bases, mods, uniqueTemplates(bundle.uniques));
}

/** The supplement shares the parsed equipment modifier table and introduces no new definitions. */
export function equipmentForWorkshop(catalog: Catalog): Catalog {
  return validatedCatalog(catalog.patch, catalog.bases.filter(workshopEquipment), catalog.mods, catalog.uniques);
}

export function withWorkshopTargets(catalog: Catalog, value: unknown): Catalog {
  const t = record(value, 'crafting targets');
  if (!Array.isArray(t.bases) || !t.bases.length || t.patch !== catalog.patch ||
      t.sourceRevision !== '5fd57bd592f1d08a9768e3283aa14ba7fbc71511')
    throw new Error('Incomplete or incompatible Workshop targets.');
  const targets = t.bases.map((v, index) => parseBase(v, 'crafting targets[' + index + ']'));
  return validatedCatalog(catalog.patch, [...catalog.bases.filter(workshopEquipment), ...targets], catalog.mods, catalog.uniques);
}

function validatedCatalog(patch: string, bases: readonly BaseRecord[], mods: readonly ModRecord[],
  uniques?: readonly UniqueTemplate[]): Catalog {
  const baseIds = new Set<string>();
  for (const base of bases) {
    if (baseIds.has(base.id)) throw new Error(`Duplicate base ID: ${base.id}`);
    if (base.source.recordId && base.source.recordId !== base.id)
      throw new Error(`Base source identity does not match ${base.id}.`);
    if (new Set(base.modPool).size !== base.modPool.length)
      throw new Error(`Duplicate modifier in base ${base.id}.`);
    baseIds.add(base.id);
  }
  const modIds = new Set<string>();
  for (const mod of mods) {
    if (modIds.has(mod.id)) throw new Error(`Duplicate modifier ID: ${mod.id}`);
    if (mod.sourceRecord.id && mod.sourceRecord.id !== mod.id)
      throw new Error(`Modifier source identity does not match ${mod.id}.`);
    modIds.add(mod.id);
  }
  const modsById = new Map(mods.map((mod) => [mod.id, mod]));
  for (const base of bases) {
    const missing = base.modPool.find((id) => !modIds.has(id));
    if (missing) throw new Error(`Base ${base.id} references missing modifier ${missing}.`);
    if (base.modPoolLinks && (base.modPoolLinks.length !== base.modPool.length ||
        new Set(base.modPoolLinks.map(link => link.id)).size !== base.modPool.length ||
        base.modPoolLinks.some(link => !base.modPool.includes(link.id))))
      throw new Error(`Incomplete per-base modifier links for ${base.id}.`);
    const missingLink = base.modPoolLinks?.find((link) => !modIds.has(link.id));
    if (missingLink) throw new Error(`Base ${base.id} has an unresolved modifier link ${missingLink.id}.`);
    const mismatchedLink = base.modPoolLinks?.find((link) => {
      const mod = modsById.get(link.id);
      return link.affixType !== undefined && mod?.affixType !== link.affixType;
    });
    if (mismatchedLink)
      throw new Error(`Base ${base.id} has an affix type mismatch for modifier link ${mismatchedLink.id}.`);
  }
  return Object.freeze({ game: 'poe2', patch, bases: Object.freeze(bases), mods: Object.freeze(mods), ...(uniques && { uniques }) });
}

// Keep global lookup indexes out of the structured-clone payload sent to a worker.
const catalogIndexes = new WeakMap<Catalog, {
  bases: Map<string, BaseRecord>; mods: Map<string, ModRecord>;
}>();

const catalogByEngine = new WeakMap<Engine, Catalog>();
const siblings = new WeakMap<Engine, Map<string, Engine>>();
/** Re-resolve a transformed base through the same local catalog, never through caller-provided fields. */
export function siblingEngine(engine: Engine, id: string): Engine | undefined {
  if (engine.base.id === id) return engine;
  const catalog = catalogByEngine.get(engine);
  const base = catalog && catalogIndexes.get(catalog)?.bases.get(id);
  if (!catalog || !base) return undefined;
  let cache = siblings.get(engine);
  if (!cache) siblings.set(engine, cache = new Map());
  let sibling = cache.get(id);
  if (!sibling) cache.set(id, sibling = createEngine(catalog, base));
  return sibling;
}

export function createEngine(catalog: Catalog, base: BaseRecord): Engine {
  if (catalog.game !== 'poe2') throw new Error('PoE2 crafting cannot use another game catalog.');
  let index = catalogIndexes.get(catalog);
  if (!index) {
    index = {
      bases: new Map(catalog.bases.map(row => [row.id, row])),
      mods: new Map(catalog.mods.map(row => [row.id, row])),
    };
    catalogIndexes.set(catalog, index);
  }
  const catalogBase = index.bases.get(base.id);
  if (!catalogBase) throw new Error('Base is not in the selected PoE2 catalog.');
  if (catalogBase !== base && JSON.stringify(catalogBase) !== JSON.stringify(base))
    throw new Error('Base fields do not match the selected PoE2 catalog.');
  const mods = catalogBase.modPool.map((id) => {
    const mod = index.mods.get(id);
    if (!mod) throw new Error(`Base ${catalogBase.id} references missing modifier ${id}.`);
    return mod;
  });
  const requiredItemLevelById = new Map((catalogBase.modPoolLinks ?? []).map((link) => [link.id, link.requiredItemLevel]));
  const familyById = new Map((catalogBase.modPoolLinks ?? [])
    .flatMap((link) => link.family ? [[link.id, link.family] as const] : []));
  const byId = new Map(mods.map(row => [row.id, row]));
  const engine: Engine = Object.freeze({
    patch: catalog.patch,
    base: catalogBase,
    ...(catalog.uniques && { uniques: catalog.uniques }),
    mods: Object.freeze(mods),
    byId,
    requiredItemLevelById,
    familyById,
  });
  catalogByEngine.set(engine, catalog);
  // Special sources may supply definitions for display, validation and recovery.
  // They never extend the exact base's natural modPool or its list of spawn links.
  for (const mod of [...essenceForcedMods(engine, catalogBase), ...artificeForcedMods(engine, catalogBase), ...emotionForcedMods(engine, catalogBase), ...bloodforgedMods(engine, catalogBase), ...desecratedModsForBase(engine), ...warpingDefinitions(catalogBase), ...conversionDefinitions(catalogBase)]) {
    if (!byId.has(mod.id)) byId.set(mod.id, mod);
  }
  return engine;
}

export function createItem(base: BaseRecord, itemLevel: number, rarity: Rarity = 'normal'): Item {
  if (!Number.isSafeInteger(itemLevel) || itemLevel < 1 || itemLevel > 100)
    throw new Error('Item level must be an integer from 1 to 100.');
  if (base.dropLevel !== null && itemLevel < base.dropLevel)
    throw new Error(`Item level must be at least the base drop level (${base.dropLevel}).`);
  if (rarity !== 'normal' && rarity !== 'magic' && rarity !== 'rare')
    throw new Error('Choose Normal, Magic or Rare for a new item.');
  if (rarity !== 'normal' && !affixCapacity(base, rarity))
    throw new Error(`${base.itemClass} does not have a ${rarity} crafting state.`);
  return Object.freeze({ base, itemLevel, rarity, modifiers: Object.freeze([]), sockets: Object.freeze(Array<null>(nativeSockets(base)).fill(null)),
    ...(getWorkshopTargetKind({ base }) === 'gem' ? { supportSockets: 2 } : {}) });
}

export function definition(engine: Engine, id: string): ModRecord {
  const mod = engine.byId.get(id);
  if (!mod) throw new Error(`Unknown PoE2 modifier ID: ${id}`);
  return mod;
}

export function affixCapacity(base: BaseRecord, rarity: Rarity): number {
  if (rarity === 'unique' || rarity === 'normal') return 0;
  if (base.itemClass === 'Jewel' && rarity === 'rare') return 2;
  return targetCapacity(base, rarity).prefix;
}
const cap = (rarity: Rarity, base: BaseRecord) => affixCapacity(base, rarity);

export function affixLimit(item: Item, side: Affix): number {
  return affixCapacity(item.base, item.rarity) + emotionAllowance(item, side) + (side === 'suffix' ? suffixBonus(item) : 0);
}

export function affixCount(engine: Engine, item: Item, affix: Affix): number {
  return item.modifiers.filter((rolled) => definition(engine, rolled.id).affixType === affix).length +
    Number(item.pending?.lockedSide === affix) +
    (item.pending?.remainingSides?.filter(s => s === affix).length ?? 0);
}

export function openAffixCount(engine: Engine, item: Item): number {
  return Math.max(0, affixLimit(item, 'prefix') - affixCount(engine, item, 'prefix')) +
    Math.max(0, affixLimit(item, 'suffix') - affixCount(engine, item, 'suffix'));
}

export function maxSocketCount(item: Item): number {
  return canonicalSocketCap(item);
}

export function mutationBlock(item: Item): string | null {
  if (item.siphon?.stage === 'incubating') return 'Finish the Vaal Siphoner kill step first.';
  if (item.special?.destroyed) return 'Both the item and any remaining crafting options were lost.';
  if (item.special?.mirrored) return 'A mirrored copy cannot be modified.';
  if (item.special?.corrupted) return 'Corruption prevents further ordinary crafting.';
  if (item.special?.sanctified) return 'A sanctified item cannot be modified.';
  if (item.rarity === 'unique') return 'This unique is a final result. Its modifiers are not a rare affix pool.';
  if (item.pending) return 'Finish the pending choice at the Well of Souls first.';
  if (item.forgemark) return 'Resolve the marked modifier at the Reforging Bench first.';
  return null;
}

/** Socketing an existing slot remains possible after ordinary corruption. */
export function socketMutationBlock(item: Item): string | null {
  return mutationBlock({ ...item, rarity: item.rarity === 'unique' ? 'normal' : item.rarity,
    ...(item.special?.corrupted && { special: { ...item.special, corrupted: false } }) });
}

export interface SocketResult {
  readonly ok: true;
  readonly item: Item;
  readonly secondaryAugments?: readonly Augment[];
  readonly destroyedAugments?: readonly Augment[];
}

/** Preview and commit share the exact same deterministic target and transformation logic. */
export function previewSocket(engine: Engine, item: Item, id: string, index: number):
  SocketResult | { readonly ok: false; readonly reason: string } {
  const reason = validateItem(engine, item) ?? socketMutationBlock(item);
  if (reason) return { ok: false, reason };
  const uniqueName = item.special?.uniqueId && engine.uniques?.find(u => u.id === item.special?.uniqueId)?.name;
  if (getAugmentSpecialRule(id)?.kind === 'modifier-conversion') {
    const conversion = previewRuneConversion(engine, item, id, index);
    if (!conversion.ok) return conversion;
    const issue = validateItem(engine, conversion.item);
    return issue ? { ok: false, reason: issue } : conversion;
  }
  const special = specialSocketTransformation(item, id, index, uniqueName);
  if (special && !special.ok) return special;
  if (!special) {
    const placement = validateCanonicalAugmentTarget(item, index, id);
    if (!placement.ok) return placement;
  }
  const result = special ?? { ok: true as const, item: socketCanonicalAugment(item, index, id) };
  let next = result.item;
  const crafted = item.modifiers.filter(isCrafted);
  if (item.sockets[index]?.id === extraCraftRune && crafted.length === 2 && craftLimit(next) === 1) {
    next = { ...next, retainedCrafts: [crafted[0]!.id, crafted[1]!.id] };
  }
  next = reconcileCrafts(next);
  const issue = validateItem(engine, next);
  return issue ? { ok: false, reason: issue } : { ...result, item: next };
}

export function socketAugment(item: Item, augment: Augment, index: number): Item {
  const reason = socketMutationBlock(item);
  if (reason) throw new Error(reason);
  if (item.sockets[index]?.socketBound) throw new Error('That socket contains a socket-bound Augment.');
  return socketCanonicalAugment(item, index, augment.id);
}

function addedTags(mod: ModRecord): readonly string[] {
  const raw = mod.sourceRecord.adds_tags;
  return Array.isArray(raw) ? raw.filter((tag): tag is string => typeof tag === 'string') : [];
}

function canSpawnOnTags(mod: ModRecord, tags: ReadonlySet<string>): boolean {
  // The client dump's 0/1 values mark compatible item tags; they are not spawn odds.
  const match = mod.spawnWeights.find(w => w.tag === 'default' || tags.has(w.tag));
  return !!match && match.weight > 0;
}

export function modifierLevel(engine: Engine, mod: ModRecord): number {
  return engine.requiredItemLevelById.get(mod.id) ?? mod.levelRange?.min ?? mod.requiredLevel ?? 0;
}

export function modifierFamily(engine: Engine, mod: ModRecord): string {
  return engine.familyById.get(mod.id) ?? mod.family ??
    (typeof mod.sourceRecord.type === 'string' ? mod.sourceRecord.type : undefined) ??
    mod.groups[0] ?? mod.id;
}

export function expectedDomain(base: BaseRecord): string {
  switch (base.itemClass) {
    case 'Map': case 'ExpeditionLogbook': case 'Expedition2Logbooks': return 'area';
    case 'TowerAugmentation': return 'tablet';
    case 'Relic': return 'sanctum_relic';
    case 'LifeFlask': case 'ManaFlask': case 'UtilityFlask': return 'flask';
    case 'Jewel': return 'misc';
    default: return 'item';
  }
}

function naturalSource(base: BaseRecord, mod: ModRecord): boolean {
  if (mod.sourceRecord.is_essence_only || mod.sourceRecord.isEssenceOnly) return false;
  if (mod.sourceRecord.generationType && mod.sourceRecord.generationType !== mod.affixType) return false;
  if (mod.domain === expectedDomain(base)) return true;
  return !base.source.recordId && (mod.domain === null || mod.domain === 'item');
}

export function modifierGroups(engine: Engine, mod: ModRecord): readonly string[] {
  return [...mod.groups, modifierFamily(engine, mod)];
}

export function sameBase(engine: Engine, item: Item): boolean {
  return engine.base === item.base || (engine.base.id === item.base?.id &&
    JSON.stringify(engine.base) === JSON.stringify(item.base));
}

export interface EligibleMod {
  readonly mod: ModRecord;
}

export function eligibleMods(engine: Engine, item: Item): readonly EligibleMod[] {
  return poolWithCapacity(engine, item, affixLimit(item, 'prefix'), affixLimit(item, 'suffix'));
}

/** A Vaal jewel addition alone may exceed the ordinary two-per-side limit. */
export function jewelCorruptionPool(engine: Engine, item: Item): readonly EligibleMod[] {
  if (item.base.itemClass !== 'Jewel') return [];
  return poolWithCapacity(engine, item, item.rarity === 'rare' ? 3 : item.rarity === 'magic' ? 2 : 1);
}

function poolWithCapacity(engine: Engine, item: Item, limit: number, suffixLimit = limit): readonly EligibleMod[] {
  if (!sameBase(engine, item) || mutationBlock(item) || item.modifiers.some(row => !engine.byId.has(row.id))) return [];
  const existing = item.modifiers.map((rolled) => definition(engine, rolled.id));
  const groups = new Set(existing.flatMap(mod => modifierGroups(engine, mod)));
  const existingIds = new Set(existing.map((mod) => mod.id));
  const influence = warpingTags(item);
  const tags = new Set([
    ...item.base.tags, ...influence,
    ...existing.flatMap(addedTags),
  ]);
  const prefixCount = existing.filter((mod) => mod.affixType === 'prefix').length;
  const suffixCount = existing.filter((mod) => mod.affixType === 'suffix').length;
  const candidates = influence.length ? [...engine.mods,
    ...warpingDefinitions(engine.base).filter(mod => hasInfluence(item, mod))] : engine.mods;
  return candidates.flatMap((mod) => {
    if (
      (mod.affixType !== 'prefix' && mod.affixType !== 'suffix') ||
      !naturalSource(item.base, mod) ||
      existingIds.has(mod.id) ||
      mod.groups.some((group) => groups.has(group)) ||
      (mod.affixType === 'prefix' && prefixCount >= limit) ||
      (mod.affixType === 'suffix' && suffixCount >= suffixLimit)
    ) return [];
    const linkedLevel = engine.requiredItemLevelById.get(mod.id);
    const requiredItemLevel = linkedLevel ?? mod.levelRange?.min ?? mod.requiredLevel ?? 0;
    if (requiredItemLevel > item.itemLevel) return [];
    const family = modifierFamily(engine, mod);
    if (groups.has(family)) return [];
    return canSpawnOnTags(mod, tags) ? [{ mod }] : [];
  });
}

function integer(rng: Rng, min: number, max: number): number {
  return min + Math.floor(rng.next() * (max - min + 1));
}

function choose<T>(rows: readonly T[], rng: Rng): T {
  if (!rows.length) throw new Error('No eligible modifiers.');
  return rows[Math.floor(rng.next() * rows.length)]!;
}

/** Select uniformly from the normalized client pool, whose spawn flags are binary. */
export function chooseMod(mods: readonly ModRecord[], rng: Rng): ModRecord {
  return choose(mods, rng);
}

/** Apply an enhanced orb's floor, preserving the highest available tier of each family. */
export function eligibleModsForCurrency(engine: Engine, item: Item, currency: Currency): readonly EligibleMod[] {
  const pool = eligibleMods(engine, item);
  const floor = minimumLevel(currency);
  if (!floor) return pool;
  const level = (mod: ModRecord) => modifierLevel(engine, mod);
  const family = (mod: ModRecord) => modifierFamily(engine, mod);
  const highest = new Map<string, number>();
  for (const { mod } of pool) {
    const key = `${mod.affixType}:${family(mod)}`;
    highest.set(key, Math.max(highest.get(key) ?? -Infinity, level(mod)));
  }
  return pool.filter(({ mod }) => {
    const required = level(mod);
    return required >= floor || required === highest.get(`${mod.affixType}:${family(mod)}`);
  });
}

export function hasVariableImplicit(item: Item): boolean {
  return itemImplicits(item).some(line => line.stats.some(stat =>
    stat.min !== null && stat.max !== null && stat.max !== stat.min));
}

export function rollImplicits(item: Item, rng: Rng, newBeltRng?: Rng): Item {
  const rows = newBeltRng ? implicitDefinitions(item.base, item.itemLevel, item.base.implicit.length + 1)
    : itemImplicits(item);
  if (!rows.length) return item;
  const implicitRolls = rows.map((line, index) =>
    rollModifier(line, index < item.base.implicit.length ? rng : newBeltRng ?? rng));
  return Object.freeze({ ...item, implicitRolls: Object.freeze(implicitRolls) });
}

export function rollModifier(mod: Pick<ModRecord, 'id' | 'stats'>, rng: Rng): RolledModifier {
  const values: Record<string, number> = {};
  for (const stat of mod.stats) {
    if (stat.min !== null && stat.max !== null)
      values[stat.id] = integer(rng, Math.ceil(Math.min(stat.min, stat.max)), Math.floor(Math.max(stat.min, stat.max)));
  }
  return Object.freeze({ id: mod.id, values: Object.freeze(values) });
}

function addRandom(engine: Engine, item: Item, rng: Rng, currency: Currency): Item {
  const selected = chooseMod(eligibleModsForCurrency(engine, item, currency).map((entry) => entry.mod), rng);
  return Object.freeze({
    ...item,
    modifiers: Object.freeze([...item.modifiers, rollModifier(selected, rng)]),
  });
}

export type ApplyResult =
  | { readonly ok: true; readonly item: Item; readonly secondary?: readonly Item[]; readonly secondaryAugments?: readonly Augment[];
      readonly outcome?: 'success' | 'failure' }
  | { readonly ok: false; readonly reason: string; readonly code?: string };

/** Exact integer rolls are stored separately from the item's effective, quality-scaled text. */
export function validRoll(line: Pick<ModRecord, 'id' | 'stats'>, roll: RolledModifier): boolean {
  if (!roll || roll.id !== line.id || !roll.values || typeof roll.values !== 'object' ||
      Array.isArray(roll.values)) return false;
  // Six Waystone records repeat the same fixed, hidden zero stat in two source slots.
  // Keep both links for provenance. The value record has one key per distinct stat.
  const keys = Object.keys(roll.values);
  if (keys.some(key => !line.stats.some(s => s.id === key))) return false;
  const count = keys.length;
  if (count !== line.stats.length) {
    const seen = new Set<string>();
    for (const s of line.stats) {
      if (seen.has(s.id) && (s.id !== 'dummy_stat_display_nothing' || s.min !== 0 || s.max !== 0))
        return false;
      seen.add(s.id);
    }
    if (seen.size !== count) return false;
  }
  return line.stats.every(({ id, min, max }) => {
    const value = roll.values[id];
    return Object.hasOwn(roll.values, id) && min !== null && max !== null && value !== undefined && Number.isSafeInteger(value) &&
      value >= Math.min(min, max) && value <= Math.max(min, max);
  });
}

function knownNaturalSource(id: string | undefined): boolean {
  if (id === undefined) return true;
  const name = currencyNames.get(id);
  return currencyCategories.get(id) === 'Orbs' && CURRENCIES.some(
    orb => orb.name === name && !['artificer', 'divine', 'annulment'].includes(orb.id));
}

/** Check an item from an import, a worker or a transaction before trusting it. */
export function validateItem(engine: Engine, item: Item): string | null {
  if (!item || !item.base || !sameBase(engine, item)) return 'Item and crafting engine have different base identities.';
  const { base, itemLevel, rarity, modifiers, pending, special } = item;
  if (!Number.isSafeInteger(itemLevel) || itemLevel < Math.max(1, base.dropLevel ?? 1) || itemLevel > 100)
    return 'The item level is outside this base’s legal range.';
  if (!['normal', 'magic', 'rare', 'unique'].includes(rarity) ||
      (rarity === 'unique') !== Boolean(special?.uniqueId)) return 'Unverified item rarity or unique identity.';
  if ((rarity === 'magic' || rarity === 'rare') && !affixCapacity(base, rarity))
    return 'The item class cannot have this rarity.';
  if (special !== undefined && (!special || typeof special !== 'object' || Array.isArray(special) ||
      Object.entries(special).some(([key, value]) => key === 'uniqueId' || key === 'uniqueRecipe' || key === 'ancientsBaseId'
        ? typeof value !== 'string' || !value
        : key === 'chanceOutcome' ? !['unique', 'destroyed', 'protected-failure'].includes(String(value))
        : key === 'uniqueModifiers' ? !Array.isArray(value) || !value.every(line => typeof line === 'string')
        : !['destroyed', 'corrupted', 'sanctified', 'mirrored', 'hinekoraLock', 'putrefied'].includes(key) ||
          typeof value !== 'boolean'))) return 'Unsupported or malformed special item state.';
  if (item.cultivation !== undefined) {
    const invalid = validateCultivation(item);
    if (invalid) return invalid;
  }
  if (special?.ancientsBaseId && !special.chanceOutcome) return 'Missing Omen of the Ancients outcome.';
  if (special?.uniqueRecipe || special?.uniqueId || special?.uniqueModifiers || special?.chanceOutcome) {
    if (special.chanceOutcome && special.uniqueRecipe) return 'Conflicting unique source records.';
    const reason = special.chanceOutcome ? validateChanceResult(item, engine) : validateUnique(engine, item);
    if (reason) return reason;
  }
  if (item.instilledNotable !== undefined) {
    if (!item.instilledNotable || !Array.isArray(item.instilledNotable.emotions) ||
        item.instilledNotable.emotions.length !== 3 || item.instilledNotable.emotions.some(id => typeof id !== 'string'))
      return 'Invalid instilled notable record.';
    const problem = validateInstill(item);
    if (problem) return problem;
  }
  const invalidGrant = validateGrantedSkills(item);
  if (invalidGrant) return invalidGrant;
  const kind = getWorkshopTargetKind(item);
  if (item.skillGemLevel !== undefined && (kind !== 'gem' || !Number.isInteger(item.skillGemLevel) ||
      item.skillGemLevel < 1 || item.skillGemLevel > 20)) return 'Invalid skill gem level.';
  if (item.supportSockets !== undefined && (kind !== 'gem' || !Number.isInteger(item.supportSockets) ||
      item.supportSockets < 2 || item.supportSockets > 5)) return 'Invalid skill gem support sockets.';
  if (item.socketTopology !== undefined) {
    const t = item.socketTopology;
    const source = t && canonicalAugment(t.changedBy);
    if (!source || socketEffectProblem(base, t.changedBy) || getAugmentSpecialRule(t.changedBy)?.kind !== 'jewel-socket-creation' ||
        t.augmentSockets !== 0 || t.jewelSockets !== 1 ||
        !source.targets.some(r => matchesSocketTarget(r.category, base)))
      return 'Invalid or incompatible Jewel socket conversion.';
  }
  if (!Array.isArray(item.sockets) || item.sockets.length > maxSocketCount(item) ||
      item.sockets.length < minimumSockets(item)) return 'Illegal equipment socket count.';
  for (const [i, socket] of item.sockets.entries()) {
    if (socket === null) continue;
    if (!socket || typeof socket.id !== 'string') return 'Unknown socket identity.';
    const canonical = validateCanonicalAugmentTarget({
      ...item, sockets: item.sockets.map((other, index) => index === i ? null : other),
    }, i, socket.id);
    if (!canonical.ok) return canonical.reason;
    const source = canonical.augment;
    if (source.name !== socket.name || source.icon !== socket.icon || source.limit !== socket.limit ||
        source.level !== socket.level || !!source.socketBound !== !!socket.socketBound ||
        JSON.stringify(source.effects) !== JSON.stringify(socket.effects))
      return 'Socket data does not match the pinned augment and target.';
  }
  const quality = item.quality ?? 0;
  if (item.infusion !== undefined) {
    if (!item.infusion || typeof item.infusion !== 'object' || !Array.isArray(item.modifiers) ||
        item.modifiers.some(m => !m || typeof m.id !== 'string' || !m.values) ||
        item.implicitRolls !== undefined && !Array.isArray(item.implicitRolls))
      return 'Invalid infusion record.';
    const invalid = validateInfusedQuality(item, engine);
    if (invalid) return invalid;
  }
  if (!Number.isSafeInteger(quality) || quality < 0 || (!item.infusion && quality > qualityCap(item)) ||
      (quality && !item.qualityType) || (item.qualityType &&
        canApplyQuality(engine, { ...item, quality: 0 }, item.qualityType)))
    return 'The quality type or amount is invalid for this item.';
  const implicits = itemImplicits(item);
  if (item.implicitRolls !== undefined && (!Array.isArray(item.implicitRolls) ||
      item.implicitRolls.length !== implicits.length ||
      implicits.some((line, index) => !validRoll(line, item.implicitRolls![index]!))))
    return 'Implicit rolls do not match the pinned base.';
  if (!Array.isArray(modifiers) || modifiers.length > 6 + suffixBonus(item)) return 'Invalid explicit modifier list.';
  const corruptionIssue = validateCorruption(engine, item);
  if (corruptionIssue) return corruptionIssue;
  const counts = { prefix: 0, suffix: 0 };
  const groups = new Set<string>();
  const instances = new Set<string>();
  const ids = new Set<string>();
  const tags = new Set([...base.tags, ...warpingTags(item)]);
  let desecrated = 0;
  for (const row of modifiers) {
    const mod: ModRecord | undefined = row ? engine.byId.get(row.id) : undefined;
    if (!mod || (mod.affixType !== 'prefix' && mod.affixType !== 'suffix'))
      return 'Unresolved or incompatible explicit modifier.';
    if (!validRoll(mod, row)) return 'A modifier has missing or out-of-range values: ' + mod.id;
    if (row.instanceId !== undefined) {
      if (!row.instanceId || typeof row.instanceId !== 'string' || row.instanceId.length > 200 ||
          instances.has(row.instanceId)) return 'Invalid or repeated affix instance.';
      instances.add(row.instanceId);
    }
    const extraJewel = item.corruption?.addedId && rarity === 'rare' &&
      engine.byId.get(item.corruption.addedId)?.affixType === mod.affixType;
    if (++counts[mod.affixType] > affixLimit(item, mod.affixType) + Number(!!extraJewel)) return 'The item exceeds its ' + mod.affixType + ' limit.';
    const conflicts = modifierGroups(engine, mod);
    if (ids.has(mod.id) || conflicts.some(group => groups.has(group)))
      return 'Duplicate or conflicting modifier family: ' + mod.id;
    ids.add(mod.id);
    for (const group of conflicts) groups.add(group);
    const source = row.sourceId ? currencyNames.get(row.sourceId) : undefined;
    if (row.literalValue !== undefined && row.origin !== 'emotion') return 'Unexpected literal modifier value.';
    if (row.convertedFrom !== undefined && row.origin !== 'converted') return 'Invalid converted modifier history.';
    if (row.origin === 'converted') {
      const invalid = validateConversionRoll(engine, item, row);
      if (row.convertedFrom && (!knownNaturalSource(row.convertedFrom.sourceId) ||
          row.convertedFrom.instanceId !== row.instanceId || row.convertedFrom.literalValue !== undefined))
        return 'Invalid source identity on converted modifier.';
      if (invalid) return invalid;
    } else if (row.origin === 'essence') {
      if (!source || !isValidEssenceRoll(engine, item, row.id, source))
        return 'The crafted effect does not match its Essence or target.';
    } else if (row.origin === 'emotion') {
      const problem = validateEmotionRoll(engine, item, row);
      if (problem) return problem;
    } else if (row.origin === 'artifice') {
      const problem = validateArtificeRoll(engine, item, row);
      if (problem) return problem;
    } else if (row.origin === 'bloodforged') {
      const problem = validateBloodforgedRoll(engine, item, row);
      if (problem) return problem;
    } else if (row.origin === 'desecrated') {
      if ((++desecrated > 1 && !special?.putrefied) || rarity !== 'rare')
        return 'Only Putrefaction allows multiple Desecrated modifiers on rare items.';
      const invalid = validateAbyssRoll(engine, item, row);
      if (invalid) return invalid;
    } else {
      const vaalRoll = row.origin === 'corrupted' && row.sourceId === vaal && item.special?.corrupted;
      if ((!vaalRoll && row.origin !== undefined && row.origin !== 'natural') ||
          (!vaalRoll && !knownNaturalSource(row.sourceId)) ||
          (!base.modPool.includes(mod.id) && !hasInfluence(item, mod)) || !naturalSource(base, mod) ||
          modifierLevel(engine, mod) > itemLevel || !canSpawnOnTags(mod, tags))
        return 'An explicit modifier cannot roll from this source at this item level: ' + mod.id;
    }
    for (const tag of addedTags(mod)) tags.add(tag);
  }
  const fluxReason = validatePerfectFlux(engine, item);
  if (fluxReason) return fluxReason;
  const siphonReason = validateSiphon(engine, item);
  if (siphonReason) return siphonReason;
  const sanctificationReason = validateSanctificationState(item, engine);
  if (sanctificationReason) return sanctificationReason;
  if (item.fracturedId !== undefined && (rarity !== 'rare' || !ids.has(item.fracturedId)))
    return 'The fractured modifier is missing or invalid.';
  const craftProblem = validCrafts(item);
  if (craftProblem) return craftProblem;
  if (special?.putrefied && (!special.corrupted || (!pending && !desecrated) ||
      modifiers.some(m => m.id !== item.fracturedId && m.origin !== 'desecrated')))
    return 'Putrefaction requires a corrupted item with only Desecrated and fractured modifiers.';
  if (pending !== undefined) {
    if (!pending || rarity !== 'rare' || item.forgemark || (desecrated && !special?.putrefied) ||
        (mutationBlockWithoutChoice(item) && !special?.putrefied) ||
        !Array.isArray(pending.options) || ![0, 1].includes(pending.rerollsUsed) ||
        !pending.offerId || typeof pending.offerId !== 'string' ||
        counts[pending.lockedSide] >= affixLimit(item, pending.lockedSide)) return 'Invalid pending desecration or occupied side.';
    const invalid = validatePending(engine, item);
    if (invalid) return invalid;
    for (const option of pending.options) {
      const mod = option && engine.byId.get(option.modId);
      if (!mod || mod.affixType !== pending.lockedSide || !validRoll(mod, { id: mod.id, values: option.values }))
        return 'Invalid pending option side or values.';
    }
  }
  return item.forgemark ? validateForgemark(engine, item) : null;
}

function mutationBlockWithoutChoice(item: Item): string | null {
  const { pending: _pending, ...other } = item;
  return mutationBlock(other);
}

export function canApply(engine: Engine, item: Item, currency: Currency): ApplyResult | { readonly ok: true } {
  const no = (reason: string): ApplyResult => ({ ok: false, reason: `Can't apply ${CURRENCIES.find((entry) => entry.id === currency)?.name ?? currency}: ${reason}.` });
  if (!CURRENCIES.some(row => row.id === currency)) return no('unknown currency identity');
  const invalid = validateItem(engine, item) ?? mutationBlock(
    currency === 'artificer' && item.rarity === 'unique' ? { ...item, rarity: 'normal' } : item);
  if (invalid) return no(invalid);
  if (getWorkshopTargetKind(item) === 'gem') return no('skill gems use support sockets and gem currencies');
  const pool = eligibleModsForCurrency(engine, item, currency);
  switch (baseCurrency(currency)) {
    case 'transmutation':
      if (item.rarity !== 'normal') return no('it requires a normal item');
      if (!eligibleModsForCurrency(engine, { ...item, rarity: 'magic' }, currency).length)
        return no('no eligible affix can spawn on this base at this item level');
      return { ok: true };
    case 'augmentation':
      if (item.rarity !== 'magic') return no('it requires a magic item');
      if (!openAffixCount(engine, item)) return no('the magic item has no open affix slot');
      if (!pool.length) return no('no eligible affix can spawn on this base at this item level');
      return { ok: true };
    case 'regal':
      if (item.rarity !== 'magic') return no('it requires a magic item');
      if (!eligibleModsForCurrency(engine, { ...item, rarity: 'rare' }, currency).length)
        return no('no eligible affix can spawn on this base at this item level');
      return { ok: true };
    case 'alchemy': {
      if (item.rarity === 'rare') return no('it requires a normal or magic item');
      const blank = { ...item, rarity: 'rare' as const, modifiers: [] };
      const freshPool = eligibleMods(engine, blank);
      const prefixes = new Set(freshPool.filter((entry) => entry.mod.affixType === 'prefix')
        .map((entry) => entry.mod.groups.length ? [...entry.mod.groups].sort().join('|') : entry.mod.id));
      const suffixes = new Set(freshPool.filter((entry) => entry.mod.affixType === 'suffix')
        .map((entry) => entry.mod.groups.length ? [...entry.mod.groups].sort().join('|') : entry.mod.id));
      if (Math.min(cap('rare', item.base), prefixes.size) + Math.min(cap('rare', item.base), suffixes.size) < 4)
        return no('the eligible pool cannot fill four rare affixes on this base');
      return { ok: true };
    }
    case 'artificer':
      if (!maxSocketCount(item)) return no('this item class cannot take Augment sockets');
      if (item.sockets.length >= maxSocketCount(item)) return no('this item has reached its Augment socket limit');
      return { ok: true };
    case 'exalted':
      if (item.rarity !== 'rare') return no('it requires a rare item');
      if (!openAffixCount(engine, item)) return no('the item has no open affix slot');
      if (!pool.length) return no('no eligible affix can spawn on this base at this item level');
      return { ok: true };
    case 'chaos':
      if (item.rarity !== 'rare') return no('it requires a rare item');
      if (!item.modifiers.length) return no('the item has no explicit affix to replace');
      // Do not charge an orb if any random removal could leave no legal replacement.
      if (!item.modifiers.some((mod) => mod.id !== item.fracturedId)) return no('the item has no removable explicit affix');
      if (item.modifiers.some((mod, index) => {
        if (mod.id === item.fracturedId) return false;
        const remaining = item.modifiers.filter((__, other) => other !== index);
        return !eligibleModsForCurrency(engine, { ...item, modifiers: remaining }, currency).length;
      })) return no('at least one possible removal leaves no eligible replacement affix');
      return { ok: true };
    case 'annulment':
      if (item.rarity === 'normal') return no('it requires a magic or rare item');
      if (!item.modifiers.some((mod) => mod.id !== item.fracturedId)) return no('the item has no removable explicit affix');
      return { ok: true };
    case 'divine':
      if (!hasVariableImplicit(item) && !item.modifiers.some((rolled) => rolled.id !== item.fracturedId &&
          (emotionRange(definition(engine, rolled.id)) || definition(engine, rolled.id).stats.some((stat) =>
            stat.min !== null && stat.max !== null && stat.max !== stat.min))))
        return no('none of the existing affixes has a variable numeric source range');
      return { ok: true };
  }
}

export function applyCurrency(engine: Engine, item: Item, currency: Currency, rng: Rng): ApplyResult {
  const allowed = canApply(engine, item, currency);
  if (!allowed.ok) return allowed;
  switch (baseCurrency(currency)) {
    case 'transmutation':
      return { ok: true, item: addRandom(engine, { ...item, rarity: 'magic' }, rng, currency) };
    case 'augmentation':
    case 'exalted':
      return { ok: true, item: addRandom(engine, item, rng, currency) };
    case 'regal':
      return { ok: true, item: addRandom(engine, { ...item, rarity: 'rare' }, rng, currency) };
    case 'alchemy': {
      let result: Item = Object.freeze({ ...item, rarity: 'rare', modifiers: Object.freeze([]) });
      for (let index = 0; index < 4; index++) {
        const pool = eligibleMods(engine, result);
        if (!pool.length) return { ok: false, reason: 'The selected base could not complete four eligible affixes.', code: 'pool-exhausted' };
        result = addRandom(engine, result, rng, currency);
      }
      return { ok: true, item: result };
    }
    case 'artificer':
      return { ok: true, item: Object.freeze({ ...item, sockets: Object.freeze([...item.sockets, null]) }) };
    case 'chaos': {
      const removeIndex = choose(item.modifiers.flatMap((mod, index) => mod.id !== item.fracturedId ? [index] : []), rng);
      const remaining = item.modifiers.filter((_, index) => index !== removeIndex);
      return { ok: true, item: addRandom(engine, { ...item, modifiers: remaining }, rng, currency) };
    }
    case 'annulment': {
      const removeIndex = choose(item.modifiers.flatMap((mod, index) => mod.id !== item.fracturedId ? [index] : []), rng);
      return { ok: true, item: Object.freeze({ ...item, modifiers: Object.freeze(item.modifiers.filter((_, index) => index !== removeIndex)) }) };
    }
    case 'divine': {
      const modifiers = item.modifiers.map(rolled => rolled.id === item.fracturedId
        ? rolled : Object.freeze({ ...rolled, values: rollModifier(definition(engine, rolled.id), rng).values,
          ...sampleEmotionValue(definition(engine, rolled.id), rng) }));
      return { ok: true, item: rollImplicits(Object.freeze({ ...item, modifiers: Object.freeze(modifiers) }), rng) };
    }
  }
}
