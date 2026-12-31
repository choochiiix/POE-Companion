import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { arch, cpus, platform, release, totalmem } from 'node:os';
import { performance } from 'node:perf_hooks';
import { parseCatalog } from '../crafting-engine/poe2/engine.ts';
import { compareAllWithProtection } from '../renderer/src/features/poe2/decisions/compare.ts';
import { resistanceRollThreshold } from '../renderer/src/features/poe2/decisions/roll-threshold.ts';
import { createDraft, minimumRoll, structuredSnapshot } from '../renderer/src/features/poe2/item-editor/item-bridge.ts';
import { rankEquipmentLife } from '../renderer/src/features/poe2/optimization/rank-equipment.ts';

const warmups = 5;
const samples = 30;
const checkOnly = process.argv.includes('--check');
const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const local = name => read('../renderer/public/poe2/' + name + '.json');
const build = read('../renderer/src/features/poe2/intelligence/doctor-supported-fixture.json');
const items = local('items/items');
const data = { items, tree: local('tree/tree'), characters: local('character/classes'), skills: local('skills/data') };
const catalog = parseCatalog(items);
const draftData = { catalog, uniques: items.uniques, augments: local('augments/index').entries };
const base = catalog.bases.find(row => row.name === 'Iron Ring');
const draft = createDraft(draftData, base.id, 82);
const ring = modifiers => structuredSnapshot(draftData, { ...draft, modifiers }).item;
const exact = ring([
  { id: 'IncreasedLife8', values: { base_maximum_life: 120 } },
  { id: 'Strength7', values: { additional_strength: 28 } },
  { id: 'ColdResist6', values: { 'base_cold_damage_resistance_%': 31 } },
]);
const goals = { life: 3069, fire: 75, cold: 75, lightning: 75 };
const encounter = { penalty: -30, enemy: 0 };
const rankBuild = structuredClone(build);
delete rankBuild.equipment['ring-one'];
const rankEncounter = { penalty: 0, enemy: 0 };
const lifeMod = minimumRoll(catalog.mods.find(row => row.id === 'IncreasedLife1'));
const replacement = ring([lifeMod]);
const candidate = (id, item) => ({ id, slot: 'ring-one', item });
const batches = [1, 10, 100].map(size =>
  Array.from({ length: size }, (_, index) => candidate(String(index), structuredClone(replacement))));
const fingerprint = () => createHash('sha256').update(JSON.stringify({
  build, data, exact, goals, encounter, rankBuild, rankEncounter, batches,
})).digest('hex');
const original = fingerprint();

const cases = [
  {
    name: 'select',
    run: () => compareAllWithProtection(build, exact, data, encounter, goals, true),
    verify(rows) {
      assert.deepEqual(rows.map(row => [row.slot, row.status, ...row.checks.map(check => check.value)]), [
        ['ring-one', 'miss', 3074, 40, 75, 40],
        ['ring-two', 'miss', 3074, 75, 71, 75],
      ]);
      for (const row of rows) assert.deepEqual(row.checks.map(check => check.before), [3068, 75, 75, 75]);
    },
  },
  {
    name: 'rolls',
    run: () => ['fire', 'cold', 'lightning', 'chaos'].map(key =>
      resistanceRollThreshold(build, exact, 'ring-two', key, data, encounter, goals, true)),
    verify(results) {
      const [fire, cold, lightning, chaos] = results;
      assert.deepEqual([fire, lightning, chaos], [undefined, undefined, undefined]);
      assert.equal(cold.threshold, 35);
      assert.deepEqual(cold.trials.map(row => [row.value, row.effective, row.status]), [
        [31, 71, 'miss'], [32, 72, 'miss'], [33, 73, 'miss'], [34, 74, 'miss'], [35, 75, 'met'],
      ]);
    },
  },
  ...batches.map(batch => ({
    name: 'rank-' + batch.length,
    run: () => rankEquipmentLife(rankBuild, data, batch, rankEncounter),
    verify(rows) {
      assert.deepEqual(rows, batch.map(({ id }, index) =>
        ({ id, index, status: 'ranked', rank: index + 1, life: 2902, delta: 11 })));
    },
  })),
];

// Separate negative controls keep the timed batch size equal to the number evaluated.
function checkControls() {
  const noCampaign = structuredClone(rankBuild);
  delete noCampaign.calculation.campaignRewards;
  const illegal = candidate('illegal', { ...replacement, requirements: { level: 999 } });
  const plain = candidate('plain', ring([]));
  const mixed = [illegal, plain, ...batches[0]];
  const before = structuredClone({ noCampaign, mixed });
  const [gain, zero, denied] = rankEquipmentLife(rankBuild, data, mixed, rankEncounter);
  assert.equal(gain.delta, 11);
  assert.deepEqual(zero, { id: 'plain', index: 1, status: 'ranked', rank: 2, life: 2891, delta: 0 });
  const [missing] = rankEquipmentLife(noCampaign, data, batches[0], rankEncounter);
  for (const [row, pattern] of [[denied, /equipment|requirement/i], [missing, /campaign|reward/i]]) {
    assert.equal(row.status, 'denied');
    assert.match(row.reasons.join(' '), pattern);
    assert.ok(!('rank' in row || 'delta' in row));
  }
  assert.deepEqual({ noCampaign, mixed }, before);
}

function summarize(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance = values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (values.length - 1);
  return { median, p95: sorted[Math.ceil(sorted.length * .95) - 1], min: sorted[0], max: sorted.at(-1), variance };
}

checkControls();
for (const entry of cases) entry.verify(entry.run());
console.log({ node: process.version, v8: process.versions.v8, os: [platform(), release(), arch()],
  cpu: cpus()[0].model, logical: cpus().length, memoryGiB: Math.round(totalmem() / 2 ** 30),
  bases: items.bases.length, uniques: items.uniques.length, fingerprint: original });
if (!checkOnly) {
  for (let i = 0; i < warmups; i++) for (const entry of cases) entry.verify(entry.run());
  const times = cases.map(() => []);
  // Rotate the starting case so each occupies every position equally often.
  for (let round = 0; round < samples; round++) {
    for (let offset = 0; offset < cases.length; offset++) {
      const index = (round + offset) % cases.length;
      const entry = cases[index];
      const start = performance.now();
      const result = entry.run();
      times[index].push(performance.now() - start);
      entry.verify(result);
    }
  }
  console.log({ warmups, samples, units: 'ms, sample variance in ms²' });
  console.table(cases.map(({ name }, index) => ({ name, ...summarize(times[index]) })));
}
assert.equal(fingerprint(), original, 'Serialized benchmark inputs changed');
console.log('All comparison and input checks passed.');
