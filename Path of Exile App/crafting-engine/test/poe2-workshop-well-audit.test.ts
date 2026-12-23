import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generateReport, sourceMatches } from '../../scripts/poe2-workshop-well-audit.mjs';
import { eligibleAbyssMods, boneNames } from '../poe2/abyss.ts';
import { createEngine, createItem, parseCatalog, withWorkshopTargets } from '../poe2/engine.ts';

const baseCatalog = parseCatalog(JSON.parse(readFileSync('renderer/public/poe2/items/items.json', 'utf8')));
const targets = JSON.parse(readFileSync('renderer/public/poe2/crafting/targets.json', 'utf8'));
const catalog = withWorkshopTargets(baseCatalog, targets);

test('all pinned Desecrated records join ordinary and target supplement pools at every level boundary', async () => {
  const report = await generateReport();
  assert.equal(report.source.rawDesecrated, 470);
  assert.equal(report.source.targetBoneIds, 12);
  assert.ok(report.summary.baseBoneLevelSideCases > 39_000);
  assert.equal(report.summary.errors, 0, report.errors.slice(0, 10).join('\n'));
  for (const id of ['AbyssalBenchTicketWeaponLow','AbyssalBenchTicketArmourLow','AbyssalBenchTicketJewelleryLow']) {
    const row = report.byBone[id]!;
    assert.ok(row.ordinaryCandidates > 0, `${id}: regular-domain reveal choices are missing`);
    assert.equal(row.desecratedCandidates, 0, `${id}: unexpected special pool`);
  }
  assert.equal(report.summary.negativeControls.invalidSide, 0);
  assert.equal(report.summary.negativeControls.sourceVeto, 0);
});

test('source vetoes, ordinary side, and Lich-only metadata are negative controls', () => {
  assert.equal(sourceMatches({ text: 'Bad', affixType: 'unique', spawnWeights: [{ tag: 'default', weight: 1 }] } as any, ['belt']), false);
  assert.equal(sourceMatches({ text: 'Bad', affixType: 'prefix', spawnWeights: [{ tag: 'belt', weight: 0 }, { tag: 'breach_desecration', weight: 1 }] } as any, ['belt'], true), false);
  assert.equal(sourceMatches({ text: 'Lich', affixType: 'prefix', tags: ['amanamu_mod'], spawnWeights: [{ tag: 'default', weight: 0 }] } as any, ['belt']), false);
});

test('belt breach candidates reject the wrong class and a full side, and honor conflicts and level gates', () => {
  const belt = catalog.bases.find(row => row.name === 'Rawhide Belt')!;
  const engine = createEngine(catalog, belt);
  const rawhide = createItem(belt, 85, 'rare');
  const breach = 'AbyssalBenchTicketBreach';
  const candidates = eligibleAbyssMods(engine, rawhide, 'prefix', breach).map(row => row.id);
  assert.ok(!candidates.some(id => /GenesisTree(Amulet|Ring)/.test(id)));
  const fullPrefixes = engine.mods.filter(mod => mod.affixType === 'prefix' && mod.domain === 'item').slice(0, 3);
  const full = { ...rawhide, modifiers: fullPrefixes.map(mod => ({ id: mod.id, values: {} })) };
  assert.equal(eligibleAbyssMods(engine, full, 'prefix', breach).length, 0);
  const blade = catalog.bases.find(row => row.name === 'Golden Blade')!;
  const bladeEngine = createEngine(catalog, blade);
  const conflictId = 'AbyssMod1HSwordUlamanPrefixDamagingAilmentMagnitude';
  const ordinaryId = 'DamagingAilmentMagnitude1';
  assert.ok(eligibleAbyssMods(bladeEngine, createItem(blade, 85, 'rare'), 'prefix', 'AbyssalBenchTicketWeapon')
    .some(mod => mod.id === conflictId));
  assert.ok(!eligibleAbyssMods(bladeEngine, { ...createItem(blade, 85, 'rare'), modifiers: [{ id: ordinaryId, values: {} }] },
    'prefix', 'AbyssalBenchTicketWeapon').some(mod => mod.id === conflictId));
  const lichTier = 'AbyssModBootsAndBeltAmanamuSuffixReducedIgniteDuration';
  assert.ok(!eligibleAbyssMods(engine, createItem(belt, 64, 'rare'), 'suffix', 'AbyssalBenchTicketJewelleryHigh')
    .some(mod => mod.id === lichTier));
  assert.ok(eligibleAbyssMods(engine, createItem(belt, 65, 'rare'), 'suffix', 'AbyssalBenchTicketJewelleryHigh')
    .some(mod => mod.id === lichTier));
  assert.equal(boneNames.has('AbyssalBenchTicketJewelleryHigh'), true);
});
