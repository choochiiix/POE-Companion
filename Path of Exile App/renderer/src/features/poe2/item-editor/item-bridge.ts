import { namedDraft, pobDisplay } from '../interop/pob-rolls.ts';
import { implicitDefinitions, itemImplicits } from '../../../../../crafting-engine/poe2/belt.ts';
import { createEngine, definition, type Catalog, type Engine, type Item,
  type ModRecord, type Rarity } from '../../../../../crafting-engine/poe2/engine.ts';
import { isCrafted } from '../../../../../crafting-engine/poe2/limits.ts';
import { nativeSockets } from '../../../../../crafting-engine/poe2/augments.ts';
import { getAugmentSpecialRule } from '../../../../../crafting-engine/poe2/augment-special.ts';
import { qualityBaseMultiplier, scaleQualityValues } from '../../../../../crafting-engine/poe2/quality.ts';
import { formatEffectiveModifierText, formatRolledModifierText } from '../../../../../crafting-engine/poe2/roll-text.ts';
import { handoffReason, minimumRoll, validateDesign, type ExactDraft } from '../../../../../crafting-engine/poe2/manual-item.ts';
import type { ItemCatalogData, ItemRecord } from '../items-types.ts';
import type { AugmentRecord } from '../augments.ts';

export { minimumRoll, type ExactDraft };
export type ItemData = { catalog: Catalog; sourceCatalog?: ItemCatalogData; uniques?: readonly ItemRecord[]; augments: readonly AugmentRecord[] };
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
  const base = baseFor(data, baseId);
  const raw: ExactDraft = { baseId, itemLevel, rarity: 'rare', modifiers: [], sockets: Array(nativeSockets(base)).fill(null),
    quality: 0, qualityType: '', implicitRolls: base.implicit.map(minimumRoll) };
  resolveDraft(data, raw);
  return raw;
}

/** Recover a foreign rare only when every saved affix has one exact local catalog match. */
export function recoverPobRareDraft(data: ItemData, item: Record<string, unknown>): ExactDraft | undefined {
  return item.rarity === 'Rare' ? recoverRollDraft(data, item) : undefined;
}

export function recoverRollDraft(data: ItemData, item: Record<string, unknown>, forInspection = false): ExactDraft | undefined {
  const rarity = item.rarity === 'Normal' ? 'normal' : item.rarity === 'Magic' ? 'magic' : item.rarity === 'Rare' ? 'rare' : undefined;
  const baseId = typeof item.baseId === 'string' ? item.baseId : '';
  const base = data.catalog.bases.find(row => row.id === baseId);
  const reference = item.pobReference as { properties?: unknown; implicit?: unknown; explicit?: unknown } | undefined;
  const quality = typeof item.quality === 'number' ? item.quality : 0;
  if (rarity === 'rare' && Array.isArray(reference?.properties) && Array.isArray(reference.implicit) &&
      Array.isArray(reference.explicit) && typeof item.itemLevel === 'number' && typeof item.name === 'string' &&
      [...reference.properties, ...reference.implicit, ...reference.explicit].every(line => typeof line === 'string') &&
      reference.properties.some(line => /^(Prefix|Suffix):/.test(line))) {
    if (!forInspection && reference.properties.some(line => line === 'Suffix: None' || /\{(?:fractured|crafted|desecrated)\}/.test(line))) return;
    const draft = namedDraft(data.catalog, reference.properties, reference.explicit, reference.implicit,
      baseId, item.itemLevel, quality, item.name);
    if (!draft) return;
    try {
      const { item: validated } = resolveDraft(data, draft);
      const effects = validated.sockets.flatMap(socket => socket?.effects ?? []);
      const exported = reference.implicit.filter(line => line.startsWith('{enchant}{rune}')).map(pobDisplay).filter(line => !line.startsWith('Bonded:'));
      // PoB coalesces additive local defence enchants from repeated runes.
      const defence = /^(\d+)% increased Armour, Evasion and Energy Shield$/;
      if (effects.length > 1 && effects.every(line => defence.test(line))) {
        const total = effects.reduce((n, line) => n + Number(defence.exec(line)![1]), 0);
        effects.splice(0, effects.length, total + '% increased Armour, Evasion and Energy Shield');
      }
      if (JSON.stringify(effects.sort()) !== JSON.stringify(exported.sort())) return;
      return draft;
    } catch { return; }
  }
  if (!base || !rarity || !reference || !Array.isArray(reference.properties) ||
      !Array.isArray(reference.implicit) || !Array.isArray(reference.explicit) ||
      reference.properties.some(value => typeof value !== 'string' || !/^(?:Item Level: \d{1,3}|Quality: \d{1,3}%?)$/.test(value)) ||
      !Number.isInteger(quality) || quality < 0 || quality > 100 ||
      Number((reference.properties.find(value => /^Quality: /.test(value as string)) as string | undefined)?.match(/\d+/)?.[0] ?? 0) !== quality ||
      reference.explicit.some(value => typeof value !== 'string')) return undefined;
  const itemLevel = typeof item.itemLevel === 'number' && Number.isInteger(item.itemLevel)
    ? item.itemLevel : base.level ?? 1;
  if (itemLevel < 0 || itemLevel > 100) return undefined;
  const inferRoll = (definition: Pick<ModRecord, 'id' | 'text' | 'name' | 'stats'>, display: string): Record<string, number> | undefined => {
    const template = definition.text || definition.name || definition.id;
    const ranges = [...template.matchAll(/\((-?\d+)[–-](-?\d+)\)/g)];
    const variable = definition.stats.filter(stat => stat.min !== stat.max);
    if (ranges.length !== variable.length) return undefined;
    let pattern = '^';
    let cursor = 0;
    for (const range of ranges) {
      pattern += template.slice(cursor, range.index).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(-?\\d+)';
      cursor = (range.index ?? 0) + range[0].length;
      const matching = variable.filter(stat => stat.min === Number(range[1]) && stat.max === Number(range[2]));
      if (matching.length !== 1) return undefined;
    }
    pattern += template.slice(cursor).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$';
    const match = new RegExp(pattern).exec(display);
    if (!match) return undefined;
    const values: Record<string, number> = {};
    for (const stat of definition.stats) {
      if (stat.min === null || stat.max === null) return undefined;
      const index = variable.findIndex(row => row.id === stat.id);
      const value = index < 0 ? stat.min : Number(match[index + 1]);
      if (!Number.isSafeInteger(value) || value < Math.min(stat.min, stat.max) || value > Math.max(stat.min, stat.max)) return undefined;
      values[stat.id] = value;
    }
    if (displayModText(definition, values) !== display) return undefined;
    return values;
  };
  const modifiers: ExactDraft['modifiers'] = [];
  for (const line of reference.explicit as string[]) {
    const matches = data.catalog.mods.flatMap(definition => {
      const values = inferRoll(definition, line);
      return values ? [{ id: definition.id, values }] : [];
    });
    if (matches.length !== 1) return undefined;
    modifiers.push(matches[0]!);
  }
  const implicitRolls: ExactDraft['implicitRolls'] = [];
  const sourceImplicit = reference.implicit as string[];
  const definitions = implicitDefinitions(base, itemLevel, sourceImplicit.length);
  if (sourceImplicit.length !== definitions.length) return undefined;
  for (const [index, line] of sourceImplicit.entries()) {
    const definition = definitions[index]!;
    const values = inferRoll({ id: definition.id, text: definition.text, name: null, stats: definition.stats }, line);
    if (!values) return undefined;
    implicitRolls.push({ id: definition.id, values });
  }
  const draft: ExactDraft = { baseId, itemLevel, rarity, modifiers, implicitRolls, sockets: Array(nativeSockets(base)).fill(null), quality, qualityType: '',
    ...(typeof item.name === 'string' && item.name.trim() ? { displayName: item.name } : {}) };
  try {
    const snapshot = structuredSnapshot(data, draft);
    const expectedImplicit = sourceImplicit;
    const actualImplicit = (snapshot.item.implicit as Array<{ text: string }>).map(line => line.text);
    const actualExplicit = (snapshot.item.explicit as Array<{ text: string }>).map(line => line.text);
    if (JSON.stringify(actualImplicit) !== JSON.stringify(expectedImplicit) ||
        JSON.stringify(actualExplicit) !== JSON.stringify(reference.explicit)) return undefined;
    return draft;
  } catch { return undefined; }
}

export function resolveDraft(data: ItemData, raw: ExactDraft) {
  const base = baseFor(data, raw.baseId);
  const engine = createEngine(data.catalog, base);
  let item = validateDesign(engine, raw);
  for (const [index, socket] of raw.sockets.entries()) {
    if (socket === null) continue;
    const socketBound = !!getAugmentSpecialRule(socket.id)?.socketBound;
    const validatedSocket = item.sockets[index];
    if ((socket.socketBound !== undefined && socket.socketBound !== socketBound) ||
        !validatedSocket || validatedSocket.id !== socket.id || !!validatedSocket.socketBound !== socketBound)
      throw Error('Unknown, incompatible or unverified socket-bound augment.');
    // validateDesign already rebuilt the socket from the canonical augment registry.
  }
  return { engine, item };
}

export function designPreview(data: ItemData, raw: ExactDraft) {
  const { engine, item } = resolveDraft(data, raw);
  const instance = buildItemInstance(item, engine, 'design-' + raw.baseId, 0);
  if (raw.displayName) instance.name = raw.displayName;
  return { engine, item, instance };
}

export function structuredSnapshot(data: ItemData, raw: ExactDraft): StoredItemSnapshot {
  const { engine, item, instance } = designPreview(data, raw);
  const warnings = ['Partial design. Requirements, local effects and character-wide limits need review.'];
  if (item.corruption) warnings.push(`Corruption outcome recorded: ${item.corruption.outcome}. Game odds are unknown.`);
  if (item.infusion) warnings.push(`Infuser state retained from ${item.infusion.sourceId}; its modeled +${item.infusion.qualityRoll}% roll is not an in-game odds claim.`);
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
    const reason = handoffReason(item);
    if (reason) throw Error(reason);
    if (!implicitRolls && base.implicit.some(line => line.stats.some(s => s.min !== s.max)))
      throw Error('The original implicit roll is unknown.');
    return structuredSnapshot(data, { baseId: base.id, itemLevel, rarity,
      modifiers: [...modifiers], implicitRolls: implicitRolls ? [...implicitRolls] : base.implicit.map(minimumRoll),
      sockets: sockets.map(s => s && { id: s.id, ...(s.socketBound ? { socketBound: true } : {}) }),
      quality: item.quality ?? 0, qualityType: item.qualityType ?? '',
      ...((item as Item & { special?: Record<string, unknown> }).special
        ? { special: (item as Item & { special?: Record<string, unknown> }).special } : {}),
      ...(item.supportSockets !== undefined ? { supportSockets: item.supportSockets } : {}),
      ...(item.corruption ? { corruption: structuredClone(item.corruption) } : {}),
      ...(item.infusion ? { infusion: structuredClone(item.infusion) } : {}),
      ...(item.grantedSkills ? { grantedSkills: structuredClone(item.grantedSkills) } : {}),
      ...(item.retainedCrafts ? { retainedCrafts: structuredClone(item.retainedCrafts) } : {}),
      ...(fracturedId ? { fracturedId } : {}), ...(craftedId ? { craftedId } : {}) });
  } catch (e) {
    return { item: buildItemInstance(item, createEngine(data.catalog, base), 'reference', 0),
      status: 'reference', warnings: [String(e)] };
  }
}

const rarityLabel: Record<Rarity, string> = { normal: 'Normal', magic: 'Magic', rare: 'Rare', unique: 'Unique' };
export function displayModText(mod: Pick<ModRecord, 'id' | 'stats' | 'text' | 'name'>,
  values?: Readonly<Record<string, number>>): string {
  return formatRolledModifierText(mod, values);
}

const rangeStats = (line: { readonly id: string; readonly min: number | null; readonly max: number | null }) => ({
  id: line.id,
  min: line.min,
  max: line.max,
});

function normalizedModifier(mod: ModRecord, values: Readonly<Record<string, number>>,
  raw: Readonly<Record<string, number>>) {
  const stats = mod.stats.map((stat) => {
    const value = values?.[stat.id];
    return value === undefined ? rangeStats(stat) : { id: stat.id, min: value, max: value };
  });
  return {
    id: mod.id,
    name: mod.name || mod.id,
    affixType: mod.affixType,
    tier: mod.tier,
    text: formatEffectiveModifierText(mod, values, raw),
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
  return itemImplicits(item).map((line, index) => {
    const raw = item.implicitRolls?.[index]?.values;
    const values = scaleQualityValues(item, { tags: line.tags ?? [] }, raw ?? {});
    return {
      id: line.id,
      text: raw && raw.local_charm_slots === 1 ? 'Has 1 Charm Slot' : raw ? formatEffectiveModifierText({ ...line, name: null }, values, raw)
        : displayModText({ ...line, name: null }, values),
      stats: line.stats.map(stat => {
        const value = values[stat.id];
        return value == null ? rangeStats(stat) : { id: stat.id, min: value, max: value };
      }),
    };
  });
}

export function buildItemInstance(item: Item, engine: Engine, sessionId: string, revision: number) {
  const transfer = item as Item & { pending?: unknown; forgemark?: unknown; supportSockets?: number; instilledNotable?: unknown; skillGemLevel?: unknown };
  const implicit = implicitLines(item);
  const explicit = item.modifiers.map((rolled, index) => {
    const provenance = rolled as typeof rolled & { instanceId?: string; origin?: string; sourceId?: string };
    const mod = definition(engine, rolled.id);
    const effective = item.siphon?.result?.effective[index]?.values ?? scaleQualityValues(item, mod, rolled.values);
    const result = normalizedModifier(mod, effective, rolled.values);
    return { ...result,
      ...(rolled.literalValue !== undefined && rolled.origin === 'emotion' && mod.text
        ? { text: mod.text.replace(/\(\d+-\d+\)/, String(rolled.literalValue)) } : {}),
      ...(provenance.instanceId ? { instanceId: provenance.instanceId } : {}),
      ...(provenance.origin ? { origin: provenance.origin } : {}),
      ...(provenance.sourceId ? { sourceId: provenance.sourceId } : {}),
      ...(rolled.convertedFrom ? { convertedFrom: structuredClone(rolled.convertedFrom) } : {}),
      fractured: rolled.id === item.fracturedId, crafted: isCrafted(rolled) };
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
    ...(item.implicitRolls ? { rawImplicitRolls: item.implicitRolls.map(row => ({ id: row.id, values: { ...row.values } })) } : {}),
    explicit,
    // Keep the engine rolls next to the effective display so equipped copies
    // remain reversible even when a catalyst has scaled those values.
    ...(item.modifiers.length ? { rawExplicitRolls: item.modifiers.map(row => ({
      id: row.id, values: { ...row.values },
    })) } : {}),
    ...(item.grantedSkills ? { grantedSkills: structuredClone(item.grantedSkills) } : {}),
    ...(item.retainedCrafts ? { retainedCrafts: structuredClone(item.retainedCrafts) } : {}),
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
    ...((item as Item & { special?: Record<string, unknown> }).special
      ? { special: { ...(item as Item & { special?: Record<string, unknown> }).special } } : {}),
    ...(transfer.pending ? { pending: structuredClone(transfer.pending) } : {}),
    ...(transfer.forgemark ? { forgemark: structuredClone(transfer.forgemark) } : {}),
    ...(transfer.supportSockets !== undefined ? { supportSockets: transfer.supportSockets } : {}),
    ...(item.corruption ? { corruption: structuredClone(item.corruption) } : {}),
    ...(item.infusion ? { infusion: structuredClone(item.infusion) } : {}),
    ...(item.siphon ? { siphon: structuredClone(item.siphon) } : {}),
    ...(item.sanctification ? { sanctification: structuredClone(item.sanctification) } : {}),
    ...(item.socketTopology ? { socketTopology: structuredClone(item.socketTopology) } : {}),
    ...((item as Item & { perfectFlux?: unknown }).perfectFlux !== undefined
      ? { perfectFlux: structuredClone((item as Item & { perfectFlux?: unknown }).perfectFlux) } : {}),
    ...(transfer.instilledNotable !== undefined ? { instilledNotable: structuredClone(transfer.instilledNotable) } : {}),
    ...(transfer.skillGemLevel !== undefined ? { skillGemLevel: transfer.skillGemLevel } : {}),
    crafted: true,
  };
}
