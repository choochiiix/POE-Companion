import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { evaluateBuild } from './evaluation.ts';
import { evaluateLandedHitSurvival } from './combat-survival.ts';
import { poe2CampaignRewardIds } from '../../../../calculation-engine/poe2/model.ts';

const read = (name: string) => JSON.parse(readFileSync(new URL('../../../public/poe2/' + name + '.json', import.meta.url), 'utf8'));
const data = { characters: read('character/classes'), tree: read('tree/tree') };

function evaluation(energyShield = 0, penalty = 0, armour = 0) {
  const rewards = Object.fromEntries(poe2CampaignRewardIds.map(id => [id, 'absent']));
  const build = {
    className: 'Warrior', level: 10,
    baseStats: { life: 1000, energyShield, ward: 0, armour },
    tree: { className: 'Warrior', allocatedNodeIds: [], ascendancy: 'None' },
    calculation: { campaignRewards: rewards },
  };
  return evaluateBuild(build, data, penalty);
}

test('life-only boundary reuses the forward engine and verifies both adjacent integer hits', () => {
  const result = evaluateLandedHitSurvival(evaluation(), { physical: 999 });
  assert.equal(result.trusted, true);
  assert.equal(result.lifeBefore, 1000);
  assert.equal(result.taken, 999);
  assert.equal(result.lifeLost, 999);
  assert.equal(result.lifeRemaining, 1);
  assert.equal(result.overkill, 0);
  assert.equal(result.survives, true);
  assert.deepEqual(result.boundary, {
    largestSurvivableIntegerHit: 999,
    firstLethalIntegerHit: 1000,
    damage: { physical: 1000, fire: 0, cold: 0, lightning: 0, chaos: 0 },
    takenBelow: 999,
    takenAt: 1000,
  });
});

test('zero hit survives without loss and exact depletion is lethal', () => {
  const zero = evaluateLandedHitSurvival(evaluation(), { fire: 0 });
  assert.equal(zero.trusted, true);
  assert.equal(zero.taken, 0);
  assert.equal(zero.lifeLost, 0);
  assert.equal(zero.lifeRemaining, 1000);
  assert.equal(zero.overkill, 0);
  assert.equal(zero.survives, true);

  const depleted = evaluateLandedHitSurvival(evaluation(), { fire: 1000 });
  assert.equal(depleted.taken, 1000);
  assert.equal(depleted.lifeRemaining, 0);
  assert.equal(depleted.overkill, 0);
  assert.equal(depleted.survives, false);

  const overkill = evaluateLandedHitSurvival(evaluation(), { fire: 1100 });
  assert.equal(overkill.lifeLost, 1000);
  assert.equal(overkill.lifeRemaining, 0);
  assert.equal(overkill.overkill, 100);
  assert.equal(overkill.survives, false);
});

test('mixed damage keeps composition through mitigation and the boundary', () => {
  const result = evaluateLandedHitSurvival(evaluation(), { fire: 50, cold: 50 });
  assert.equal(result.trusted, true);
  assert.deepEqual(result.rawByType, { fire: 50, cold: 50 });
  assert.equal(result.takenByType.fire, 50);
  assert.equal(result.takenByType.cold, 50);
  assert.deepEqual(result.boundary?.damage, {
    physical: 0, fire: 499.5, cold: 499.5, lightning: 0, chaos: 0,
  });
  assert.equal(result.boundary?.largestSurvivableIntegerHit, 998);
  assert.equal(result.boundary?.firstLethalIntegerHit, 999);
  assert.equal(result.boundary?.takenBelow, 998);
  assert.equal(result.boundary?.takenAt, 1000);
});

test('unsupported Energy Shield routing withholds survival while preserving mitigation', () => {
  const result = evaluateLandedHitSurvival(evaluation(50), { physical: 100 });
  assert.equal(result.trusted, false);
  assert.equal(result.taken, 100);
  assert.equal(result.survives, null);
  assert.equal(result.boundary, null);
  assert.match(result.reasons.join(' '), /Energy Shield routing is outside/);
});

test('negative resistance and invalid damage inputs keep the bounded result honest', () => {
  const negativeResistance = evaluateLandedHitSurvival(evaluation(0, -30), { fire: 100 });
  assert.equal(negativeResistance.trusted, true);
  assert.equal(negativeResistance.taken, 130);
  assert.equal(negativeResistance.boundary?.firstLethalIntegerHit, 769);

  const invalid = evaluateLandedHitSurvival(evaluation(), { fire: -1 });
  assert.equal(invalid.trusted, false);
  assert.equal(invalid.boundary, null);
  assert.match(invalid.boundaryReason ?? '', /valid damage mix/);
});

test('the same Armour gives a different reduction for each hit size', () => {
  const e = evaluation(0, 0, 1000);
  const small = evaluateLandedHitSurvival(e, { physical: 100 });
  const large = evaluateLandedHitSurvival(e, { physical: 200 });
  assert.equal(small.mitigation?.physical.stages?.armourPercent, 50);
  assert.equal(small.taken, 50);
  assert.equal(large.taken, 133);
  assert.equal(large.boundary?.firstLethalIntegerHit, small.boundary?.firstLethalIntegerHit);
});
