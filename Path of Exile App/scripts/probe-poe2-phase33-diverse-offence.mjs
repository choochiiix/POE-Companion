import { evaluateHistoricalSpellBuild } from './phase33-historical-spell-context.mjs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { evaluateBuildMetricEligibility } from '../renderer/src/features/poe2/evaluation.ts';

const ref = new URL('../calculation-engine/poe2/validation/reference-driven/', import.meta.url);
const read = path => readFileSync(new URL(path, ref));
const json = path => JSON.parse(read(path));
const hash = value => createHash('sha256').update(value).digest('hex');
const canonical = value => Array.isArray(value) ? value.map(canonical)
  : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(k => [k, canonical(value[k])])) : value;
const inputs = json('phase33-diverse-offence-inputs.json');
const capture = json('phase33-diverse-offence-candidate.json');
assert.equal(hash(read('phase33-diverse-offence-inputs.json')), capture.inputSha256);
assert.equal(hash(read('reference.lua')), capture.captureScriptSha256);
assert.equal(hash(read('capture.py')), capture.runnerSha256);
assert.deepEqual(capture.reference, json('../fixtures.json').upstream);
assert.equal(capture.reference.archiveSha256, '7c4a867ffb747ef972efe83c98f7daa610c6eda8b85836d92d1b54623a02e1d8');
const matchedIds = new Set(['cyclone', 'arc', 'firebolt', 'frostbolt', 'ice-nova', 'charged-slash'].map(id => `phase33-diverse-${id}`));
const chargedId = 'phase33-diverse-charged-slash';
const plungeId = 'phase33-diverse-blade-plunge';
const ids = [...matchedIds, plungeId].sort();
assert.deepEqual(inputs.fixtures.map(row => row.id).sort(), ids);
assert.deepEqual(capture.fixtures.map(row => row.id).sort(), ids);
assert.equal(capture.fixtures.length, inputs.fixtures.length);
const data = Object.fromEntries([['characters', 'character/classes.json'], ['tree', 'tree/tree.json'],
  ['items', 'items/items.json'], ['skills', 'skills/data.json']].map(([key, path]) =>
  [key, JSON.parse(readFileSync(new URL('../renderer/public/poe2/' + path, import.meta.url)))]));
let matches = 0, mismatches = 0, unsupported = 0;
for (const input of inputs.fixtures) {
  const captured = capture.fixtures.find(row => row.id === input.id);
  assert.ok(captured, input.id);
  assert.equal(hash(input.referenceXml), captured.referenceXmlSha256);
  assert.equal(hash(JSON.stringify(canonical(input.companionBuild))), captured.companionBuildSha256);
  assert.deepEqual(input.context, captured.context);
  assert.equal(captured.reference.context.class, input.context.className);
  assert.equal(captured.reference.context.level, input.context.level);
  assert.equal(captured.reference.trace.selectedGroupGemIds[0].split('/').at(-1).toLowerCase(), input.context.selectedSkillGroup.split('/').at(-1).toLowerCase());
  const evaluation = evaluateHistoricalSpellBuild(input, data);
  const result = evaluation.result.offence;
  const perHitEligible = new Set(['phase33-diverse-firebolt', 'phase33-diverse-frostbolt',
    'phase33-diverse-ice-nova', 'phase33-diverse-arc', chargedId]);
  const perHitEligibility = evaluateBuildMetricEligibility(evaluation, 'offence.averageHit');
  assert.equal(perHitEligibility.status === 'eligible', perHitEligible.has(input.id), input.id);
  if (perHitEligible.has(input.id)) {
    assert.equal(perHitEligibility.runtimeStatus, 'verified', input.id);
    assert.deepEqual(perHitEligibility.reasons, [], input.id);
    assert.equal(evaluateBuildMetricEligibility(evaluation, 'offence.dps').status,
      input.id === 'phase33-diverse-ice-nova' || input.id === chargedId ? 'eligible' : 'unknown', input.id);
  }
  if (input.id === plungeId) {
    assert.notEqual(evaluateBuildMetricEligibility(evaluation, 'offence.dps').status, 'eligible', input.id);
  }
  const metrics = captured.reference.metrics;
  if (input.id === chargedId) {
    assert.ok(result, 'Charged Slash numerical result must be available for the diagnostic');
    assert.equal(result.damage.physical.min, captured.reference.trace.mainHandOutputScalars.PhysicalMin);
    const lightningFactor = 1 - Number(input.companionBuild.calculation?.enemy?.lightningResistance ?? 0) / 100;
    assert.ok(Math.abs(result.damage.lightning.min * lightningFactor -
      captured.reference.trace.mainHandOutputScalars.LightningMin) < 1e-6);
    assert.ok(captured.reference.trace.mainHandOutputScalars.LightningMin > 0);
    assert.ok(Math.abs(result.rate - metrics.Speed) < 1e-6);
  }
  if (input.id === plungeId) {
    assert.equal(result, null);
    assert.equal(metrics.TotalDPS, null);
  }
  console.log(input.id);
  // Diagnostic order follows the calculation from damage and timing to final output.
  const output = captured.reference.trace.mainHandOutputScalars?.PhysicalMin !== undefined ? captured.reference.trace.mainHandOutputScalars : captured.reference.trace.outputScalars;
  const ranges = [];
  if (result && output) {
    for (const [type, prefix] of [["physical", "Physical"], ["fire", "Fire"], ["cold", "Cold"], ["lightning", "Lightning"], ["chaos", "Chaos"]]) {
      const resistance = Number(input.companionBuild.calculation?.enemy?.[type + "Resistance"] ?? 0);
      const factor = 1 - resistance / 100;
      for (const [suffix, key] of [["Min", "min"], ["Max", "max"]]) {
        const value = output[prefix + suffix];
        ranges.push([type + " " + key + " before resistance", result.damage[type][key],
          Number.isFinite(value) && factor > 0 ? value / factor : undefined]);
      }
    }
  }
  const pairs = [
    ...ranges,
    ['critical chance', result?.criticalChance, metrics.CritChance],
    ['critical multiplier', result?.criticalMultiplier, metrics.CritMultiplier],
    ...(input.context.selectedSkillGroup.includes('SkillGem') && result?.chanceToHit != null ? [['hit chance', result.chanceToHit, metrics.HitChance]] : []),
    ['average damage', result?.averageHit, metrics.AverageDamage],
    ['activation rate', result?.rate, metrics.Speed],
    ['DPS', result?.dps, metrics.TotalDPS],
  ];
  let first;
  for (const [label, actual, expected] of pairs) {
    if (!Number.isFinite(actual) || !Number.isFinite(expected)) {
      assert.ok(!matchedIds.has(input.id), `${input.id} ${label} must be comparable`);
      unsupported++;
      console.log('  UNSUPPORTED', label, { actual, expected });
    } else if (Math.abs(actual - expected) <= Math.max(1e-6, Math.abs(expected) * 1e-9)) {
      matches++;
      console.log('  MATCH', label);
    } else {
      assert.ok(!matchedIds.has(input.id), `${input.id} ${label}: ${actual} versus ${expected}`);
      mismatches++;
      first ??= label;
      console.log('  MISMATCH', label, { actual, expected });
    }
  }
  if (first) console.log('  First observed divergence:', first);
}
console.log({ matches, mismatches, unsupported });
assert.deepEqual({ matches, mismatches, unsupported }, { matches: 92, mismatches: 0, unsupported: 5 });
console.log('Exploratory numeric comparison only. Skill legality and full mechanic equivalence remain unverified.');
