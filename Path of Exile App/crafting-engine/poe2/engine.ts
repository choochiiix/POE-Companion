export type Rarity = 'normal' | 'magic' | 'rare';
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
  readonly game: 'poe2';
  readonly patch: string;
  readonly bases: readonly BaseRecord[];
  readonly mods: readonly ModRecord[];
}

export interface RolledModifier {
  readonly id: string;
  readonly values: Readonly<Record<string, number>>;
}

export interface Item {
  readonly base: BaseRecord;
  readonly itemLevel: number;
  readonly rarity: Rarity;
  readonly modifiers: readonly RolledModifier[];
  readonly sockets: readonly (Augment | null)[];
  readonly quality?: number;
  readonly qualityType?: string;
  readonly implicitRolls?: readonly RolledModifier[];
  readonly fracturedId?: string;
  readonly craftedId?: string;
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
    action: 'Reroll unlocked numeric values',
    operation: 'Reroll implicit and unlocked explicit values within their ranges.',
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
    if (min !== null && max !== null && max < min) throw new Error(`${path}[${index}]: max is below min`);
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
  const baseIds = new Set<string>();
  for (const base of bases) {
    if (baseIds.has(base.id)) throw new Error(`Duplicate base ID: ${base.id}`);
    baseIds.add(base.id);
  }
  const modIds = new Set<string>();
  for (const mod of mods) {
    if (modIds.has(mod.id)) throw new Error(`Duplicate modifier ID: ${mod.id}`);
    modIds.add(mod.id);
  }
  const modsById = new Map(mods.map((mod) => [mod.id, mod]));
  for (const base of bases) {
    const missing = base.modPool.find((id) => !modIds.has(id));
    if (missing) throw new Error(`Base ${base.id} references missing modifier ${missing}.`);
    const missingLink = base.modPoolLinks?.find((link) => !modIds.has(link.id));
    if (missingLink) throw new Error(`Base ${base.id} has an unresolved modifier link ${missingLink.id}.`);
    const mismatchedLink = base.modPoolLinks?.find((link) => {
      const mod = modsById.get(link.id);
      return link.affixType !== undefined && mod?.affixType !== link.affixType;
    });
    if (mismatchedLink)
      throw new Error(`Base ${base.id} has an affix type mismatch for modifier link ${mismatchedLink.id}.`);
  }
  return Object.freeze({ game: 'poe2', patch, bases: Object.freeze(bases), mods: Object.freeze(mods) });
}

export function createEngine(catalog: Catalog, base: BaseRecord): Engine {
  if (catalog.game !== 'poe2') throw new Error('PoE2 crafting cannot use another game catalog.');
  const catalogBase = catalog.bases.find((candidate) => candidate.id === base.id);
  if (!catalogBase) throw new Error('Base is not in the selected PoE2 catalog.');
  const byId = new Map(catalog.mods.map((mod) => [mod.id, mod]));
  const mods = catalogBase.modPool.map((id) => {
    const mod = byId.get(id);
    if (!mod) throw new Error(`Base ${catalogBase.id} references missing modifier ${id}.`);
    return mod;
  });
  const requiredItemLevelById = new Map((catalogBase.modPoolLinks ?? []).map((link) => [link.id, link.requiredItemLevel]));
  const familyById = new Map((catalogBase.modPoolLinks ?? [])
    .flatMap((link) => link.family ? [[link.id, link.family] as const] : []));
  return Object.freeze({
    patch: catalog.patch,
    base: catalogBase,
    mods: Object.freeze(mods),
    byId,
    requiredItemLevelById,
    familyById,
  });
}

export function createItem(base: BaseRecord, itemLevel: number, rarity: Rarity = 'normal'): Item {
  if (!Number.isSafeInteger(itemLevel) || itemLevel < 1 || itemLevel > 100)
    throw new Error('Item level must be an integer from 1 to 100.');
  if (base.dropLevel !== null && itemLevel < base.dropLevel)
    throw new Error(`Item level must be at least the base drop level (${base.dropLevel}).`);
  return Object.freeze({ base, itemLevel, rarity, modifiers: Object.freeze([]), sockets: Object.freeze([]) });
}

export function definition(engine: Engine, id: string): ModRecord {
  const mod = engine.byId.get(id);
  if (!mod) throw new Error(`Unknown PoE2 modifier ID: ${id}`);
  return mod;
}

const cap = (rarity: Rarity, base: BaseRecord): number => rarity === 'magic' ? 1 :
  rarity === 'rare' ? (/jewel/i.test(base.itemClass) ? 2 : 3) : 0;

export function affixCount(engine: Engine, item: Item, affix: Affix): number {
  return item.modifiers.filter((rolled) => definition(engine, rolled.id).affixType === affix).length;
}

export function openAffixCount(engine: Engine, item: Item): number {
  return Math.max(0, cap(item.rarity, item.base) - affixCount(engine, item, 'prefix')) +
    Math.max(0, cap(item.rarity, item.base) - affixCount(engine, item, 'suffix'));
}

export function maxSocketCount(item: Item): number {
  const itemClass = item.base.itemClass.toLowerCase();
  const category = item.base.category.toLowerCase();
  const slots = new Set(item.base.allowedSlots);
  if (/quiver|ring|amulet|belt|focus/.test(itemClass) || category === 'jewellery' || category === 'jewelry') return 0;
  const isBodyArmour = itemClass.includes('body armour') || itemClass.includes('chest');
  const isArmour = isBodyArmour || /helmet|gloves|boots|shield|armour/.test(itemClass) ||
    item.base.tags.includes('armour') || category === 'armour';
  const socketableWeapons = new Set([
    'bow', 'claw', 'crossbow', 'dagger', 'flail', 'one hand axe', 'one hand mace',
    'one hand sword', 'spear', 'talisman', 'two hand axe', 'two hand mace',
    'two hand sword', 'warstaff', 'wand', 'staff',
  ]);
  const isWeapon = slots.has('main-hand') && socketableWeapons.has(item.base.itemClass.toLowerCase());
  if (!isArmour && !isWeapon) return 0;
  const isTwoHanded = /two.?hand|two handed|quarterstaff|warstaff|\bstaff\b|\bbow\b|\bcrossbow\b/.test(itemClass) ||
    item.base.tags.some((tag) => tag === 'twohand' || tag === 'two_hand_weapon');
  const baseBonus = item.base.implicit.reduce((sum, line) =>
    sum + line.stats.reduce((lineSum, stat) =>
      /max_sockets/i.test(stat.id) && stat.min !== null ? lineSum + stat.min : lineSum, 0), 0);
  return Math.min(3, (isBodyArmour || isTwoHanded ? 2 : 1) + Math.max(0, Math.floor(baseBonus)));
}

export function socketAugment(item: Item, augment: Augment, index: number): Item {
  if (!Number.isSafeInteger(index) || index < 0 || index >= item.sockets.length)
    throw new Error('Choose an open Augment socket.');
  if (item.sockets[index]?.socketBound) throw new Error('That socket contains a socket-bound Augment and cannot be changed.');
  const sockets = [...item.sockets];
  sockets[index] = Object.freeze({ ...augment, effects: Object.freeze([...augment.effects]) });
  return Object.freeze({ ...item, sockets: Object.freeze(sockets) });
}

function addedTags(mod: ModRecord): readonly string[] {
  const raw = mod.sourceRecord.adds_tags;
  return Array.isArray(raw) ? raw.filter((tag): tag is string => typeof tag === 'string') : [];
}

function canSpawnOnTags(mod: ModRecord, tags: ReadonlySet<string>): boolean {
  // The client dump's 0/1 values mark compatible item tags; they are not spawn odds.
  const compatible = mod.spawnWeights.some((weight) =>
    weight.tag !== 'default' && tags.has(weight.tag) && weight.weight > 0,
  );
  if (compatible) return true;
  return mod.spawnWeights.some((weight) => weight.tag === 'default' && weight.weight > 0);
}

export interface EligibleMod {
  readonly mod: ModRecord;
}

export function eligibleMods(engine: Engine, item: Item): readonly EligibleMod[] {
  const existing = item.modifiers.map((rolled) => definition(engine, rolled.id));
  const groups = new Set(existing.flatMap((mod) => [
    ...mod.groups,
    ...(engine.familyById.has(mod.id) ? [engine.familyById.get(mod.id)!] : []),
  ]));
  const existingIds = new Set(existing.map((mod) => mod.id));
  const tags = new Set([
    ...item.base.tags,
    ...existing.flatMap(addedTags),
  ]);
  const prefixCount = existing.filter((mod) => mod.affixType === 'prefix').length;
  const suffixCount = existing.filter((mod) => mod.affixType === 'suffix').length;
  return engine.mods.flatMap((mod) => {
    if (
      (mod.affixType !== 'prefix' && mod.affixType !== 'suffix') ||
      (mod.domain !== null && mod.domain !== 'item' && !(item.base.itemClass === 'Jewel' && mod.domain === 'misc')) ||
      existingIds.has(mod.id) ||
      mod.groups.some((group) => groups.has(group)) ||
      (mod.affixType === 'prefix' && prefixCount >= cap(item.rarity, item.base)) ||
      (mod.affixType === 'suffix' && suffixCount >= cap(item.rarity, item.base))
    ) return [];
    const linkedLevel = engine.requiredItemLevelById.get(mod.id);
    const requiredItemLevel = linkedLevel ?? mod.levelRange?.min ?? mod.requiredLevel ?? 0;
    if (requiredItemLevel > item.itemLevel) return [];
    const family = engine.familyById.get(mod.id);
    if (family && groups.has(family)) return [];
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
  const level = (mod: ModRecord) => engine.requiredItemLevelById.get(mod.id) ??
    mod.levelRange?.min ?? mod.requiredLevel ?? 0;
  const family = (mod: ModRecord) => engine.familyById.get(mod.id) ??
    (typeof mod.sourceRecord.type === 'string' ? mod.sourceRecord.type : undefined) ??
    mod.groups[0] ?? mod.id;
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
  return item.base.implicit.some(line => line.stats.some(stat =>
    stat.min !== null && stat.max !== null && stat.max > stat.min));
}

export function rollImplicits(item: Item, rng: Rng): Item {
  if (!item.base.implicit.length) return item;
  const implicitRolls = item.base.implicit.map(line => rollModifier(line, rng));
  return Object.freeze({ ...item, implicitRolls: Object.freeze(implicitRolls) });
}

export function rollModifier(mod: Pick<ModRecord, 'id' | 'stats'>, rng: Rng): RolledModifier {
  const values: Record<string, number> = {};
  for (const stat of mod.stats) {
    if (stat.min !== null && stat.max !== null)
      values[stat.id] = integer(rng, Math.ceil(stat.min), Math.floor(stat.max));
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
  | { readonly ok: true; readonly item: Item }
  | { readonly ok: false; readonly reason: string };

export function canApply(engine: Engine, item: Item, currency: Currency): ApplyResult | { readonly ok: true } {
  const no = (reason: string): ApplyResult => ({ ok: false, reason: `Can't apply ${CURRENCIES.find((entry) => entry.id === currency)?.name ?? currency}: ${reason}.` });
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
      if (hasVariableImplicit(item)) return { ok: true };
      if (!item.modifiers.some((rolled) => rolled.id !== item.fracturedId && definition(engine, rolled.id).stats.some((stat) => stat.min !== null && stat.max !== null && stat.max > stat.min)))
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
        if (!pool.length) throw new Error('The selected base could not complete four eligible affixes.');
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
      const rerolled = hasVariableImplicit(item) ? rollImplicits(item, rng) : item;
      const modifiers = item.modifiers.map((rolled) => rolled.id === item.fracturedId
        ? rolled : rollModifier(definition(engine, rolled.id), rng));
      return { ok: true, item: Object.freeze({ ...rerolled, modifiers: Object.freeze(modifiers) }) };
    }
  }
}
