import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { createEngine, parseCatalog, withWorkshopTargets } from '../crafting-engine/poe2/engine.ts';
import { inspectPool } from '../crafting-engine/poe2/pool-inspection.ts';
import { recipeFromSession } from '../crafting-engine/poe2/recipe.ts';
import { simulateRecipe } from '../crafting-engine/poe2/recipe-simulation.ts';
import { startWorkshop } from '../crafting-engine/poe2/session.ts';
import { choose, reveal, reroll } from '../crafting-engine/poe2/workshop.ts';
import { makeLibrary, searchLibrary } from '../renderer/src/features/poe2/workshop-model.ts';

const artifact = 'docs/POE2-WORKSHOP-PERFORMANCE.json';
const sha = value => createHash('sha256').update(value).digest('hex');
const inputs = ['items/items', 'crafting/targets', 'currency/catalog', 'augments/index']
  .map(path => 'renderer/public/poe2/' + path + '.json');
const files = [
  ...inputs,
  'scripts/poe2-workshop-performance.mjs',
  'renderer/src/features/poe2/workshop-model.ts',
  ...readdirSync('crafting-engine/poe2').filter(name => name.endsWith('.ts')).sort()
    .map(name => 'crafting-engine/poe2/' + name),
];
const fingerprint = sha(JSON.stringify(files.map(path =>
  [path, sha(readFileSync(path, 'utf8').replaceAll('\r\n', '\n'))])));
const timings = {};
const workloads = {};

function measure(name, size, repetitions, run) {
  const durations = [];
  const digests = new Set();
  for (let i = 0; i < repetitions; i++) {
    const begin = performance.now();
    const result = run();
    durations.push((performance.now() - begin) / size);
    digests.add(sha(JSON.stringify(result)));
  }
  assert.equal(digests.size, 1, 'Non-repeatable workload ' + name);
  const values = durations.sort((a, b) => a - b).map(ms => Number(ms.toFixed(6)));
  workloads[name] = { operationsPerSample: size, samples: repetitions, resultSha256: [...digests][0] };
  timings[name] = values;
}

let catalog, library, engine;
measure('localCatalogStartup', 1, 5, () => {
  const [items, targets, currency, augments] = inputs.map(path => JSON.parse(readFileSync(path, 'utf8')));
  catalog = withWorkshopTargets(parseCatalog(items), targets);
  library = makeLibrary(currency, augments.entries);
  engine = createEngine(catalog, catalog.bases.find(base => base.name === 'Rawhide Belt'));
  return [catalog.bases.length, engine.mods.length, library.rows.map(row => row.id)];
});
const queries = ['echoes abyssal', 'Greater Rune', 'exalted', 'perfect haste', 'flask',
  '  preserVED    collarbone ', 'bonded', 'Soul core', 'fracturing', 'no-such-identity'];
const search = () => queries.map(q => searchLibrary(library, q).map(row => row.id));
const first = search();
assert.ok(first[0].length === 1 && first[5].length === 1 && !first.at(-1).length);
measure('searchLibrary', queries.length, 100, search);

const base = (level, rarity = 'normal') => startWorkshop(engine, level, 42, rarity);
const play = (session, key, selection) => {
  const result = session.apply(key, selection);
  assert.ok(result.ok, result.reason);
};
const rare = startWorkshop(engine, 85, 1, 'rare');
const checkpoint = rare.item;
play(rare, 'exalted');
const states = [
  [base(64).item, 'transmutation', []], [base(65).item, 'transmutation', []],
  [checkpoint, 'exalted', []], [rare.item, 'exalted', []],
  [checkpoint, 'exalted', ['Omen of Sinistral Exaltation']],
  [{ ...checkpoint, special: { corrupted: true } }, 'exalted', []],
  [checkpoint, 'Preserved Collarbone', []],
];
const pools = () => states.map(args => {
  const result = inspectPool(engine, ...args);
  return result.rows.filter(record => !record.blocked).map(record => record.mod.id);
});
const counts = pools().map(ids => ids.length);
assert.deepEqual(counts.slice(0, 2), [111, 113]);
assert.ok(counts[2] > counts[3] && counts[4] !== counts[2] && !counts[5] && counts[6] > 0,
  'State-sensitive pool counts ' + counts.join(', '));
measure('inspectPool', states.length, 100, pools);
rare.undo();
assert.deepEqual(rare.item, checkpoint);

const session = base(85, 'rare');
session.toggleOmen('Omen of Abyssal Echoes');
play(session, 'Preserved Collarbone');
play(session, reveal);
play(session, reroll);
play(session, choose, session.item.pending.options[0].id);
const recipe = recipeFromSession({ session, engine, seed: 42, initialRarity: 'rare' },
  { name: 'Well benchmark', anyTier: false, anyTarget: false, targets: [] });
measure('simulate500', 1, 5, () => {
  const result = simulateRecipe(catalog, recipe, 500);
  assert.equal(result.trials.length, 500);
  assert.ok(result.completed && result.unavailable && !result.rejected);
  assert.deepEqual(result.trials[0].spent, session.spentById);
  return result;
});

const model = {
  schemaVersion: 1, fingerprint, workloads, counts, rows: library.rows.length,
  units: 'Milliseconds per operation, sorted. Each simulate500 operation repeats the full 500-trial batch.',
  method: 'Warm filesystem, fresh JSON parse, library and belt engine on each startup. Ten searches and seven states per pass including a balanced seed 1 Rare. Seed 42 with Echoes and exact-choice replay. Digest comparison excludes timing.',
};
const report = { ...model, node: process.version, platform: process.platform, timings };
function validate(record) {
  const { timings: samples, node, platform, ...evidence } = record;
  assert.deepEqual(evidence, model, 'Stale Workshop benchmark. Regenerate the performance report.');
  assert.ok(node && platform);
  assert.deepEqual(Object.keys(samples), Object.keys(workloads));
  for (const [name, workload] of Object.entries(workloads)) {
    assert.equal(samples[name].length, workload.samples);
    assert.ok(samples[name].every((ms, i, all) =>
      Number.isFinite(ms) && ms > 0 && (!i || ms >= all[i - 1])));
  }
}
validate(report);
if (process.argv.includes('--check')) validate(JSON.parse(readFileSync(artifact, 'utf8')));
else writeFileSync(artifact, JSON.stringify(report, null, 2) + '\n');
for (const [name, samples] of Object.entries(timings)) {
  const quantile = q => samples[Math.ceil(samples.length * q) - 1];
  console.log(name, 'median', quantile(0.5), 'p95', quantile(0.95), 'ms');
}
