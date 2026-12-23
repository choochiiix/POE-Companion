import { craftLimit, isCrafted } from './limits.ts';
import { affixLimit, affixCount, eligibleMods, mutationBlock, validateItem, type ApplyResult, type BaseRecord, type Engine, type Item, type Rng, type ModRecord } from './engine.ts';
import { ESSENCE_SPECIAL_MODS } from './essence-special-mods.ts';
import { HYSTERIA_GLOVES_MOD } from './essence-hysteria-mod.generated.ts';

// The wiki's essence descriptions identify the guaranteed stat and item classes.
// Only exact text matches to the pinned RePoE item catalog are included below.
// Wiki revisions are recorded alongside each entry. Unmatched effects are unsupported.
type EssenceRow = readonly [name: string, revision: string, rules: readonly (readonly [classes: string, ids: readonly string[]])[]];

const melee = ['One Hand Sword', 'Two Hand Sword', 'One Hand Axe', 'Two Hand Axe',
  'One Hand Mace', 'Two Hand Mace', 'Spear', 'Dagger', 'Claw', 'Flail', 'Warstaff'];
const ranged = ['Bow', 'Crossbow', 'TrapTool'];
const oneHandedMelee = ['One Hand Sword', 'One Hand Axe', 'One Hand Mace', 'Spear', 'Dagger', 'Flail'];
const namedMelee = melee.filter(itemClass => itemClass !== 'Claw');
const armour = ['Body Armour', 'Helmet', 'Gloves', 'Boots', 'TowerShield', 'Targe', 'CrestShield', 'Buckler'];
const jewellery = ['Amulet', 'Ring', 'Belt'];
const classGroups: Readonly<Record<string, readonly string[]>> = {
  'One Handed Melee Weapon': oneHandedMelee,
  'Two Handed Melee Weapon': ['Two Hand Sword', 'Two Hand Axe', 'Two Hand Mace', 'Warstaff'],
  'Melee Weapon': [...namedMelee, 'Talisman'],
  'Ranged Weapon': ['Bow', 'Crossbow', 'TrapTool'],
  Bow: ['Bow'], Crossbow: ['Crossbow'], Armour: armour, Jewellery: jewellery,
  Shield: ['TowerShield', 'Targe', 'CrestShield', 'Buckler'],
  Equipment: [...melee, ...ranged, ...armour, ...jewellery, 'Focus', 'Wand', 'Staff', 'Quiver', 'Sceptre', 'Talisman'],
  'Martial Weapon': [...namedMelee, ...ranged, 'Talisman'],
  'One Handed Melee Weapon or Bow': [...oneHandedMelee, 'Bow'],
  'Two Handed Melee Weapon, Trap or Crossbow': ['Two Hand Sword', 'Two Hand Axe', 'Two Hand Mace', 'Warstaff', 'TrapTool', 'Crossbow', 'Talisman'],
  'Body Armour': ['Body Armour'], Ring: ['Ring'], Amulet: ['Amulet'],
  'Focus or Wand': ['Focus', 'Wand'], 'Wand or Staff': ['Wand', 'Staff'],
  'Staff or Quarterstaff': ['Staff', 'Warstaff'], 'Martial Weapon or Trap': [...melee, ...ranged, 'Talisman'],
  'Perfect Haste Target': ['One Hand Sword', 'One Hand Axe', 'One Hand Mace', 'Two Hand Sword',
    'Two Hand Axe', 'Two Hand Mace', 'Spear', 'Bow', 'Warstaff', 'Dagger', 'Crossbow', 'Flail', 'Talisman', 'TrapTool'],
  Boots: ['Boots'], Gloves: ['Gloves'], Belt: ['Belt'], Trap: ['TrapTool'], Quarterstaff: ['Warstaff'],
  Sceptre: ['Sceptre'],
  Helmet: ['Helmet'], 'Tower Shields': ['TowerShield'],
  Bucklers: ['Buckler'], Targes: ['Targe'], 'Crest Shields': ['CrestShield'],
  Quiver: ['Quiver'], Focus: ['Focus'],
};

function matchesClass(item: Item, classes: string): boolean {
  const matchesLabel = (label: string) => (classGroups[label] ?? [label]).includes(item.base.itemClass);
  if (matchesLabel(classes)) return true;
  return classes.split(/,\s*|\s+or\s+/).some(matchesLabel);
}

export const essenceOmenNames: readonly string[] = Object.freeze([
  'Omen of Sinistral Crystallisation', 'Omen of Dextral Crystallisation',
]);

const ESSENCE_ITEM_LEVEL_FLOORS: Readonly<Record<string, number>> = Object.freeze({ CriticalMultiplier4: 45 });

export function essenceItemLevelFloor(modifierId: string): number | undefined {
  return ESSENCE_ITEM_LEVEL_FLOORS[modifierId];
}

export function essenceCandidates(engine: Engine, item: Item, name: string, _omens: readonly string[] = []): readonly ModRecord[] {
  const row = ESSENCES.find(([entry]) => entry === name);
  if (!row) return [];
  return Object.freeze([...candidates(engine, item, row), ...essenceForcedMods(engine, item.base)
    .filter(mod => row[2].some(([classes, ids]) => ids.includes(mod.id) && matchesClass(item, classes)))
    .filter(mod => essenceItemLevelFloor(mod.id) === undefined || essenceItemLevelFloor(mod.id)! <= item.itemLevel)]);
}

export function essenceEffects(engine: Engine, item: Item, name: string, omens: readonly string[] = []): string[] {
  return essenceCandidates(engine, item, name, omens).map(mod => mod.text || mod.name || mod.id);
}

function essenceRemovalSide(name: string, omens: readonly string[]): 'prefix' | 'suffix' | null {
  if (!isRareEssence(name)) return null;
  if (omens.includes('Omen of Sinistral Crystallisation')) return 'prefix';
  if (omens.includes('Omen of Dextral Crystallisation')) return 'suffix';
  return null;
}

export function isRareEssence(name: string): boolean {
  return name.startsWith('Perfect ') || [
    'Essence of Hysteria', 'Essence of Delirium', 'Essence of Horror', 'Essence of Insanity',
    'Essence of the Abyss', 'Essence of the Breach',
  ].includes(name);
}

export function essenceForcedMods(_engine: Engine, base: BaseRecord): readonly ModRecord[] {
  const ids = new Set(ESSENCES.flatMap(([, , rules]) => rules
    .filter(([classes]) => matchesClass({ base } as Item, classes)).flatMap(([, modIds]) => modIds)));
  const specials = [...ESSENCE_SPECIAL_MODS, HYSTERIA_GLOVES_MOD].filter(mod => ids.has(mod.id));
  return Object.freeze(specials);
}

export function isValidEssenceRoll(engine: Engine, item: Item, modId: string, essenceName?: string): boolean {
  if (!modId || item.rarity !== 'rare') return false;
  const row = essenceName ? ESSENCES.find(([name]) => name === essenceName) : undefined;
  if (essenceName && !row) return false;
  const rolled = item.modifiers.filter(mod => mod.id === modId);
  if (rolled.length !== 1) return false;
  const candidate = engine.byId.get(modId) ?? essenceForcedMods(engine, item.base).find(mod => mod.id === modId);
  if (!candidate) return false;
  const itemLevelFloor = essenceItemLevelFloor(modId);
  if (itemLevelFloor !== undefined && item.itemLevel < itemLevelFloor) return false;
  const mod = rolled[0] as typeof rolled[number] & { readonly origin?: string; readonly sourceId?: string };
  if (mod.origin !== 'essence' || typeof mod.sourceId !== 'string') return false;
  const sourceRow = (row ? [row] : ESSENCES).find(entry => {
    const currencyId = essenceCurrencyId(entry[0]);
    if (!currencyId || currencyId !== mod.sourceId) return false;
    const legalTarget = entry[2].some(([classes, ids]) => ids.includes(modId) && matchesClass(item, classes));
    if (!legalTarget) return false;
    const isSpecial = essenceForcedMods(engine, item.base).some(special => special.id === modId);
    return isSpecial || candidates(engine, item, entry).some(legal => legal.id === modId);
  });
  if (!sourceRow) return false;
  if (modId === 'EssenceBreach' && item.fracturedId !== modId) return false;
  const expected = candidate.stats.filter(stat => stat.min !== null && stat.max !== null);
  const values = mod.values;
  if (!values || typeof values !== 'object' || Array.isArray(values)) return false;
  const keys = Object.keys(values).sort();
  if (keys.length !== expected.length || expected.some(stat => !keys.includes(stat.id))) return false;
  return expected.every(stat => {
    const low = Math.ceil(Math.min(stat.min!, stat.max!));
    const high = Math.floor(Math.max(stat.min!, stat.max!));
    return Number.isSafeInteger(values[stat.id]) && values[stat.id]! >= low && values[stat.id]! <= high;
  });
}

function essenceCurrencyId(name: string): string | undefined {
  return ESSENCE_INVENTORY.find(([, entry]) => entry === name)?.[0];
}

function candidates(engine: Engine, item: Item, row: EssenceRow): readonly ModRecord[] {
  const ids = new Set(row[2].filter(([classes]) => matchesClass(item, classes)).flatMap(([, values]) => values));
  const blank: Item = { base: item.base, itemLevel: item.itemLevel, rarity: 'rare', modifiers: [], sockets: item.sockets };
  return eligibleMods(engine, blank).filter(({ mod }) => ids.has(mod.id)).map(({ mod }) => mod);
}

function compatible(engine: Engine, item: Item, mod: ModRecord): boolean {
  if (ESSENCE_SPECIAL_MODS.some(entry => entry.id === mod.id) || ESSENCE_FORCED_ONLY_MODS.has(mod.id)) {
    if (mod.affixType !== 'prefix' && mod.affixType !== 'suffix') return false;
    const requiredItemLevel = essenceItemLevelFloor(mod.id);
    if (requiredItemLevel !== undefined && requiredItemLevel > item.itemLevel) return false;
    const cap = affixLimit({ ...item, rarity: 'rare' }, mod.affixType);
    if (affixCount(engine, item, mod.affixType) >= cap) return false;
    const groups = new Set(mod.groups);
    return !item.modifiers.some(entry => {
      const current = engine.byId.get(entry.id);
      const currentFamily = engine.familyById.get(entry.id);
      const modFamily = engine.familyById.get(mod.id);
      return entry.id === mod.id || (!!current && (current.groups.some(group => groups.has(group)) ||
        (currentFamily !== undefined && modFamily !== undefined && currentFamily === modFamily)));
    });
  }
  // Use the regular affix checks for level, family conflicts and slot limits.
  return eligibleMods(engine, { ...item, rarity: 'rare' }).some((entry) => entry.mod.id === mod.id);
}

function fracturedId(item: Item): string | undefined {
  return (item as Item & { readonly fracturedId?: string }).fracturedId;
}

function essenceCandidatesAfterRemoval(engine: Engine, item: Item, name: string,
  removed?: Item['modifiers'][number]): readonly ModRecord[] {
  const remaining = removed ? item.modifiers.filter(entry => entry !== removed) : item.modifiers;
  const next: Item = { ...item, rarity: 'rare', modifiers: remaining };
  return Object.freeze(essenceCandidates(engine, item, name)
    .filter(mod => compatible(engine, next, mod)));
}

/** Enumerates valid removal outcomes and the compatible guaranteed pool after each outcome. */
export function essencePoolPaths(engine: Engine, item: Item, name: string,
  omens: readonly string[] = []): readonly EssencePoolPath[] {
  if (!ESSENCES.some(([entry]) => entry === name)) return Object.freeze([]);
  const mods = essenceCandidates(engine, item, name, omens);
  if (!mods.length) return Object.freeze([]);
  if (!isRareEssence(name)) {
    const legalMods = mods.filter(mod => compatible(engine, { ...item, rarity: 'rare' }, mod));
    return legalMods.length ? Object.freeze([Object.freeze({ mods: Object.freeze(legalMods) })]) : Object.freeze([]);
  }

  const side = essenceRemovalSide(name, omens);
  const sides = new Set(mods.map(mod => mod.affixType).filter((type): type is 'prefix' | 'suffix' =>
    type === 'prefix' || type === 'suffix'));
  const guaranteedSide = sides.size === 1 ? [...sides][0] : undefined;
  const capacitySide = guaranteedSide && affixCount(engine, item, guaranteedSide) >= affixLimit(item, guaranteedSide)
    ? guaranteedSide : undefined;
  if (capacitySide && side && side !== capacitySide) return Object.freeze([]);
  const requiredRemovalSide = side ?? capacitySide;
  const removable = item.modifiers.filter(mod => mod.id !== fracturedId(item) &&
    (!requiredRemovalSide || engine.byId.get(mod.id)?.affixType === requiredRemovalSide));
  return Object.freeze(removable.flatMap(removed => {
    const legalMods = essenceCandidatesAfterRemoval(engine, item, name, removed);
    return legalMods.length ? [Object.freeze({ removed, mods: legalMods })] : [];
  }));
}

export function canApplyEssence(engine: Engine, item: Item, name: string, omens: readonly string[] = []): string | null {
  const row = ESSENCES.find(([entry]) => entry === name);
  if (!row) return 'This essence is not supported by the local catalog.';
  const invalid = validateItem(engine, item) ?? mutationBlock(item);
  if (invalid) return invalid;
  const rareEssence = isRareEssence(name);
  if (item.rarity !== (rareEssence ? 'rare' : 'magic'))
    return rareEssence ? 'This Essence requires a rare item.' : 'This Essence requires a magic item.';
  if (name === 'Essence of the Breach' && item.fracturedId)
    return 'Essence of the Breach would add a second fractured modifier.';
  if (item.modifiers.filter(isCrafted).length >= craftLimit(item))
    return 'The item already has a crafted modifier.';
  const paths = essencePoolPaths(engine, item, name, omens);
  if (!paths.length) {
    if (!essenceCandidates(engine, item, name, omens).length)
      return 'This essence has no supported modifier for this base and item level.';
    if (rareEssence && !item.modifiers.some(mod => mod.id !== fracturedId(item) &&
      (!essenceRemovalSide(name, omens) || engine.byId.get(mod.id)?.affixType === essenceRemovalSide(name, omens))))
      return 'There is no removable modifier.';
    return 'The guaranteed modifier conflicts with an existing modifier or has no valid removal path.';
  }
  return null;
}

export function applyEssence(engine: Engine, item: Item, name: string, rng: Rng, omens: readonly string[] = []): ApplyResult {
  const reason = canApplyEssence(engine, item, name, omens);
  if (reason) return { ok: false, reason };
  const sourceId = essenceCurrencyId(name);
  if (!sourceId) return { ok: false, reason: 'This essence has no verified source identity.' };
  const paths = essencePoolPaths(engine, item, name, omens);
  const path = paths[Math.floor(rng.next() * paths.length)]!;
  const remaining = path.removed ? item.modifiers.filter(mod => mod !== path.removed) : item.modifiers;
  const next: Item = { ...item, rarity: 'rare', modifiers: remaining };
  const mod = path.mods[Math.floor(rng.next() * path.mods.length)]!;
  const values: Record<string, number> = {};
  for (const stat of mod.stats) {
    if (stat.min !== null && stat.max !== null)
      values[stat.id] = Math.ceil(Math.min(stat.min, stat.max)) +
        Math.floor(rng.next() * (Math.floor(Math.max(stat.min, stat.max)) -
          Math.ceil(Math.min(stat.min, stat.max)) + 1));
  }
  const result = Object.freeze({
    ...next, craftedId: mod.id,
    ...(mod.id === 'EssenceBreach' && { fracturedId: mod.id }),
    modifiers: Object.freeze([...remaining, Object.freeze({ id: mod.id, values: Object.freeze(values),
      origin: 'essence', sourceId })]),
  });
  return { ok: true, item: result };
}

// Source: https://www.poe2wiki.net/wiki/Essences (individual page revision IDs below).
// Modifier IDs: RePoE 5fd57bd592f1d08a9768e3283aa14ba7fbc71511, data/mods.json.
const ESSENCES: readonly EssenceRow[] = [
  ["Essence of Abrasion","105510",[["One Handed Melee Weapon or Bow",["LocalAddedPhysicalDamage5"]],["Two Handed Melee Weapon, Trap or Crossbow",["LocalAddedPhysicalDamageTwoHand5"]]]],
  ["Essence of Battle","54509",[["Martial Weapon",["LocalIncreasedAccuracy5"]]]],
  ["Essence of Electricity","105513",[["One Handed Melee Weapon or Bow",["LocalAddedLightningDamage5"]],["Two Handed Melee Weapon, Trap or Crossbow",["LocalAddedLightningDamageTwoHand5"]]]],
  ["Essence of Enhancement","126242",[["Armour",["LocalIncreasedArmourAndEvasionAndEnergyShield4"]]]],
  ["Essence of Flames","105511",[["One Handed Melee Weapon or Bow",["LocalAddedFireDamage5"]],["Two Handed Melee Weapon, Trap or Crossbow",["LocalAddedFireDamageTwoHand5"]]]],
  ["Essence of Grounding","54478",[["Armour, Belt or Jewellery",["LightningResist4"]]]],
  ["Essence of Haste","105516",[["Melee Weapon",["LocalIncreasedAttackSpeed5"]],["Ranged Weapon",["LocalIncreasedAttackSpeed3"]]]],
  ["Essence of Ice","105512",[["One Handed Melee Weapon or Bow",["LocalAddedColdDamage5"]],["Two Handed Melee Weapon, Trap or Crossbow",["LocalAddedColdDamageTwoHand5"]]]],
  ["Essence of Insulation","54470",[["Armour, Belt or Jewellery",["FireResist4"]]]],
  ["Essence of Ruin","54482",[["Armour, Belt or Jewellery",["ChaosResist2"]]]],
  ["Essence of Seeking","54495",[["Martial Weapon",["LocalIncreasedCriticalStrikeChance3"]],["Focus or Wand",["SpellCriticalStrikeChance3"]],["Staff",["SpellCriticalStrikeChanceTwoHand3"]]]],
  ["Essence of Thawing","54474",[["Armour, Belt or Jewellery",["ColdResist4"]]]],
  ["Essence of the Mind","54445",[["Belt, Boots, Gloves or Helmet",["IncreasedMana6"]],["Jewellery",["IncreasedMana7"]]]],
  ["Greater Essence of Abrasion","105514",[["One Handed Melee Weapon or Bow",["LocalAddedPhysicalDamage7"]],["Two Handed Melee Weapon, Trap or Crossbow",["LocalAddedPhysicalDamageTwoHand7"]]]],
  ["Greater Essence of Battle","54510",[["Martial Weapon, Gloves or Quiver",["IncreasedAccuracy7","LocalIncreasedAccuracy7"]]]],
  ["Greater Essence of Electricity","105517",[["One Handed Melee Weapon or Bow",["LocalAddedLightningDamage7"]],["Two Handed Melee Weapon, Trap or Crossbow",["LocalAddedLightningDamageTwoHand7"]]]],
  ["Greater Essence of Enhancement","126243",[["Armour",["LocalIncreasedArmourAndEvasionAndEnergyShield5"]]]],
  ["Greater Essence of Flames","105515",[["One Handed Melee Weapon or Bow",["LocalAddedFireDamage7"]],["Two Handed Melee Weapon, Trap or Crossbow",["LocalAddedFireDamageTwoHand7"]]]],
  ["Greater Essence of Grounding","54479",[["Armour, Belt or Jewellery",["LightningResist6"]]]],
  ["Greater Essence of Haste","105519",[["Melee Weapon",["LocalIncreasedAttackSpeed7"]],["Ranged Weapon",["LocalIncreasedAttackSpeed4"]]]],
  ["Greater Essence of Ice","105518",[["One Handed Melee Weapon or Bow",["LocalAddedColdDamage7"]],["Two Handed Melee Weapon, Trap or Crossbow",["LocalAddedColdDamageTwoHand7"]]]],
  ["Greater Essence of Insulation","54471",[["Armour, Belt or Jewellery",["FireResist6"]]]],
  ["Greater Essence of Ruin","54483",[["Armour, Belt or Jewellery",["ChaosResist4"]]]],
  ["Greater Essence of Seeking","54496",[["Martial Weapon",["LocalIncreasedCriticalStrikeChance4"]],["Focus or Wand",["SpellCriticalStrikeChance4"]],["Staff",["SpellCriticalStrikeChanceTwoHand4"]]]],
  ["Greater Essence of Thawing","54475",[["Armour, Belt or Jewellery",["ColdResist6"]]]],
  ["Greater Essence of the Body","54442",[["Belt, Body Armour, Helmet or Shield",["IncreasedLife7"]],["Amulet, Boots or Gloves",["IncreasedLife6"]]]],
  ["Greater Essence of the Mind","54446",[["Belt, Boots, Gloves or Helmet",["IncreasedMana7"]],["Jewellery",["IncreasedMana8"]]]],
  ["Lesser Essence of Abrasion","105504",[["One Handed Melee Weapon or Bow",["LocalAddedPhysicalDamage2"]],["Two Handed Melee Weapon, Trap or Crossbow",["LocalAddedPhysicalDamageTwoHand2"]]]],
  ["Lesser Essence of Battle","54508",[["Martial Weapon",["LocalIncreasedAccuracy3"]]]],
  ["Lesser Essence of Electricity","105507",[["One Handed Melee Weapon or Bow",["LocalAddedLightningDamage2"]],["Two Handed Melee Weapon, Trap or Crossbow",["LocalAddedLightningDamageTwoHand2"]]]],
  ["Lesser Essence of Enhancement","126237",[["Armour",["LocalIncreasedArmourAndEvasionAndEnergyShield2"]]]],
  ["Lesser Essence of Flames","105505",[["One Handed Melee Weapon or Bow",["LocalAddedFireDamage2"]],["Two Handed Melee Weapon, Trap or Crossbow",["LocalAddedFireDamageTwoHand2"]]]],
  ["Lesser Essence of Grounding","54477",[["Armour, Belt or Jewellery",["LightningResist2"]]]],
  ["Lesser Essence of Haste","105509",[["Melee Weapon",["LocalIncreasedAttackSpeed3"]],["Ranged Weapon",["LocalIncreasedAttackSpeed2"]]]],
  ["Lesser Essence of Ice","105502",[["One Handed Melee Weapon or Bow",["LocalAddedColdDamage2"]],["Two Handed Melee Weapon, Trap or Crossbow",["LocalAddedColdDamageTwoHand2"]]]],
  ["Lesser Essence of Insulation","54469",[["Armour, Belt or Jewellery",["FireResist2"]]]],
  ["Lesser Essence of Ruin","54481",[["Armour, Belt or Jewellery",["ChaosResist1"]]]],
  ["Lesser Essence of Seeking","54494",[["Martial Weapon",["LocalIncreasedCriticalStrikeChance2"]],["Focus or Wand",["SpellCriticalStrikeChance2"]],["Staff",["SpellCriticalStrikeChanceTwoHand2"]]]],
  ["Lesser Essence of Thawing","54473",[["Armour, Belt or Jewellery",["ColdResist2"]]]],
  ["Lesser Essence of the Body","54444",[["Armour or Belt",["IncreasedLife3"]],["Jewellery",["IncreasedLife2"]]]],
  ["Lesser Essence of the Mind","54448",[["Belt, Boots, Gloves, Helmet or Jewellery",["IncreasedMana3"]]]],
  ["Perfect Essence of the Body","poe2db-essence-league-2026-12-22",[["Body Armour",["EssenceIncreasedLifePercent1"]]]],
  ["Perfect Essence of the Mind","poe2db-essence-league-2026-12-22",[["Ring",["EssenceIncreasedManaPercent1"]]]],
  ["Perfect Essence of Enhancement","poe2db-essence-league-2026-12-22",[["Amulet",["EssenceGlobalDefences1"]]]],
  ["Perfect Essence of Abrasion","poe2db-essence-league-2026-12-22",[["One Handed Melee Weapon or Bow",["EssenceDamageasExtraPhysical1"]],["Two Handed Melee Weapon, Trap or Crossbow",["EssenceDamageasExtraPhysical2H"]]]],
  ["Perfect Essence of Flames","poe2db-essence-league-2026-12-22",[["One Handed Melee Weapon or Bow",["EssenceDamageasExtraFire1"]],["Two Handed Melee Weapon, Trap or Crossbow",["EssenceDamageasExtraFire2H"]]]],
  ["Perfect Essence of Ice","poe2db-essence-league-2026-12-22",[["One Handed Melee Weapon or Bow",["EssenceDamageasExtraCold1"]],["Two Handed Melee Weapon, Trap or Crossbow",["EssenceDamageasExtraCold2H"]]]],
  ["Perfect Essence of Electricity","poe2db-essence-league-2026-12-22",[["One Handed Melee Weapon or Bow",["EssenceDamageasExtraLightning1"]],["Two Handed Melee Weapon, Trap or Crossbow",["EssenceDamageasExtraLightning2H"]]]],
  ["Perfect Essence of Ruin","poe2db-essence-league-2026-12-22",[["Body Armour",["EssencePhysicalDamageTakenAsChaos1"]]]],
  ["Perfect Essence of Battle","poe2db-essence-league-2026-12-22",[["One Handed Melee Weapon or Bow",["EssenceAttackSkillLevel1H1"]],["Two Handed Melee Weapon, Trap or Crossbow",["EssenceAttackSkillLevel2H1"]]]],
  ["Perfect Essence of Sorcery","poe2db-essence-league-2026-12-22",[["Wand",["EssenceSpellSkillLevel1HPrefix1"]],["Staff",["EssenceSpellSkillLevel2HPrefix1"]]]],
  ["Perfect Essence of Haste","poe2db-perfect-haste-2026-12-22",[["Perfect Haste Target",["EssenceOnslaughtonKill1"]]]],
  ["Perfect Essence of the Infinite","poe2db-essence-league-2026-12-22",[["Amulet",["EssencePercentStrength1","EssencePercentDexterity1","EssencePercentIntelligence1"]]]],
  ["Perfect Essence of Seeking","poe2db-essence-league-2026-12-22",[["Body Armour",["EssenceReducedCriticalDamageAgainstYou1"]]]],
  ["Perfect Essence of Insulation","poe2db-essence-league-2026-12-22",[["Belt",["EssenceFireRecoupLife1"]]]],
  ["Perfect Essence of Thawing","poe2db-essence-league-2026-12-22",[["Helmet",["EssenceColdRecoupLife1"]]]],
  ["Perfect Essence of Grounding","poe2db-essence-league-2026-12-22",[["Gloves",["EssenceLightningRecoupLife1"]]]],
  ["Perfect Essence of Alacrity","poe2db-essence-league-2026-12-22",[["Focus or Wand",["EssenceManaCostReduction"]],["Staff",["EssenceManaCostReduction2H"]]]],
  ["Perfect Essence of Opulence","poe2db-essence-league-2026-12-22",[["Gloves",["EssenceGoldDropped1"]]]],
  ["Perfect Essence of Command","poe2db-essence-league-2026-12-22",[["Sceptre",["EssenceAuraEffect1"]]]],
  ["Lesser Essence of Sorcery","poe2db-essence-league-2026-12-22",[["Wand",["MoreSpellDamageOnWeapon2"]],["Focus",["MoreSpellDamageOnFocus2"]],["Staff",["MoreSpellDamageOnTwoHandWeapon2"]]]],
  ["Essence of Sorcery","poe2db-essence-league-2026-12-22",[["Wand",["MoreSpellDamageOnWeapon4"]],["Focus",["MoreSpellDamageOnFocus3"]],["Staff",["MoreSpellDamageOnTwoHandWeapon4"]]]],
  ["Greater Essence of Sorcery","poe2db-essence-league-2026-12-22",[["Wand",["MoreSpellDamageOnWeapon6"]],["Focus",["MoreSpellDamageOnFocus4"]],["Staff",["MoreSpellDamageOnTwoHandWeapon6"]]]],
  ["Lesser Essence of the Infinite","poe2db-essence-league-2026-12-22",[["Equipment",["Strength2","Dexterity2","Intelligence2"]]]],
  ["Essence of the Infinite","poe2db-essence-league-2026-12-22",[["Equipment",["Strength4","Dexterity4","Intelligence4"]]]],
  ["Greater Essence of the Infinite","poe2db-essence-league-2026-12-22",[["Equipment",["Strength6","Dexterity6","Intelligence6"]]]],
  ["Lesser Essence of Alacrity","poe2db-essence-league-2026-12-22",[["Focus or Wand",["IncreasedCastSpeed2"]],["Staff",["IncreasedCastSpeedTwoHand2"]]]],
  ["Essence of Alacrity","poe2db-essence-league-2026-12-22",[["Focus or Wand",["IncreasedCastSpeed3"]],["Staff",["IncreasedCastSpeedTwoHand3"]]]],
  ["Greater Essence of Alacrity","poe2db-essence-league-2026-12-22",[["Focus or Wand",["IncreasedCastSpeed5"]],["Staff",["IncreasedCastSpeedTwoHand5"]]]],
  ["Lesser Essence of Command","poe2db-essence-league-2026-12-22",[["Sceptre",["NearbyAlliesAllDamage2"]]]],
  ["Essence of Command","poe2db-essence-league-2026-12-22",[["Sceptre",["NearbyAlliesAllDamage4"]]]],
  ["Greater Essence of Command","poe2db-essence-league-2026-12-22",[["Sceptre",["NearbyAlliesAllDamage6"]]]],
  ["Essence of the Body","poe2db-essence-league-2026-12-22",[["Belt, Body Armour, Helmet or Shield",["IncreasedLife7"]],["Amulet, Boots, Gloves or Ring",["IncreasedLife6"]]]],
  ["Lesser Essence of Opulence","poe2db-essence-league-2026-12-22",[["Boots, Gloves, Helmet or Jewellery",["ItemFoundRarityIncrease1"]]]],
  ["Essence of Opulence","poe2db-essence-league-2026-12-22",[["Boots, Gloves, Helmet or Jewellery",["ItemFoundRarityIncrease2"]]]],
  ["Greater Essence of Opulence","poe2db-essence-league-2026-12-22",[["Boots, Gloves, Helmet or Jewellery",["ItemFoundRarityIncrease3"]]]],
  ["Essence of Hysteria","poe2db-essence-league-2026-12-22",[
    ["Helmet",["GlobalMinionSpellSkillGemLevel1"]],
    ["Body Armour",["AttackerTakesDamage6"]],
    ["Gloves",["CriticalMultiplier4"]],
    ["Boots",["MovementVelocity5"]],
    ["Ring",["ManaRegeneration5"]],
    ["Amulet",["DamageTakenGainedAsLife4_"]],
    ["Belt",["StunThreshold10"]],
    ["Tower Shields",["LocalBlockChance2"]],["Bucklers",["LocalBlockChance2"]],
    ["Targes",["LocalBlockChance2"]],["Crest Shields",["LocalBlockChance2"]],
    ["Quiver",["DamageWithBows5"]],["Focus",["EnergyShieldRechargeRate5______"]],
  ]],
  ["Essence of Horror","poe2db-essence-league-2026-12-22",[["Boots or Gloves",["EssenceLocalRuneAndSoulCoreEffect1"]]]],
  ["Essence of Insanity","poe2db-essence-league-2026-12-22",[["Belt",["EssenceCorruptForTwoEnchantments1"]]]],
  ["Essence of the Abyss","poe2db-essence-league-2026-12-22",[["Equipment",["EssenceAbyssPrefix","EssenceAbyssSuffix"]]]],
  ["Essence of the Breach","poe2db-essence-league-2026-12-22",[["Jewellery",["EssenceBreach"]]]],
];

export interface EssenceTargetRule {
  readonly essenceName: string;
  readonly classPhrase: string;
  readonly modifierIds: readonly string[];
}

export interface EssencePoolPath {
  readonly removed?: Item['modifiers'][number];
  readonly mods: readonly ModRecord[];
}

const ESSENCE_FORCED_ONLY_MODS = new Set(['CriticalMultiplier4']);

/** Source-class and modifier-ID matrix used by deterministic audit tooling. */
export const essenceTargetRules: readonly EssenceTargetRule[] = Object.freeze(ESSENCES.flatMap(([essenceName, , rules]) =>
  rules.map(([classPhrase, modifierIds]) => Object.freeze({ essenceName, classPhrase, modifierIds }))));

const ESSENCE_INVENTORY: readonly (readonly [id: string, name: string])[] = Object.freeze([["Metadata/Items/Currency/CurrencyCorruptedEssenceAbyss", "Essence of the Abyss"], ["Metadata/Items/Currency/CurrencyCorruptedEssenceBreach", "Essence of the Breach"], ["Metadata/Items/Currency/CurrencyCorruptedEssenceDelirium", "Essence of Delirium"], ["Metadata/Items/Currency/CurrencyCorruptedEssenceHorror", "Essence of Horror"], ["Metadata/Items/Currency/CurrencyCorruptedEssenceHysteria", "Essence of Hysteria"], ["Metadata/Items/Currency/CurrencyCorruptedEssenceInsanity", "Essence of Insanity"], ["Metadata/Items/Currency/CurrencyEssenceAlly", "Essence of Command"], ["Metadata/Items/Currency/CurrencyEssenceAttack", "Essence of Battle"], ["Metadata/Items/Currency/CurrencyEssenceAttribute", "Essence of the Infinite"], ["Metadata/Items/Currency/CurrencyEssenceCaster", "Essence of Sorcery"], ["Metadata/Items/Currency/CurrencyEssenceChaos", "Essence of Ruin"], ["Metadata/Items/Currency/CurrencyEssenceCold", "Essence of Ice"], ["Metadata/Items/Currency/CurrencyEssenceColdResist", "Essence of Thawing"], ["Metadata/Items/Currency/CurrencyEssenceCritical", "Essence of Seeking"], ["Metadata/Items/Currency/CurrencyEssenceDefences", "Essence of Enhancement"], ["Metadata/Items/Currency/CurrencyEssenceFire", "Essence of Flames"], ["Metadata/Items/Currency/CurrencyEssenceFireResist", "Essence of Insulation"], ["Metadata/Items/Currency/CurrencyEssenceLife", "Essence of the Body"], ["Metadata/Items/Currency/CurrencyEssenceLightning", "Essence of Electricity"], ["Metadata/Items/Currency/CurrencyEssenceLightningResist", "Essence of Grounding"], ["Metadata/Items/Currency/CurrencyEssenceMana", "Essence of the Mind"], ["Metadata/Items/Currency/CurrencyEssencePhysical", "Essence of Abrasion"], ["Metadata/Items/Currency/CurrencyEssenceRarity", "Essence of Opulence"], ["Metadata/Items/Currency/CurrencyEssenceSpeed", "Essence of Haste"], ["Metadata/Items/Currency/CurrencyEssenceSpeedCaster", "Essence of Alacrity"], ["Metadata/Items/Currency/CurrencyGreaterEssenceAlly", "Greater Essence of Command"], ["Metadata/Items/Currency/CurrencyGreaterEssenceAttack", "Greater Essence of Battle"], ["Metadata/Items/Currency/CurrencyGreaterEssenceAttribute", "Greater Essence of the Infinite"], ["Metadata/Items/Currency/CurrencyGreaterEssenceCaster", "Greater Essence of Sorcery"], ["Metadata/Items/Currency/CurrencyGreaterEssenceChaos", "Greater Essence of Ruin"], ["Metadata/Items/Currency/CurrencyGreaterEssenceCold", "Greater Essence of Ice"], ["Metadata/Items/Currency/CurrencyGreaterEssenceColdResist", "Greater Essence of Thawing"], ["Metadata/Items/Currency/CurrencyGreaterEssenceCritical", "Greater Essence of Seeking"], ["Metadata/Items/Currency/CurrencyGreaterEssenceDefences", "Greater Essence of Enhancement"], ["Metadata/Items/Currency/CurrencyGreaterEssenceFire", "Greater Essence of Flames"], ["Metadata/Items/Currency/CurrencyGreaterEssenceFireResist", "Greater Essence of Insulation"], ["Metadata/Items/Currency/CurrencyGreaterEssenceLife", "Greater Essence of the Body"], ["Metadata/Items/Currency/CurrencyGreaterEssenceLightning", "Greater Essence of Electricity"], ["Metadata/Items/Currency/CurrencyGreaterEssenceLightningResist", "Greater Essence of Grounding"], ["Metadata/Items/Currency/CurrencyGreaterEssenceMana", "Greater Essence of the Mind"], ["Metadata/Items/Currency/CurrencyGreaterEssencePhysical", "Greater Essence of Abrasion"], ["Metadata/Items/Currency/CurrencyGreaterEssenceRarity", "Greater Essence of Opulence"], ["Metadata/Items/Currency/CurrencyGreaterEssenceSpeed", "Greater Essence of Haste"], ["Metadata/Items/Currency/CurrencyGreaterEssenceSpeedCaster", "Greater Essence of Alacrity"], ["Metadata/Items/Currency/CurrencyLesserEssenceAlly", "Lesser Essence of Command"], ["Metadata/Items/Currency/CurrencyLesserEssenceAttack", "Lesser Essence of Battle"], ["Metadata/Items/Currency/CurrencyLesserEssenceAttribute", "Lesser Essence of the Infinite"], ["Metadata/Items/Currency/CurrencyLesserEssenceCaster", "Lesser Essence of Sorcery"], ["Metadata/Items/Currency/CurrencyLesserEssenceChaos", "Lesser Essence of Ruin"], ["Metadata/Items/Currency/CurrencyLesserEssenceCold", "Lesser Essence of Ice"], ["Metadata/Items/Currency/CurrencyLesserEssenceColdResist", "Lesser Essence of Thawing"], ["Metadata/Items/Currency/CurrencyLesserEssenceCritical", "Lesser Essence of Seeking"], ["Metadata/Items/Currency/CurrencyLesserEssenceDefences", "Lesser Essence of Enhancement"], ["Metadata/Items/Currency/CurrencyLesserEssenceFire", "Lesser Essence of Flames"], ["Metadata/Items/Currency/CurrencyLesserEssenceFireResist", "Lesser Essence of Insulation"], ["Metadata/Items/Currency/CurrencyLesserEssenceLife", "Lesser Essence of the Body"], ["Metadata/Items/Currency/CurrencyLesserEssenceLightning", "Lesser Essence of Electricity"], ["Metadata/Items/Currency/CurrencyLesserEssenceLightningResist", "Lesser Essence of Grounding"], ["Metadata/Items/Currency/CurrencyLesserEssenceMana", "Lesser Essence of the Mind"], ["Metadata/Items/Currency/CurrencyLesserEssencePhysical", "Lesser Essence of Abrasion"], ["Metadata/Items/Currency/CurrencyLesserEssenceRarity", "Lesser Essence of Opulence"], ["Metadata/Items/Currency/CurrencyLesserEssenceSpeed", "Lesser Essence of Haste"], ["Metadata/Items/Currency/CurrencyLesserEssenceSpeedCaster", "Lesser Essence of Alacrity"], ["Metadata/Items/Currency/CurrencyPerfectEssenceAlly", "Perfect Essence of Command"], ["Metadata/Items/Currency/CurrencyPerfectEssenceAttack", "Perfect Essence of Battle"], ["Metadata/Items/Currency/CurrencyPerfectEssenceAttribute", "Perfect Essence of the Infinite"], ["Metadata/Items/Currency/CurrencyPerfectEssenceCaster", "Perfect Essence of Sorcery"], ["Metadata/Items/Currency/CurrencyPerfectEssenceChaos", "Perfect Essence of Ruin"], ["Metadata/Items/Currency/CurrencyPerfectEssenceCold", "Perfect Essence of Ice"], ["Metadata/Items/Currency/CurrencyPerfectEssenceColdResist", "Perfect Essence of Thawing"], ["Metadata/Items/Currency/CurrencyPerfectEssenceCritical", "Perfect Essence of Seeking"], ["Metadata/Items/Currency/CurrencyPerfectEssenceDefences", "Perfect Essence of Enhancement"], ["Metadata/Items/Currency/CurrencyPerfectEssenceFire", "Perfect Essence of Flames"], ["Metadata/Items/Currency/CurrencyPerfectEssenceFireResist", "Perfect Essence of Insulation"], ["Metadata/Items/Currency/CurrencyPerfectEssenceLife", "Perfect Essence of the Body"], ["Metadata/Items/Currency/CurrencyPerfectEssenceLightning", "Perfect Essence of Electricity"], ["Metadata/Items/Currency/CurrencyPerfectEssenceLightningResist", "Perfect Essence of Grounding"], ["Metadata/Items/Currency/CurrencyPerfectEssenceMana", "Perfect Essence of the Mind"], ["Metadata/Items/Currency/CurrencyPerfectEssencePhysical", "Perfect Essence of Abrasion"], ["Metadata/Items/Currency/CurrencyPerfectEssenceRarity", "Perfect Essence of Opulence"], ["Metadata/Items/Currency/CurrencyPerfectEssenceSpeed", "Perfect Essence of Haste"], ["Metadata/Items/Currency/CurrencyPerfectEssenceSpeedCaster", "Perfect Essence of Alacrity"]]);

export const essenceInventoryNames: readonly string[] = Object.freeze(ESSENCE_INVENTORY.map(([, name]) => name));
export const essenceNames: string[] = [...new Set(ESSENCES.map(([name]) => name))];
