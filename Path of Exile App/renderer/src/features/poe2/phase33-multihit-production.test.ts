import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { calculatePoe2 } from '../../../../calculation-engine/poe2/index.ts';
import { adaptPoe2Build } from './calculations-adapter.ts';

const skills = JSON.parse(readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));
const characters = { game: 'poe2', classes: [{
  name: 'Warrior', ascendancies: [], baseStats: { life: 16, mana: 30, strength: 12, dexterity: 7, intelligence: 7 },
}] };
const weaponSets = { '1': { 'main-hand': { weapon: {
  physicalDamageMin: 10, physicalDamageMax: 20, attackTimeMs: 1000, baseCritChance: 5,
} } } };
const cases = [
  { name: 'Ethereal Knives', statSetId: 'EtherealKnivesPlayer', context: { fromStealth: false } },
  { name: 'Whirling Blades', statSetId: 'WhirlingBladesPlayer', context: { darknessSpent: 0 } },
];

function adapt(name: string, statSetId: string, fields: Record<string, unknown>) {
  const gem = skills.gems.find((entry: { name: string }) => entry.name === name);
  return adaptPoe2Build({ className: 'Warrior', level: 10, weaponSets, poe2Skills: [{
    skillId: gem.id, statSetId, level: 1, quality: 0, supports: [], selected: true, ...fields,
  }] }, { characters, skills });
}

test('multi-hit attacks scale production DPS without changing each landed hit', () => {
  for (const { name, statSetId, context } of cases) {
    const results = [1, 3].map(projectileHits => {
      const input = adapt(name, statSetId, { ...context, projectileHits });
      assert.equal(input.skill?.hitsPerUse, projectileHits, name);
      assert.deepEqual(input.skill?.mechanicProfile?.hitReasons, [], name);
      assert.deepEqual(input.skill?.mechanicProfile?.dpsReasons, [], name);
      return calculatePoe2({ ...input, enemy: { evasion: 0, resistances: {} } }).offence!;
    });
    assert.ok(results[0]!.averageHit > 0);
    assert.ok(results[0]!.dps! > 0);
    assert.equal(results[1]!.averageHit, results[0]!.averageHit);
    assert.ok(Math.abs(results[1]!.dps! - results[0]!.dps! * 3) < 1e-8);
  }
});

test('multi-hit attacks require explicit ordinary context and unmodified projectile counts', () => {
  const support = skills.gems.find((entry: { name: string }) => entry.name === 'Brutality I').id as string;
  for (const { name, statSetId, context } of cases) {
    for (const fields of [
      { projectileHits: 3 },
      { ...context, projectileHits: 0 },
      { ...context, projectileHits: 21 },
      { ...context, projectileHits: 3, quality: 20 },
      { ...context, projectileHits: 3, supports: ['unknown-support'] },
      { ...context, projectileHits: 3, supports: [support], supportMetadata: { [support]: { level: 1, quality: 0 } } },
      { ...context, projectileHits: 3, fromStealth: true, darknessSpent: 1 },
    ]) {
      const input = adapt(name, statSetId, fields);
      assert.equal(input.skill?.hitsPerUse, undefined, name);
      assert.ok(input.skill?.mechanicProfile?.dpsReasons.length, name);
    }
  }
});
