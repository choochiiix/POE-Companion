import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { adaptPoe2Build } from './calculations-adapter.ts';

const skills = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
const items = JSON.parse(readFileSync('renderer/public/poe2/items/items.json', 'utf8'));
const shield = Object.values(items.bases).find((item: any) =>
  item.itemClass === 'TowerShield' && item.baseStats?.armour === 18) as any;

test('selected shield attacks use the active off-hand local armour and exact level', () => {
  assert.ok(shield);
  const gem = skills.gems.find((row: any) => row.name === 'Resonating Shield');
  const definition = gem.skillDefinitions[0];
  const set = definition.statSets[0];
  for (const level of [1, 20]) {
    const row = set.levels.find((entry: any) => entry.level === level);
    const build = {
      weaponSet: 2,
      weaponSets: { '1': {}, '2': { 'off-hand': { baseId: shield.id } } },
      poe2Skills: [{ skillId: gem.id, skillDefinitionId: definition.id, statSetId: set.id,
        level, quality: 0, selected: true, weaponSet: 2 }],
    };
    const result = adaptPoe2Build(build, { skills, items }).skill;
    assert.deepEqual(result?.weaponDamage?.physical, {
      min: row.basePhysicalOffHand.min + 5,
      max: row.basePhysicalOffHand.max + 7,
    });
    assert.equal(result?.baseCritChance, 5);
    const invalid = adaptPoe2Build({ ...build, weaponSets: { '2': { 'off-hand': { baseId: 'missing' } } } }, { skills, items });
    assert.equal(invalid.skill?.weaponDamage, undefined);
  }
});
