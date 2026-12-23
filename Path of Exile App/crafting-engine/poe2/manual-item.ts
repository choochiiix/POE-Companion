import { implicitDefinitions } from './belt.ts';
import { createItem, eligibleMods, maxSocketCount, validateItem, type Engine, type Item, type ModRecord,
  type Rarity, type RolledModifier } from './engine.ts';
import { canApplyQuality } from './quality.ts';
import { corruptionDefinition } from './corruption.ts';
import type { PerfectFluxState } from './artifice.ts';
import { validateCanonicalAugmentTarget } from './augments.ts';
import { getAugmentSpecialRule } from './augment-special.ts';

type Roll = { id: string; values: Record<string, number> };
export type ModOrigin = NonNullable<RolledModifier['origin']>;
export type ExactRoll = Roll & { instanceId?: string; origin?: ModOrigin; sourceId?: string; convertedFrom?: RolledModifier };
type ItemTransferMarkers = Pick<Item, 'sanctification' | 'socketTopology'>;
export type ExactDraft = {
  baseId: string;
  itemLevel: number;
  rarity: Rarity;
  modifiers: ExactRoll[];
  implicitRolls?: Roll[];
  sockets: Array<null | { id: string; socketBound?: boolean }>;
  quality: number;
  qualityType: string;
  displayName?: string;
  fracturedId?: string;
  craftedId?: string;
  grantedSkills?: Item['grantedSkills'];
  retainedCrafts?: Item['retainedCrafts'];
  special?: Record<string, unknown>;
  supportSockets?: number;
  pending?: unknown;
  forgemark?: unknown;
  corruption?: Item['corruption'];
  infusion?: Item['infusion'];
  sanctification?: ItemTransferMarkers['sanctification'];
  socketTopology?: ItemTransferMarkers['socketTopology'];
  perfectFlux?: PerfectFluxState;
};

/** A final item is transferable only when the receiving item model can retain every state. */
export function handoffReason(item: Item): string | null {
  const state = item as Item & { pending?: unknown; forgemark?: unknown; retainedCrafts?: unknown;
    instilledNotable?: unknown; skillGemLevel?: unknown; special?: Record<string, unknown> };
  if (state.pending) return 'Resolve the pending Abyss choice before saving or equipping this item.';
  if (state.forgemark) return 'Resolve the marked modifier at the Reforging Bench before handing off this item.';
  if (state.retainedCrafts !== undefined && (!Array.isArray(state.retainedCrafts) || state.retainedCrafts.length !== 2))
    return 'Retained crafted modifier state is malformed.';
  if (state.instilledNotable) return 'Instilled Notable state cannot be represented by the current item handoff.';
  if (state.skillGemLevel !== undefined) return 'Skill gem levels are not equipment items and cannot be equipped in a character slot.';
  if (item.cultivation) return 'Cultivated Jewel outcomes are retained in the Workshop only.';
  if (item.siphon) return item.siphon.stage === 'incubating'
    ? 'Complete the Vaal Siphoner kill step before handing off this item.'
    : 'Siphoned values above the original tier are not represented by this item destination.';
  if (item.sanctification) return 'Sanctification scaling and its source data are not represented by the current item consumer.';
  if (item.socketTopology) return 'The converted Jewel socket topology cannot be equipped or edited by this consumer.';
  if ((item as Item & { perfectFlux?: unknown }).perfectFlux) return 'Perfect Flux skill-level overrides are not represented by the character item consumer.';
  if (state.special?.destroyed) return 'Destroyed items cannot be saved or equipped.';
  if (item.corruption?.enchantments.length) return 'Corruption enchantments are not represented as item modifier lines by this destination.';
  if (item.sockets.some(row => row && getAugmentSpecialRule(row.id)?.kind === 'modifier-conversion' &&
      !item.modifiers.some(mod => mod.origin === 'converted' && mod.sourceId === row.id && mod.convertedFrom)))
    return 'The converted modifier source is no longer present for this bound Rune.';
  if (state.special?.chanceOutcome)
    return 'Chance results retain outcome and Unique roll details available only in the Workshop.';
  if (state.special?.sanctified) return 'Sanctified state cannot be represented by the current item handoff.';
  if (state.special?.hinekoraLock) return "Hinekora's Lock state cannot be represented by the current item handoff.";
  if (state.special?.putrefied) return 'Putrefied item state cannot be represented by the current item handoff.';
  if (state.special?.uniqueRecipe) return 'Runeforged unique results are retained as references until their unique effects are modeled by the item consumer.';
  if (item.rarity === 'unique' && state.special?.uniqueId && !state.special.chanceOutcome)
    return 'Runeforged unique item copies with a recipe identity are not represented by the current item consumer.';
  if (item.modifiers.some(row => row.origin === ('emotion' as typeof row.origin) || /emotion/i.test(row.sourceId ?? '')))
    return 'Emotion modifier source cannot be represented by the current item handoff.';
  return null;
}

type Line = Pick<ModRecord, 'id' | 'stats'>;
function fields(value: object, keys: string[]) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).some(k => !keys.includes(k))) throw Error('Unexpected draft fields.');
}

export function minimumRoll(line: Line): Roll {
  const values = Object.fromEntries(line.stats.map(({ id, min, max }) => {
    if (min === null || max === null || !Number.isSafeInteger(min) || !Number.isSafeInteger(max))
      throw Error('Unverified range for ' + id);
    return [id, Math.min(min, max)];
  }));
  return { id: line.id, values };
}

function checkRoll(line: Line, roll: RolledModifier) {
  fields(roll, ['id', 'values', 'instanceId', 'origin', 'sourceId', 'convertedFrom']);
  if (roll.convertedFrom !== undefined) {
    fields(roll.convertedFrom, ['id', 'values', 'instanceId', 'origin', 'sourceId']);
    if (roll.convertedFrom.instanceId !== roll.instanceId) throw Error('Invalid conversion instance identity.');
  }
  const defaults = minimumRoll(line);
  if (!roll || roll.id !== line.id || !roll.values || typeof roll.values !== 'object' ||
      Array.isArray(roll.values) || Object.keys(roll.values).length !== line.stats.length)
    throw Error('Missing or unexpected rolls for ' + line.id);
  for (const stat of line.stats) {
    const v = roll.values[stat.id];
    if (!Number.isSafeInteger(v) || v === undefined || v < defaults.values[stat.id]! || v > Math.max(stat.min!, stat.max!))
      throw Error('Roll outside the supported range for ' + stat.id);
  }
}

// Replay in source order so a later modifier cannot supply its own prerequisite tags.
export function validateDesign(engine: Engine, raw: ExactDraft): Item {
  fields(raw, ['baseId', 'itemLevel', 'rarity', 'modifiers', 'implicitRolls', 'sockets',
    'quality', 'qualityType', 'displayName', 'fracturedId', 'craftedId', 'retainedCrafts', 'grantedSkills', 'special', 'supportSockets', 'pending', 'forgemark', 'corruption', 'infusion', 'sanctification', 'socketTopology', 'perfectFlux']);
  const { base } = engine;
  if (raw.baseId !== base.id || !base.modPool.length || !base.allowedSlots.length ||
      /heistequipment|flask|charm|waystone|currency|gem|soulcore|socketable/i.test(base.itemClass))
    throw Error('Unsupported equipment base.');
  if (raw.pending || raw.forgemark || raw.sanctification || raw.socketTopology || raw.perfectFlux || !['normal', 'magic', 'rare'].includes(raw.rarity) || !Array.isArray(raw.modifiers) ||
      raw.modifiers.length > 7)
    throw Error('Unsupported rarity, affix count or special craft.');
  const start = createItem(base, raw.itemLevel, raw.rarity);
  if (!Array.isArray(raw.sockets) || raw.sockets.length > maxSocketCount(start))
    throw Error('Too many sockets for this base.');
  for (const socket of raw.sockets) {
    if (socket !== null) fields(socket, ['id', 'socketBound']);
  }
  if (!Number.isSafeInteger(raw.quality) || raw.quality < 0 || raw.quality > 100 ||
      typeof raw.qualityType !== 'string' || (!raw.qualityType && raw.quality) ||
      (raw.displayName !== undefined && (typeof raw.displayName !== 'string' || !raw.displayName.trim() || raw.displayName.length > 128)) ||
      (raw.qualityType && canApplyQuality(engine, start, raw.qualityType)))
    throw Error('Unsupported quality type or percentage.');
  const implicitRolls = raw.implicitRolls === undefined ? [] : raw.implicitRolls;
  const definitions = implicitDefinitions(base, raw.itemLevel, implicitRolls?.length ?? 0);
  if (!Array.isArray(implicitRolls) || implicitRolls.length !== definitions.length)
    throw Error('Missing or extra implicit rolls.');
  definitions.forEach((line, i) => checkRoll(line, implicitRolls[i]!));
  // A bound Warping Rune supplies the tag required for its affixes, including on recovery.
  let socketItem: Item = { ...start, sockets: Array(raw.sockets.length).fill(null) };
  for (const [index, socket] of raw.sockets.entries()) {
    if (!socket) continue;
    const special = getAugmentSpecialRule(socket.id);
    if (socket.socketBound !== undefined && socket.socketBound !== !!special?.socketBound)
      throw Error('Socket-bound state does not match the canonical augment registry.');
    // Restore an existing binding. Applying a conversion again would rewrite
    // the affix. Its original and transformed rolls are checked below.
    const placement = validateCanonicalAugmentTarget(socketItem, index, socket.id);
    if (!placement.ok) throw Error(placement.reason);
    const restored = [...socketItem.sockets];
    restored[index] = placement.augment;
    socketItem = { ...socketItem, sockets: restored };
  }
  const modifiers: RolledModifier[] = [];
  for (const roll of raw.modifiers) {
    const forced = roll.origin === 'converted' || roll.origin === 'essence' || roll.origin === 'desecrated' || roll.origin === 'artifice' || roll.origin === 'bloodforged';
    const line = roll.origin === 'enchanted' ? corruptionDefinition(roll.id)
      : forced ? engine.byId.get(roll.id) : eligibleMods(engine, { ...socketItem, modifiers }).find(m => m.mod.id === roll.id)?.mod;
    if (!line) throw Error(roll.id + ' conflicts with the level, affix limit, family or required tags.');
    checkRoll(line, roll);
    if (roll.instanceId !== undefined && (typeof roll.instanceId !== 'string' || !roll.instanceId || roll.instanceId.length > 160))
      throw Error('Invalid modifier instance identity.');
    if (roll.origin !== undefined && !['natural','essence','desecrated','artifice','bloodforged','corrupted','converted'].includes(roll.origin))
      throw Error('Invalid modifier origin.');
    if (roll.sourceId !== undefined && (typeof roll.sourceId !== 'string' || !roll.sourceId || roll.sourceId.length > 256))
      throw Error('Invalid modifier source identity.');
    modifiers.push(roll);
  }
  if (raw.fracturedId !== undefined && (raw.rarity !== 'rare' ||
      !modifiers.some(m => m.id === raw.fracturedId))) throw Error('Invalid fracture lock.');
  if (raw.special !== undefined) {
    fields(raw.special, ['corrupted', 'mirrored', 'sanctified', 'destroyed', 'hinekoraLock', 'putrefied', 'uniqueId']);
    for (const key of ['corrupted', 'mirrored', 'sanctified', 'destroyed', 'hinekoraLock', 'putrefied'])
      if (raw.special[key] !== undefined && typeof raw.special[key] !== 'boolean') throw Error('Invalid special item state.');
    if (raw.special.uniqueId !== undefined && (typeof raw.special.uniqueId !== 'string' || !raw.special.uniqueId || raw.special.uniqueId.length > 256))
      throw Error('Invalid unique item identity.');
    if (raw.special.destroyed) throw Error('Destroyed items cannot be restored as equipment.');
  }
  if (raw.supportSockets !== undefined && (!Number.isSafeInteger(raw.supportSockets) || raw.supportSockets < 0 || raw.supportSockets > 5))
    throw Error('Invalid support socket count.');
  const result: Item = { ...start, modifiers, implicitRolls, sockets: socketItem.sockets,
    quality: raw.quality, qualityType: raw.qualityType,
    ...(raw.fracturedId ? { fracturedId: raw.fracturedId } : {}),
    ...(raw.craftedId !== undefined ? { craftedId: raw.craftedId } : {}),
    ...(raw.grantedSkills !== undefined ? { grantedSkills: raw.grantedSkills } : {}),
    ...(raw.retainedCrafts !== undefined ? { retainedCrafts: raw.retainedCrafts } : {}),
    ...(raw.special ? { special: raw.special } : {}),
    ...(raw.corruption ? { corruption: raw.corruption } : {}),
    ...(raw.infusion ? { infusion: raw.infusion } : {}),
    ...(raw.supportSockets !== undefined ? { supportSockets: raw.supportSockets } : {}) };
  const invalid = validateItem(engine, result) ?? handoffReason(result);
  if (invalid) throw Error(invalid);
  return result;
}
