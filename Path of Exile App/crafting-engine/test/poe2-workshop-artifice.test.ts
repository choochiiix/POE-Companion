import { startWorkshop } from '../poe2/session.ts';
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createEngine, createItem, parseCatalog, SeededRng, type Rng } from '../poe2/engine.ts';
import { applyArtifice, artificeForcedMods, artificeGrantedSkills, artificeNames, canApplyArtifice,
  validateArtificeRoll, validatePerfectFlux } from '../poe2/artifice.ts';

const catalog = parseCatalog(JSON.parse(readFileSync('renderer/public/poe2/items/items.json', 'utf8')));
const ring = catalog.bases.find(base => base.itemClass === 'Ring' && base.modPool.length >= 2)!;
const engine = createEngine(catalog, ring);
class SequenceRng implements Rng {
  private index = 0;
  private readonly values: readonly number[];
  constructor(values: readonly number[]) { this.values = values; }
  next(): number { return this.values[this.index++] ?? 0.5; }
  clone(): SequenceRng { return new SequenceRng(this.values.slice(this.index)); }
}

test('all 13 Alloy identities plus four resistance Flux identities preserve raw metadata IDs', () => {
  assert.equal(artificeNames.size, 18); // Includes the separate Perfect Flux skill operation.
  for (let i = 1; i <= 13; i++) assert.ok(artificeNames.has(`Metadata/Items/Currency/CurrencyVerisiumAlloy${i}`));
  for (const name of ['Fire', 'Cold', 'Lightning', 'Chaos'])
    assert.ok(artificeNames.has(`Metadata/Items/Currency/CurrencyArcaneFlux${name}`));
});

test('Runic Alloy removes one random unfractured explicit and installs an anchored crafted modifier', () => {
  const item = { ...createItem(ring, 85, 'rare'), modifiers: [
    { id: ring.modPool[0]!, values: {} }, { id: ring.modPool[1]!, values: {} },
  ] };
  const id = 'Metadata/Items/Currency/CurrencyVerisiumAlloy1';
  assert.equal(canApplyArtifice(engine, item, id), null);
  const result = applyArtifice(engine, item, id, new SeededRng(4));
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.item.modifiers.length, 2);
  assert.equal(result.item.craftedId, 'AlloyMaximumRunicWard1');
  const rolled = result.item.modifiers.find(mod => mod.id === result.item.craftedId)!;
  assert.equal(rolled.sourceId, id);
  assert.equal(rolled.origin, 'artifice');
  assert.equal(validateArtificeRoll(engine, result.item, rolled), null);
  assert.ok(artificeForcedMods(engine, ring).some(mod => mod.id === rolled.id));
});

test('Alloys reject wrong rarity, unsupported item class, existing craft and no removable affix', () => {
  const magic = createItem(ring, 85, 'magic');
  const id = 'Metadata/Items/Currency/CurrencyVerisiumAlloy1';
  assert.match(canApplyArtifice(engine, magic, id) ?? '', /Rare/);
  const first = applyArtifice(engine, { ...magic, rarity: 'rare', modifiers: [
    { id: ring.modPool[0]!, values: {} },
  ] }, id, new SeededRng(4));
  assert.ok(first.ok);
  assert.match(canApplyArtifice(engine, first.item, id) ?? '', /already has a crafted/);
  assert.match(canApplyArtifice(engine, { ...magic, rarity: 'rare', special: { corrupted: true } }, id) ?? '', /Corruption/);
  assert.match(canApplyArtifice(engine, { ...magic, rarity: 'rare', modifiers: [] }, id) ?? '', /replaced/);
});

test('Crystallisation Omens restrict Alloy removal side and conflicting sides reject', () => {
  const item = { ...createItem(ring, 85, 'rare'), modifiers: [
    { id: 'FireResist3', values: { 'base_fire_damage_resistance_%': 18 } },
    { id: 'IncreasedLife3', values: {} },
  ] };
  const id = 'Metadata/Items/Currency/CurrencyVerisiumAlloy1';
  const prefix = { ...item, modifiers: [item.modifiers[1]!] };
  assert.equal(canApplyArtifice(engine, prefix, id, ['Omen of Sinistral Crystallisation']), null);
  assert.match(canApplyArtifice(engine, prefix, id, ['Omen of Dextral Crystallisation']) ?? '', /No legal/);
  assert.match(canApplyArtifice(engine, item, id, [
    'Omen of Sinistral Crystallisation', 'Omen of Dextral Crystallisation',
  ]) ?? '', /Conflicting/);
});

test('Perfect Flux raises every raw granted skill on eligible bases to level 20', () => {
  const item = createItem(ring, 85, 'rare');
  const id = 'Metadata/Items/Currency/CurrencyUpgradeInherentTo20';
  assert.match(canApplyArtifice(engine, item, id) ?? '', /verified granted skill/);
  const grantedBase = catalog.bases.find(base => artificeGrantedSkills(engine, base).length > 0)!;
  const skillItem = startWorkshop(createEngine(catalog, grantedBase), 61, 1, 'rare').item;
  const skills = artificeGrantedSkills(engine, grantedBase);
  assert.equal(canApplyArtifice(engine, skillItem, id), null);
  const result = applyArtifice(engine, skillItem, id, new SeededRng(1));
  assert.equal(result.ok, true);
  if (!result.ok) return;
  const state = (result.item as typeof result.item & { perfectFlux?: { sourceId: string; skillIds: readonly string[]; level: 20 } }).perfectFlux;
  assert.deepEqual(state, { sourceId: id, skillIds: skills, level: 20 });
  assert.equal(canApplyArtifice(engine, result.item, id), 'This item already has a Perfect Flux level override.');
  assert.equal(validatePerfectFlux(engine, result.item), null);
  assert.match(validatePerfectFlux(engine, { ...result.item, perfectFlux: { sourceId: id, skillIds: ['unknown'], level: 20 } } as typeof result.item) ?? '', /do not match/);
});

test('elemental Flux transforms one equivalent resistance mod and rerolls within its tier range', () => {
  const item = { ...createItem(ring, 85, 'rare'), modifiers: [
    { id: 'FireResist3', values: { 'base_fire_damage_resistance_%': 18 } },
  ] };
  const id = 'Metadata/Items/Currency/CurrencyArcaneFluxCold';
  assert.equal(canApplyArtifice(engine, item, id), null);
  const result = applyArtifice(engine, item, id, new SeededRng(9));
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.item.modifiers[0]?.id, 'ColdResist3');
  assert.ok(Object.values(result.item.modifiers[0]!.values)[0]! >= 16);
  assert.ok(Object.values(result.item.modifiers[0]!.values)[0]! <= 20);
});

test('Flux chooses matching high-tier conversion and refuses fractured-only candidates', () => {
  const item = { ...createItem(ring, 85, 'rare'), modifiers: [
    { id: 'FireResist8', values: { 'base_fire_damage_resistance_%': 44 } },
  ] };
  const id = 'Metadata/Items/Currency/CurrencyArcaneFluxCold';
  const result = applyArtifice(engine, item, id, new SeededRng(2));
  assert.equal(result.ok, true);
  if (!result.ok) return;
  const rolled = result.item.modifiers[0]!;
  assert.equal(rolled.id, 'ColdResist8');
  assert.ok(rolled.values['base_cold_damage_resistance_%']! >= 41);
  assert.ok(rolled.values['base_cold_damage_resistance_%']! <= 45);
  assert.equal(rolled.origin, 'artifice');
  assert.equal(validateArtificeRoll(engine, result.item, rolled), null);
  const fractured = { ...item, fracturedId: 'FireResist8' };
  assert.match(canApplyArtifice(engine, fractured, id) ?? '', /No legal unfractured/);
  assert.equal(applyArtifice(engine, fractured, id, new SeededRng(2)).ok, false);
});

test('Void Flux maps source tiers by the sourced improvement steps and rerolls target range', () => {
  const item = { ...createItem(ring, 85, 'rare'), modifiers: [
    { id: 'FireResist5', values: { 'base_fire_damage_resistance_%': 28 } },
  ] };
  const id = 'Metadata/Items/Currency/CurrencyArcaneFluxChaos';
  assert.equal(canApplyArtifice(engine, item, id), null);
  const result = applyArtifice(engine, item, id, new SeededRng(7));
  assert.equal(result.ok, true);
  if (!result.ok) return;
  const rolled = result.item.modifiers[0]!;
  assert.equal(rolled.id, 'ChaosResist3');
  assert.ok(rolled.values['base_chaos_damage_resistance_%']! >= 12);
  assert.ok(rolled.values['base_chaos_damage_resistance_%']! <= 15);
  assert.equal(validateArtificeRoll(engine, result.item, rolled), null);
});

test('Void Flux tier mapping follows the documented improvement bands for all pure resistance tiers', () => {
  const fluxId = 'Metadata/Items/Currency/CurrencyArcaneFluxChaos';
  for (let sourceTier = 1; sourceTier <= 8; sourceTier++) {
    const item = { ...createItem(ring, 85, 'rare'), modifiers: [
      { id: `FireResist${sourceTier}`, values: { 'base_fire_damage_resistance_%': 6 } },
    ] };
    const result = applyArtifice(engine, item, fluxId, new SeededRng(sourceTier));
    assert.equal(result.ok, true, `source tier ${sourceTier}`);
    if (!result.ok) continue;
    const targetTier = sourceTier <= 2 ? sourceTier : sourceTier <= 4 ? sourceTier - 1 : sourceTier - 2;
    assert.equal(result.item.modifiers[0]?.id, `ChaosResist${targetTier}`, `source tier ${sourceTier}`);
  }
});

test('elemental Fluxes can transform maximum-resistance modifiers in the sourced shield pool', () => {
  const shield = catalog.bases.find(base => base.name === 'Splintered Tower Shield')!;
  const shieldEngine = createEngine(catalog, shield);
  const item = { ...createItem(shield, 85, 'rare'), modifiers: [
    { id: 'MaximumFireResist1', values: { base_maximum_fire_damage_resistance_: 1 } },
  ] };
  const result = applyArtifice(shieldEngine, item, 'Metadata/Items/Currency/CurrencyArcaneFluxCold', new SeededRng(3));
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.item.modifiers[0]?.id, 'MaximumColdResist1');
  assert.equal(validateArtificeRoll(shieldEngine, result.item, result.item.modifiers[0]!), null);
});

test('Flux rejects Unique items and excludes Fractured modifiers from candidates', () => {
  const item = { ...createItem(ring, 85, 'rare'), modifiers: [
    { id: 'FireResist3', values: { 'base_fire_damage_resistance_%': 18 } },
  ] };
  const fluxId = 'Metadata/Items/Currency/CurrencyArcaneFluxCold';
  assert.match(canApplyArtifice(engine, { ...item, rarity: 'unique' }, fluxId) ?? '', /Magic or Rare/);
  assert.match(canApplyArtifice(engine, { ...item, fracturedId: 'FireResist3' }, fluxId) ?? '', /unfractured/);
});

test('Alloy and Flux provenance can coexist because Flux does not consume the crafted slot', () => {
  const item = { ...createItem(ring, 85, 'rare'), modifiers: [
    { id: 'FireResist3', values: { 'base_fire_damage_resistance_%': 18 } },
    { id: 'IncreasedLife3', values: {} },
  ] };
  const alloyId = 'Metadata/Items/Currency/CurrencyVerisiumAlloy1';
  const fluxId = 'Metadata/Items/Currency/CurrencyArcaneFluxCold';
  const alloyResult = applyArtifice(engine, item, alloyId, new SequenceRng([0.99, 0.5]));
  assert.equal(alloyResult.ok, true);
  if (!alloyResult.ok) return;
  const fluxResult = applyArtifice(engine, alloyResult.item, fluxId, new SequenceRng([0.5, 0.5]));
  assert.equal(fluxResult.ok, true);
  if (!fluxResult.ok) return;
  const alloyMod = fluxResult.item.modifiers.find(mod => mod.id === fluxResult.item.craftedId)!;
  const fluxMod = fluxResult.item.modifiers.find(mod => mod.sourceId === fluxId)!;
  assert.equal(validateArtificeRoll(engine, fluxResult.item, alloyMod), null);
  assert.equal(validateArtificeRoll(engine, fluxResult.item, fluxMod), null);
});

test('the exact generated raw granted-skill table remains available for Perfect Flux', () => {
  const base = catalog.bases.find(row => typeof row.source.recordId === 'string' &&
    row.source.recordId.includes('/Wands/'))!;
  assert.ok(artificeGrantedSkills(engine, base).length > 0);
});
