import test from 'node:test';
import assert from 'node:assert/strict';
import { importReview, summarize } from './review-model.ts';

test('review counts all weapon sets, duplicate skill groups and exact allocation differences', () => {
  const current = {weaponSets:{1:{'main-hand':{itemId:'one'}}},poe2Skills:[{skillId:'spark',level:3},{skillId:'spark',level:5}],tree:{allocatedNodeIds:['a','b']}};
  const proposed = {weaponSets:{1:{'main-hand':{itemId:'one'}},3:{'main-hand':{itemId:'three'}}},poe2Skills:[{skillId:'spark',level:4}],tree:{allocatedNodeIds:['b','c']},customRecord:'retained'};
  const result=importReview(current,proposed);
  assert.deepEqual(summarize(result.gear),{before:1,after:2,added:1,removed:0,changed:0});
  assert.deepEqual(summarize(result.skills),{before:2,after:1,added:0,removed:1,changed:1});
  assert.deepEqual(result.tree.added,['c']);
  assert.deepEqual(result.tree.removed,['a']);
  assert.deepEqual(result.unknown,['customRecord']);
});
