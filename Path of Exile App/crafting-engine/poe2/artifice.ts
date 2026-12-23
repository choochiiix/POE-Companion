import { validateGrantedSkills } from './granted-skills.ts';
import { craftLimit, isCrafted } from './limits.ts';
import { affixLimit, modifierGroups, modifierLevel, mutationBlock, rollModifier, validRoll } from './engine.ts';
import type { ApplyResult, Engine, Item, ModRecord, Rng } from './engine.ts';
import { ALLOY_EFFECTS, BASE_GRANTED_SKILLS, FLUX_RULES } from './artifice-rules.ts';

const perfectFluxId = 'Metadata/Items/Currency/CurrencyUpgradeInherentTo20';

export interface PerfectFluxState {
  readonly sourceId: string;
  readonly skillIds: readonly string[];
  readonly level: 20;
}

export type PerfectFluxItem = Item & { readonly perfectFlux?: PerfectFluxState };

export const artificeNames: ReadonlyMap<string, string> = new Map([
  ...ALLOY_EFFECTS.map(row => [row.currencyId, row.currency] as const),
  ...FLUX_RULES.map(row => [row.currencyId, row.currency] as const),
  [perfectFluxId, 'Perfect Flux'],
]);

/** Raw skill metadata granted by a base, when present in the pinned item export. */
export function artificeGrantedSkills(_engine: Engine, base: Item['base']): readonly string[] {
  const recordId = base.source.recordId;
  if (typeof recordId !== 'string') return [];
  return BASE_GRANTED_SKILLS.find(([id]) => id === recordId)?.[1] ?? [];
}

function alloyApplies(row: (typeof ALLOY_EFFECTS)[number], base: Item['base']) {
  return (row.classes as readonly string[]).includes(base.itemClass);
}

function alloyEffect(item: Item, id: string) {
  return ALLOY_EFFECTS.find(entry => entry.currencyId === id && alloyApplies(entry, item.base));
}

function syntheticMod(row: (typeof ALLOY_EFFECTS)[number]): ModRecord {
  const raw = row.source;
  return {
    id: row.mod_id,
    name: raw.name ?? row.currency,
    text: row.effect_text,
    domain: raw.domain ?? 'item',
    affixType: raw.generation_type === 'prefix' ? 'prefix' : 'suffix',
    groups: raw.groups ?? [],
    tags: raw.implicit_tags ?? [],
    requiredLevel: raw.required_level ?? null,
    spawnWeights: raw.spawn_weights ?? [],
    levelRange: { min: raw.required_level ?? null, max: null },
    family: raw.type,
    tier: null,
    stats: raw.stats ?? [],
    sourceRecord: { type: 'verisium-alloy', currencyId: row.currencyId, raw },
  };
}

/** Source-only guaranteed Alloy modifiers to merge into the engine byId lookup. */
export function artificeForcedMods(_engine: Engine, base: Item['base']): readonly ModRecord[] {
  return ALLOY_EFFECTS.filter(row => alloyApplies(row, base)).map(syntheticMod);
}

function matchesAlloy(engine: Engine, item: Item, id: string, omens: readonly string[] = []) {
  const row = alloyEffect(item, id);
  if (!row) return { reason: 'This Alloy has no sourced effect for this item class.' } as const;
  if (item.rarity !== 'rare') return { reason: 'Alloys require a Rare item.' } as const;
  const reason = mutationBlock(item);
  if (reason) return { reason } as const;
  if (item.modifiers.filter(isCrafted).length >= craftLimit(item))
    return { reason: 'This item already has a crafted modifier.' } as const;
  const mod = syntheticMod(row);
  if (item.itemLevel < (mod.requiredLevel ?? 0)) return { reason: 'The item level is too low for this Alloy modifier.' } as const;
  const cap = affixLimit(item, mod.affixType === 'suffix' ? 'suffix' : 'prefix');
  const sameSide = item.modifiers.filter(entry => engine.byId.get(entry.id)?.affixType === mod.affixType).length;
  const groups = new Set(modifierGroups(engine, mod));
  const hasSinistral = omens.includes('Omen of Sinistral Crystallisation');
  const hasDextral = omens.includes('Omen of Dextral Crystallisation');
  if (hasSinistral && hasDextral) return { reason: 'Conflicting Crystallisation Omens are active.' } as const;
  const omenSide = hasSinistral ? 'prefix' :
    omens.includes('Omen of Dextral Crystallisation') ? 'suffix' : undefined;
  const removable = item.modifiers.filter(entry => {
    if (entry.id === item.fracturedId || entry.origin === 'implicit') return false;
    const record = engine.byId.get(entry.id);
    if (omenSide && record?.affixType !== omenSide) return false;
    if (sameSide - (record?.affixType === mod.affixType ? 1 : 0) >= cap) return false;
    return true;
  });
  // Capacity can force a side. Group conflicts are a separate restriction.
  // Never silently reweight the remaining removals to avoid a blocked result.
  if (removable.some(removed => item.modifiers.some(entry => {
    const held = engine.byId.get(entry.id);
    return entry !== removed && held && modifierGroups(engine, held).some(group => groups.has(group));
  }))) return { reason: 'A possible removal leaves a conflicting modifier family.' } as const;
  if (!removable.length) return { reason: 'No legal unfractured modifier can be replaced by this Alloy.' } as const;
  return { row, mod, removable } as const;
}

function fluxTarget(engine: Engine, source: ModRecord, target: string): ModRecord | undefined {
  const match = /\b(Fire|Cold|Lightning|Chaos)\s+Resistances?\b|\b(Fire|Cold|Lightning)\s+(?:and|&)\s+Chaos\s+Resistances?\b/i.exec(source.text ?? '');
  const sourceElement = match?.[1] ?? match?.[2];
  if (!match || !sourceElement || sourceElement === 'Chaos' || sourceElement === target) return undefined;
  if (!source.stats.length || source.stats.some(stat => !/resistance/i.test(stat.id))) return undefined;
  // A hybrid already carrying Chaos has no verified equivalent pure Chaos tier.
  if (target === 'Chaos' && /(?:and|&)\s*Chaos\s+Resistances?/i.test(source.text ?? '')) return undefined;
  const normalized = (source.text ?? '').replace(sourceElement, target);
  const exact = engine.mods.find(mod => mod.id !== source.id && mod.affixType === source.affixType &&
    mod.text === normalized &&
    mod.stats.length === source.stats.length && mod.stats.every((stat, index) =>
      stat.min === source.stats[index]?.min && stat.max === source.stats[index]?.max));
  if (exact) return exact;
  if (target === 'Chaos') {
    const tier = /^(?:Fire|Cold|Lightning)Resist([1-8])$/.exec(source.id)?.[1];
    if (!tier) return undefined;
    const sourceIndex = Number(tier);
    const targetIndex = sourceIndex <= 2 ? sourceIndex : sourceIndex <= 4 ? sourceIndex - 1 : sourceIndex - 2;
    return engine.byId.get(`ChaosResist${targetIndex}`) ??
      engine.mods.find(mod => mod.id === `ChaosResist${targetIndex}`);
  }
  return undefined;
}

function fluxCandidates(engine: Engine, item: Item, currencyId: string) {
  const flux = FLUX_RULES.find(row => row.currencyId === currencyId);
  const target = flux && /equivalent \[(Fire|Cold|Lightning|Chaos)\]/i.exec(flux.description)?.[1];
  if (!target) return [];
  return item.modifiers.flatMap(rolled => {
    if (rolled.id === item.fracturedId || isCrafted(rolled) ||
        (rolled.origin && !['natural', 'artifice'].includes(rolled.origin))) return [];
    const source = engine.byId.get(rolled.id) ?? engine.mods.find(record => record.id === rolled.id);
    const replacement = source && fluxTarget(engine, source, target);
    if (!replacement || modifierLevel(engine, replacement) > item.itemLevel) return [];
    const groups = new Set(modifierGroups(engine, replacement));
    if (item.modifiers.some(other => {
      const held = engine.byId.get(other.id);
      return other !== rolled && held && modifierGroups(engine, held).some(g => groups.has(g));
    })) return [];
    return [{ rolled, replacement }];
  });
}

/** Validate a persisted Alloy or Flux line against the exact source currency and current item. */
export function validateArtificeRoll(engine: Engine, item: Item, row: Item['modifiers'][number]): string | null {
  if (row.origin !== 'artifice') return 'Artifice modifier is missing its provenance marker.';
  const currencyId = row.sourceId;
  if (!currencyId || !artificeNames.has(currencyId)) return 'Artifice modifier has an unknown source currency.';
  const alloy = alloyEffect(item, currencyId);
  const flux = FLUX_RULES.find(entry => entry.currencyId === currencyId);
  let mod: ModRecord | undefined;
  if (alloy) {
    if (alloy.mod_id !== row.id || item.itemLevel < alloy.source.required_level ||
        item.rarity !== 'rare' || !isCrafted(row))
      return 'Alloy modifier is not marked as the item’s Rare crafted modifier.';
    mod = syntheticMod(alloy);
  } else if (flux) {
    mod = engine.byId.get(row.id) ?? engine.mods.find(record => record.id === row.id);
    const target = /equivalent \[(Fire|Cold|Lightning|Chaos)\]/i.exec(flux.description)?.[1];
    if (!mod || !target || !new RegExp(`\\b${target}.*Resistances?\\b`, 'i').test(mod.text ?? ''))
      return 'Flux modifier does not match its recorded target element.';
    if (item.rarity !== 'magic' && item.rarity !== 'rare') return 'Flux modifier is not legal at this item rarity.';
    if (modifierLevel(engine, mod) > item.itemLevel || !engine.mods.some(m =>
      modifierLevel(engine, m) <= item.itemLevel && fluxTarget(engine, m, target)?.id === row.id))
      return 'No compatible Flux source tier exists for this target.';
  } else return 'Perfect Flux cannot create an affix modifier.';
  if (!validRoll(mod, row)) return 'Artifice modifier has missing or invalid stat values.';
  const family = engine.familyById.get(mod.id) ?? mod.groups[0];
  if (family && item.modifiers.some(line => line !== row &&
    (engine.familyById.get(line.id) ?? engine.byId.get(line.id)?.groups[0]) === family))
    return 'Artifice modifier conflicts with another modifier family on the item.';
  return null;
}

/** Validate Perfect Flux's item-level override against raw base granted-skill identities. */
export function validatePerfectFlux(_engine: Engine, item: Item): string | null {
  const state = (item as PerfectFluxItem).perfectFlux;
  if (state === undefined) return null;
  if (!state || state.sourceId !== perfectFluxId || state.level !== 20 ||
      Object.keys(state).some(key => !['sourceId', 'skillIds', 'level'].includes(key)) ||
      !Array.isArray(state.skillIds) || state.skillIds.some(skillId => typeof skillId !== 'string'))
    return 'Perfect Flux state is malformed.';
  const invalid = validateGrantedSkills(item);
  if (invalid) return invalid;
  if (item.grantedSkills?.level === 20) return 'The granted skills were already level 20.';
  const expected = item.grantedSkills?.ids ?? [];
  const actual = [...state.skillIds];
  if (!expected.length || actual.length !== expected.length || new Set(actual).size !== actual.length ||
      expected.some(skillId => !actual.includes(skillId)))
    return 'Perfect Flux skill identities do not match this base item.';
  return null;
}

export function canApplyArtifice(engine: Engine, item: Item, id: string, omens: readonly string[] = []): string | null {
  if (!artificeNames.has(id)) return 'This artifice currency is unsupported.';
  if (id === perfectFluxId) {
    if (!item.grantedSkills) return 'Perfect Flux requires an item with a verified granted skill.';
    if ((item as PerfectFluxItem).perfectFlux) return 'This item already has a Perfect Flux level override.';
    if (item.grantedSkills.level === 20) return 'The granted skills are already level 20.';
    return validateGrantedSkills(item) ??
      mutationBlock(item.rarity === 'unique' ? { ...item, rarity: 'normal' } : item);
  }
  const alloy = ALLOY_EFFECTS.some(row => row.currencyId === id);
  if (alloy) {
    const check = matchesAlloy(engine, item, id, omens);
    return check.reason ?? null;
  }
  const flux = FLUX_RULES.find(row => row.currencyId === id)!;
  if (item.rarity !== 'magic' && item.rarity !== 'rare') return 'Flux requires a Magic or Rare item.';
  const invalid = mutationBlock(item);
  if (invalid) return invalid;
  const target = /equivalent \[(Fire|Cold|Lightning|Chaos)\]/i.exec(flux.description)?.[1];
  if (!target) return 'The pinned Flux effect is not understood.';
  if (!fluxCandidates(engine, item, id).length) return 'No legal unfractured Resistance modifier can be transformed.';
  return null;
}

export function artificePoolPaths(engine: Engine, item: Item, id: string, omens: readonly string[] = []) {
  if (canApplyArtifice(engine, item, id, omens) || id === perfectFluxId) return [];
  if (alloyEffect(item, id)) {
    const plan = matchesAlloy(engine, item, id, omens);
    if (plan.reason !== undefined) return [];
    return plan.removable.map(removed => ({ removed, mods: [plan.mod] }));
  }
  return fluxCandidates(engine, item, id).map(({ rolled, replacement }) => ({
    removed: rolled, mods: [replacement],
  }));
}

export function applyArtifice(engine: Engine, item: Item, id: string, rng: Rng, omens: readonly string[] = []): ApplyResult {
  const reason = canApplyArtifice(engine, item, id, omens);
  if (reason) return { ok: false, reason };
  if (id === perfectFluxId) {
    const skillIds = item.grantedSkills!.ids;
    const perfectFlux: PerfectFluxState = Object.freeze({ sourceId: id, skillIds: Object.freeze([...skillIds]), level: 20 });
    return { ok: true, item: Object.freeze({ ...(item as PerfectFluxItem), perfectFlux }) };
  }
  const row = alloyEffect(item, id);
  if (row) {
    const checked = matchesAlloy(engine, item, id, omens);
    if (checked.reason !== undefined) return { ok: false, reason: checked.reason };
    const removed = checked.removable[Math.floor(rng.next() * checked.removable.length)]!;
    const mod = Object.freeze({ ...rollModifier(checked.mod, rng), origin: 'artifice' as const, sourceId: id });
    return { ok: true, item: Object.freeze({ ...item, modifiers: Object.freeze([
      ...item.modifiers.filter(entry => entry !== removed), mod,
    ]), craftedId: row.mod_id }) };
  }
  const candidates = fluxCandidates(engine, item, id);
  const chosen = candidates[Math.floor(rng.next() * candidates.length)]!;
  const rolled = Object.freeze({ ...rollModifier(chosen.replacement, rng), origin: 'artifice' as const, sourceId: id });
  return { ok: true, item: Object.freeze({ ...item, modifiers: Object.freeze(item.modifiers.map(mod =>
    mod === chosen.rolled ? rolled : mod)) }) };
}
