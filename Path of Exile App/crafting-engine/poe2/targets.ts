import { validateGrantedSkills } from './granted-skills.ts';
import { chooseMod, eligibleModsForCurrency, mutationBlock, rollModifier, type ApplyResult, type Currency, type Engine, type Item, type Rng } from './engine.ts';

export type WorkshopTargetKind = 'equipment' | 'flask' | 'charm' | 'gem' | 'waystone' | 'tablet' | 'relic' | 'logbook' | 'other';
export type GemSocketTarget = Item & { readonly supportSockets?: number };

export const targetNames: ReadonlyMap<string, string> = new Map([
  ['Metadata/Items/Currency/CurrencyAddSkillGemSocket3', "Lesser Jeweller's Orb"],
  ['Metadata/Items/Currency/CurrencyAddSkillGemSocket4', "Greater Jeweller's Orb"],
  ['Metadata/Items/Currency/CurrencyAddSkillGemSocket5', "Perfect Jeweller's Orb"],
  ...Array.from({ length: 20 }, (_, index) => {
    const level = index + 1;
    return [
      `Metadata/Items/Currency/CurrencySetKalguuranSkillGemLevel${level}`,
      `Thaumaturgic Flux (Level ${level})`,
    ] as const;
  }),
]);
export const targetOmenNames: readonly string[] = Object.freeze([
  'Omen of Chaotic Rarity', 'Omen of Chaotic Quantity',
  'Omen of Chaotic Monsters', 'Omen of Chaotic Effectiveness',
]);

const socketTier = new Map([
  ['Metadata/Items/Currency/CurrencyAddSkillGemSocket3', 3],
  ['Metadata/Items/Currency/CurrencyAddSkillGemSocket4', 4],
  ['Metadata/Items/Currency/CurrencyAddSkillGemSocket5', 5],
]);
function isStandaloneSkillGem(item: Item): boolean {
  return (item.base.itemClass === 'Active Skill Gem' || item.base.itemClass === 'Meta Skill Gem') &&
    item.base.id.startsWith('Metadata/Items/Gems/') && !item.base.id.includes('Ascendancy');
}
const fluxLevel = (id: string): number | undefined => {
  const match = /^Metadata\/Items\/Currency\/CurrencySetKalguuranSkillGemLevel(\d{1,2})$/.exec(id);
  if (!match) return undefined;
  const level = Number(match[1]);
  return level >= 1 && level <= 20 ? level : undefined;
};
export const waystoneOmenStatIds: ReadonlyMap<string, ReadonlySet<string>> = new Map([
  ['Omen of Chaotic Rarity', new Set(['map_item_drop_rarity_+%_final_from_map'])],
  ['Omen of Chaotic Quantity', new Set(['map_pack_size_+%_final_from_map'])],
  ['Omen of Chaotic Monsters', new Set([
    'map_number_of_magic_and_rare_packs_+%_final_and_rare_monster_modifiers_chance_+%_final_from_map',
  ])],
  ['Omen of Chaotic Effectiveness', new Set(['map_monster_potency_+%_final_from_map'])],
]);
const violatesWaystoneOmen = (mod: Engine['mods'][number], omen: string): boolean => {
  const ids = waystoneOmenStatIds.get(omen);
  return !!ids && mod.stats.some(stat => ids.has(stat.id));
};

export function waystonePool(engine: Engine, item: Item, omen: string) {
  return eligibleModsForCurrency(engine, item, 'chaos')
    .filter(({ mod }) => !violatesWaystoneOmen(mod, omen)).map(({ mod }) => mod);
}

export function waystoneReason(engine: Engine, item: Item, omens: readonly string[] = []): string | null {
  if (getWorkshopTargetKind(item) !== 'waystone') return 'This Omen only applies to Waystones.';
  const blocked = mutationBlock(item);
  if (blocked) return blocked;
  if (item.rarity !== 'rare') return 'A Waystone Chaos Omen requires a rare Waystone.';
  if (!item.modifiers.length) return 'The Waystone has no modifiers to replace.';
  if (item.fracturedId) return 'A fractured Waystone cannot use a full modifier replacement.';
  const selected = omens.filter(name => waystoneOmenStatIds.has(name));
  if (selected.length !== 1) return 'Arm exactly one Waystone Chaos Omen before using a Chaos Orb.';
  const omen = selected[0]!;
  const pool = waystonePool(engine, { ...item, modifiers: [] }, omen);
  const prefixes = pool.filter(mod => mod.affixType === 'prefix').length;
  const suffixes = pool.filter(mod => mod.affixType === 'suffix').length;
  const targetCount = item.modifiers.length;
  if (Math.min(prefixes, 3) + Math.min(suffixes, 3) < targetCount)
    return 'The remaining Waystone pool cannot replace every modifier without the selected bonus type.';
  return null;
}

/** Chaos Omen rerolls every Waystone modifier, filtering the selected bonus from every draw. */
export function applyWaystoneOmen(
  engine: Engine,
  item: Item,
  currency: Currency,
  rng: Rng,
  omens: readonly string[] = [],
): ApplyResult {
  if (currency !== 'chaos') return { ok: false, reason: 'Waystone Chaos Omens trigger only on a Chaos Orb.' };
  const reason = waystoneReason(engine, item, omens);
  if (reason) return { ok: false, reason };
  const omen = omens.find(name => waystoneOmenStatIds.has(name))!;
  let result: Item = { ...item, modifiers: [] };
  for (let index = 0; index < item.modifiers.length; index++) {
    const pool = waystonePool(engine, result, omen);
    if (!pool.length) return { ok: false, reason: 'No eligible Waystone modifier remains after the Omen filter.' };
    const selected = chooseMod(pool, rng);
    result = { ...result, modifiers: [...result.modifiers, rollModifier(selected, rng)] };
  }
  return { ok: true, item: Object.freeze(result) };
}

export function getWorkshopTargetKind(item: Pick<Item, 'base'>): WorkshopTargetKind {
  const cls = item.base.itemClass.toLowerCase().replace(/[_-]/g, ' ').trim();
  if (cls === 'lifeflask' || cls === 'manaflask') return 'flask';
  if (cls === 'utilityflask') return 'charm';
  if (cls.includes('skill gem')) return 'gem';
  if (cls === 'waystone' || cls === 'map') return 'waystone';
  if (cls === 'toweraugmentation') return 'tablet';
  if (cls === 'relic') return 'relic';
  if (cls.includes('logbook')) return 'logbook';
  if (item.base.allowedSlots.length) return 'equipment';
  return 'other';
}

/** Affix capacity for item-target operations. Skill gems use support sockets, not affixes. */
export function targetCapacity(base: Item['base'], rarity: Item['rarity']): { prefix: number; suffix: number } {
  const kind = getWorkshopTargetKind({ base });
  if (rarity === 'normal' || rarity === 'unique') return { prefix: 0, suffix: 0 };
  if (kind === 'gem') return { prefix: 0, suffix: 0 };
  if (kind === 'flask' || kind === 'charm') return rarity === 'magic'
    ? { prefix: 1, suffix: 1 } : { prefix: 0, suffix: 0 };
  if (kind === 'relic') return rarity === 'magic' ? { prefix: 1, suffix: 1 } : { prefix: 0, suffix: 0 };
  // Tablets roll ordinary Magic affixes. Rare tablet crafting requires Atlas
  // passives, which are not represented in Item, so keep that state unavailable.
  if (kind === 'tablet') return rarity === 'magic' ? { prefix: 1, suffix: 1 }
    : { prefix: 0, suffix: 0 };
  // Logbook encounter modifiers use a separate system and are not ordinary
  // prefix/suffix affixes that this workshop can safely roll.
  if (kind === 'logbook') return { prefix: 0, suffix: 0 };
  if (kind === 'waystone') return rarity === 'magic' ? { prefix: 1, suffix: 1 } : { prefix: 3, suffix: 3 };
  return rarity === 'magic' ? { prefix: 1, suffix: 1 } : { prefix: 3, suffix: 3 };
}

/** Returns null when a pinned support-socket currency can apply. */
export function canApplyTarget(
  _engine: Engine,
  item: Item,
  id: string,
  _omens: readonly string[] = [],
): string | null {
  const level = fluxLevel(id);
  if (level !== undefined) {
    if (!isStandaloneSkillGem(item) || !item.base.tags.includes('runeforged'))
      return 'Thaumaturgic Flux can only be used on a Kalguuran Skill Gem.';
    const currentLevel = item.skillGemLevel ?? 1;
    if (currentLevel >= level) return `This gem is already level ${currentLevel} or higher.`;
    return null;
  }
  const tier = socketTier.get(id);
  if (!tier) return 'This target currency is not supported.';
  if (item.grantedSkills) {
    const invalid = validateGrantedSkills(item) ??
      mutationBlock(item.rarity === 'unique' ? { ...item, rarity: 'normal' } : item);
    if (invalid) return invalid;
    if (item.grantedSkills.sockets >= tier)
      return `The granted skills already have ${tier} or more support sockets.`;
    return null;
  }
  if (!isStandaloneSkillGem(item)) return 'Jeweller’s Orbs require skill gems or recorded item-granted skills.';
  const sockets = (item as GemSocketTarget).supportSockets ?? 2;
  if (sockets >= tier) return `This gem already has ${tier} or more support sockets.`;
  return null;
}

export function applyTarget(
  engine: Engine,
  item: Item,
  id: string,
  _rng: Rng,
  omens: readonly string[] = [],
): ApplyResult {
  const reason = canApplyTarget(engine, item, id, omens);
  if (reason) return { ok: false, reason };
  const tier = socketTier.get(id)!;
  const level = fluxLevel(id);
  if (level !== undefined) return {
    ok: true,
    item: Object.freeze({ ...item, skillGemLevel: level }),
  };
  if (item.grantedSkills) return {
    ok: true,
    item: { ...item, grantedSkills: { ...item.grantedSkills, sockets: tier, jewellerId: id } },
  };
  return { ok: true, item: Object.freeze({ ...item, supportSockets: tier }) as Item };
}
