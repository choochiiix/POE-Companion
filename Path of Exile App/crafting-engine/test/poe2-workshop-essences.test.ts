import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createEngine, createItem, eligibleMods, parseCatalog, SeededRng, type BaseRecord, type Catalog, type ModRecord } from '../poe2/engine.ts';
import { applyEssence, canApplyEssence, essenceCandidates, essenceForcedMods, essenceInventoryNames, essencePoolPaths, isRareEssence, isValidEssenceRoll } from '../poe2/essences.ts';

const base: BaseRecord = { id: 'test', name: 'Test Bow', baseType: 'Test Bow', itemClass: 'Bow', category: 'Equipment',
  rarity: 'normal', tags: ['bow', 'weapon'], level: 72, dropLevel: 1, requirements: {}, allowedSlots: [],
  baseStats: {}, implicit: [], explicit: [], modPool: ['TestSuffix', 'TestPrefix'], icon: null, source: {} };
const natural: ModRecord = { id: 'TestSuffix', name: 'Suffix', text: 'Suffix', domain: 'item', affixType: 'suffix',
  groups: ['Test'], tags: [], requiredLevel: 1, spawnWeights: [{ tag: 'bow', weight: 1 }], levelRange: null,
  tier: null, stats: [], sourceRecord: {} };
const prefix: ModRecord = { ...natural, id: 'TestPrefix', affixType: 'prefix', groups: ['TestPrefix'] };
const catalog: Catalog = { game: 'poe2', patch: 'test', bases: [base], mods: [natural, prefix] };
const engine = createEngine(catalog, base);
const pinnedCatalog = parseCatalog(JSON.parse(readFileSync('renderer/public/poe2/items/items.json', 'utf8')));

test('Perfect Haste exposes a byId-only forced mod and commits its source identity', () => {
  const forced = essenceForcedMods(engine, base);
  assert.ok(forced.some(mod => mod.id === 'EssenceOnslaughtonKill1'));
  assert.equal(engine.mods.some(mod => mod.id === 'EssenceOnslaughtonKill1'), false);
  assert.equal(engine.byId.has('EssenceOnslaughtonKill1'), true);
  const item = { ...createItem(base, 72, 'rare'), modifiers: [{ id: 'TestSuffix', values: {} }] };
  assert.equal(canApplyEssence(engine, item, 'Perfect Essence of Haste'), null);
  const result = applyEssence(engine, item, 'Perfect Essence of Haste', new SeededRng(2));
  assert.equal(result.ok, true);
  if (!result.ok) return;
  const roll = result.item.modifiers[0] as typeof result.item.modifiers[number] & { origin?: string; sourceId?: string };
  assert.equal(roll.id, 'EssenceOnslaughtonKill1');
  assert.equal(roll.origin, 'essence');
  assert.equal(roll.sourceId, 'Metadata/Items/Currency/CurrencyPerfectEssenceSpeed');
  assert.equal(isValidEssenceRoll(engine, result.item, roll.id, 'Perfect Essence of Haste'), true);
  assert.equal(essenceCandidates(engine, { ...item, itemLevel: 1 }, 'Perfect Essence of Haste')
    .some(mod => mod.id === roll.id), true, 'raw required_level is not reused as an item-level gate');
  assert.equal(isValidEssenceRoll(engine, result.item, roll.id), true);
  assert.equal(isValidEssenceRoll(engine, { ...result.item, modifiers: [{ ...roll, sourceId: 'forged' }] }, roll.id,
    'Perfect Essence of Haste'), false);
  assert.match(canApplyEssence(engine, result.item, 'Perfect Essence of Haste') ?? '', /already has a crafted modifier/);
  assert.equal(isValidEssenceRoll(engine, { ...result.item, modifiers: [{ ...roll, sourceId: 'forged' }] }, roll.id), false);
});

test('Perfect Haste exposes only the 14 sourced target classes', () => {
  const allowed = ['One Hand Sword', 'One Hand Axe', 'One Hand Mace', 'Two Hand Sword', 'Two Hand Axe',
    'Two Hand Mace', 'Spear', 'Bow', 'Warstaff', 'Dagger', 'Crossbow', 'Flail', 'Talisman', 'TrapTool'];
  for (const itemClass of allowed) {
    const targetBase = pinnedCatalog.bases.find(b => b.itemClass === itemClass && (b.dropLevel ?? 1) <= 72)!;
    assert.ok(targetBase, itemClass);
    const targetEngine = createEngine(pinnedCatalog, targetBase);
    const item = createItem(targetBase, 72, 'rare');
    assert.ok(essenceCandidates(targetEngine, item, 'Perfect Essence of Haste')
      .some(mod => mod.id === 'EssenceOnslaughtonKill1'), `${itemClass} is allowed`);
  }
  for (const itemClass of ['Claw', 'Staff', 'Wand', 'Focus', 'Quiver', 'Amulet']) {
    const targetBase = pinnedCatalog.bases.find(b => b.itemClass === itemClass && (b.dropLevel ?? 1) <= 72)!;
    assert.ok(targetBase, itemClass);
    const targetEngine = createEngine(pinnedCatalog, targetBase);
    assert.equal(essenceCandidates(targetEngine, createItem(targetBase, 72, 'rare'), 'Perfect Essence of Haste')
      .some(mod => mod.id === 'EssenceOnslaughtonKill1'), false, `${itemClass} is not allowed`);
  }
});

test('compound target phrases retain two-hand, Talisman and TrapTool variants and reject Claw', () => {
  const hasCandidate = (itemClass: string, essenceName: string, modId: string) => {
    const targetBase = pinnedCatalog.bases.find(row => row.itemClass === itemClass);
    assert.ok(targetBase, `pinned base exists for ${itemClass}`);
    const targetEngine = createEngine(pinnedCatalog, targetBase);
    return essenceCandidates(targetEngine, createItem(targetBase, 100, isRareEssence(essenceName) ? 'rare' : 'magic'), essenceName)
      .some(mod => mod.id === modId);
  };
  for (const itemClass of ['Two Hand Sword', 'Two Hand Axe', 'Two Hand Mace', 'Warstaff', 'Crossbow', 'Talisman', 'TrapTool'])
    assert.equal(hasCandidate(itemClass, 'Lesser Essence of Abrasion', 'LocalAddedPhysicalDamageTwoHand2'), true, itemClass);
  for (const itemClass of ['Bow', 'Crossbow', 'TrapTool'])
    assert.equal(hasCandidate(itemClass, 'Lesser Essence of Haste', 'LocalIncreasedAttackSpeed2'), true, itemClass);
  assert.equal(hasCandidate('One Hand Sword', 'Essence of Seeking', 'LocalIncreasedCriticalStrikeChance3'), true);
  assert.equal(hasCandidate('Claw', 'Lesser Essence of Abrasion', 'LocalAddedPhysicalDamage2'), false);
});

test('catalog-wide runtime matrix has session/source witnesses and negative target classes', () => {
  const audit = JSON.parse(readFileSync('crafting-engine/poe2/essence-runtime-audit.json', 'utf8')) as {
    summary: { failedWitnesses: number; targetModifierRows: number; positiveBaseVariants: number; positiveSessionWitnesses: number };
    targetModifierMatrix: { essenceName: string; modifierId: string; allBelowFloorRejected: boolean;
      sessionWitnesses: { outcomeId: string; sourceId: string }[]; negativeClassWitnesses: [string, string][] }[];
  };
  assert.equal(audit.summary.failedWitnesses, 0);
  assert.ok(audit.summary.targetModifierRows >= 140);
  assert.ok(audit.summary.positiveBaseVariants > 40_000);
  assert.ok(audit.summary.positiveSessionWitnesses > 700);
  for (const row of audit.targetModifierMatrix) {
    assert.ok(row.allBelowFloorRejected, row.essenceName + '/' + row.modifierId);
    assert.ok(row.sessionWitnesses.length > 0, row.essenceName + '/' + row.modifierId);
    assert.ok(row.negativeClassWitnesses.length > 0, row.essenceName + '/' + row.modifierId);
    assert.ok(row.sessionWitnesses.every(witness => witness.outcomeId === row.modifierId && witness.sourceId));
    const [itemClass, baseId] = row.negativeClassWitnesses[0]!;
    const targetBase = pinnedCatalog.bases.find(base => base.id === baseId);
    assert.ok(targetBase);
    const targetEngine = createEngine(pinnedCatalog, targetBase);
    assert.equal(essenceCandidates(targetEngine,
      createItem(targetBase, 100, isRareEssence(row.essenceName) ? 'rare' : 'magic'), row.essenceName)
      .some(mod => mod.id === row.modifierId), false, `${row.essenceName}/${row.modifierId} on ${itemClass}`);
  }
});

test('catalog witness names enumerate all 82 pinned essence currency records', () => {
  assert.equal(essenceInventoryNames.length, 82);
  assert.equal(new Set(essenceInventoryNames).size, 82);
});

test('Perfect Haste side Omen protects the opposite affix side', () => {
  const twoSided = createEngine({ ...catalog, mods: [natural, prefix] }, base);
  const item = { ...createItem(base, 72, 'rare'), modifiers: [
    { id: 'TestPrefix', values: {} }, { id: 'TestSuffix', values: {} },
  ] };
  const result = applyEssence(twoSided, item, 'Perfect Essence of Haste', new SeededRng(4),
    ['Omen of Sinistral Crystallisation']);
  assert.equal(result.ok, true);
  if (result.ok) assert.equal(result.item.modifiers.some(mod => mod.id === 'TestSuffix'), true);
});

test('corrupted essences use their raw special modifier on a rare target', () => {
  const cases = [
    ['Gloves', 'Essence of Horror', 'EssenceLocalRuneAndSoulCoreEffect1'],
    ['Belt', 'Essence of Insanity', 'EssenceCorruptForTwoEnchantments1'],
    ['Ring', 'Essence of the Abyss', 'EssenceAbyssPrefix|EssenceAbyssSuffix'],
    ['Amulet', 'Essence of the Breach', 'EssenceBreach'],
  ] as const;
  for (const [itemClass, essenceName, modId] of cases) {
    const targetBase = { ...base, id: itemClass, itemClass, modPool: ['TestSuffix'] };
    const targetEngine = createEngine({ ...catalog, bases: [targetBase] }, targetBase);
    const item = { ...createItem(targetBase, 72, 'rare'), modifiers: [{ id: 'TestSuffix', values: {} }] };
    const result = applyEssence(targetEngine, item, essenceName, new SeededRng(8));
    assert.equal(result.ok, true, `${essenceName} on ${itemClass}`);
    if (result.ok) assert.ok(result.item.modifiers.some(mod => modId.split('|').includes(mod.id)));
  }
});

test('Hysteria Gloves use the forced-only raw CriticalMultiplier4 at item level 45', () => {
  const gloves = pinnedCatalog.bases.find(row => row.itemClass === 'Gloves')!;
  const gloveEngine = createEngine(pinnedCatalog, gloves);
  const at44 = createItem(gloves, 44, 'rare');
  const at45 = createItem(gloves, 45, 'rare');
  assert.equal(essenceCandidates(gloveEngine, at44, 'Essence of Hysteria').some(mod => mod.id === 'CriticalMultiplier4'), false);
  assert.equal(essenceCandidates(gloveEngine, at45, 'Essence of Hysteria').some(mod => mod.id === 'CriticalMultiplier4'), true);
  assert.equal(gloveEngine.mods.some(mod => mod.id === 'CriticalMultiplier4'), false);
  assert.equal(eligibleMods(gloveEngine, at45).some(({ mod }) => mod.id === 'CriticalMultiplier4'), false);
  assert.equal(essenceForcedMods(gloveEngine, gloves).some(mod => mod.id === 'CriticalMultiplier4'), true);

  const removable = eligibleMods(gloveEngine, createItem(gloves, 45, 'magic'))
    .find(({ mod }) => mod.affixType === 'suffix')?.mod;
  assert.ok(removable, 'a normal suffix is available to remove');
  const item = { ...at45, modifiers: [{ id: removable.id, values: Object.fromEntries(removable.stats
    .flatMap(stat => stat.min !== null && stat.max !== null ? [[stat.id, Math.ceil(Math.min(stat.min, stat.max))]] : [])) }] };
  assert.equal(canApplyEssence(gloveEngine, item, 'Essence of Hysteria'), null);
  const result = applyEssence(gloveEngine, item, 'Essence of Hysteria', new SeededRng(11));
  assert.equal(result.ok, true);
  if (!result.ok) return;
  const roll = result.item.modifiers.find(mod => mod.id === 'CriticalMultiplier4')! as
    typeof result.item.modifiers[number] & { origin?: string; sourceId?: string };
  assert.ok(roll);
  assert.equal(result.item.craftedId, 'CriticalMultiplier4');
  assert.equal(roll.origin, 'essence');
  assert.equal(roll.sourceId, 'Metadata/Items/Currency/CurrencyCorruptedEssenceHysteria');
  assert.equal(isValidEssenceRoll(gloveEngine, result.item, roll.id, 'Essence of Hysteria'), true);
  assert.equal(isValidEssenceRoll(gloveEngine, { ...result.item, itemLevel: 44 }, roll.id, 'Essence of Hysteria'), false);
  for (const special of [{ corrupted: true }, { sanctified: true }, { mirrored: true }])
    assert.equal(isValidEssenceRoll(gloveEngine, { ...result.item, special }, roll.id, 'Essence of Hysteria'), true);
  assert.equal(isValidEssenceRoll(gloveEngine, { ...result.item, forgemark: {
    kind: 'replace', currencyId: 'forged-mark', modifierId: roll.id, side: 'suffix', minimumLevel: 45, upgraded: false,
  } }, roll.id, 'Essence of Hysteria'), true);
});

test('essencePoolPaths enumerates capacity-forced removals and rejects opposite-side omens', () => {
  const hysteria = pinnedCatalog.mods.find(mod => mod.id === 'CriticalMultiplier4')!;
  const fillers: ModRecord[] = Array.from({ length: 6 }, (_, index) => ({
    id: `Capacity${index}`, name: `Capacity ${index}`, text: `Capacity ${index}`, domain: 'item',
    affixType: index < 3 ? 'prefix' : 'suffix', groups: [`CapacityGroup${index}`], tags: [],
    requiredLevel: 1, spawnWeights: [{ tag: 'gloves', weight: 1 }], levelRange: null,
    tier: null, stats: [], sourceRecord: {},
  }));
  const fullBase: BaseRecord = { ...base, id: 'full-gloves', name: 'Full Gloves', itemClass: 'Gloves',
    category: 'Equipment', tags: ['gloves'], modPool: [...fillers.map(mod => mod.id), hysteria.id] };
  const fullCatalog: Catalog = { ...catalog, bases: [fullBase], mods: [...fillers, hysteria] };
  const fullEngine = createEngine(fullCatalog, fullBase);
  const fullItem = { ...createItem(fullBase, 45, 'rare'), modifiers: fillers.map(mod => ({ id: mod.id, values: {} })) };
  const paths = essencePoolPaths(fullEngine, fullItem, 'Essence of Hysteria');
  assert.equal(paths.length, 3);
  assert.ok(paths.every(path => path.removed && fullEngine.byId.get(path.removed.id)?.affixType === 'suffix'));
  assert.ok(paths.every(path => path.mods.some(mod => mod.id === 'CriticalMultiplier4')));
  assert.equal(essencePoolPaths(fullEngine, fullItem, 'Essence of Hysteria',
    ['Omen of Sinistral Crystallisation']).length, 0);
});

test('crafted Essence validation normalizes reversed raw stat ranges', () => {
  const raw = pinnedCatalog.mods.find(mod => mod.id === 'CriticalMultiplier4')!;
  const reversed: ModRecord = { ...raw, stats: raw.stats.map(stat => ({ ...stat, min: stat.max, max: stat.min })) };
  const reverseBase: BaseRecord = { ...base, id: 'reverse-gloves', itemClass: 'Gloves', modPool: [reversed.id] };
  const reverseCatalog: Catalog = { ...catalog, bases: [reverseBase], mods: [reversed] };
  const reverseEngine = createEngine(reverseCatalog, reverseBase);
  const item = { ...createItem(reverseBase, 45, 'rare'), craftedId: reversed.id,
    modifiers: [{ id: reversed.id, values: { 'base_critical_strike_multiplier_+': 27 }, origin: 'essence' as const,
      sourceId: 'Metadata/Items/Currency/CurrencyCorruptedEssenceHysteria' }] };
  assert.equal(isValidEssenceRoll(reverseEngine, item, reversed.id, 'Essence of Hysteria'), true);
  const invalid = { ...item, modifiers: [{ ...item.modifiers[0]!, values: { 'base_critical_strike_multiplier_+': 24 } }] };
  assert.equal(isValidEssenceRoll(reverseEngine, invalid, reversed.id, 'Essence of Hysteria'), false);
});
