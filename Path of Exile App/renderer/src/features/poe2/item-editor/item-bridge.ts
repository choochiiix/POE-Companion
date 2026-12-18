import { createEngine, definition, socketAugment, type Catalog, type Engine, type Item,
  type ModRecord, type Rarity } from '../../../../../crafting-engine/poe2/engine.ts';
import { qualityBaseMultiplier, scaleQualityValues } from '../../../../../crafting-engine/poe2/quality.ts';
import { minimumRoll, validateDesign, type ExactDraft } from '../../../../../crafting-engine/poe2/manual-item.ts';
import type { ItemRecord } from '../items-types.ts';
import { augmentTarget, conflictsWithLimit, type AugmentRecord } from '../augments.ts';

export { minimumRoll, type ExactDraft };
export type ItemData = { catalog: Catalog; uniques?: readonly ItemRecord[]; augments: readonly AugmentRecord[] };
export type StoredItemSnapshot = {
  item: Record<string, unknown>;
  raw?: ExactDraft;
  status: 'structured' | 'reference';
  warnings: string[];
};

function baseFor(data: ItemData, id: string) {
  const base = data.catalog.bases.find(b => b.id === id);
  if (!base) throw Error('Base unavailable in this snapshot.');
  return base;
}

export function createDraft(data: ItemData, baseId: string, itemLevel: number): ExactDraft {
  const raw: ExactDraft = { baseId, itemLevel, rarity: 'rare', modifiers: [], sockets: [],
    quality: 0, qualityType: '', implicitRolls: baseFor(data, baseId).implicit.map(minimumRoll) };
  resolveDraft(data, raw);
  return raw;
}

export function resolveDraft(data: ItemData, raw: ExactDraft) {
  const base = baseFor(data, raw.baseId);
  const engine = createEngine(data.catalog, base);
  let item = validateDesign(engine, raw);
  for (const [index, socket] of raw.sockets.entries()) {
    if (socket === null) continue;
    const row = data.augments.find(a => a.id === socket.id);
    const target = row && augmentTarget(row, base.itemClass, base.tags);
    if (!row || !target?.effects.length || (socket.socketBound !== undefined && socket.socketBound !== false))
      throw Error('Unknown, incompatible or unverified socket-bound augment.');
    if (item.sockets.some(other => other && conflictsWithLimit(row, other)))
      throw Error('Augment limit exceeded for this item.');
    const { id, name, icon, limit, level } = row;
    item = socketAugment(item, { id, name, icon, effects: target.effects,
      ...(limit ? { limit } : {}), ...(level ? { level } : {}) }, index);
  }
  return { engine, item };
}

export function structuredSnapshot(data: ItemData, raw: ExactDraft): StoredItemSnapshot {
  const { engine, item } = resolveDraft(data, raw);
  const instance = buildItemInstance(item, engine, 'design-' + raw.baseId, 0);
  const warnings = ['Partial design. Requirements, local effects and character-wide limits need review.'];
  if (instance.modifiers.some(line => line.text.startsWith('Unresolved')))
    warnings.push('Some stat translations are unresolved. Review the individual rolls.');
  if ([...item.modifiers,...(item.implicitRolls??[])].some(m => Object.keys(m.values).length > 1 &&
    (engine.byId.get(m.id) ?? item.base.implicit.find(i=>i.id===m.id))?.stats.some(s=>s.min!==s.max)))
    warnings.push('Joint roll feasibility is unverified.');
  return { item: instance, raw: structuredClone(raw), status: 'structured', warnings };
}

export function craftedSnapshot(data: ItemData, item: Item): StoredItemSnapshot {
  const { base, itemLevel, rarity, modifiers, implicitRolls, sockets, fracturedId, craftedId } = item;
  try {
    if (!implicitRolls && base.implicit.some(line => line.stats.some(s => s.min !== s.max)))
      throw Error('The original implicit roll is unknown.');
    return structuredSnapshot(data, { baseId: base.id, itemLevel, rarity,
      modifiers: [...modifiers], implicitRolls: implicitRolls ? [...implicitRolls] : base.implicit.map(minimumRoll),
      sockets: sockets.map(s => s && { id: s.id, ...(s.socketBound ? { socketBound: true } : {}) }),
      quality: item.quality ?? 0, qualityType: item.qualityType ?? '',
      ...(fracturedId ? { fracturedId } : {}), ...(craftedId ? { craftedId } : {}) });
  } catch (e) {
    return { item: buildItemInstance(item, createEngine(data.catalog, base), 'reference', 0),
      status: 'reference', warnings: [String(e)] };
  }
}

const rarityLabel: Record<Rarity, string> = { normal: 'Normal', magic: 'Magic', rare: 'Rare' };
export function displayModText(mod: Pick<ModRecord, 'id' | 'stats' | 'text' | 'name'>,
  values?: Readonly<Record<string, number>>): string {
  const text = mod.text || mod.name || mod.id;
  if (!values || !Object.keys(values).length) return text;
  const variable = mod.stats.filter(s => s.min !== s.max);
  const ranges = [...text.matchAll(/\((-?\d+)[–-](-?\d+)\)/g)];
  const unresolved = () => 'Unresolved · ' + mod.id + ' · ' +
    Object.entries(values).map(([key, n]) => key + ' = ' + n).join(' / ');
  if (mod.stats.some(s => s.min === s.max && s.min !== values[s.id])) return unresolved();
  if (!variable.length) return text;
  if (ranges.length !== variable.length) return unresolved();
  const used = new Set<string>();
  let result = text;
  for (const match of ranges) {
    const matching = variable.filter(s => s.min === Number(match[1]) && s.max === Number(match[2]));
    if (matching.length !== 1 || used.has(matching[0].id) || values[matching[0].id] === undefined) return unresolved();
    used.add(matching[0].id);
    result = result.replace(match[0], String(values[matching[0].id]));
  }
  return result;
}

const rangeStats = (line: { readonly id: string; readonly min: number | null; readonly max: number | null }) => ({
  id: line.id,
  min: line.min,
  max: line.max,
});

function normalizedModifier(mod: ModRecord, values?: Readonly<Record<string, number>>) {
  const stats = mod.stats.map((stat) => {
    const value = values?.[stat.id];
    return value === undefined ? rangeStats(stat) : { id: stat.id, min: value, max: value };
  });
  return {
    id: mod.id,
    name: mod.name || mod.id,
    affixType: mod.affixType,
    tier: mod.tier,
    text: displayModText(mod, values),
    stats,
  };
}

export function qualityStats(item: Item) {
  const factor = qualityBaseMultiplier(item);
  return Object.fromEntries(Object.entries(item.base.baseStats).map(([key, value]) =>
    [key, typeof value === 'number' && ['physical_damage_min', 'physical_damage_max', 'armour', 'evasion', 'energy_shield', 'ward'].includes(key)
      ? Math.floor(value * factor + 1e-8) : value]));
}

export function implicitLines(item: Item) {
  return item.base.implicit.map((line, index) => {
    const values = scaleQualityValues(item, { tags: line.tags ?? [] }, item.implicitRolls?.[index]?.values ?? {});
    return {
      id: line.id,
      text: displayModText({ ...line, name: null }, values),
      stats: line.stats.map(stat => {
        const value = values[stat.id];
        return value == null ? rangeStats(stat) : { id: stat.id, min: value, max: value };
      }),
    };
  });
}

export function buildItemInstance(item: Item, engine: Engine, sessionId: string, revision: number) {
  const implicit = implicitLines(item);
  const explicit = item.modifiers.map(rolled => {
    const mod = definition(engine, rolled.id);
    return { ...normalizedModifier(mod, scaleQualityValues(item, mod, rolled.values)),
      fractured: rolled.id === item.fracturedId, crafted: rolled.id === item.craftedId };
  });
  return {
    itemId: `poe2-crafted-${sessionId}-${revision}`,
    baseId: item.base.id,
    name: `${rarityLabel[item.rarity]} ${item.base.name}`,
    baseType: item.base.baseType,
    itemClass: item.base.itemClass,
    rarity: rarityLabel[item.rarity],
    requirements: {
      level: item.base.requirements.level ?? 0,
      strength: item.base.requirements.strength ?? 0,
      dexterity: item.base.requirements.dexterity ?? 0,
      intelligence: item.base.requirements.intelligence ?? 0,
    },
    implicit,
    explicit,
    modifiers: [...implicit, ...explicit],
    tags: [...item.base.tags],
    level: item.itemLevel,
    itemLevel: item.itemLevel,
    allowedSlots: [...item.base.allowedSlots],
    baseStats: qualityStats(item),
    quality: item.quality ?? 0,
    qualityType: item.qualityType ?? '',
    icon: item.base.icon,
    sockets: item.sockets.map((socket) => socket ? { ...socket, effects: [...socket.effects] } : null),
    crafted: true,
  };
}

