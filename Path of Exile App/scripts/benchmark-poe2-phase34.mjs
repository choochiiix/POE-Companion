import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { evaluateBuild, evaluateBuildMetricEligibility } from '../renderer/src/features/poe2/evaluation.ts';
import { indexTree } from '../renderer/src/features/poe2/tree-model.ts';

const read = name => JSON.parse(readFileSync(new URL('../' + name, import.meta.url)));
const fixture = read('calculation-engine/poe2/validation/reference-driven/phase33-melee-support-inputs.json').fixtures[0].companionBuild;
const paths = { characters: 'character/classes', items: 'items/items', skills: 'skills/data', tree: 'tree/tree' };
const load = () => Object.fromEntries(Object.entries(paths).map(([key, path]) =>
  [key, read('renderer/public/poe2/' + path + '.json')]));
const samples = [];
function measure(name, fn, count, warmup, size = 1) {
  for (let i = 0; i < warmup; i++) fn(i);
  const before = process.memoryUsage().heapUsed;
  const times = [];
  for (let i = 0; i < count; i++) {
    const start = performance.now();
    fn(i);
    times.push(performance.now() - start);
  }
  const heapDelta = process.memoryUsage().heapUsed - before;
  times.sort((a,b) => a-b);
  const quantile = p => +times[Math.ceil(count * p) - 1].toFixed(4);
  samples.push({ name, count, warmup, size, medianMs: quantile(.5), p95Ms: quantile(.95),
    perSecond: +(1000 * count * size / times.reduce((a,b) => a+b, 0)).toFixed(2), heapDelta });
}
let data;
measure('cold catalog load', () => { data = load(); }, 3, 0);
const ids = new Set([data.tree.classStartNodeIds[fixture.className], ...fixture.tree.allocatedNodeIds]);
const registry = () => indexTree(data.tree, fixture.className, ids);
measure('first legality registry', registry, 1, 0);
measure('warm legality registry', registry, 40, 5);
const full = indexTree(data.tree, fixture.className);
for (const id of ids) assert.deepEqual(registry().get(id),full.get(id));
const evaluate = (build, source = data) => evaluateBuild(build, source);
const candidates = Array.from({ length: 16 }, (_, i) => ({ ...fixture, level: fixture.level + i }));
measure('first build', () => evaluate(fixture), 1, 0);
measure('repeated build', () => evaluate(fixture), 100, 10);
measure('changed level', i => evaluate(candidates[i % candidates.length]), 100, 10);
measure('legal candidates', () => candidates.forEach(row => evaluate(row)), 12, 2, candidates.length);
const fresh = load();
const digest = createHash('sha256');
const fullDigest = createHash('sha256');
for (const row of candidates) {
  const result = evaluate(row);
  assert.equal(evaluateBuildMetricEligibility(result, 'offence.dps').status, 'eligible');
  assert.deepEqual(result, evaluate(row, fresh));
  fullDigest.update(JSON.stringify(result));
  // The pre-change input had neither the post-hit break term nor component coordinates.
  // Compare every pre-existing field, including all results and diagnostics.
  const comparison = structuredClone(result);
  delete comparison.input.armourBreak;
  delete comparison.input.componentSelections;
  digest.update(JSON.stringify(comparison));
}
const changed = [
  ['quality', b => { b.poe2Skills[0].quality = 20; }],
  ['supports', b => { b.poe2Skills[0].supports = []; }],
  ['passives', b => { b.tree.allocatedNodeIds.push('absent'); }],
  ['weapon set', b => { b.weaponSet = 2; }],
  ['equipment', b => { b.weaponSets['1'] = {}; }],
  ['encounter', b => { b.calculation.enemy.enemyEvasion = 0; }],
];
for (const [name, change] of changed) {
  const build = structuredClone(fixture);
  change(build);
  assert.deepEqual(evaluate(build), evaluate(structuredClone(build),fresh), name);
}
const changedSource = structuredClone(data);
changedSource.skills.snapshotVersion += '-drift';
changedSource.skills.gems = changedSource.skills.gems.filter(g => g.id !== fixture.poe2Skills[0].skillId);
assert.notEqual(evaluateBuildMetricEligibility(evaluate(fixture,changedSource),'offence.dps').status,'eligible');
assert.deepEqual(evaluate(fixture),evaluate(fixture,fresh));
console.log(JSON.stringify({ node: process.version, platform: process.platform, samples,
  compared: [...changed.map(([name]) => name),'changed source version and missing gem','restored catalog'],
  maxRSSKiB: process.resourceUsage().maxRSS, digest: digest.digest('hex'),
  fullDigest: fullDigest.digest('hex') }, null, 2));
