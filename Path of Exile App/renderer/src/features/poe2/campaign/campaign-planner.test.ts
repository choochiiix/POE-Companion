import test from 'node:test';
import assert from 'node:assert/strict';
import { validatePoe2CampaignRewardState } from '../../../../../calculation-engine/poe2/campaign.ts';
import { poe2CampaignRewardIds } from '../../../../../calculation-engine/poe2/model.ts';
import {
  buildWithRewards, campaignActs, campaignRewards, changedRewardIds, choiceState, readRewards, rewardEffect, rewardProgress, setChoiceState, setRewardState,
} from './campaign-planner.ts';
import type { ChoiceReward, FixedReward } from './campaign-planner.ts';

const tawhoa = campaignRewards.find(row => row.kind === 'choice' && row.title === 'Tawhoa') as ChoiceReward;
const beira = campaignRewards.find(row => row.kind === 'fixed' && row.title === 'Beira') as FixedReward;

test('planner covers every canonical campaign reward exactly once', () => {
  const ids = campaignRewards.flatMap(row => row.kind === 'fixed' ? [row.id] : [row.attribute, row.resistance]);
  assert.deepEqual([...ids].sort(), [...poe2CampaignRewardIds].sort());
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(new Set(campaignRewards.map(row => row.act)), new Set(campaignActs.map(act => act.id)));
  assert.equal(rewardEffect(beira.id), '+10% Cold Resistance');
  assert.match(rewardEffect('endgame.medved.life-mana'), /\+5% maximum Life.*\+5% maximum Mana/);
});

test('choice editing resolves one path and preserves intentionally partial unknown states', () => {
  const partial = { [tawhoa.attribute]: 'absent' as const };
  assert.equal(choiceState(partial, tawhoa), 'attribute-absent');
  assert.equal(rewardProgress(partial).unknown, campaignRewards.length);
  const chosen = setChoiceState(partial, tawhoa, 'resistance');
  assert.equal(chosen[tawhoa.resistance], 'present');
  assert.equal(chosen[tawhoa.attribute], 'absent');
  assert.equal(rewardProgress(chosen).present, 1);
  validatePoe2CampaignRewardState(chosen);
  const neither = setChoiceState(chosen, tawhoa, 'absent');
  assert.equal(rewardProgress(neither).absent, 1);
  assert.deepEqual(setChoiceState(neither, tawhoa, 'unknown'), {});
  assert.deepEqual(partial, { [tawhoa.attribute]: 'absent' });
});

test('staged build updates only explicit campaign rewards, preserving unrelated inputs and original snapshot', () => {
  const original = { level: 34, calculation: { baseBlockChance: 20, campaignRewards: { [beira.id]: 'present', [tawhoa.attribute]: 'present' } } };
  const snapshot = structuredClone(original);
  const saved = readRewards(original);
  const draft = setRewardState(saved, beira, 'unknown');
  const planned = buildWithRewards(original, draft);
  assert.deepEqual(original, snapshot);
  assert.deepEqual(changedRewardIds(saved, draft), [beira.id]);
  assert.deepEqual(planned, { level: 34, calculation: { baseBlockChance: 20, campaignRewards: { [tawhoa.attribute]: 'present' } } });
  assert.deepEqual(buildWithRewards(original, {}), { level: 34, calculation: { baseBlockChance: 20 } });
});
