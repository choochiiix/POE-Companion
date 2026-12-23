import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { applyVaalTarget, canApplyVaalTarget, vaalTargetEvidence, vaalTargetIds } from '../poe2/vaal-targets.ts';
import { SeededRng, type BaseRecord, type Engine, type Item } from '../poe2/engine.ts';

const engine = {} as Engine;
const base = (itemClass: string): BaseRecord => ({
  id: `test/${itemClass}`, name: itemClass, baseType: itemClass, itemClass, category: itemClass,
  rarity: 'Normal', tags: [], level: 1, dropLevel: 1, requirements: {}, allowedSlots: [],
  baseStats: {}, implicit: [], explicit: [], modPool: [], icon: null, source: {},
});
const item = (itemClass: string, special?: Item['special']): Item => ({
  base: base(itemClass), itemLevel: 1, rarity: 'normal', modifiers: [], sockets: [],
  ...(special ? { special } : {}),
});

test('pinned raw item records identify Vaal Orb, Omen, Ancient Infuser and Crystallised Corruption', () => {
  const raw = JSON.parse(readFileSync(new URL('../../data-sources/poe2/items/raw/base_items.json', import.meta.url), 'utf8')) as Record<string, {
    name: string; release_state: string; properties?: { description?: string; directions?: string };
  }>;
  assert.equal(raw[vaalTargetIds.vaalOrb]?.name, 'Vaal Orb');
  assert.equal(raw[vaalTargetIds.omenOfCorruption]?.name, 'Omen of Corruption');
  assert.equal(raw[vaalTargetIds.ancientInfuser]?.name, 'Ancient Infuser');
  assert.equal(raw[vaalTargetIds.crystallisedCorruption]?.name, 'Crystallised Corruption');
  assert.equal(raw[vaalTargetIds.ancientInfuser]?.release_state, 'released');
  assert.match(raw[vaalTargetIds.ancientInfuser]?.properties?.description ?? '', /Tablet.*unpredictably.*Corrupts/i);
  assert.match(raw[vaalTargetIds.crystallisedCorruption]?.properties?.description ?? '', /Corrupted.*Skill Gem.*unpredictably or destroys/i);
});

test('ordinary Vaal Orb gem preview stays blocked for the full-table quality conflict, including with Omen', () => {
  const gem: Item = { ...item('Active Skill Gem'), base: { ...base('Active Skill Gem'), id: 'Metadata/Items/Gem/SkillGemTest' } };
  const reason = canApplyVaalTarget(engine, gem, vaalTargetIds.vaalOrb);
  assert.equal(reason, vaalTargetEvidence.gem!.reason);
  assert.match(reason ?? '', /quality delta/i);
  assert.equal(canApplyVaalTarget(engine, gem, vaalTargetIds.vaalOrb, ['Omen of Corruption']), reason);
});

test('Waystones, Tablets, and Relics have their own explicit evidence blockers', () => {
  assert.equal(canApplyVaalTarget(engine, item('Waystone'), vaalTargetIds.vaalOrb), vaalTargetEvidence.waystone!.reason);
  assert.equal(canApplyVaalTarget(engine, item('TowerAugmentation'), vaalTargetIds.vaalOrb), vaalTargetEvidence.tablet!.reason);
  assert.equal(canApplyVaalTarget(engine, item('Relic'), vaalTargetIds.vaalOrb), vaalTargetEvidence.relic!.reason);
  assert.match(vaalTargetEvidence.waystone!.patchApplicability, /no 1\.0 source confirms/i);
  assert.match(vaalTargetEvidence.tablet!.reason, /added-use range and transformation pools/i);
  assert.equal(canApplyVaalTarget(engine, { ...item('TowerAugmentation'), special: { corrupted: true } },
    vaalTargetIds.ancientInfuser), vaalTargetEvidence.tablet!.reason);
});

test('Omen is not a standalone target action and unrelated Omens are rejected', () => {
  const gem: Item = { ...item('Active Skill Gem'), base: { ...base('Active Skill Gem'), id: 'Metadata/Items/Gem/SkillGemTest' } };
  assert.match(canApplyVaalTarget(engine, gem, vaalTargetIds.omenOfCorruption) ?? '', /not a standalone/i);
  assert.match(canApplyVaalTarget(engine, gem, vaalTargetIds.vaalOrb, ['Omen of Whittling']) ?? '', /does not apply/i);
});

test('Ancient Infuser and Crystallised Corruption enforce their target classes and preconditions', () => {
  assert.match(canApplyVaalTarget(engine, item('Waystone'), vaalTargetIds.ancientInfuser) ?? '', /only target a Tablet/i);
  assert.equal(canApplyVaalTarget(engine, item('TowerAugmentation'), vaalTargetIds.ancientInfuser), vaalTargetEvidence.tablet!.reason);
  const skillGem: Item = { ...item('Active Skill Gem'), base: { ...base('Active Skill Gem'), id: 'Metadata/Items/Gem/SkillGemTest' } };
  const supportGem: Item = { ...item('Support Skill Gem'), base: { ...base('Support Skill Gem'), id: 'Metadata/Items/Gems/SupportGemTest' } };
  assert.match(canApplyVaalTarget(engine, skillGem, vaalTargetIds.crystallisedCorruption) ?? '', /already corrupted/i);
  assert.match(canApplyVaalTarget(engine, supportGem, vaalTargetIds.crystallisedCorruption) ?? '', /Skill or Spirit Gem/i);
  const corruptedGem: Item = { ...skillGem, special: { corrupted: true } };
  assert.equal(canApplyVaalTarget(engine, corruptedGem, vaalTargetIds.crystallisedCorruption), vaalTargetEvidence.crystallisedGem!.reason);
});

test('blocked previews and applies are side-effect-free and consume no RNG', () => {
  const gem: Item = { ...item('Active Skill Gem'), base: { ...base('Active Skill Gem'), id: 'Metadata/Items/Gem/SkillGemTest' } };
  const rng = new SeededRng(42);
  const control = rng.clone();
  const result = applyVaalTarget(engine, gem, vaalTargetIds.vaalOrb, rng);
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.reason, vaalTargetEvidence.gem!.reason);
  assert.equal(gem.special?.corrupted, undefined);
  assert.equal(rng.next(), control.next());
});
