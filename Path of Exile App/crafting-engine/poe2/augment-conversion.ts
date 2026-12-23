import { canonicalAugment, matchesSocketTarget, canonicalSocketCap } from './augments.ts';
import { getAugmentSpecialRule } from './augment-special.ts';
import { CONVERTED_CHAOS_AFFIX_MODS } from './augment-conversion-mods.generated.ts';
import {
  modifierLevel, validRoll, validateItem, type Augment, type BaseRecord, type Engine, type Item,
  type ModRecord, type RolledModifier,
} from './engine.ts';

export const conversionRuneIds = Object.freeze([
  'Metadata/Items/SoulCores/RuneConvertChaos',
  'Metadata/Items/SoulCores/RuneConvertCold',
  'Metadata/Items/SoulCores/RuneConvertFire',
  'Metadata/Items/SoulCores/RuneConvertLightning',
] as const);

export interface ConversionChange {
  readonly index: number;
  readonly fromId: string;
  readonly toId: string;
  readonly values: Readonly<Record<string, number>>;
  readonly locked: boolean;
}
export type RuneConversionPreview =
  | { readonly ok: true; readonly item: Item; readonly changes: readonly ConversionChange[];
      readonly skipped: readonly { readonly id: string; readonly reason: string }[] }
  | { readonly ok: false; readonly reason: string };

const elements = ['fire', 'cold', 'lightning', 'chaos'] as const;
type Element = typeof elements[number];
const mappings: Readonly<Record<string, { readonly target: Element; readonly sources: readonly Element[] }>> = {
  'Metadata/Items/SoulCores/RuneConvertChaos': { target: 'chaos', sources: ['fire', 'cold', 'lightning'] },
  'Metadata/Items/SoulCores/RuneConvertCold': { target: 'cold', sources: ['fire', 'lightning'] },
  'Metadata/Items/SoulCores/RuneConvertFire': { target: 'fire', sources: ['cold', 'lightning'] },
  'Metadata/Items/SoulCores/RuneConvertLightning': { target: 'lightning', sources: ['fire', 'cold'] },
};
function sourceIdsForConvertedChaos(id: string): string[] {
  const families = [
    { output: /^ConvertedSpellDamageGainedAsChaos(TwoHand)?(\d+)$/, source: 'SpellDamageGainedAs' },
    { output: /^ConvertedLocalAddedChaosDamage(TwoHand)?(\d+)$/, source: 'LocalAdded' },
    { output: /^ConvertedNearbyAlliesAddedChaosDamage(\d+)$/, source: 'NearbyAlliesAdded' },
  ];
  for (const family of families) {
    const match = id.match(family.output);
    if (!match) continue;
    const hand = match[1] === 'TwoHand' ? 'TwoHand' : '';
    const tier = match.at(-1)!;
    return ['Fire', 'Cold', 'Lightning'].flatMap(element => {
      if (family.source === 'SpellDamageGainedAs') return [`${family.source}${element}${hand}${tier}`];
      if (family.source === 'LocalAdded') {
        const id = `${family.source}${element}Damage${hand}${tier}`;
        return tier === '10' && !hand ? [id, `${id}_`, `${id}__`] : [id];
      }
      return [`${family.source}${element}Damage${tier}`];
    });
  }
  return [];
}

/** Definitions for non-natural Converted IDs, limited to a base's original equivalent tiers. */
export function conversionDefinitions(base: BaseRecord): readonly ModRecord[] {
  const present = new Set(base.modPool);
  return Object.freeze(CONVERTED_CHAOS_AFFIX_MODS.filter(mod =>
    sourceIdsForConvertedChaos(mod.id).some(sourceId => present.has(sourceId))));
}

const typeOf = (mod: ModRecord) => typeof mod.sourceRecord.type === 'string' ? mod.sourceRecord.type : '';
const normal = (value: string) => value.toLowerCase().replace(/^converted/, '')
  .replace(/fire|cold|lightning|chaos/g, '<element>');
function elementTags(mod: ModRecord): Element[] {
  return elements.filter(element => mod.tags.some(tag => tag.toLowerCase() === element));
}
function structurallyEquivalent(from: ModRecord, to: ModRecord): boolean {
  if (!typeOf(from) || normal(typeOf(from)) !== normal(typeOf(to)) || from.affixType !== to.affixType ||
      from.domain !== to.domain || from.id.includes('TwoHand') !== to.id.includes('TwoHand')) return false;
  const fromStats = from.stats.map(stat => normal(stat.id));
  const toStats = to.stats.map(stat => normal(stat.id));
  return JSON.stringify(fromStats) === JSON.stringify(toStats);
}

function equivalent(engine: Engine, from: ModRecord, target: Element): ModRecord | undefined {
  const sourceElements = elementTags(from);
  if (sourceElements.length !== 1 || !sourceElements[0]) return undefined;
  const candidates = [...engine.byId.values()].filter(to => to.id !== from.id && elementTags(to).length === 1 &&
    elementTags(to)[0] === target && structurallyEquivalent(from, to) &&
    modifierLevel(engine, from) === modifierLevel(engine, to) &&
    (engine.mods.includes(to) || to.spawnWeights.every(weight => weight.weight === 0)));
  return candidates.length === 1 ? candidates[0] : undefined;
}

function mapValues(from: ModRecord, to: ModRecord, values: Readonly<Record<string, number>>):
  Readonly<Record<string, number>> | undefined {
  if (from.stats.length !== to.stats.length) return undefined;
  const result: Record<string, number> = {};
  for (let index = 0; index < from.stats.length; index++) {
    const source = from.stats[index]!;
    const target = to.stats[index]!;
    if (source.min !== target.min || source.max !== target.max) return undefined;
    if (Object.hasOwn(values, source.id)) result[target.id] = values[source.id]!;
  }
  if (Object.keys(values).some(id => !from.stats.some(stat => stat.id === id))) return undefined;
  return Object.freeze(result);
}

/** Validate persisted conversion provenance against the Rune, source roll, base pool and socket. */
export function validateConversionRoll(engine: Engine, item: Item, row: RolledModifier): string | null {
  if (row.origin !== 'converted') return null;
  const runeId = row.sourceId;
  const mapping = runeId ? mappings[runeId] : undefined;
  if (!mapping) return 'Converted modifier has no recognized Aldur Rune source.';
  if (!item.sockets.some(socket => socket !== null && socket.id === runeId && socket.socketBound))
    return 'Converted modifier requires its matching socket-bound Aldur Rune.';
  const prior = row.convertedFrom;
  if (!prior || prior.origin === 'converted' || prior.convertedFrom !== undefined ||
      prior.origin !== undefined && prior.origin !== 'natural')
    return 'Converted modifier is missing a supported natural source roll.';
  if (prior.id === item.fracturedId) return 'A fractured modifier cannot be converted.';
  const source = engine.byId.get(prior.id);
  const target = engine.byId.get(row.id);
  if (!source || !target || !engine.mods.includes(source) || !item.base.modPool.includes(source.id))
    return 'Converted modifier source is not an eligible natural modifier for this base.';
  const sourceElements = elementTags(source);
  if (!sourceElements.some(element => mapping.sources.includes(element)) || sourceElements.length !== 1)
    return 'Converted modifier source does not match its Aldur Rune.';
  if (modifierLevel(engine, source) > item.itemLevel || modifierLevel(engine, target) > item.itemLevel)
    return 'Converted modifier tier exceeds the item level.';
  const equivalentTarget = equivalent(engine, source, mapping.target);
  if (!equivalentTarget || equivalentTarget.id !== target.id)
    return 'Converted modifier target does not match the pinned same-tier equivalence.';
  if (!validRoll(source, prior) || !mapValues(source, target, prior.values) || !validRoll(target, row))
    return 'Converted modifier values do not match the exact-range source roll or target range.';
  return null;
}

function fail(reason: string): RuneConversionPreview { return Object.freeze({ ok: false, reason }); }

/** Side-effect-free preview. Only exact-tier pairs with identical numeric ranges are accepted. */
export function previewRuneConversion(
  engine: Engine, item: Item, rawAugmentId: string, index: number,
): RuneConversionPreview {
  const mapping = mappings[rawAugmentId];
  const rule = canonicalAugment(rawAugmentId);
  if (!mapping || !rule) return fail('This is not one of the four verified Aldur conversion Runes.');
  const invalid = validateItem(engine, item);
  if (invalid) return fail(invalid);
  if (item.rarity !== 'rare') return fail('Aldur conversion Runes require a Rare weapon.');
  if (!rule.targets.some(target => matchesSocketTarget(target.category, item.base)))
    return fail(`This Rune does not target ${item.base.itemClass}.`);
  const capacity = canonicalSocketCap(item);
  if (!Number.isSafeInteger(index) || index < 0 || index >= item.sockets.length || index >= capacity)
    return fail('Choose an existing Augment socket within this weapon’s socket limit.');
  if (item.sockets[index]) return fail('This transformation requires the target Augment socket to be empty.');
  if (!getAugmentSpecialRule(rawAugmentId)?.socketBound)
    return fail('Pinned conversion Rune socket-bound status is unavailable.');

  const changes: ConversionChange[] = [];
  const skipped: { id: string; reason: string }[] = [];
  for (const [modIndex, rolled] of item.modifiers.entries()) {
    const source = engine.byId.get(rolled.id);
    if (!source) return fail(`Unknown modifier ${rolled.id}; conversion cannot safely inspect it.`);
    const sourceElements = elementTags(source);
    if (!sourceElements.some(element => mapping.sources.includes(element))) continue;
    if (rolled.id === item.fracturedId) {
      skipped.push({ id: rolled.id, reason: 'Fractured modifiers cannot be transformed (0.5.1 Hotfix 8).' });
      continue;
    }
    if (rolled.origin !== undefined && rolled.origin !== 'natural')
      return fail(`${rolled.id} has special origin ${rolled.origin}; the Aldur conversion mapping for special-source rolls is unverified.`);
    if (sourceElements.length !== 1 || !['prefix', 'suffix'].includes(source.affixType))
      return fail(`${rolled.id} has ambiguous or non-affix elemental tags; exact conversion is not verified.`);
    const target = equivalent(engine, source, mapping.target);
    if (!target) return fail(`No unique exact-tier ${mapping.target} equivalent is pinned for ${rolled.id}.`);
    const values = mapValues(source, target, rolled.values);
    if (!values) return fail(`The ${mapping.target} equivalent for ${rolled.id} has different stat ranges; roll conversion is unverified.`);
    changes.push({ index: modIndex, fromId: rolled.id, toId: target.id, values, locked: false });
  }
  if (!changes.length) {
    const detail = skipped.length
      ? `All ${skipped.length} eligible elemental modifier(s) are fractured and protected.`
      : 'The item has no eligible elemental modifier to convert.';
    return fail(`This Rune would make no conversion: ${detail}`);
  }

  const augment: Augment = Object.freeze({ id: rule.id, name: rule.name, effects: Object.freeze(rule.targets
    .filter(target => matchesSocketTarget(target.category, item.base))
    .flatMap(target => target.effects)), icon: rule.icon, ...(rule.limit ? { limit: rule.limit } : {}),
    ...(rule.level ? { level: rule.level } : {}), socketBound: true });
  const byIndex = new Map(changes.map(change => [change.index, change]));
  const modifiers = item.modifiers.map((rolled, modIndex) => {
    const change = byIndex.get(modIndex);
    return change ? Object.freeze({ ...rolled, id: change.toId, values: change.values, origin: 'converted' as const,
      sourceId: rawAugmentId, convertedFrom: rolled }) : rolled;
  });
  const craftedChange = changes.find(change => change.fromId === item.craftedId);
  const mechanicsResult = Object.freeze({ ...item, modifiers: Object.freeze(modifiers),
    ...(craftedChange ? { craftedId: craftedChange.toId } : {}) });
  const sockets = [...item.sockets];
  sockets[index] = augment;
  const result = Object.freeze({ ...mechanicsResult, sockets: Object.freeze(sockets) });
  const finalProblem = validateItem(engine, result);
  if (finalProblem) return fail(`Converted modifiers do not form a legal item: ${finalProblem}`);
  return Object.freeze({ ok: true, item: result, changes: Object.freeze(changes), skipped: Object.freeze(skipped) });
}

/** Commit is deterministic and returns the validated preview item without rerolling values. */
export function commitRuneConversion(
  engine: Engine, item: Item, rawAugmentId: string, index: number,
): RuneConversionPreview {
  return previewRuneConversion(engine, item, rawAugmentId, index);
}
