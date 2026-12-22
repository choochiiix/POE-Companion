import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createEngine, createItem, parseCatalog, SeededRng } from '../poe2/engine.ts';
import { CraftSession } from '../poe2/session.ts';
import { simulateRecipe, recipeTrialSeed, MAX_RECIPE_STEPS, MAX_RECIPE_TARGETS, MAX_RECIPE_TRIALS, type SimulationRecipe } from '../poe2/recipe-simulation.ts';

const mod = (id: string, side: string, stat: string) => ({ id, name: id, text: id, domain: 'item', affixType: side,
  groups: side === 'prefix' ? ['life-family'] : [id], tags: [], requiredLevel: 1,
  spawnWeights: [{ tag: 'ring', weight: 1 }], levelRange: { min: 1, max: 1 }, tier: '1',
  stats: [{ id: stat, min: 10, max: 10 }], sourceRecord: {} });
const catalog = parseCatalog({ game: 'poe2', patch: 'test', bases: [{ id: 'ring', name: 'Ring', baseType: 'Ring',
  itemClass: 'Ring', category: 'Ring', rarity: 'normal', tags: ['ring'], level: 1, dropLevel: 1,
  requirements: {}, allowedSlots: ['ring-one', 'ring-two'], baseStats: {}, implicit: [], explicit: [],
  modPool: ['life1', 'life2', 'mana'], icon: null, source: {} }],
  mods: [mod('life1', 'prefix', 'life'), mod('life2', 'prefix', 'life'), mod('mana', 'suffix', 'mana')] });
const target = { modId: 'life1', statId: 'life', minimum: 10, priority: 'Required' as const };
const recipe: SimulationRecipe = { patch: 'test', baseId: 'ring', itemLevel: 50, seed: 31,
  steps: [{ currency: 'transmutation' }], targets: [target] };

test('seeded samples replay the canonical session without mutating inputs or another RNG', () => {
  const snapshot = structuredClone({ catalog, recipe });
  const external = new SeededRng(123), expected = external.clone();
  const result = simulateRecipe(catalog, recipe, 25);
  assert.deepEqual(result, simulateRecipe(catalog, recipe, 25));
  assert.equal(result.model, 'uniform-eligible-id');
  for (const trial of result.trials) {
    const session = new CraftSession(createEngine(catalog, catalog.bases[0]!), createItem(catalog.bases[0]!, 50), new SeededRng(trial.seed));
    assert.equal(session.apply('transmutation').ok, true);
    assert.equal(trial.success, session.item.modifiers.some(row => row.id === 'life1' && row.values.life! >= 10));
    assert.deepEqual(trial.spent, session.spent);
  }
  assert.equal(external.next(), expected.next());
  assert.deepEqual({ catalog, recipe }, snapshot);
});

test('required targets honor any/all and any-tier semantics', () => {
  const targets = [target, { modId: 'mana', statId: 'mana', minimum: 10, priority: 'Required' as const }];
  const all = simulateRecipe(catalog, { ...recipe, targets }, 50);
  const any = simulateRecipe(catalog, { ...recipe, targets, anyTarget: true }, 50);
  const tier = simulateRecipe(catalog, { ...recipe, anyTier: true }, 50);
  assert.equal(all.successes, 0);
  assert.ok(any.successes > all.successes);
  assert.ok(tier.successes > simulateRecipe(catalog, recipe, 50).successes);
  assert.equal(any.successes, any.trials.filter(row => row.success).length);
});

test('preferred targets are counted separately and require all preferred targets', () => {
  const preferred = { modId: 'mana', statId: 'mana', minimum: 10, priority: 'Preferred' as const };
  const result = simulateRecipe(catalog, { ...recipe, targets: [target, preferred] }, 50);
  assert.ok(result.preferred > 0);
  assert.ok(result.trials.some(row => row.preferred && !row.success));
  assert.equal(result.preferred, result.trials.filter(row => row.preferred).length);
});
test('rejections and consumed omens count only successful operations across all trials', () => {
  const result = simulateRecipe(catalog, { ...recipe, anyTier: true, steps: [
    { currency: 'transmutation' }, { currency: 'regal', omen: 'Omen of Sinistral Coronation' },
  ] }, 100);
  assert.ok(result.rejected > 0 && result.rejected < 100);
  const accepted = 100 - result.rejected;
  assert.equal(result.meanSpend.transmutation, 1);
  assert.equal(result.meanSpend.regal, accepted / 100);
  assert.equal(result.meanSpend['Omen of Sinistral Coronation'], accepted / 100);
  for (const row of result.trials) {
    if (row.rejection) {
      assert.equal(row.rejection.step, 1);
      assert.ok(row.rejection.reason);
      assert.equal(row.success, false);
      assert.equal(row.spent.regal, undefined);
      assert.equal(row.spent['Omen of Sinistral Coronation'], undefined);
    } else assert.equal(row.spent['Omen of Sinistral Coronation'], 1);
  }
  const denied = simulateRecipe(catalog, { ...recipe, steps: [{ currency: 'regal' }] }, 5);
  assert.equal(denied.rejected, 5);
  assert.deepEqual(denied.meanSpend, { regal: 0 });
  assert.equal(denied.successes, 0);
});

test('pinned Iron Ring reproduces the Workshop seed and target cases', () => {
  const pinned = parseCatalog(JSON.parse(readFileSync(new URL('../../renderer/public/poe2/items/items.json', import.meta.url), 'utf8')));
  const ring = pinned.bases.find(row => row.name === 'Iron Ring')!;
  const mana = { modId: 'ManaRegeneration4', statId: 'mana_regeneration_rate_+%', minimum: 40, priority: 'Required' as const };
  const lightning = { modId: 'AddedLightningDamage6', statId: 'attack_maximum_added_lightning_damage', minimum: 20, priority: 'Required' as const };
  const scenario: SimulationRecipe = { patch: pinned.patch, baseId: ring.id, itemLevel: 82, seed: 42,
    steps: [{ currency: 'transmutation' }, { currency: 'augmentation' }], targets: [mana] };
  const full = simulateRecipe(pinned, scenario, 500);
  assert.equal(full.successes, 5);
  assert.equal(full.rejected, 0);
  assert.deepEqual(full.meanSpend, { transmutation: 1, augmentation: 1 });
  const rejected = simulateRecipe(pinned, { ...scenario, steps: [...scenario.steps, { currency: 'augmentation' }] }, 500);
  assert.equal(rejected.rejected, 500);
  assert.equal(rejected.meanSpend.augmentation, 1);
  const result = simulateRecipe(pinned, scenario, 2);
  assert.deepEqual(result.trials.map(row => row.seed), [42, 2654435803]);
  assert.equal(result.successes, 1);
  assert.equal(simulateRecipe(pinned, { ...scenario, targets: [mana, lightning], anyTarget: true }, 2).successes, 2);
  assert.equal(simulateRecipe(pinned, { ...scenario, targets: [mana, lightning] }, 2).successes, 0);
  const stopped = simulateRecipe(pinned, { ...scenario, steps: [...scenario.steps, { currency: 'augmentation' }] }, 2);
  assert.equal(stopped.rejected, 2);
  assert.equal(stopped.meanSpend.augmentation, 1);
  assert.equal(stopped.successes, 0);
  const omen = simulateRecipe(pinned, { ...scenario, steps: [{ currency: 'transmutation' },
    { currency: 'perfect-regal', omen: 'Omen of Sinistral Coronation' }] }, 1);
  assert.equal(omen.rejected, 0);
  assert.equal(omen.meanSpend['Omen of Sinistral Coronation'], 1);
});
test('Alchemy pool exhaustion rejects only that trial and includes zero spend in the mean', () => {
  const mods = [
    ['p1', 'prefix', ['a']], ['p2', 'prefix', ['b']], ['p3', 'prefix', ['c']],
    ['s1', 'suffix', ['d']], ['blocker', 'suffix', ['a', 'b']],
  ].map(([id, affixType, groups]) => ({ id, name: id, text: id, domain: 'item', affixType, groups,
    tags: [], requiredLevel: 1, spawnWeights: [{ tag: 'ring', weight: 1 }],
    levelRange: { min: 1, max: 1 }, tier: '1', stats: [{ id: 'life', min: 10, max: 10 }], sourceRecord: {} }));
  const overlap = parseCatalog({ game: 'poe2', patch: 'test', bases: [{ id: 'ring', name: 'Ring',
    baseType: 'Ring', itemClass: 'Ring', category: 'Ring', rarity: 'normal', tags: ['ring'], level: 1,
    dropLevel: 1, requirements: {}, allowedSlots: ['ring-one'], baseStats: {}, implicit: [], explicit: [],
    modPool: mods.map(row => row.id), icon: null, source: {} }], mods });
  const scenario: SimulationRecipe = { ...recipe, seed: 42, steps: [{ currency: 'alchemy' }],
    targets: [{ modId: 'p1', statId: 'life', minimum: 10, priority: 'Required' }] };
  const result = simulateRecipe(overlap, scenario, 25);
  assert.equal(result.trials.length, 25);
  assert.equal(result.rejected, 10);
  assert.equal(result.meanSpend.alchemy, 15 / 25);
  assert.equal(result.trials.filter(row => !row.rejection).length, 15);
  for (const trial of result.trials.filter(row => row.rejection)) {
    assert.equal(trial.rejection?.step, 0);
    assert.match(trial.rejection!.reason, /could not complete four eligible affixes/);
    assert.equal(trial.success, false);
    assert.deepEqual(trial.spent, {});
  }
  const afterPriorSpend = simulateRecipe(overlap, { ...scenario, steps: [
    { currency: 'transmutation' }, { currency: 'alchemy' },
  ] }, 25);
  assert.ok(afterPriorSpend.rejected > 0);
  assert.ok(afterPriorSpend.trials.filter(row => row.rejection).every(row =>
    row.rejection?.step === 1 && row.spent.transmutation === 1 && row.spent.alchemy === undefined));
});

test('unexpected session errors still escape the simulator', () => {
  const original = CraftSession.prototype.apply;
  try {
    CraftSession.prototype.apply = () => { throw new Error('Unexpected engine failure'); };
    assert.throws(() => simulateRecipe(catalog, { ...recipe, steps: [{ currency: 'alchemy' }] }, 1), /Unexpected engine failure/);
    CraftSession.prototype.apply = () => { throw new Error('The selected base could not complete four eligible affixes.'); };
    assert.throws(() => simulateRecipe(catalog, recipe, 1), /could not complete four/);
    assert.throws(() => simulateRecipe(catalog, { ...recipe, steps: [
      { currency: 'alchemy', omen: 'Omen of Sinistral Alchemy' },
    ] }, 1), /could not complete four/);
  } finally { CraftSession.prototype.apply = original; }
});
test('bounds and validates recipe inputs before sampling', () => {
  for (const n of [0, -1, 1.5, MAX_RECIPE_TRIALS + 1, NaN]) assert.throws(() => simulateRecipe(catalog, recipe, n));
  assert.throws(() => simulateRecipe(catalog, { ...recipe, steps: Array(MAX_RECIPE_STEPS + 1).fill({ currency: 'transmutation' }) }, 1));
  assert.throws(() => simulateRecipe(catalog, { ...recipe, targets: Array(MAX_RECIPE_TARGETS + 1).fill(target) }, 1));
  for (const invalid of [
    { ...recipe, seed: -1 }, { ...recipe, itemLevel: 101 }, { ...recipe, patch: 'other' },
    { ...recipe, baseId: 'missing' }, { ...recipe, targets: [] },
    { ...recipe, targets: [{ ...target, minimum: Infinity }] },
    { ...recipe, targets: [{ ...target, statId: 'missing' }] },
    { ...recipe, steps: [{ currency: 'unknown' }] },
    { ...recipe, steps: [{ currency: 'transmutation', omen: 'Omen of Sinistral Coronation' }] },
  ]) assert.throws(() => simulateRecipe(catalog, invalid, 1));
  assert.equal(simulateRecipe(catalog, { ...recipe, steps: [] }, 1).trials.length, 1);
});

test('chunk seeds reproduce a single bounded simulation', () => {
  const whole = simulateRecipe(catalog, recipe, 25);
  const chunks = [[0, 1], [1, 10], [11, 10], [21, 4]].flatMap(([start, count]) =>
    simulateRecipe(catalog, { ...recipe, seed: recipeTrialSeed(recipe.seed, start!) }, count!).trials);
  assert.deepEqual(chunks, whole.trials);
});
