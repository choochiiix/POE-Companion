import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { evaluateBuild, evaluateBuildMetricEligibility } from './evaluation.ts';
import { poe2CampaignRewardIds } from '../../../../calculation-engine/poe2/model.ts';
import { evaluatePoe2Phase4Eligibility } from '../../../../calculation-engine/poe2/eligibility.ts';

test('released class data resolves progression at every character level', () => {
  const characters = JSON.parse(readFileSync(new URL('../../../public/poe2/character/classes.json', import.meta.url), 'utf8'));
  const rewards = Object.fromEntries(poe2CampaignRewardIds.map(id => [id, 'absent']));
  assert.equal(characters.classes.length, 10);
  for (const row of characters.classes) {
    for (let level = 1; level <= 100; level++) {
      const label = `${row.name} level ${level}`;
      const evaluation = evaluateBuild({ className: row.name, level,
        calculation: { campaignRewards: rewards } }, { characters });
      const result = evaluation.result;
      assert.equal(result.attributes.strength.value, row.baseStats.strength, label);
      assert.equal(result.attributes.dexterity.value, row.baseStats.dexterity, label);
      assert.equal(result.attributes.intelligence.value, row.baseStats.intelligence, label);
      assert.equal(result.resources.life.value, row.baseStats.life + 12 * level + 2 * row.baseStats.strength, label);
      assert.equal(result.resources.mana.value, row.baseStats.mana + 4 * level + 2 * row.baseStats.intelligence, label);
      assert.equal(result.defences.playerAccuracy.value, 6 * (level - 1) + 6 * row.baseStats.dexterity, label);
      for (const metricId of ['attributes.strength', 'attributes.dexterity', 'attributes.intelligence',
        'resources.life', 'resources.mana', 'defences.playerAccuracy']) {
        assert.equal(evaluatePoe2Phase4Eligibility({ result, metricId, context: evaluation.context,
          legality: { equipment: 'verified', passives: 'verified' } }).status, 'eligible', `${label} ${metricId}`);
      }
    }
  }
});

test('an uncaptured released class and level becomes eligible through build legality', () => {
  const characters = JSON.parse(readFileSync(new URL('../../../public/poe2/character/classes.json', import.meta.url), 'utf8'));
  const tree = JSON.parse(readFileSync(new URL('../../../public/poe2/tree/tree.json', import.meta.url), 'utf8'));
  const rewards = Object.fromEntries(poe2CampaignRewardIds.map(id => [id, 'absent']));
  const root = tree.classes.find((row: { name: string }) => row.name === 'Druid').startNodeId;
  const build = { className: 'Druid', level: 37, tree: { allocatedNodeIds: [root],
    pointBudgetProvenance: 'controlled-level-only' }, calculation: { campaignRewards: rewards } };
  const evaluation = evaluateBuild(build, { characters, tree });
  assert.equal(evaluation.legality.equipment, 'verified');
  assert.equal(evaluation.legality.passives, 'verified');
  assert.equal(evaluateBuildMetricEligibility(evaluation, 'resources.life').status, 'eligible');
  const incoming = evaluateBuild(build, { characters, tree }, 0, undefined, undefined, { accuracy: 100 });
  assert.equal(incoming.result.defences.incomingChanceToHit.value, 98);
  assert.equal(evaluateBuildMetricEligibility(incoming, 'defences.incomingChanceToHit').status, 'eligible');
  const landedHit = evaluateBuild(build, { characters, tree }, 0, undefined, { damage: { physical: 100 } });
  assert.equal(landedHit.result.incomingHit?.afterDefences, 100);
  assert.equal(evaluateBuildMetricEligibility(landedHit, 'incomingHit.afterDefences').status, 'eligible');
  const penalty = evaluateBuild(build, { characters, tree }, -37);
  assert.equal(penalty.result.resistances.fire.effective, -37);
  assert.equal(evaluateBuildMetricEligibility(penalty, 'resistances.fire').status, 'eligible');
  assert.equal(evaluateBuildMetricEligibility(evaluateBuild(build, { characters, tree }, -201),
    'resistances.fire').status, 'rejected');
  for (const level of [0, 101, 3.5]) {
    assert.equal(evaluateBuildMetricEligibility(evaluateBuild({ ...build, level }, { characters, tree }),
      'resources.life').status, 'rejected');
  }
});
