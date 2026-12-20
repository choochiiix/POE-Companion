import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { evaluateBuild, evaluateBuildMetricEligibility } from '../renderer/src/features/poe2/evaluation.ts';
const ref = new URL('../calculation-engine/poe2/validation/reference-driven/', import.meta.url);
const read = path => readFileSync(new URL(path, ref));
const json = path => JSON.parse(read(path));
const hash = value => createHash('sha256').update(value).digest('hex');
const canonical = value => Array.isArray(value) ? value.map(canonical)
  : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(k => [k, canonical(value[k])])) : value;
const inputs = json('phase33-spirit-reservation-inputs.json');
const capture = json('phase33-spirit-reservation-candidate.json');
assert.equal(hash(read('phase33-spirit-reservation-inputs.json')), capture.inputSha256);
assert.equal(hash(read('reference.lua')), capture.captureScriptSha256);
assert.equal(hash(read('capture.py')), capture.runnerSha256);
assert.deepEqual(capture.reference, json('../fixtures.json').upstream);
assert.equal(capture.reference.archiveSha256, '7c4a867ffb747ef972efe83c98f7daa610c6eda8b85836d92d1b54623a02e1d8');
const expected = { none: 100, ice: 70, thunder: 70, presence: 70, archmage: 0,
  'two-heralds': 40, over: -90, 'disabled-fire': 100 };
const ids = Object.keys(expected).map(k => 'phase33-spirit-reservation-' + k).sort();
assert.deepEqual(inputs.fixtures.map(x => x.id).sort(), ids);
assert.deepEqual(capture.fixtures.map(x => x.id).sort(), ids);
const data = Object.fromEntries([['characters', 'character/classes.json'], ['tree', 'tree/tree.json'],
  ['items', 'items/items.json'], ['skills', 'skills/data.json']].map(([k, path]) =>
  [k, JSON.parse(readFileSync(new URL('../renderer/public/poe2/' + path, import.meta.url)))]));
for (const input of inputs.fixtures) {
  const captured = capture.fixtures.find(x => x.id === input.id);
  assert.equal(hash(input.referenceXml), captured.referenceXmlSha256, input.id);
  assert.equal(hash(JSON.stringify(canonical(input.companionBuild))), captured.companionBuildSha256, input.id);
  assert.deepEqual(captured.context, input.context);
  assert.equal(captured.reference.context.class, input.context.className);
  assert.equal(captured.reference.context.level, input.context.level);
  const { Spirit, SpiritUnreserved } = captured.reference.metrics;
  const evaluation = evaluateBuild(input.companionBuild, data);
  const reservation = evaluation.result.reservation;
  const suffix = input.id.replace('phase33-spirit-reservation-', '');
  assert.equal(Spirit, 100, input.id);
  assert.equal(SpiritUnreserved, expected[suffix], input.id);
  assert.equal(reservation.capacity.value, Spirit, input.id);
  assert.equal(reservation.remaining.value, SpiritUnreserved, input.id);
  assert.equal(reservation.used.value, Spirit - SpiritUnreserved, input.id);
  assert.equal(reservation.overReserved, SpiritUnreserved < 0, input.id);
  assert.equal(evaluation.legality.reservation, SpiritUnreserved < 0 ? 'illegal' : 'verified', input.id);
  assert.equal(evaluateBuildMetricEligibility(evaluation, 'reservation.remaining').status,
    SpiritUnreserved < 0 ? 'rejected' : 'eligible', input.id);
  console.log(input.id, { capacity: Spirit, used: Spirit - SpiritUnreserved, remaining: SpiritUnreserved });
}
