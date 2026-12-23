import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createEngine, parseCatalog, SeededRng } from '../../../../../crafting-engine/poe2/engine.ts';
import { CraftSession, startWorkshop } from '../../../../../crafting-engine/poe2/session.ts';
import { actionIdentity } from '../../../../../crafting-engine/poe2/workshop.ts';
import { createDesign, editDesignStep, parseDesign, runDesign, setExactDesignTargets, updateDesign } from './recipe-model.ts';
import type { SessionState } from '../workshop-model.ts';

const catalog = parseCatalog(JSON.parse(readFileSync('renderer/public/poe2/items/items.json', 'utf8')));
const base = catalog.bases.find(row => row.name === 'Rawhide Belt')!;
const engine = createEngine(catalog, base);
const source = (): SessionState => ({
  id: 'source', label: 'Rawhide Belt', engine, session: startWorkshop(engine, 85, 42),
  initialRarity: 'normal', seed: 42,
});
const step = (action: string) => ({ currency: actionIdentity(action)! });

test('designer round-trip preserves the actual engine outcomes and original Workshop state', () => {
  const original = source();
  let design = createDesign(catalog, original);
  design = editDesignStep(catalog, design, step('transmutation'));
  design = editDesignStep(catalog, design, step('regal'));
  const loaded = parseDesign(catalog, JSON.stringify(design));
  const result = runDesign(catalog, loaded);
  assert.equal(result.run.stop, undefined);
  assert.equal(result.run.session.step, 2);
  assert.deepEqual(result.run.session.item, runDesign(catalog, loaded).run.session.item);
  const expected = new CraftSession(engine, original.session.item, new SeededRng(original.seed));
  assert.ok(expected.apply('transmutation').ok);
  assert.ok(expected.apply('regal').ok);
  assert.deepEqual(result.run.session.item, expected.item);
  assert.deepEqual(result.run.session.history, expected.history);
  assert.equal(original.session.step, 0);
  assert.equal(original.session.item.rarity, 'normal');
});

test('target-stop rewinds to first successful step, preserving RNG and actual spending', () => {
  const original = source();
  let design = createDesign(catalog, original);
  design = editDesignStep(catalog, design, step('transmutation'));
  const oneStep = runDesign(catalog, design);
  const first = oneStep.run.session.item.modifiers[0]!;
  const [statId, minimum] = Object.entries(first.values)[0]!;
  design = editDesignStep(catalog, design, step('regal'));
  design = editDesignStep(catalog, design, step('divine'), 2);
  design = updateDesign(catalog, design, { targets: [{ modId: first.id, statId, minimum, priority: 'Required' }], anyTier: false }, true);
  const result = runDesign(catalog, design);
  assert.equal(result.stoppedForTarget, true);
  assert.equal(result.targetMet, true);
  assert.equal(result.hitStep, 1);
  assert.equal(result.run.session.step, 1);
  assert.deepEqual(result.run.session.item, oneStep.run.session.item);
  assert.deepEqual(result.run.session.spentById, oneStep.run.session.spentById);
  assert.equal(result.run.session.checkpoint().rng.next(), oneStep.run.session.checkpoint().rng.next());
});

test('invalid action and plan limits are explicit, valid step rejection retains prior results', () => {
  const original = source();
  let design = createDesign(catalog, original);
  assert.throws(() => editDesignStep(catalog, design, { currency: 'unknown' }), /invalid/i);
  assert.throws(() => editDesignStep(catalog, design, step('transmutation'), 25), /24-step/);
  assert.throws(() => updateDesign(catalog, design, {}, true), /required target/);
  design = editDesignStep(catalog, design, step('transmutation'), 2);
  const result = runDesign(catalog, design);
  assert.equal(result.run.stop?.kind, 'rejected');
  assert.equal(result.run.session.step, 1);
  assert.equal(result.run.session.item.rarity, 'magic');
});

test('Scout exact modifier conditions round trip without a numeric threshold and stop the recipe on first match', () => {
  const original = source();
  let design = editDesignStep(catalog, createDesign(catalog, original), step('transmutation'));
  const first = runDesign(catalog, design);
  const id = first.run.session.item.modifiers[0]!.id;
  design = editDesignStep(catalog, design, step('regal'));
  design = setExactDesignTargets(catalog, design, [id]);
  const loaded = parseDesign(catalog, JSON.stringify(design));
  const result = runDesign(catalog, loaded);
  assert.deepEqual(loaded.requiredModIds, [id]);
  assert.equal(result.hitStep, 1);
  assert.equal(result.stoppedForTarget, true);
  assert.equal(result.targetMet, true);
  assert.equal(result.run.session.step, 1);
  assert.deepEqual(result.run.session.item, first.run.session.item);
  assert.throws(() => setExactDesignTargets(catalog, design, ['Missing-ID']), /unavailable/);
  assert.equal(original.session.step, 0);
});
