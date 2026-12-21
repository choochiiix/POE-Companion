import { evaluateHistoricalSpellBuild } from './phase33-historical-spell-context.mjs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { evaluateBuild, evaluateBuildMetricEligibility } from '../renderer/src/features/poe2/evaluation.ts';
const reference = new URL('../calculation-engine/poe2/validation/reference-driven/', import.meta.url);
const hash = value => createHash('sha256').update(value).digest('hex');
const canonical = value => Array.isArray(value) ? value.map(canonical)
  : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]))
    : value;
const data = Object.fromEntries([['characters','character/classes.json'],['tree','tree/tree.json'],
 ['items','items/items.json'],['skills','skills/data.json']].map(([key,path]) =>
 [key,JSON.parse(readFileSync(new URL('../renderer/public/poe2/' + path, import.meta.url), 'utf8'))]));
const capture = JSON.parse(readFileSync(new URL('phase33-progression-candidate.json', reference), 'utf8'));
const supportBytes = readFileSync(new URL('phase33-support-inputs.json', reference));
const supportInputs = JSON.parse(supportBytes);
const supportCapture = JSON.parse(readFileSync(new URL('phase33-support-candidate.json', reference), 'utf8'));
assert.equal(hash(supportBytes), supportCapture.inputSha256, 'support input hash');
assert.equal(supportCapture.captureScriptSha256, capture.captureScriptSha256);
assert.equal(supportCapture.runnerSha256, capture.runnerSha256);
assert.equal(supportCapture.reference.archiveSha256, capture.reference.archiveSha256);
assert.equal(supportInputs.fixtures.length, 4);
assert.equal(supportCapture.fixtures.length, 4);
assert.equal(new Set(supportInputs.fixtures.map(row => row.id)).size, 4);
for (const fixture of supportInputs.fixtures) {
  const captured = supportCapture.fixtures.find(row => row.id === fixture.id);
  assert.ok(captured, fixture.id);
  assert.equal(hash(fixture.referenceXml), captured.referenceXmlSha256, fixture.id);
  assert.equal(hash(JSON.stringify(canonical(fixture.companionBuild))), captured.companionBuildSha256, fixture.id);
  assert.equal(captured.reference.context.class, fixture.context.className, fixture.id);
  assert.equal(captured.reference.context.level, fixture.context.level, fixture.id);
  const evaluation = evaluateHistoricalSpellBuild(fixture, data);
  const actual = evaluation.result.offence;
  assert.ok(actual, fixture.id);
  for (const [metric, value, expected] of [
    ['offence.averageHit', actual.averageHit, captured.reference.metrics.AverageDamage],
    ['offence.dps', actual.dps, captured.reference.metrics.TotalDPS],
  ]) {
    assert.ok(Number.isFinite(value) && Number.isFinite(expected) &&
      Math.abs(value - expected) <= Math.max(1e-6, Math.abs(expected) * 1e-9), `${fixture.id} ${metric}: ${value} vs ${expected}`);
    const eligibility = evaluateBuildMetricEligibility(evaluation, metric);
    assert.equal(eligibility.status, 'eligible', `${fixture.id} ${metric}: ${eligibility.reasons.join('; ')}`);
    console.log(JSON.stringify({ fixture: fixture.id, metric, expected, actual: value, eligibility }));
  }
}
console.log('PASS four pinned support numeric comparisons; eligibility reported separately.');
