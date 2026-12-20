import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { evaluateBuild, evaluateBuildMetricEligibility, comparisonGate } from '../renderer/src/features/poe2/evaluation.ts';
import { assessment } from '../renderer/src/features/poe2/intelligence/constraints.ts';
import { validateBuild } from '../renderer/src/features/poe2/platform.ts';

const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
export const doctorBuild = () => read('../renderer/src/features/poe2/intelligence/doctor-supported-fixture.json');
export const doctorData = () => ({
  tree: read('../renderer/public/poe2/tree/tree.json'),
  skills: read('../renderer/public/poe2/skills/data.json'),
  items: read('../renderer/public/poe2/items/items.json'),
  characters: read('../renderer/public/poe2/character/classes.json'),
});
export function doctorCandidate(build) {
  const next = structuredClone(build);
  next.equipment['ring-one'].explicit.push({
    id: 'qa:added-physical', text: 'Adds 10 to 20 Physical Damage to Attacks', stats: [],
  });
  return next;
}

const build = doctorBuild(), data = doctorData();
validateBuild(build);
const candidate = doctorCandidate(build);
validateBuild(candidate);
const before = evaluateBuild(build, data, 0, 0);
const after = evaluateBuild(candidate, data, 0, 0);
assert.equal(evaluateBuildMetricEligibility(before, 'offence.dps').status, 'eligible');
assert.equal(comparisonGate(build, candidate, before, after).canCompareOffence, true);
assert.deepEqual(assessment(before.result, after.result, 0, before, after), []);
assert.ok(after.result.offence.dps > before.result.offence.dps);
assert.ok(assessment(before.result, before.result, 0, before, before)
  .includes('Hit DPS must be higher than the baseline.'));

const illegal = structuredClone(candidate);
illegal.poe2Skills[0].level = 999;
const invalid = evaluateBuild(illegal, data, 0, 0);
assert.equal(invalid.legality.skill, 'illegal');
assert.notEqual(evaluateBuildMetricEligibility(invalid, 'offence.dps').status, 'eligible');
assert.ok(assessment(before.result, invalid.result, 0, before, invalid).length);

const unknown = structuredClone(candidate);
unknown.equipment['ring-one'].explicit.push({
  id: 'qa:unknown', text: 'Unrecognized conditional effect while testing', stats: [],
});
const blocked = evaluateBuild(unknown, data, 0, 0);
assert.notEqual(evaluateBuildMetricEligibility(blocked, 'offence.dps').status, 'eligible');
assert.ok(assessment(before.result, blocked.result, 0, before, blocked).length);
console.log(JSON.stringify({
  doctorApproved: 1, beforeDps: before.result.offence.dps, afterDps: after.result.offence.dps,
  life: after.result.resources.life.value, resistances: Object.fromEntries(
    ['fire', 'cold', 'lightning'].map(type => [type, after.result.resistances[type].effective])),
  illegal: invalid.legality.skill, unknown: evaluateBuildMetricEligibility(blocked, 'offence.dps').status,
}));
