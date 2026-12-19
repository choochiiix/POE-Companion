import { createItem, eligibleMods, maxSocketCount, type Engine, type Item, type ModRecord,
  type Rarity, type RolledModifier } from './engine.ts';
import { canApplyQuality, qualityCap } from './quality.ts';

type Roll = { id: string; values: Record<string, number> };
export type ExactDraft = {
  baseId: string;
  itemLevel: number;
  rarity: Rarity;
  modifiers: Roll[];
  implicitRolls?: Roll[];
  sockets: Array<null | { id: string; socketBound?: boolean }>;
  quality: number;
  qualityType: string;
  displayName?: string;
  fracturedId?: string;
  craftedId?: string;
};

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
  fields(roll, ['id', 'values']);
  const defaults = minimumRoll(line);
  if (!roll || roll.id !== line.id || !roll.values || typeof roll.values !== 'object' ||
      Array.isArray(roll.values) || Object.keys(roll.values).length !== line.stats.length)
    throw Error('Missing or unexpected rolls for ' + line.id);
  for (const stat of line.stats) {
    const v = roll.values[stat.id];
    if (!Number.isSafeInteger(v) || v < defaults.values[stat.id]! || v > Math.max(stat.min!, stat.max!))
      throw Error('Roll outside the supported range for ' + stat.id);
  }
}

// Replay in source order so a later modifier cannot supply its own prerequisite tags.
export function validateDesign(engine: Engine, raw: ExactDraft): Item {
  fields(raw, ['baseId', 'itemLevel', 'rarity', 'modifiers', 'implicitRolls', 'sockets',
    'quality', 'qualityType', 'displayName', 'fracturedId', 'craftedId']);
  const { base } = engine;
  if (raw.baseId !== base.id || !base.modPool.length || !base.allowedSlots.length ||
      /heistequipment|flask|charm|waystone|currency|gem|soulcore|socketable/i.test(base.itemClass))
    throw Error('Unsupported equipment base.');
  if (!['normal', 'magic', 'rare'].includes(raw.rarity) || !Array.isArray(raw.modifiers) ||
      raw.modifiers.length > 6 || raw.craftedId !== undefined)
    throw Error('Unsupported rarity, affix count or special craft.');
  const start = createItem(base, raw.itemLevel, raw.rarity);
  if (!Array.isArray(raw.sockets) || raw.sockets.length > maxSocketCount(start))
    throw Error('Too many sockets for this base.');
  for (const socket of raw.sockets) {
    if (socket !== null) fields(socket, ['id', 'socketBound']);
  }
  if (!Number.isSafeInteger(raw.quality) || raw.quality < 0 || raw.quality > qualityCap(start) ||
      typeof raw.qualityType !== 'string' || (!raw.qualityType && raw.quality) ||
      (raw.displayName !== undefined && (typeof raw.displayName !== 'string' || !raw.displayName.trim() || raw.displayName.length > 128)) ||
      (raw.qualityType && canApplyQuality(engine, start, raw.qualityType)))
    throw Error('Unsupported quality type or percentage.');
  const implicitRolls = raw.implicitRolls === undefined ? [] : raw.implicitRolls;
  if (!Array.isArray(implicitRolls) || implicitRolls.length !== base.implicit.length)
    throw Error('Missing or extra implicit rolls.');
  base.implicit.forEach((line, i) => checkRoll(line, implicitRolls[i]!));
  const modifiers: RolledModifier[] = [];
  for (const roll of raw.modifiers) {
    const line = eligibleMods(engine, { ...start, modifiers }).find(m => m.mod.id === roll.id)?.mod;
    if (!line) throw Error(roll.id + ' conflicts with the level, affix limit, family or required tags.');
    checkRoll(line, roll);
    modifiers.push(roll);
  }
  if (raw.fracturedId !== undefined && (raw.rarity !== 'rare' ||
      !modifiers.some(m => m.id === raw.fracturedId))) throw Error('Invalid fracture lock.');
  return { ...start, modifiers, implicitRolls, sockets: Array(raw.sockets.length).fill(null),
    quality: raw.quality, qualityType: raw.qualityType,
    ...(raw.fracturedId ? { fracturedId: raw.fracturedId } : {}) };
}
