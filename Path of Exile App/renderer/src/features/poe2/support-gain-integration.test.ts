import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { evaluateBuild, evaluateBuildMetricEligibility } from './evaluation.ts';

const read = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const data = {
  characters: read('../../../public/poe2/character/classes.json'),
  tree: read('../../../public/poe2/tree/tree.json'),
  items: read('../../../public/poe2/items/items.json'),
  skills: read('../../../public/poe2/skills/data.json'),
};
const fixture = read('../../../../calculation-engine/poe2/validation/reference-driven/phase33-melee-support-inputs.json');

test('a legal Fire Attunement link gains fire from the current hit base', () => {
  const build = structuredClone(fixture.fixtures[0].companionBuild);
  const group = build.poe2Skills.find((entry: { selected?: boolean }) => entry.selected);
  const support = data.skills.gems.find((entry: { name: string }) => entry.name === 'Fire Attunement');
  group.supports = [];
  group.supportMetadata = {};
  const before = evaluateBuild(build, data);
  group.supports = [support.id];
  group.supportMetadata = { [support.id]: { level: 1, quality: 0, enabled: true } };
  const linked = evaluateBuild(build, data);
  assert.equal(evaluateBuildMetricEligibility(linked, 'offence.averageHit').status, 'eligible');
  assert.equal(before.result.offence?.damage.fire.average, 0);
  // The pinned support gains 25% of the current base physical damage.
  assert.equal(linked.result.offence?.damage.fire.average, 1);
  group.supportMetadata[support.id].enabled = false;
  assert.deepEqual(evaluateBuild(build, data).result.offence?.damage, before.result.offence?.damage);
});

test('legal critical supports use explicit blinded and rage context', () => {
  const build = structuredClone(fixture.fixtures[0].companionBuild);
  const group = build.poe2Skills.find((entry: { selected?: boolean }) => entry.selected);
  const supports = ['Blindside', 'Prototype Seventeen'].map(name =>
    data.skills.gems.find((entry: { name: string }) => entry.name === name));
  group.supports = supports.map(support => support.id);
  group.supportMetadata = Object.fromEntries(supports.map(support =>
    [support.id, { level: 1, quality: 0, enabled: true }]));
  const evaluate = (enemyBlinded: boolean, rage: number) =>
    evaluateBuild(build, data, 0, 0, undefined, { supportCombat: { enemyBlinded, rage } });
  const baseline = evaluate(false, 0);
  const blinded = evaluate(true, 0);
  const enraged = evaluate(false, 10);
  assert.equal(blinded.legality.skill, 'verified');
  assert.deepEqual(blinded.result.diagnostics, []);
  // The enabled identity includes supports whose condition currently yields
  // no modifier, such as Prototype Seventeen at zero Rage.
  assert.equal(evaluateBuildMetricEligibility(blinded, 'offence.averageHit').status, 'eligible');
  assert.deepEqual(blinded.result.skillIdentity?.supportIds, [...group.supports].sort());
  assert.ok((blinded.result.offence?.criticalChance ?? 0) > (baseline.result.offence?.criticalChance ?? 0));
  assert.ok((enraged.result.offence?.criticalChance ?? 0) > (baseline.result.offence?.criticalChance ?? 0));
  const missing = evaluateBuild(build, data, 0, 0);
  assert.ok(missing.result.diagnostics.some(row => /Blindside|Prototype Seventeen/.test(row.effect)));
  assert.notEqual(evaluateBuildMetricEligibility(missing, 'offence.averageHit').status, 'eligible');
});
