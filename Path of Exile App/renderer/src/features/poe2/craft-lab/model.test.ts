import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createEngine, createItem, eligibleMods, modifierFamily, parseCatalog, SeededRng } from '../../../../../crafting-engine/poe2/engine.ts';
import { CraftSession, startWorkshop } from '../../../../../crafting-engine/poe2/session.ts';
import { actionIdentity, useWorkshop } from '../../../../../crafting-engine/poe2/workshop.ts';
import { budgetChance, MAX_RETAINED_SAMPLES, sampleLab, targetValue, wilson, type LabRequest } from './model.ts';
import { resolveScoutExperiment, scoutMatches, scoutReady } from './scout-experiment.ts';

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

test('outcome browser retains bounded distinct engine states with exact sample frequency and provenance', () => {
  const session = startWorkshop(engine, 85, 42, 'rare');
  const request = {
    item: session.item, action: 'exalted', omens: [], step: 0, seed: 7429, trials: 240,
    target: { statId, minimum: 0 },
  };
  const result = collect(request);
  assert.ok(result.examples.length > 1);
  assert.ok(result.examples.length <= MAX_RETAINED_SAMPLES);
  const seedStream = new SeededRng(request.seed);
  const full = Array.from({ length: request.trials }, (_, index) => {
    const seed = Math.floor(seedStream.next() * 4294967296);
    const applied = useWorkshop(engine, request.item, request.action, new SeededRng(seed), [], undefined, 1);
    assert.ok(applied.ok);
    return { trial: index + 1, seed, item: applied.item, value: targetValue(engine, applied.item, request.target) };
  });
  const keys = new Set<string>();
  for (const sample of result.examples) {
    const exact = full[sample.trial - 1]!;
    assert.equal(sample.seed, exact.seed);
    assert.deepEqual(sample.item, exact.item);
    const key = JSON.stringify(sample.item);
    assert.ok(!keys.has(key));
    keys.add(key);
    assert.equal(sample.frequency, full.filter(row => JSON.stringify(row.item) === key).length);
    if (sample.value !== undefined) {
      assert.equal(sample.valueFrequency, full.filter(row => row.value === sample.value).length);
    }
  }
  assert.equal(session.step, 0);
});

test('Scout request validates the exact natural base and all tier identities, and simulation requires the set', () => {
  const candidates = eligibleMods(engine, createItem(base, 85, 'rare')).map(row => row.mod);
  const chosen = [candidates[0]!, candidates.find(mod => modifierFamily(engine, mod) !== modifierFamily(engine, candidates[0]!))!];
  const plan = {
    baseId: base.id, baseName: base.name, itemLevel: 85,
    targets: chosen.map(mod => ({ id: mod.id, family: modifierFamily(engine, mod), side: mod.affixType as 'prefix' | 'suffix' })),
  };
  const resolved = resolveScoutExperiment(catalog, plan);
  assert.equal(scoutReady(resolved), true);
  const session = startWorkshop(engine, 85, 42);
  assert.equal(scoutMatches(resolved, session.item), true);
  assert.equal(scoutMatches(resolved, createItem(base, 84)), false);
  const invalid = resolveScoutExperiment(catalog, { ...plan, targets: [{ ...plan.targets[0]!, id: 'Missing-ID' }] });
  assert.equal(scoutReady(invalid), false);
  assert.match(invalid.targets[0]!.issue!, /absent/);
  const result = collect({
    item: session.item, action: 'transmutation', omens: [], step: 0, seed: 42, trials: 20,
    target: { statId: '', minimum: 0 }, requiredModIds: chosen.map(mod => mod.id),
  });
  assert.equal(result.counts['Target met'], 0);
  assert.equal(result.counts['Target set unmet'], 20);
  assert.ok(result.examples.every(row => (row.matchedModIds?.length ?? 0) <= 1));
  assert.equal(session.step, 0);
});
