import test from 'node:test';
import assert from 'node:assert/strict';
import { targetProgression } from './progression-model.ts';

test('target progression keeps captured level and explicit reward differences distinct from unknown states', () => {
  const current = { level: 20, className: 'Warrior', ascendancy: '', calculation: { campaignRewards: { 'act1.beira.cold-resistance': 'absent', 'act4.tawhoa.dexterity': 'present', 'act5.mysterious-vial.life': 'present' } } };
  const target = { level: 60, className: 'Warrior', ascendancy: 'Titan', calculation: { campaignRewards: { 'act1.beira.cold-resistance': 'present', 'act1.king-in-mists.spirit': 'present', 'act4.tawhoa.lightning-resistance': 'present', 'act5.mysterious-vial.life': 'absent' } } };
  const original = structuredClone(current);
  const plan = targetProgression(current, target);
  assert.equal(plan.levelDelta, 40);
  assert.equal(plan.before.ascendancy, 'None');
  assert.equal(plan.after.ascendancy, 'Titan');
  assert.equal(plan.toAcquire, 1);
  assert.equal(plan.choices, 1);
  assert.equal(plan.review, 1);
  assert.equal(plan.next?.reward.title, 'Beira');
  const spirit = plan.acts[0].rewards.find(row => row.reward.title === 'King in the Mists');
  assert.equal(spirit?.action, 'verify');
  assert.equal(spirit?.current, 'Unknown');
  const choice = plan.acts[3].rewards.find(row => row.reward.title === 'Tawhoa');
  assert.equal(choice?.action, 'choice');
  assert.match(choice?.target ?? '', /Lightning Resistance/);
  assert.deepEqual(current, original);
});

test('absent identity and partially recorded choice are not assumed matched', () => {
  const plan = targetProgression({}, { tree: { className: 'Witch', ascendancy: 'Lich' }, calculation: { campaignRewards: { 'act4.tasalio.intelligence': 'absent' } } });
  assert.equal(plan.levelDelta, null);
  assert.equal(plan.before.className, null);
  assert.equal(plan.after.className, 'Witch');
  const choice = plan.acts[3].rewards.find(row => row.reward.title === 'Tasalio');
  assert.equal(choice?.action, 'verify');
  assert.equal(choice?.target, 'Attribute absent · resistance unknown');
});
