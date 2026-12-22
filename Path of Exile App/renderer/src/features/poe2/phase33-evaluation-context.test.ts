import assert from 'node:assert/strict';
import test from 'node:test';
import { comparisonGate, evaluateBuild, normalizePhase33Scenario } from './evaluation.ts';

test('encounter scenario normalization rejects invalid values', () => {
  assert.deepEqual(normalizePhase33Scenario({
    targetInCullingRange: 'yes', noOtherTargets: 1, supportCombat: { empowered: 'true', rage: -1 },
  }), { targetInCullingRange: undefined, noOtherTargets: undefined, supportCombat: {} });
  assert.deepEqual(normalizePhase33Scenario({
    targetInCullingRange: false, noOtherTargets: true, supportCombat: { empowered: false, rage: 12 },
  }), { targetInCullingRange: false, noOtherTargets: true, supportCombat: { empowered: false, rage: 12 } });
});

test('comparison rejects different explicit encounter scenarios', () => {
  const build = {};
  const before = evaluateBuild(build, {}, 0, 0, undefined, { noOtherTargets: true });
  const after = evaluateBuild(build, {}, 0, 0, undefined, { noOtherTargets: false });
  assert.equal(comparisonGate(build, build, before, after).sameEncounterContext, false);
  assert.equal(comparisonGate(build, build, before, before).sameEncounterContext, true);
});

test('comparison rejects different skill infusion and origin selections', () => {
  const build = { poe2Skills: [{ selected: true, skillId: 'unresolved', skillInfusion: 'none', nearFrostbolt: false }] };
  const before = evaluateBuild(build, {});
  for (const fields of [{ skillInfusion: 'fire' }, { nearFrostbolt: true }]) {
    const changed = { poe2Skills: [{ ...build.poe2Skills[0], ...fields }] };
    assert.equal(comparisonGate(build, changed, before, evaluateBuild(changed, {})).samePart, false);
  }
});
