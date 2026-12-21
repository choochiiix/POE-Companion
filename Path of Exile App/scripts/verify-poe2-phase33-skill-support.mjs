import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { evaluateBuild, evaluateBuildMetricEligibility } from '../renderer/src/features/poe2/evaluation.ts';
import { evaluateHistoricalSpellBuild } from './phase33-historical-spell-context.mjs';
const ref = new URL('../calculation-engine/poe2/validation/reference-driven/', import.meta.url);
const read = p => readFileSync(new URL(p, ref));
const json = p => JSON.parse(read(p));
const hash = v => createHash('sha256').update(v).digest('hex');
const canonical = v => Array.isArray(v) ? v.map(canonical)
  : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, canonical(v[k])])) : v;
const inputs = json('phase33-skill-support-inputs.json'), capture = json('phase33-skill-support-candidate.json');
assert.equal(hash(read('phase33-skill-support-inputs.json')), capture.inputSha256);
assert.equal(hash(read('reference.lua')), capture.captureScriptSha256);
assert.equal(hash(read('capture.py')), capture.runnerSha256);
assert.deepEqual(capture.reference, json('../fixtures.json').upstream);
const ids = ['ice-nova-considered-casting','ice-nova-rapid-casting-ii','firebolt-rapid-casting-ii','frostbolt-considered-casting'].map(x => 'phase33-skill-support-' + x);
assert.deepEqual(inputs.fixtures.map(x => x.id), ids);
assert.deepEqual(capture.fixtures.map(x => x.id), ids);
const data = Object.fromEntries([['characters','character/classes.json'],['tree','tree/tree.json'],['items','items/items.json'],['skills','skills/data.json']].map(([k,p]) =>
  [k,JSON.parse(readFileSync(new URL('../renderer/public/poe2/' + p, import.meta.url)))]));
let count = 0;
for (const input of inputs.fixtures) {
  const row = capture.fixtures.find(x => x.id === input.id);
  assert.equal(hash(input.referenceXml), row.referenceXmlSha256);
  assert.equal(hash(JSON.stringify(canonical(input.companionBuild))), row.companionBuildSha256);
  assert.deepEqual(input.context, row.context);
  assert.equal(row.reference.context.class, input.context.className);
  assert.equal(row.reference.context.level, input.context.level);
  const evaluation = evaluateHistoricalSpellBuild(input, data), r = evaluation.result.offence;
  assert.ok(r, input.id);
  const m = row.reference.metrics, out = row.reference.trace.outputScalars;
  const pairs = [['critical chance',r.criticalChance,m.CritChance],['critical multiplier',r.criticalMultiplier,m.CritMultiplier],
    ['average hit',r.averageHit,m.AverageDamage],['rate',r.rate,m.Speed]];
  for (const [type, prefix] of [['physical','Physical'],['fire','Fire'],['cold','Cold'],['lightning','Lightning'],['chaos','Chaos']]) {
    const factor = 1 - Number(input.companionBuild.calculation.enemy.resistances?.[type] ?? 0) / 100;
    for (const [suffix,key] of [['Min','min'],['Max','max']]) pairs.push([type + ' ' + key,r.damage[type][key],out[prefix + suffix] / factor]);
  }
  const nova = input.id.includes('ice-nova');
  if (nova) pairs.push(['DPS',r.dps,m.TotalDPS]);
  assert.equal(evaluateBuildMetricEligibility(evaluation,'offence.averageHit').status,'eligible',input.id);
  assert.equal(evaluateBuildMetricEligibility(evaluation,'offence.dps').status,nova ? 'eligible' : 'unknown',input.id);
  for (const [label, actual, expected] of pairs) {
    assert.ok(Number.isFinite(actual) && Number.isFinite(expected), input.id + ' ' + label);
    assert.ok(Math.abs(actual-expected) <= Math.max(1e-6,Math.abs(expected)*1e-9), input.id + ' ' + label + ': ' + actual + ' vs ' + expected);
    count++;
  }
}
assert.equal(count,58);
console.log('Matched', count, 'pinned skill/support values.');
