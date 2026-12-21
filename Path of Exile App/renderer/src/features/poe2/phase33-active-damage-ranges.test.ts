import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { activeSpellDamage } from './active-spell-damage.ts';

const { gems } = JSON.parse(readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));

test('multi-element source sets retain each exact-level range independently', () => {
  for (const [name, setId, elements] of [
    ['Comet', 'CometFireInfusionPlayer', ['cold', 'fire']],
    ["His Foul Emergence", 'HisFoulEmergencePlayer', ['chaos', 'physical']],
    ['Skyfall', 'SkyfallPlayer', ['cold', 'physical']],
  ] as const) {
    const gem = gems.find((entry: { name: string }) => entry.name === name);
    const set = gem.skillDefinitions[0].statSets.find((entry: { id: string }) => entry.id === setId);
    assert.ok(set, name);
    for (const level of [1, 10, 20]) {
      const row = set.levels.find((entry: { level: number }) => entry.level === level);
      const result = activeSpellDamage(row, set);
      assert.deepEqual(result.issues, [], name);
      for (const element of elements) {
        const min = 'spell_minimum_base_' + element + '_damage';
        const max = 'spell_maximum_base_' + element + '_damage';
        const line = row.statLines.find((entry: { sourceIds: string[] }) =>
          entry.sourceIds.includes(min) && entry.sourceIds.includes(max));
        assert.ok(line, name + '/' + element);
        assert.equal(result.damage[element]?.min, row.valuesById[min] ?? line.values[0]);
        assert.equal(result.damage[element]?.max, row.valuesById[max] ?? line.values[1]);
      }
    }
  }
});
