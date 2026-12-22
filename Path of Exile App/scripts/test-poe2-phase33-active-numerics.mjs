import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { adaptPoe2Build } from '../renderer/src/features/poe2/calculations-adapter.ts';
import { calculatePoe2 } from '../calculation-engine/poe2/engine.ts';

const skills = JSON.parse(readFileSync(new URL('../renderer/public/poe2/skills/data.json', import.meta.url), 'utf8'));
test('direct spell profiles compose pinned level ranges, critical chance and cast time', () => {
  for (const name of ['Comet', 'Chaos Bolt']) {
    const gem = skills.gems.find(row => row.name === name);
    const definition = gem.skillDefinitions[0];
    const set = definition.statSets[0];
    for (const level of [1, 5, 20]) {
      const row = set.levels.find(entry => entry.level === level);
      const values = Object.assign({}, ...row.statLines.map(line => Object.fromEntries(
        (line.sourceIds ?? []).map((id, index) => [id, line.valuesById?.[id] ?? line.values?.[index]]))));
      const type = name === 'Comet' ? 'cold' : 'chaos';
      const min = values['spell_minimum_base_' + type + '_damage'];
      const max = values['spell_maximum_base_' + type + '_damage'];
      assert.ok(Number.isFinite(min) && Number.isFinite(max));
      const input = adaptPoe2Build({ className: 'Ranger', level: 50, poe2Skills: [
        { skillId: gem.id, statSetId: set.id, level, quality: 0, selected: true,
          ...(name === 'Comet' ? { skillInfusion: 'none' } : {}) },
      ] }, { skills });
      assert.deepEqual(input.skill.mechanicProfile.hitReasons, []);
      assert.deepEqual(input.skill.mechanicProfile.dpsReasons, []);
      const offence = calculatePoe2(input).offence;
      const expectedHit = (min + max) / 2 * (1 + row.baseCritChance / 100);
      const expectedRate = 1000 / definition.castTimeMs;
      assert.equal(offence.damage[type].min, min);
      assert.equal(offence.damage[type].max, max);
      assert.ok(Math.abs(offence.averageHit - expectedHit) < 1e-9);
      assert.ok(Math.abs(offence.dps - expectedHit * expectedRate) < 1e-9);
    }
  }
});

test('default bow shot composes the selected weapon and one attack period', () => {
  const gem = skills.gems.find(row => row.name === 'Bow Shot');
  const input = adaptPoe2Build({ className: 'Ranger', level: 10, weaponSets: { 1: { 'main-hand': {
    weapon: { physicalDamageMin: 10, physicalDamageMax: 20, attackTimeMs: 1000, baseCritChance: 5 },
  } } }, poe2Skills: [{ skillId: gem.id, level: 1, quality: 0, selected: true }] }, { skills });
  const offence = calculatePoe2(input).offence;
  assert.deepEqual(input.skill.mechanicProfile.dpsReasons, []);
  assert.equal(offence.rate, 1);
  assert.equal(offence.rawAverageHit, 15);
  assert.equal(offence.dps, 15.75);
});
