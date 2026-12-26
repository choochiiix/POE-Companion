import test from 'node:test';
import assert from 'node:assert/strict';
import {
  interactionChecks,
  interactionSourceIds,
  readProtectedInteractions,
  protectedInteractionsKey,
  trialWithoutSource,
} from './interaction-checks-model.ts';

const chain = {
  weaponSet: 1,
  equipment: {
    amulet: { itemId: 'unique:270', variantId: 'variant-2', name: 'Yoke of Suffering' },
    'off-hand': { itemId: 'unique:254', name: 'Beyond Reach' },
  },
  weaponSets: { '1': { 'main-hand': { itemId: 'unique:345', variantId: 'variant-2', name: 'Voltaxic Rift' } } },
};

test('benchmark sources are matched by exact active IDs and current variants', () => {
  assert.equal(interactionChecks(chain)[0]?.state, 'condition-unconfirmed');
  assert.match(interactionChecks(chain)[0]!.detail, /application, threshold and target overlap are unconfirmed/i);
  const wrongVoltaxicVariant = {
    ...chain,
    weaponSets: { '1': { 'main-hand': { itemId: 'unique:345', variantId: 'variant-1' } } },
  };
  assert.equal(interactionChecks(wrongVoltaxicVariant)[0]?.state, 'source-removed');
  assert.match(interactionChecks(wrongVoltaxicVariant)[0]!.detail, /Shock permission is also absent/i);
});

test('notes, imported text, inactive sets and unrelated fields cannot satisfy a source', () => {
  const build = {
    notes: 'Voltaxic Rift Beyond Reach Yoke of Suffering Elemental Focus',
    importText: 'Voltaxic Rift Beyond Reach Yoke of Suffering',
    equipment: { amulet: { name: 'Yoke of Suffering', itemId: 'ordinary-amulet' } },
    weaponSet: 1,
    weaponSets: { '2': { 'main-hand': { itemId: 'unique:345', variantId: 'variant-2' } } },
    poe2Skills: [{ supports: [interactionSourceIds.elementalFocus], weaponSet: 2 }],
  };
  const [main, alternate] = interactionChecks(build);
  assert.equal(main?.state, 'source-removed');
  assert.equal(main?.sources.find(row => row.id === 'unique:unique:345@variant-2')?.present, false);
  assert.equal(alternate?.state, 'condition-unconfirmed');
});

test('only enabled supports in enabled groups for the selected set cause a conflict or alternate path', () => {
  const base = { ...chain, poe2Skills: [
    { weaponSet: 1, enabled: false, supports: [interactionSourceIds.elementalFocus] },
    { weaponSet: 2, enabled: true, supports: [interactionSourceIds.elementalFocus] },
    { weaponSet: 1, enabled: true, supports: [interactionSourceIds.xophsPyre], supportMetadata: {
      [interactionSourceIds.xophsPyre]: { enabled: false },
    } },
  ] };
  assert.equal(interactionChecks(base)[0]?.state, 'condition-unconfirmed');
  const enabledConflict = { ...base, poe2Skills: [{ weaponSet: 1, enabled: true, supports: [interactionSourceIds.elementalFocus] }] };
  assert.equal(interactionChecks(enabledConflict)[0]?.state, 'conflict');
  const enabledAlternate = { ...base, poe2Skills: [{ weaponSet: 1, enabled: true, supports: [interactionSourceIds.xophsPyre] }] };
  assert.equal(interactionChecks(enabledAlternate)[1]?.state, 'rule-still-present');
  const trial = trialWithoutSource(enabledConflict, interactionSourceIds.elementalFocus);
  assert.deepEqual((trial.poe2Skills as Array<{ supports: string[] }>)[0]?.supports, []);
});

test('an unrelated skill or an overridden legacy hand cannot supply or block the selected path', () => {
  const build = { ...chain, poe2Skills: [
    { name: 'Selected arrow', selected: true, supports: [] },
    { name: 'Other spell', selected: false, supports: [interactionSourceIds.elementalFocus] },
  ] };
  assert.equal(interactionChecks(build)[0].state, 'condition-unconfirmed');
  assert.equal(interactionChecks({ ...build, weaponSets: {
    '1': { ...chain.weaponSets['1'], 'off-hand': null },
  } })[0].state, 'source-removed');
  build.poe2Skills[0].supports.push(interactionSourceIds.elementalFocus);
  assert.match(interactionChecks(build)[0].detail, /Selected arrow/);
  const trial = trialWithoutSource(build, interactionSourceIds.elementalFocus);
  assert.deepEqual((trial.poe2Skills as typeof build.poe2Skills)[1].supports, [interactionSourceIds.elementalFocus]);
});

test('removing Beyond Reach runs an isolated source trial and reports retained Shock', () => {
  const build = { ...chain, weaponSets: { '1': {
    'main-hand': { itemId: 'unique:345', variantId: 'variant-2' },
    'off-hand': { itemId: 'unique:254', name: 'Beyond Reach' },
  } } };
  const before = JSON.stringify(build);
  const trial = trialWithoutSource(build, interactionSourceIds.beyondReach);
  const [check] = interactionChecks(trial);
  assert.equal(check?.state, 'source-removed');
  assert.match(check?.detail ?? '', /Voltaxic Shock permission remains/i);
  assert.equal(check?.sources.find(row => row.id === 'unique:unique:254@unversioned')?.present, false);
  assert.equal(JSON.stringify(build), before);
  assert.equal(interactionChecks(build)[0]?.state, 'condition-unconfirmed');
});

test('protected interaction store validates its version and filters malformed records', () => {
  assert.equal(protectedInteractionsKey, 'poe-companion.poe2.protected-interactions.v1');
  assert.deepEqual(readProtectedInteractions(null), { version: 1, interactions: [] });
  assert.deepEqual(readProtectedInteractions('{oops'), { version: 1, interactions: [] });
  const store = readProtectedInteractions(JSON.stringify({ version: 1, interactions: [
    { id: 'x', buildId: 'b', title: 'A', protectedAt: 4 }, { id: 7 },
  ] }));
  assert.deepEqual(store.interactions, [{ id: 'x', buildId: 'b', title: 'A', protectedAt: 4 }]);
});
