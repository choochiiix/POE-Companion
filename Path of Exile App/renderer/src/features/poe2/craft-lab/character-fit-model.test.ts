import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createEngine, parseCatalog, SeededRng } from '../../../../../crafting-engine/poe2/engine.ts';
import { CraftSession } from '../../../../../crafting-engine/poe2/session.ts';
import { recipeFromSession } from '../../../../../crafting-engine/poe2/recipe.ts';
import { simulateRecipe } from '../../../../../crafting-engine/poe2/recipe-simulation.ts';
import { createDraft, minimumRoll, resolveDraft } from '../item-editor/item-bridge.ts';
import { crossing, fitTrialIndices, prepareCharacterFit, summarizeFit, type FitRequest } from './character-fit-model.ts';

const read = (path: string) => JSON.parse(readFileSync(new URL('../../../../public/poe2/' + path, import.meta.url), 'utf8'));
const items = read('items/items.json');
const catalog = parseCatalog(items);
const itemData = { catalog, uniques: items.uniques, augments: read('augments/index.json').entries };
const data = { tree: read('tree/tree.json'), skills: read('skills/data.json'), items,
  characters: read('character/classes.json') };
const build = JSON.parse(readFileSync(new URL('../intelligence/doctor-supported-fixture.json', import.meta.url), 'utf8'));
delete build.equipment['ring-one'];

function recipeResults() {
  const base = catalog.bases.find(row => row.name === 'Iron Ring')!;
  const engine = createEngine(catalog, base);
  const draft = createDraft(itemData, base.id, 82);
  const life = minimumRoll(catalog.mods.find(row => row.id === 'IncreasedLife1')!);
  const { item } = resolveDraft(itemData, { ...draft, modifiers: [life] });
  const session = new CraftSession(engine, item, new SeededRng(42));
  assert.ok(session.apply('divine').ok);
  const recipe = recipeFromSession({ session, engine, reference: item, seed: 42, initialRarity: 'rare' },
    { name: 'Ring Life reroll', anyTier: false, anyTarget: false, targets: [] });
  const result = simulateRecipe(catalog, recipe, 4);
  return { recipe, result };
}

test('recorded sample selection is bounded, independent of success, and goal crossings classify both directions', () => {
  assert.deepEqual(fitTrialIndices(10, 4), [1, 3, 6, 8]);
  assert.deepEqual(fitTrialIndices(3, 40), [0, 1, 2]);
  assert.throws(() => fitTrialIndices(500, 41), /40/);
  assert.equal(crossing(100, 101, 101), 'Crossed upward');
  assert.equal(crossing(101, 100, 101), 'Fell below');
  assert.equal(crossing(101, 101, 101), 'Still met');
  assert.equal(crossing(100, 99, 101), 'Still below');
});

test('replays actual recipe seeds, compares exact handoff Life independently and preserves active build', () => {
  const { recipe, result } = recipeResults();
  const original = structuredClone(build);
  const request: FitRequest = {
    catalog, itemData, recipe, result, build, data, encounter: { penalty: 0, enemy: 0 },
    slot: 'ring-one', metric: 'resources.life', goal: 2895, count: 4,
  };
  const run = prepareCharacterFit(request);
  const rows = run.indices.map(index => run.sample(index));
  const summary = summarizeFit(rows);
  assert.equal(run.baseline, 2891);
  assert.equal(summary.comparable.length, 4, JSON.stringify(summary.excluded));
  assert.equal(summary.counts['Crossed upward'], 4);
  assert.ok(summary.comparable.every(row => row.value > run.baseline && row.delta === row.value - run.baseline));
  assert.deepEqual(build, original);
  const invalidSlot = prepareCharacterFit({ ...request, slot: 'helmet' });
  const excluded = invalidSlot.sample(0);
  assert.equal(excluded.status, 'excluded');
  if (excluded.status === 'excluded') assert.equal(excluded.exclusion, 'Slot mismatch');
});

test('replay mismatch and unknown baseline metric gates do not manufacture character values', () => {
  const { recipe, result } = recipeResults();
  const request: FitRequest = {
    catalog, itemData, recipe, result, build, data, encounter: { penalty: 0, enemy: 0 },
    slot: 'ring-one', metric: 'resources.life', goal: 2895, count: 4,
  };
  const changed = { ...result, trials: [{ ...result.trials[0]!, spent: {} }, ...result.trials.slice(1)] };
  const row = prepareCharacterFit({ ...request, result: changed }).sample(0);
  assert.equal(row.status, 'excluded');
  if (row.status === 'excluded') assert.equal(row.exclusion, 'Replay mismatch');
  assert.ok(!('delta' in row));
  const unverified = structuredClone(build);
  delete unverified.tree;
  assert.throws(() => prepareCharacterFit({ ...request, build: unverified }), /baseline outside.*passive/i);
});
