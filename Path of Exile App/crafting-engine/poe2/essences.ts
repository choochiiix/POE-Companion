import { eligibleMods, type ApplyResult, type Engine, type Item, type Rng, type ModRecord } from './engine.ts';

// The wiki's essence descriptions identify the guaranteed stat and item classes.
// Only exact text matches to the pinned RePoE item catalog are included below.
// Wiki revisions are recorded alongside each entry. Unmatched effects are unsupported.
type EssenceRow = readonly [name: string, revision: string, rules: readonly (readonly [classes: string, ids: readonly string[]])[]];

const melee = ['One Hand Sword', 'Two Hand Sword', 'One Hand Axe', 'Two Hand Axe',
  'One Hand Mace', 'Two Hand Mace', 'Spear', 'Dagger', 'Claw', 'Flail', 'Warstaff'];
const ranged = ['Bow', 'Crossbow'];
const armour = ['Body Armour', 'Helmet', 'Gloves', 'Boots', 'TowerShield', 'Targe', 'CrestShield', 'Buckler'];
const jewellery = ['Amulet', 'Ring', 'Belt'];
const classGroups: Readonly<Record<string, readonly string[]>> = {
  'One Handed Melee Weapon': melee.filter((name) => name.startsWith('One Hand') || ['Spear', 'Dagger', 'Claw', 'Flail'].includes(name)),
  'Two Handed Melee Weapon': ['Two Hand Sword', 'Two Hand Axe', 'Two Hand Mace', 'Warstaff'],
  'Melee Weapon': melee,
  'Martial Weapon': [...melee, ...ranged],
  Bow: ['Bow'], Crossbow: ['Crossbow'], Armour: armour, Jewellery: jewellery,
  Shield: ['TowerShield', 'Targe', 'CrestShield', 'Buckler'],
  Equipment: [...melee, ...ranged, ...armour, ...jewellery, 'Focus', 'Wand', 'Staff', 'Quiver', 'Sceptre'],
};

function matchesClass(item: Item, classes: string): boolean {
  return classes.split(/, | or /).some((label) =>
    (classGroups[label] ?? [label]).includes(item.base.itemClass));
}

export function essenceEffects(engine: Engine, item: Item, name: string): string[] {
  const row = ESSENCES.find(([entry]) => entry === name);
  return row ? candidates(engine, item, row).map(mod => mod.text || mod.name || mod.id) : [];
}

function candidates(engine: Engine, item: Item, row: EssenceRow): readonly ModRecord[] {
  const ids = new Set(row[2].filter(([classes]) => matchesClass(item, classes)).flatMap(([, values]) => values));
  const blank: Item = { ...item, rarity: 'rare', modifiers: [] };
  return eligibleMods(engine, blank).filter(({ mod }) => ids.has(mod.id)).map(({ mod }) => mod);
}

function compatible(engine: Engine, item: Item, mod: ModRecord): boolean {
  // Use the regular affix checks for level, family conflicts and slot limits.
  return eligibleMods(engine, { ...item, rarity: 'rare' }).some((entry) => entry.mod.id === mod.id);
}

function craftedId(item: Item): string | undefined {
  return (item as Item & { readonly craftedId?: string }).craftedId;
}

function fracturedId(item: Item): string | undefined {
  return (item as Item & { readonly fracturedId?: string }).fracturedId;
}

export function canApplyEssence(engine: Engine, item: Item, name: string): string | null {
  const row = ESSENCES.find(([entry]) => entry === name);
  if (!row) return 'This essence is not supported by the local catalog.';
  const perfect = name.startsWith('Perfect ');
  if (item.rarity !== (perfect ? 'rare' : 'magic'))
    return perfect ? 'A Perfect Essence requires a rare item.' : 'This essence requires a magic item.';
  if (craftedId(item) && item.modifiers.some((mod) => mod.id === craftedId(item)))
    return 'The item already has a crafted modifier.';
  const mods = candidates(engine, item, row);
  if (!mods.length) return 'This essence has no supported modifier for this base and item level.';
  if (!perfect) {
    if (!mods.some((mod) => compatible(engine, item, mod)))
      return 'The guaranteed modifier conflicts with an existing modifier.';
  } else {
    const removable = item.modifiers.filter((mod) => mod.id !== fracturedId(item));
    if (!removable.length) return 'There is no removable modifier.';
    if (removable.some((removed) => !mods.some((mod) =>
      compatible(engine, { ...item, modifiers: item.modifiers.filter((entry) => entry !== removed) }, mod))))
      return 'A possible removal leaves no room for the guaranteed modifier.';
  }
  return null;
}

export function applyEssence(engine: Engine, item: Item, name: string, rng: Rng): ApplyResult {
  const reason = canApplyEssence(engine, item, name);
  if (reason) return { ok: false, reason };
  const row = ESSENCES.find(([entry]) => entry === name)!;
  let remaining = item.modifiers;
  if (name.startsWith('Perfect ')) {
    const removable = remaining.filter((mod) => mod.id !== fracturedId(item));
    const removed = removable[Math.floor(rng.next() * removable.length)]!;
    remaining = remaining.filter((mod) => mod !== removed);
  }
  const next: Item = { ...item, rarity: 'rare', modifiers: remaining };
  const mods = candidates(engine, item, row).filter((mod) => compatible(engine, next, mod));
  const mod = mods[Math.floor(rng.next() * mods.length)]!;
  const values: Record<string, number> = {};
  for (const stat of mod.stats) {
    if (stat.min !== null && stat.max !== null)
      values[stat.id] = Math.ceil(stat.min) + Math.floor(rng.next() * (Math.floor(stat.max) - Math.ceil(stat.min) + 1));
  }
  const result = Object.freeze({
    ...next, craftedId: mod.id,
    modifiers: Object.freeze([...remaining, Object.freeze({ id: mod.id, values: Object.freeze(values) })]),
  });
  return { ok: true, item: result };
}

// Source: https://www.poe2wiki.net/wiki/Essences (individual page revision IDs below).
// Modifier IDs: RePoE 5fd57bd592f1d08a9768e3283aa14ba7fbc71511, data/mods.json.
const ESSENCES: readonly EssenceRow[] = [
  ["Essence of Abrasion","105510",[["One Handed Melee Weapon or Bow",["LocalAddedPhysicalDamage5"]]]],
  ["Essence of Battle","54509",[["Martial Weapon",["IncreasedAccuracy5","LocalIncreasedAccuracy5"]]]],
  ["Essence of Electricity","105513",[["One Handed Melee Weapon or Bow",["LocalAddedLightningDamage5"]]]],
  ["Essence of Enhancement","126242",[["Armour",["LocalIncreasedArmourAndEvasionAndEnergyShield4"]]]],
  ["Essence of Flames","105511",[["One Handed Melee Weapon or Bow",["LocalAddedFireDamage5"]]]],
  ["Essence of Grounding","54478",[["Armour, Belt or Jewellery",["LightningResist4"]]]],
  ["Essence of Haste","105516",[["Melee Weapon",["LocalIncreasedAttackSpeed5"]],["Bow or Crossbow",["IncreasedAttackSpeed3","LocalIncreasedAttackSpeed3"]]]],
  ["Essence of Ice","105512",[["One Handed Melee Weapon or Bow",["LocalAddedColdDamage5"]]]],
  ["Essence of Insulation","54470",[["Armour, Belt or Jewellery",["FireResist4"]]]],
  ["Essence of Ruin","54482",[["Armour, Belt or Jewellery",["ChaosResist2"]]]],
  ["Essence of Seeking","54495",[["Focus or Wand",["SpellCriticalStrikeChance3"]],["Staff",["SpellCriticalStrikeChanceTwoHand3"]]]],
  ["Essence of Thawing","54474",[["Armour, Belt or Jewellery",["ColdResist4"]]]],
  ["Essence of the Mind","54445",[["Belt, Boots, Gloves or Helmet",["IncreasedMana6"]],["Jewellery",["IncreasedMana7"]]]],
  ["Greater Essence of Abrasion","105514",[["One Handed Melee Weapon or Bow",["LocalAddedPhysicalDamage7"]]]],
  ["Greater Essence of Battle","54510",[["Martial Weapon, Gloves or Quiver",["IncreasedAccuracy7","LocalIncreasedAccuracy7"]]]],
  ["Greater Essence of Electricity","105517",[["One Handed Melee Weapon or Bow",["LocalAddedLightningDamage7"]]]],
  ["Greater Essence of Enhancement","126243",[["Armour",["LocalIncreasedArmourAndEvasionAndEnergyShield5"]]]],
  ["Greater Essence of Flames","105515",[["One Handed Melee Weapon or Bow",["LocalAddedFireDamage7"]]]],
  ["Greater Essence of Grounding","54479",[["Armour, Belt or Jewellery",["LightningResist6"]]]],
  ["Greater Essence of Haste","105519",[["Melee Weapon",["LocalIncreasedAttackSpeed7"]],["Bow or Crossbow",["IncreasedAttackSpeed4","LocalIncreasedAttackSpeed4"]]]],
  ["Greater Essence of Ice","105518",[["One Handed Melee Weapon or Bow",["LocalAddedColdDamage7"]]]],
  ["Greater Essence of Insulation","54471",[["Armour, Belt or Jewellery",["FireResist6"]]]],
  ["Greater Essence of Ruin","54483",[["Armour, Belt or Jewellery",["ChaosResist4"]]]],
  ["Greater Essence of Seeking","54496",[["Focus or Wand",["SpellCriticalStrikeChance4"]],["Staff",["SpellCriticalStrikeChanceTwoHand4"]]]],
  ["Greater Essence of Thawing","54475",[["Armour, Belt or Jewellery",["ColdResist6"]]]],
  ["Greater Essence of the Body","54442",[["Belt, Body Armour, Helmet or Shield",["IncreasedLife7"]]]],
  ["Greater Essence of the Mind","54446",[["Belt, Boots, Gloves or Helmet",["IncreasedMana7"]],["Jewellery",["IncreasedMana8"]]]],
  ["Lesser Essence of Abrasion","105504",[["One Handed Melee Weapon or Bow",["LocalAddedPhysicalDamage2"]]]],
  ["Lesser Essence of Battle","54508",[["Martial Weapon",["IncreasedAccuracy3","LocalIncreasedAccuracy3"]]]],
  ["Lesser Essence of Electricity","105507",[["One Handed Melee Weapon or Bow",["LocalAddedLightningDamage2"]]]],
  ["Lesser Essence of Enhancement","126237",[["Armour",["LocalIncreasedArmourAndEvasionAndEnergyShield2"]]]],
  ["Lesser Essence of Flames","105505",[["One Handed Melee Weapon or Bow",["LocalAddedFireDamage2"]]]],
  ["Lesser Essence of Grounding","54477",[["Armour, Belt or Jewellery",["LightningResist2"]]]],
  ["Lesser Essence of Haste","105509",[["Melee Weapon",["IncreasedAttackSpeed3","LocalIncreasedAttackSpeed3"]],["Bow or Crossbow",["IncreasedAttackSpeed2","LocalIncreasedAttackSpeed2"]]]],
  ["Lesser Essence of Ice","105502",[["One Handed Melee Weapon or Bow",["LocalAddedColdDamage2"]]]],
  ["Lesser Essence of Insulation","54469",[["Armour, Belt or Jewellery",["FireResist2"]]]],
  ["Lesser Essence of Ruin","54481",[["Armour, Belt or Jewellery",["ChaosResist1"]]]],
  ["Lesser Essence of Seeking","54494",[["Focus or Wand",["SpellCriticalStrikeChance2"]],["Staff",["SpellCriticalStrikeChanceTwoHand2"]]]],
  ["Lesser Essence of Thawing","54473",[["Armour, Belt or Jewellery",["ColdResist2"]]]],
  ["Lesser Essence of the Body","54444",[["Armour or Belt",["IncreasedLife3"]],["Jewellery",["IncreasedLife2"]]]],
  ["Lesser Essence of the Mind","54448",[["Belt, Boots, Gloves, Helmet or Jewellery",["IncreasedMana3"]]]],
  ["Perfect Essence of Sorcery","88115",[["Wand",["GlobalSpellGemsLevel3","GlobalSpellGemsLevelWeaponPrefix3","GlobalSpellGemsLevelTwoHandWeaponPrefix3"]]]],
];

export const essenceNames: string[] = ESSENCES.map(([name]) => name);
