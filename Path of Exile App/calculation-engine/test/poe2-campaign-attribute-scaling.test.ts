import test from 'node:test';
import assert from 'node:assert/strict';
import { calculatePoe2, poe2Rules } from '../poe2/index.ts';
import { poe2CampaignRewardIds } from '../poe2/model.ts';
import type { Poe2CampaignRewardState } from '../poe2/model.ts';

const rewards = Object.fromEntries(poe2CampaignRewardIds.map(id => [id, 'absent'])) as Poe2CampaignRewardState;
const input = {
  version: 1 as const, ruleset: poe2Rules.id, pools: {},
  character: { level: 10, baseLife: 50, baseMana: 40,
    baseAttributes: { strength: 30, dexterity: 30, intelligence: 20 } },
  campaignRewards: rewards,
  skill: { id: 'spell', kind: 'spell' as const, baseTime: 1, baseCritChance: 0,
    damage: { physical: { min: 100, max: 100 } } },
  sources: [{ id: 'tree', kind: 'passive' as const, modifiers: [
    { id: 'accuracy', stat: 'accuracy' as const, kind: 'BASE' as const, value: 1,
      perAttribute: { attribute: 'intelligence' as const, divisor: 1 } },
    { id: 'lowest', stat: 'damage' as const, kind: 'INC' as const, value: 10,
      lowestAttribute: { divisor: 25 } },
  ] }],
};

test('campaign attributes contribute to scaling and interval thresholds', () => {
  const base = calculatePoe2(input);
  const rewarded = calculatePoe2({ ...input, campaignRewards: {
    ...rewards, 'act4.tasalio.intelligence': 'present',
  } });
  assert.equal(rewarded.attributes.intelligence.value, 25);
  assert.equal(rewarded.defences.playerAccuracy.value! - base.defences.playerAccuracy.value!, 5);
  assert.equal(base.offence?.averageHit, 100);
  assert.equal(rewarded.offence?.averageHit, 110);
});
