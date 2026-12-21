import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { calculatePoe2 } from '../../../../calculation-engine/poe2/index.ts';
import { adaptPoe2Build } from './calculations-adapter.ts';

const skills = JSON.parse(readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));
const gem = skills.gems.find((entry: { name: string }) => entry.name === 'Freezing Shards');
const characters = { game: 'poe2', classes: [{
  name: 'Warrior', ascendancies: [], baseStats: { life: 16, mana: 30, strength: 12, dexterity: 7, intelligence: 7 },
}] };

function adapt(quality: number, projectileHits?: unknown) {
  return adaptPoe2Build({ className: 'Warrior', level: 10, poe2Skills: [{
    skillId: gem.id, statSetId: 'FreezingShardsPlayer', level: 10, quality, selected: true, projectileHits,
  }] }, { characters, skills });
}

test('Freezing Shards production DPS scales with explicit landed projectiles', () => {
  for (const quality of [0, 20]) {
    const results = [1, 3, 5].map(projectileHits => {
      const input = adapt(quality, projectileHits);
      assert.equal(input.skill?.hitsPerUse, projectileHits);
      assert.deepEqual(input.skill?.mechanicProfile?.hitReasons, []);
      assert.deepEqual(input.skill?.mechanicProfile?.dpsReasons, []);
      return calculatePoe2({ ...input, enemy: { resistances: { cold: 0 } } }).offence!;
    });
    assert.ok(results[0]!.averageHit > 0);
    assert.ok(results[0]!.dps! > 0);
    for (const [index, count] of [1, 3, 5].entries()) {
      assert.equal(results[index]!.averageHit, results[0]!.averageHit);
      assert.ok(Math.abs(results[index]!.dps! - results[0]!.dps! * count) < 1e-8);
    }
  }
});

test('Freezing Shards missing or invalid counts do not establish whole-skill DPS', () => {
  for (const count of [undefined, 0, 6, 1.5, '3']) {
    const input = adapt(0, count);
    assert.equal(input.skill?.hitsPerUse, undefined);
    assert.ok(input.skill?.mechanicProfile?.dpsReasons.length);
  }
});
