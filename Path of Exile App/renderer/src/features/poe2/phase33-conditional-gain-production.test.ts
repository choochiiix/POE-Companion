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

test('Immolate uses the current attack damage and explicit ignition state', () => {
  const build = structuredClone(fixture.fixtures[0].companionBuild);
  const group = build.poe2Skills.find((entry: { selected?: boolean }) => entry.selected);
  const support = data.skills.gems.find((entry: { name: string }) => entry.name === 'Immolate');
  group.supports = [support.id];
  group.supportMetadata = { [support.id]: { level: 1, quality: 0, enabled: true } };
  const evaluate = (enemyIgnited?: boolean) => evaluateBuild(build, data, 0, 0, undefined,
    enemyIgnited === undefined ? {} : { supportCombat: { enemyIgnited } });
  const off = evaluate(false);
  const on = evaluate(true);
  const missing = evaluate();
  assert.equal(evaluateBuildMetricEligibility(on, 'offence.averageHit').status, 'eligible');
  assert.equal(off.result.offence?.damage.fire.average, 0);
  const physical = off.result.offence!.damage.physical;
  assert.ok(physical.min > 0);
  assert.equal(on.result.offence?.damage.fire.min, Math.round(physical.min * 0.3));
  assert.equal(on.result.offence?.damage.fire.max, Math.round(physical.max * 0.3));
  assert.notEqual(evaluateBuildMetricEligibility(missing, 'offence.averageHit').status, 'eligible');
});
