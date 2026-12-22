import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { calculatePoe2 } from '../../../../calculation-engine/poe2/index.ts';
import { adaptPoe2Build } from './calculations-adapter.ts';
import { readSkillGroups } from './skills-model.ts';

const skills = JSON.parse(readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));
const gem = skills.gems.find((entry: { name: string }) => entry.name === 'Freezing Salvo');
const characters = { game: 'poe2', classes: [{
  name: 'Ranger', ascendancies: [], baseStats: { life: 16, mana: 30, strength: 7, dexterity: 12, intelligence: 7 },
}] };
const weaponSets = { '1': { 'main-hand': { itemClass: 'Bow', weapon: {
  physicalDamageMin: 10, physicalDamageMax: 20, attackTimeMs: 1000, baseCritChance: 5,
} } } };

function adapt(fields: Record<string, unknown>) {
  return adaptPoe2Build({ className: 'Ranger', level: 10, weaponSets, poe2Skills: [{
    skillId: gem.id, statSetId: 'FreezingSalvoPlayer', level: 1, quality: 0, supports: [],
    selected: true, ...fields,
  }] }, { characters, skills });
}

test('zero-seal Freezing Salvo produces one production hit with cold conversion', () => {
  const input = adapt({ seals: 0 });
  assert.deepEqual(input.skill?.mechanicProfile?.hitReasons, []);
  assert.deepEqual(input.skill?.mechanicProfile?.dpsReasons, []);
  assert.deepEqual(input.skill?.intrinsicPhysicalConversion, { destination: 'cold', percent: 80 });
  assert.equal(input.skill?.damageEffectiveness, 0.48);
  assert.ok(calculatePoe2({ ...input, enemy: { evasion: 0, resistances: {} } }).offence!.dps! > 0);
});

test('Freezing Salvo requires an explicit zero-seal unmodified context', () => {
  for (const fields of [{}, { seals: 1 }, { seals: '0' }, { seals: 0, quality: 1 },
    { seals: 0, supports: ['unknown'] }]) {
    const input = adapt(fields);
    assert.ok(input.skill?.mechanicProfile?.dpsReasons.length);
  }
  const groups = readSkillGroups([0, 1, 10, 11, -1, '0'].map((seals, index) => ({
    groupId: String(index), skillId: gem.id, seals,
  })), [gem]);
  assert.deepEqual(groups.map(group => group.seals), [0, 1, 10, undefined, undefined, undefined]);
});
