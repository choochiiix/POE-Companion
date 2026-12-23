import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createEngine, parseCatalog, SeededRng } from '../../../../../crafting-engine/poe2/engine.ts';
import { CraftSession, startWorkshop } from '../../../../../crafting-engine/poe2/session.ts';
import { actionIdentity } from '../../../../../crafting-engine/poe2/workshop.ts';
import { budgetChance, sampleLab, wilson, type LabRequest } from './model.ts';

const catalog = parseCatalog(JSON.parse(readFileSync('renderer/public/poe2/items/items.json', 'utf8')));
const base = catalog.bases.find(row => row.name === 'Rawhide Belt')!;
const engine = createEngine(catalog, base);
const statId = 'base_maximum_life';

function collect(request: LabRequest) {
  const batch = sampleLab(engine, request);
  while (batch.completed < request.trials) batch.next();
  return batch.finish();
}

test('samples are repeatable, use actual engine outcomes, and preserve the Workshop stream', () => {
  const session = startWorkshop(engine, 85, 42, 'rare');
  session.toggleOmen('Omen of Greater Exaltation');
  const request = {
    item: session.item, action: 'exalted', omens: session.activeOmens, step: session.step,
    seed: 9701, trials: 40, target: { statId, minimum: 60 },
  };
  const initial = session.checkpoint();
  const result = collect(request);
  assert.deepEqual(result, collect(request));
  assert.equal(Object.values(result.counts).reduce((sum, n) => sum + n, 0), 40);
  assert.equal(result.counts.Rejected, 0);
  assert.ok(result.resources.some(entry => entry.id === actionIdentity('exalted') && entry.amount === 1));
  assert.ok(result.resources.some(entry => entry.id === actionIdentity('Omen of Greater Exaltation') && entry.amount === 1));
  for (const example of result.examples) {
    const replay = new CraftSession(engine, initial.item, new SeededRng(example.seed));
    replay.toggleOmen('Omen of Greater Exaltation');
    const outcome = replay.apply('exalted');
    assert.ok(outcome.ok);
    assert.deepEqual(example.item, outcome.item);
  }
  assert.deepEqual(session.item, initial.item);
  assert.deepEqual(session.activeOmens, initial.activeOmens);
  assert.equal(session.step, 0);
  const unchanged = session.checkpoint();
  assert.equal(initial.rng.next(), unchanged.rng.next());
});

test('pending choices are counted separately and no finished success is manufactured', () => {
  const session = startWorkshop(engine, 85, 42, 'rare');
  const result = collect({
    item: session.item, action: 'Preserved Collarbone', omens: [], step: 0, trials: 8, seed: 123,
    target: { statId, minimum: 0 },
  });
  assert.equal(result.counts['Pending decision'], 8);
  assert.equal(result.probability, 0);
  assert.deepEqual(result.distribution, []);
  assert.ok(result.examples[0]?.item.pending);
});

test('unsupported actions cannot be sampled; budget and interval endpoints behave', () => {
  const session = startWorkshop(engine, 85, 42);
  assert.throws(() => collect({
    item: session.item, action: 'unknown', omens: [], step: 0, trials: 8, seed: 123,
    target: { statId, minimum: 0 },
  }), /unknown/i);
  assert.equal(budgetChance(0.2, 0), 0);
  assert.equal(budgetChance(1, 8), 1);
  assert.ok(Math.abs(budgetChance(0.2, 2) - 0.36) < 1e-10);
  assert.ok(wilson(0, 100)[1] > 0);
  assert.ok(wilson(100, 100)[0] < 1);
});
