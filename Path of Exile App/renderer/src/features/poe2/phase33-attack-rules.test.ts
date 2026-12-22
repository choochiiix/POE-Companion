import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { directPoisonburstArrow, directTravelSlam, reviewedStormWave, reviewedChargedSlash } from './phase33-attack-rules.ts';

test('pinned Thunderous Leap has one travel impact and an explicit use-time floor', () => {
  const data = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
  const gem = data.gems.find((entry: { name: string }) => entry.name === 'Thunderous Leap');
  const definition = gem.skillDefinitions[0];
  const set = definition.statSets[0];
  for (const level of [1, 12, 20, 30, 40]) {
    const row = set.levels.find((entry: { level: number }) => entry.level === level);
    assert.ok(row);
    const lines = [...set.staticLines, ...row.statLines];
    assert.deepEqual(directTravelSlam(definition.types, lines, true, 1), {
      minimumUseTimeSeconds: 0.7,
    });
    assert.equal(directTravelSlam(definition.types, lines, false, 1), undefined);
    assert.equal(directTravelSlam(definition.types, lines, true, 2), undefined);
    assert.equal(directTravelSlam([...definition.types, 'Duration'], lines, true, 1), undefined);
    assert.equal(directTravelSlam(definition.types, [...lines,
      { sourceIds: ['base_number_of_projectiles'] }], true, 1), undefined);
    assert.equal(directTravelSlam(definition.types, lines.filter(
      (line: { sourceIds: string[] }) => !line.sourceIds.includes('skill_minimum_use_time_ms'),
    ), true, 1), undefined);
  }
});

test('Poisonburst Arrow separates its direct hit from its non-hitting poison cloud', () => {
  const data = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
  const gem = data.gems.find((entry: { name: string }) => entry.name === 'Poisonburst Arrow');
  const definition = gem.skillDefinitions[0];
  const [arrow, cloud] = definition.statSets;
  assert.ok(cloud.staticLines.some((line: { sourceIds: string[] }) =>
    line.sourceIds.includes('display_fake_attack_hit_poison')));
  for (const level of [1, 12, 20, 30, 40]) {
    const row = arrow.levels.find((entry: { level: number }) => entry.level === level);
    assert.ok(row);
    assert.equal(row.additionalAttackTime, 0);
    const ids = [...arrow.staticLines, ...row.statLines].flatMap(
      (line: { sourceIds: string[] }) => line.sourceIds);
    assert.equal(directPoisonburstArrow(definition.id, arrow.id, definition.types, ids, true), true);
    assert.equal(directPoisonburstArrow(definition.id, cloud.id, definition.types, ids, true), false);
    assert.equal(directPoisonburstArrow(definition.id, arrow.id, definition.types, ids, false), false);
    assert.equal(directPoisonburstArrow(definition.id, arrow.id, definition.types,
      [...ids, 'base_number_of_projectiles'], true), false);
    assert.equal(directPoisonburstArrow(definition.id, arrow.id,
      [...definition.types, 'Sustained'], ids, true), false);
  }
});

test('Storm Wave length and width describe one direct wave', () => {
  const data = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
  const gem = data.gems.find((entry: { name: string }) => entry.name === 'Storm Wave');
  const definition = gem.skillDefinitions[0];
  const set = definition.statSets[0];
  for (const level of [1, 12, 20, 30, 40]) {
    const row = set.levels.find((entry: { level: number }) => entry.level === level);
    assert.ok(row);
    assert.equal(row.additionalAttackTime, 0);
    assert.equal(row.attackSpeedModifier, -25);
    assert.equal(reviewedStormWave(definition, set, row, true), true);
    assert.equal(reviewedStormWave(definition, set, row, false), false);
    assert.equal(reviewedStormWave({ ...definition, statSets: [set, { id: 'aftershock' }] },
      set, row, true), false);
    assert.equal(reviewedStormWave(definition, set, { ...row,
      statLines: [...row.statLines, { sourceIds: ['active_skill_aftershock_damage_+%_final'] }] }, true), false);
  }
});

test('Charged Slash ordinary hit excludes readied and beam stat sets', () => {
  const data = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
  const gem = data.gems.find((entry: { name: string }) => entry.name === 'Charged Slash');
  const definition = gem.skillDefinitions[0];
  const [slash, readied, beam] = definition.statSets;
  for (const level of [1, 12, 20, 30, 40]) {
    const row = slash.levels.find((entry: { level: number }) => entry.level === level);
    assert.equal(row.additionalAttackTime, 0);
    assert.equal(reviewedChargedSlash(definition, slash, row, true), true);
    assert.equal(reviewedChargedSlash(definition, slash, row, false), false);
    assert.equal(reviewedChargedSlash(definition, readied, readied.levels[level - 1], true), false);
    assert.equal(reviewedChargedSlash(definition, beam, beam.levels[level - 1], true), false);
    assert.equal(reviewedChargedSlash(definition, slash, { ...row,
      statLines: [{ sourceIds: ['base_number_of_projectiles'] }] }, true), false);
  }
});
