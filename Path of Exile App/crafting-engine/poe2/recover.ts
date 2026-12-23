import { implicitDefinitions } from './belt.ts';
import { createItem, validRoll, type Engine, type Item, type RolledModifier } from './engine.ts';
import { nativeSockets } from './augments.ts';
import { isCrafted } from './limits.ts';
import { qualityMultiplier, scaleQualityValues } from './quality.ts';
import { validateDesign, type ExactDraft, type ExactRoll } from './manual-item.ts';

function fail(): never {
  throw Error('Saved item is unresolved or uses unsupported data.');
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return fail();
  return value as Record<string, unknown>;
}

type Definition = Pick<Engine['base']['implicit'][number], 'id' | 'stats' | 'tags'>;

/** Recover only a printed integer that has an exact inverse. Catalyst scaling
 * is truncation by a factor >= 1, so there can be at most one raw integer.
 * Archive rows with ranges, gaps or a conflicting raw copy stay unresolved. */
function readRoll(item: Item, line: Definition, row: Record<string, unknown>, raw: unknown): ExactRoll {
  if (row.id !== line.id || !Array.isArray(row.stats) || row.stats.length !== line.stats.length)
    return fail();
  const tags = { tags: line.tags ?? [] };
  const percent = Math.round(qualityMultiplier(item, tags) * 100);
  const printed: Record<string, number> = {};
  const values: Record<string, number> = {};
  for (const [i, stat] of line.stats.entries()) {
    const datum = record(row.stats[i]);
    const value = datum.min;
    if (datum.id !== stat.id || typeof value !== 'number' || !Number.isSafeInteger(value) ||
        value !== datum.max || !Number.isSafeInteger(value * 100)) return fail();
    printed[stat.id] = value;
    values[stat.id] = Math.sign(value) * Math.ceil(Math.abs(value) * 100 / percent);
  }
  const roll = { id: line.id, values };
  const effective = scaleQualityValues(item, tags, values);
  if (!validRoll(line, roll) || line.stats.some(s => effective[s.id] !== printed[s.id])) return fail();
  if (raw !== undefined) {
    const copy = record(raw);
    const original = record(copy.values);
    if (copy.id !== line.id || Object.keys(copy).some(k => k !== 'id' && k !== 'values') ||
        !validRoll(line, copy as unknown as RolledModifier) ||
        line.stats.some(stat => original[stat.id] !== values[stat.id])) return fail();
  }
  return roll;
}

function rawRolls(input: unknown, length: number): unknown[] {
  if (input === undefined) return [];
  if (!Array.isArray(input) || input.length !== length || input.some(v => v == null)) return fail();
  return input;
}

/** Read the existing equipped-item bridge and rebuild the same legal draft as
 * the Vault and Rare Editor. Never infer an affix from an imported text line. */
export function recover(engine: Engine, raw: unknown): Item {
  const value = record(raw);
  if (value.crafted !== true || value.baseId !== engine.base.id ||
      (value.itemClass !== undefined && value.itemClass !== engine.base.itemClass) ||
      (value.baseType !== undefined && value.baseType !== engine.base.baseType) ||
      !Number.isInteger(value.level) || (value.itemLevel !== undefined && value.itemLevel !== value.level) ||
      !['Normal', 'Magic', 'Rare'].includes(String(value.rarity)) || !Array.isArray(value.explicit) ||
      !Array.isArray(value.implicit) ||
      !Array.isArray(value.sockets) || !Number.isInteger(value.quality) || typeof value.qualityType !== 'string' ||
      value.unresolvedLines || value.clipboardText || value.pending || value.forgemark ||
      value.instilledNotable !== undefined || value.skillGemLevel !== undefined ||
      value.supportSockets !== undefined || value.perfectFlux !== undefined ||
      value.siphon !== undefined || value.sanctification !== undefined || value.socketTopology !== undefined) return fail();

  const rarity = ({ Normal: 'normal', Magic: 'magic', Rare: 'rare' } as const)[value.rarity as 'Normal' | 'Magic' | 'Rare'];
  const item = { ...createItem(engine.base, value.level as number, rarity),
    quality: value.quality as number, qualityType: value.qualityType };
  const definitions = implicitDefinitions(engine.base, item.itemLevel, value.implicit.length);
  if (definitions.length !== value.implicit.length) return fail();
  const implicits = rawRolls(value.rawImplicitRolls, value.implicit.length);
  const explicits = rawRolls(value.rawExplicitRolls, value.explicit.length);
  const implicitRolls = value.implicit.map((entry, i) =>
    readRoll(item, definitions[i]!, record(entry), implicits[i]));
  let fracturedId: string | undefined;
  let craftedId: string | undefined;
  const modifiers = value.explicit.map((entry, i): ExactRoll => {
    const row = record(entry);
    if (typeof row.id !== 'string' || typeof row.fractured !== 'boolean' || typeof row.crafted !== 'boolean')
      return fail();
    const mod = engine.byId.get(row.id);
    if (!mod) return fail();
    const roll = readRoll(item, mod, row, explicits[i]);
    if (row.instanceId !== undefined) roll.instanceId = row.instanceId as string;
    if (row.origin !== undefined) roll.origin = row.origin as NonNullable<ExactRoll['origin']>;
    if (row.sourceId !== undefined) roll.sourceId = row.sourceId as string;
    if (row.convertedFrom !== undefined) roll.convertedFrom = structuredClone(record(row.convertedFrom)) as unknown as RolledModifier;
    if (row.fractured) {
      if (fracturedId) return fail();
      fracturedId = row.id;
    }
    if (row.crafted !== isCrafted(roll)) return fail();
    if (row.crafted) craftedId = row.id;
    return roll;
  });
  if (value.modifiers !== undefined) {
    const lines = [...value.implicit, ...value.explicit];
    if (!Array.isArray(value.modifiers) || value.modifiers.length !== lines.length ||
        value.modifiers.some((line, i) => record(line).id !== lines[i].id)) return fail();
  }
  const sockets = value.sockets.map(entry => {
    if (entry === null) return null;
    const socket = record(entry);
    if (typeof socket.id !== 'string' || (socket.socketBound !== undefined && typeof socket.socketBound !== 'boolean'))
      return fail();
    return { id: socket.id, ...(socket.socketBound !== undefined && { socketBound: socket.socketBound }) };
  });
  // A pre-Workshop copy could not store the empty sockets implied by the base.
  if (value.rawImplicitRolls === undefined && value.rawExplicitRolls === undefined)
    while (sockets.length < nativeSockets(engine.base)) sockets.push(null);
  const draft: ExactDraft = {
    baseId: item.base.id, itemLevel: item.itemLevel, rarity, implicitRolls, modifiers, sockets,
    quality: item.quality, qualityType: item.qualityType,
    ...(fracturedId && { fracturedId }), ...(craftedId && { craftedId }),
    ...(value.special !== undefined && { special: record(value.special) }),
    ...(value.grantedSkills !== undefined && { grantedSkills: structuredClone(value.grantedSkills) as Item['grantedSkills'] }),
    ...(value.retainedCrafts !== undefined && { retainedCrafts: structuredClone(value.retainedCrafts) as Item['retainedCrafts'] }),
    ...(value.corruption !== undefined && { corruption: structuredClone(record(value.corruption)) as unknown as NonNullable<Item['corruption']> }),
    ...(value.infusion !== undefined && { infusion: structuredClone(record(value.infusion)) as unknown as NonNullable<Item['infusion']> }),
  };
  return validateDesign(engine, draft);
}
