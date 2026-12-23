import { startWorkshop } from '../poe2/session.ts';
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createEngine, createItem, parseCatalog, SeededRng } from '../poe2/engine.ts';
import {
  applyArtifice, artificeGrantedSkills, canApplyArtifice, validatePerfectFlux,
} from '../poe2/artifice.ts';

const catalog = parseCatalog(JSON.parse(readFileSync('renderer/public/poe2/items/items.json', 'utf8')));
const ring = catalog.bases.find(base => base.itemClass === 'Ring' && base.modPool.length >= 2)!;
const engine = createEngine(catalog, ring);
const perfectFlux = 'Metadata/Items/Currency/CurrencyUpgradeInherentTo20';

test('Perfect Flux writes all exact raw granted-skill IDs at the supported level-20 cap', () => {
  const base = catalog.bases.find(row => artificeGrantedSkills(engine, row).length > 0)!;
  const item = startWorkshop(createEngine(catalog, base), 61, 1, 'rare').item;
  const skillIds = artificeGrantedSkills(engine, base);
  assert.ok(skillIds.length > 0);
  const result = applyArtifice(engine, item, perfectFlux, new SeededRng(123));
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual((result.item as typeof result.item & { perfectFlux: unknown }).perfectFlux, {
    sourceId: perfectFlux, skillIds, level: 20,
  });
  assert.equal(validatePerfectFlux(engine, result.item), null);
  assert.match(validatePerfectFlux(engine, {
    ...result.item,
    perfectFlux: { sourceId: perfectFlux, skillIds: ['unknown', ...skillIds.slice(1)], level: 20 },
  } as typeof result.item) ?? '', /do not match/);
});

test('Perfect Flux needs a raw granted skill and rejects repeat or final-state use', () => {
  const noSkill = createItem(ring, 85, 'rare');
  assert.match(canApplyArtifice(engine, noSkill, perfectFlux) ?? '', /verified granted skill/);
  const skillBase = catalog.bases.find(row => artificeGrantedSkills(engine, row).length > 0)!;
  const skillItem = startWorkshop(createEngine(catalog, skillBase), 61, 1, 'rare').item;
  const result = applyArtifice(engine, skillItem, perfectFlux, new SeededRng(1));
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.match(canApplyArtifice(engine, result.item, perfectFlux) ?? '', /already has/);
  assert.match(canApplyArtifice(engine, { ...skillItem, special: { corrupted: true } }, perfectFlux) ?? '', /Corruption/);
});

test('Void Flux converts each pure source tier to the pinned equivalent chaos tier', () => {
  const fluxId = 'Metadata/Items/Currency/CurrencyArcaneFluxChaos';
  for (let sourceTier = 1; sourceTier <= 8; sourceTier++) {
    const item = { ...createItem(ring, 85, 'rare'), modifiers: [
      { id: `FireResist${sourceTier}`, values: { 'base_fire_damage_resistance_%': 6 } },
    ] };
    const result = applyArtifice(engine, item, fluxId, new SeededRng(sourceTier));
    assert.equal(result.ok, true, `source tier ${sourceTier}`);
    if (!result.ok) continue;
    const targetTier = sourceTier <= 2 ? sourceTier : sourceTier <= 4 ? sourceTier - 1 : sourceTier - 2;
    assert.equal(result.item.modifiers[0]?.id, `ChaosResist${targetTier}`);
  }
});

test('Flux eligibility requires Magic or Rare and never changes a fractured line', () => {
  const item = { ...createItem(ring, 85, 'rare'), modifiers: [
    { id: 'FireResist3', values: { 'base_fire_damage_resistance_%': 18 } },
  ] };
  const fluxId = 'Metadata/Items/Currency/CurrencyArcaneFluxCold';
  assert.match(canApplyArtifice(engine, { ...item, rarity: 'unique' }, fluxId) ?? '', /Magic or Rare/);
  assert.match(canApplyArtifice(engine, { ...item, fracturedId: 'FireResist3' }, fluxId) ?? '', /unfractured/);
});
