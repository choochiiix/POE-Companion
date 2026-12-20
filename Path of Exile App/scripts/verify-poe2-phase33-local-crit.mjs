import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { evaluateBuild, evaluateBuildMetricEligibility } from '../renderer/src/features/poe2/evaluation.ts';
const ref = new URL('../calculation-engine/poe2/validation/reference-driven/', import.meta.url);
const read = p => readFileSync(new URL(p, ref));
const json = p => JSON.parse(read(p));
const hash = v => createHash('sha256').update(v).digest('hex');
const canonical = v => Array.isArray(v) ? v.map(canonical)
  : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, canonical(v[k])])) : v;
const inputs = json('phase33-local-crit-inputs.json'), capture = json('phase33-local-crit-candidate.json');
assert.equal(hash(read('phase33-local-crit-inputs.json')), capture.inputSha256);
assert.equal(hash(read('reference.lua')), capture.captureScriptSha256);
assert.equal(hash(read('capture.py')), capture.runnerSha256);
assert.deepEqual(capture.reference, json('../fixtures.json').upstream);
assert.equal(capture.reference.archiveSha256, '7c4a867ffb747ef972efe83c98f7daa610c6eda8b85836d92d1b54623a02e1d8');
const ids = ['attack', 'spell'].flatMap(kind => [0, 1, 2].map(i => 'phase33-local-crit-' + kind + '-' + i));
assert.deepEqual(inputs.fixtures.map(x => x.id), ids);
assert.deepEqual(capture.fixtures.map(x => x.id), ids);
const data = Object.fromEntries([['characters', 'character/classes.json'], ['tree', 'tree/tree.json'],
  ['items', 'items/items.json'], ['skills', 'skills/data.json']].map(([k, p]) =>
  [k, JSON.parse(readFileSync(new URL('../renderer/public/poe2/' + p, import.meta.url)))]));
let comparisons = 0;
const results = new Map();
for (const input of inputs.fixtures) {
  const captured = capture.fixtures.find(x => x.id === input.id);
  assert.equal(hash(input.referenceXml), captured.referenceXmlSha256, input.id);
  assert.equal(hash(JSON.stringify(canonical(input.companionBuild))), captured.companionBuildSha256, input.id);
  assert.deepEqual(input.context, captured.context);
  assert.equal(captured.reference.context.class, input.context.className);
  assert.equal(captured.reference.context.level, input.context.level);
  const evaluation = evaluateBuild(input.companionBuild, data);
  const offence = evaluation.result.offence;
  assert.ok(offence, input.id);
  const attack = input.id.includes('-attack-');
  const { metrics, trace } = captured.reference;
  const output = attack ? trace.mainHandOutputScalars : trace.outputScalars;
  const pairs = [
    ['critical chance', offence.criticalChance, metrics.CritChance],
    ['critical multiplier', offence.criticalMultiplier, metrics.CritMultiplier],
    ['average damage', offence.averageHit, metrics.AverageDamage],
    ['activation rate', offence.rate, metrics.Speed],
    ['DPS', offence.dps, metrics.TotalDPS],
  ];
  for (const [type, prefix] of [['physical', 'Physical'], ['fire', 'Fire'], ['cold', 'Cold'],
    ['lightning', 'Lightning'], ['chaos', 'Chaos']]) {
    const factor = 1 - Number(input.companionBuild.calculation.enemy.resistances?.[type] ?? 0) / 100;
    for (const [suffix, key] of [['Min', 'min'], ['Max', 'max']]) {
      pairs.push([type + ' ' + key, offence.damage[type][key], output[prefix + suffix] / factor]);
    }
  }
  for (const [label, actual, expected] of pairs) {
    assert.ok(Number.isFinite(actual) && Number.isFinite(expected), input.id + ' ' + label);
    assert.ok(Math.abs(actual - expected) <= Math.max(1e-6, Math.abs(expected) * 1e-9),
      input.id + ' ' + label + ': ' + actual + ' vs ' + expected);
    comparisons++;
  }
  results.set(input.id, { offence, metrics });
  const eligibility = evaluateBuildMetricEligibility(evaluation, 'offence.averageHit');
  assert.equal(eligibility.status, 'eligible', input.id);
  assert.equal(evaluateBuildMetricEligibility(evaluation, 'offence.dps').status, attack ? 'eligible' : 'unknown', input.id);
}
const get = (kind, i) => results.get('phase33-local-crit-' + kind + '-' + i);
for (const i of [1, 2]) {
  const spell = get('spell', i).offence, baseline = get('spell', 0).offence;
  assert.deepEqual(spell.damage, baseline.damage, 'Local weapon modifiers must not affect spells');
  assert.equal(spell.criticalChance, baseline.criticalChance);
  assert.equal(spell.criticalMultiplier, baseline.criticalMultiplier);
  const attack = get('attack', i).offence, baseAttack = get('attack', 0).offence;
  assert.ok(attack.criticalMultiplier > baseAttack.criticalMultiplier);
  assert.ok(attack.criticalChance > baseAttack.criticalChance);
  assert.ok(attack.rate > baseAttack.rate);
  assert.ok(attack.damage.physical.min > baseAttack.damage.physical.min);
}
assert.equal(comparisons, 90);
console.log('Matched', comparisons, 'pinned local weapon modifier values.');
