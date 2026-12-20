import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { poe2CampaignRewardIds } from '../calculation-engine/poe2/model.ts';
import { evaluateBuild } from '../renderer/src/features/poe2/evaluation.ts';

const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const data = Object.fromEntries([
  ['characters', 'character/classes.json'], ['tree', 'tree/tree.json'],
  ['items', 'items/items.json'], ['skills', 'skills/data.json'],
].map(([key, path]) => [key, read('../renderer/public/poe2/' + path)]));

test('pinned Atziri conversion reserves life through the canonical build path', () => {
  const build = read('../renderer/src/features/poe2/intelligence/doctor-supported-fixture.json');
  build.calculation = { ...build.calculation, campaignRewards: Object.fromEntries(
    poe2CampaignRewardIds.map(id => [id, 'absent'])) };
  const support = 'Metadata/Items/Gem/SupportGemAtzirisCommunion';
  build.poe2Skills.push({ groupId: 'ash', skillId: 'Metadata/Items/Gems/SkillGemHeraldOfAsh',
    statSetId: 'HeraldOfAshPlayer', skillPart: 1, level: 1, quality: 0, weaponSet: 1,
    enabled: true, selected: false, supports: [support], supportMetadata: { [support]: { level: 1, quality: 0 } } });
  const result = evaluateBuild(build, data, 0, 0).result;
  assert.equal(result.reservation.groups[0].lifePercent, 19.8);
  assert.equal(result.reservation.used.value, 0);
  assert.equal(result.reservation.lifeReserved, Math.ceil(result.resources.life.value * 0.198));
  assert.equal(result.reservation.lifeRemaining, result.resources.life.value - result.reservation.lifeReserved);
  assert.equal(result.reservation.overReserved, false);
  delete build.calculation.campaignRewards['act1.candlemass.life'];
  assert.equal(evaluateBuild(build, data, 0, 0).result.reservation.overReserved, null);
});
