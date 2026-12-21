import { evaluateHistoricalSpellBuild } from './phase33-historical-spell-context.mjs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { evaluateBuild, evaluateBuildMetricEligibility } from '../renderer/src/features/poe2/evaluation.ts';
const ref = new URL('../calculation-engine/poe2/validation/reference-driven/', import.meta.url);
const read = path => readFileSync(new URL(path, ref));
const hash = value => createHash('sha256').update(value).digest('hex');
const canonical = value => Array.isArray(value) ? value.map(canonical)
  : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(k => [k, canonical(value[k])])) : value;
const inputs = JSON.parse(read('phase33-firebolt-amulet-inputs.json'));
const capture = JSON.parse(read('phase33-firebolt-amulet-candidate.json'));
assert.equal(hash(read('phase33-firebolt-amulet-inputs.json')), capture.inputSha256);
assert.equal(hash(read('reference.lua')), capture.captureScriptSha256);
assert.equal(hash(read('capture.py')), capture.runnerSha256);
assert.deepEqual(capture.reference, JSON.parse(read('../fixtures.json')).upstream);
assert.deepEqual(inputs.fixtures.map(f => f.id), ['phase33-firebolt-amulet-control', 'phase33-firebolt-amulet-plus-one']);
assert.deepEqual(capture.fixtures.map(f => f.id), ['phase33-firebolt-amulet-control', 'phase33-firebolt-amulet-plus-one']);
const data = Object.fromEntries([['characters', 'character/classes.json'], ['tree', 'tree/tree.json'],
  ['items', 'items/items.json'], ['skills', 'skills/data.json']].map(([key, path]) =>
  [key, JSON.parse(readFileSync(new URL('../renderer/public/poe2/' + path, import.meta.url)))]));
for (const input of inputs.fixtures) {
  const captured = capture.fixtures.find(f => f.id === input.id);
  assert.equal(hash(input.referenceXml), captured.referenceXmlSha256);
  assert.equal(hash(JSON.stringify(canonical(input.companionBuild))), captured.companionBuildSha256);
  assert.deepEqual(input.context, captured.context);
  assert.equal(captured.reference.context.class, input.context.className);
  assert.equal(captured.reference.context.level, input.context.level);
  assert.equal(input.companionBuild.poe2Skills[0].statSetId, 'FireboltPlayer');
  assert.equal(input.companionBuild.poe2Skills[0].level, 1);
  assert.deepEqual(captured.reference.trace.selectedGroupGemIds, [input.context.selectedSkillGroup]);
  const boosted = input.id.endsWith('plus-one');
  const amulet = input.companionBuild.equipment.amulet;
  assert.equal(amulet.explicit.length, boosted ? 1 : 0);
  if (boosted) assert.deepEqual(amulet.explicit[0], { id: 'GlobalSpellGemsLevel1',
    text: '+1 to Level of all Spell Skills', stats: [{ id: 'spell_skill_gem_level_+', value: 1 }] });
  const evaluation = evaluateHistoricalSpellBuild(input, data);
  const offence = evaluation.result.offence;
  assert.ok(offence, input.id);
  const metrics = captured.reference.metrics;
  for (const [actual, expected] of [[offence.averageHit, metrics.AverageHit], [offence.dps, metrics.TotalDPS],
    [offence.rate, metrics.Speed], [offence.criticalChance, metrics.CritChance]]) {
    assert.ok(Number.isFinite(actual) && Number.isFinite(expected) &&
      Math.abs(actual - expected) <= Math.max(1e-6, Math.abs(expected) * 1e-9), `${input.id}: ${actual} vs ${expected}`);
  }
  for (const metric of ['offence.averageHit', 'offence.dps']) {
    const eligibility = evaluateBuildMetricEligibility(evaluation, metric);
    assert.equal(eligibility.status, metric === 'offence.dps' ? 'unknown' : 'eligible', input.id);
    assert.equal(eligibility.runtimeStatus, metric === 'offence.dps' ? 'conditional' : 'verified', input.id);
    if (metric === 'offence.dps') assert.ok(eligibility.reasons.some(reason => reason.includes('multiplicity')), input.id); else assert.deepEqual(eligibility.reasons, [], input.id);
  }
  assert.equal(evaluation.legality?.skill, 'verified', input.id);
  console.log('PASS ' + input.id);
}
