import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { reviewedUnchargedFlickerStrike, reviewedUnchargedGlacialLance, reviewedUnchargedLightningSpear, reviewedUnchargedSpearThrow } from './phase33-attack-context-rules.ts';

test('Spear Throw requires explicit zero Frenzy Charges for the uncharged profile', () => {
  const data = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
  const gem = data.gems.find((entry: { name: string }) => entry.name === 'Spear Throw');
  const definition = gem.skillDefinitions[0];
  const [projectile, explosion] = definition.statSets;
  for (const level of [1, 12, 20, 30, 40]) {
    const row = projectile.levels.find((entry: { level: number }) => entry.level === level);
    assert.equal(row.attackSpeedModifier, -30);
    assert.deepEqual(reviewedUnchargedSpearThrow(gem.id, definition, projectile, row, true, 0),
      { additionalAttackTime: 0 });
    assert.equal(reviewedUnchargedSpearThrow(gem.id, definition, projectile, row, true, undefined), undefined);
    assert.equal(reviewedUnchargedSpearThrow(gem.id, definition, projectile, row, true, 1), undefined);
    assert.equal(reviewedUnchargedSpearThrow(gem.id, definition, explosion, explosion.levels[level - 1], true, 0), undefined);
    assert.equal(reviewedUnchargedSpearThrow(gem.id, definition, projectile, row, false, 0), undefined);
    assert.equal(reviewedUnchargedSpearThrow(gem.id, definition, projectile, {
      ...row, statLines: [{ sourceIds: ['base_number_of_projectiles'] }],
    }, true, 0), undefined);
  }
});

test('Flicker Strike has one strike without Power Charges', () => {
  const data = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
  const gem = data.gems.find((entry: { name: string }) => entry.name === 'Flicker Strike');
  const definition = gem.skillDefinitions[0];
  const set = definition.statSets[0];
  for (const level of [1, 12, 20, 30, 40]) {
    const row = set.levels.find((entry: { level: number }) => entry.level === level);
    assert.equal(reviewedUnchargedFlickerStrike(definition, set, row, true, 0), true);
    assert.equal(reviewedUnchargedFlickerStrike(definition, set, row, true, undefined), false);
    assert.equal(reviewedUnchargedFlickerStrike(definition, set, row, true, 1), false);
    assert.equal(reviewedUnchargedFlickerStrike(definition, set, row, false, 0), false);
    assert.equal(reviewedUnchargedFlickerStrike(definition, set, {
      ...row, statLines: [{ sourceIds: ['base_number_of_projectiles'] }],
    }, true, 0), false);
  }
});

test('Lightning Spear uncharged initial hit excludes secondary bolts', () => {
  const data = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
  const gem = data.gems.find((entry: { name: string }) => entry.name === 'Lightning Spear');
  const definition = gem.skillDefinitions[0];
  const [set, bolts] = definition.statSets;
  for (const level of [1, 12, 20, 30, 40]) {
    const row = set.levels.find((entry: { level: number }) => entry.level === level);
    assert.equal(reviewedUnchargedLightningSpear(definition, set, row, true, 0), true);
    assert.equal(reviewedUnchargedLightningSpear(definition, set, row, true, 1), false);
    assert.equal(reviewedUnchargedLightningSpear(definition, set, row, true, undefined), false);
    assert.equal(reviewedUnchargedLightningSpear(definition, bolts, bolts.levels[level - 1], true, 0), false);
    assert.equal(reviewedUnchargedLightningSpear(definition, set, row, false, 0), false);
    assert.equal(reviewedUnchargedLightningSpear(definition, set, { ...row,
      statLines: [{ sourceIds: ['base_number_of_projectiles'] }] }, true, 0), false);
  }
});

test('Glacial Lance uncharged fragments chill without shrapnel hits', () => {
  const data = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
  const gem = data.gems.find((entry: { name: string }) => entry.name === 'Glacial Lance');
  const definition = gem.skillDefinitions[0];
  const [lance, shrapnel] = definition.statSets;
  for (const level of [1, 12, 20, 30, 40]) {
    const row = lance.levels.find((entry: { level: number }) => entry.level === level);
    assert.equal(reviewedUnchargedGlacialLance(definition, lance, row, true, 0), true);
    assert.equal(reviewedUnchargedGlacialLance(definition, lance, row, true, 1), false);
    assert.equal(reviewedUnchargedGlacialLance(definition, lance, row, true, undefined), false);
    assert.equal(reviewedUnchargedGlacialLance(definition, shrapnel, shrapnel.levels[level - 1], true, 0), false);
    assert.equal(reviewedUnchargedGlacialLance(definition, lance, row, false, 0), false);
    assert.equal(reviewedUnchargedGlacialLance(definition, lance, { ...row,
      statLines: [...row.statLines, { sourceIds: ['base_number_of_projectiles'] }] }, true, 0), false);
  }
});
