import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { skillMechanicProfile } from './active-mechanic-profile.ts';
import { adaptPoe2Build } from './calculations-adapter.ts';
import { evaluatePoe2 } from '../../../../calculation-engine/poe2/provider.ts';

test('unidentified active lines cannot qualify as pin effects', () => {
  const level = { level: 1, statLines: [] };
  const set = { id: 'set', levels: [level], staticLines: [{ sourceIds: [], text: 'Unknown effect' }] };
  const definition = { id: 'skill', types: ['Spell', 'Hit'], statSets: [set] };
  const profile = skillMechanicProfile(definition, set, level, 1, 'spell');
  assert.ok(profile?.hitReasons.some(reason => reason.includes('Unknown effect')));
});

test('identified pin effects remain hit-neutral', () => {
  const level = { level: 1, statLines: [] };
  const set = { id: 'set', levels: [level], staticLines: [
    { sourceIds: ['active_skill_pins_as_though_dealt_damage_+%_final'] },
  ] };
  const definition = { id: 'skill', types: ['Spell', 'Hit'], statSets: [set] };
  assert.deepEqual(skillMechanicProfile(definition, set, level, 1, 'spell')?.hitReasons, []);
});

test('a direct area spell permits hit-neutral shock chance alongside its radius and damage', () => {
  const level = { level: 1, statLines: [
    { sourceIds: ['spell_minimum_base_lightning_damage', 'spell_maximum_base_lightning_damage'] },
  ] };
  const set = { id: 'LightningBoltPlayer', levels: [level], staticLines: [
    { sourceIds: ['active_skill_base_area_of_effect_radius'] },
    { sourceIds: ['active_skill_shock_chance_+%_final'] },
  ] };
  const definition = { id: 'lightning_bolt', castTimeMs: 850,
    types: ['Spell', 'Hit', 'Area', 'AreaSpell', 'Cascadable', 'Lightning'], statSets: [set] };
  const profile = skillMechanicProfile(definition, set, level, 1, 'spell');
  assert.deepEqual(profile?.hitReasons, []);
  assert.deepEqual(profile?.dpsReasons, []);
  const repeated = { ...definition, types: [...definition.types, 'Duration'] };
  assert.ok(skillMechanicProfile(repeated, set, level, 1, 'spell')?.dpsReasons.length);
});

test('pinned bow primary hits do not inherit secondary targets as repeated hits', () => {
  const catalog = JSON.parse(readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));
  for (const name of ['Ice Shot', 'Lightning Arrow']) {
    const gem = catalog.gems.find((entry: { name: string; gemType: string }) =>
      entry.name === name && entry.gemType === 'active');
    const definition = gem.skillDefinitions[0];
    const set = definition.statSets[0];
    const level = set.levels[0];
    const profile = skillMechanicProfile(definition, set, level, level.level, 'attack', true, gem.id);
    assert.deepEqual(profile?.hitReasons, [], name);
    if (name === 'Lightning Arrow') assert.ok(profile?.dpsReasons.length);
    else assert.deepEqual(profile?.dpsReasons, [], name);
    assert.ok(skillMechanicProfile(definition, set, level, level.level, 'attack', false, gem.id)?.dpsReasons.length);
    const changed = { ...definition, types: [...definition.types, 'Duration'] };
    assert.ok(skillMechanicProfile(changed, set, level, level.level, 'attack', true, gem.id)?.dpsReasons.length);
  }
});

test('pinned directional attack waves retain one direct hit', () => {
  const catalog = JSON.parse(readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));
  for (const name of ['Wind Blast', 'Wave of Frost']) {
    const gem = catalog.gems.find((entry: { name: string; gemType: string }) =>
      entry.name === name && entry.gemType === 'active');
    const definition = gem.skillDefinitions[0];
    const set = definition.statSets[0];
    const level = set.levels[0];
    const profile = skillMechanicProfile(definition, set, level, level.level, 'attack', true, gem.id);
    assert.deepEqual(profile?.hitReasons, [], name);
    assert.deepEqual(profile?.dpsReasons, [], name);
    assert.ok(skillMechanicProfile(definition, set, level, level.level, 'attack', false, gem.id)?.dpsReasons.length);
  }
});

test('Exsanguinate initial hit excludes chain bonuses and corrupted blood', () => {
  const catalog = JSON.parse(readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));
  const gem = catalog.gems.find((entry: { name: string; gemType: string }) =>
    entry.name === 'Exsanguinate' && entry.gemType === 'active');
  const definition = gem.skillDefinitions[0];
  const set = definition.statSets[0];
  const level = set.levels[0];
  const profile = skillMechanicProfile(definition, set, level, level.level, 'spell');
  assert.deepEqual(profile?.hitReasons, []);
  assert.ok(profile?.dpsReasons.some(reason => reason.includes('Chained hits')));
  const changed = { ...definition, id: 'unknown' };
  assert.ok(skillMechanicProfile(changed, set, level, level.level, 'spell')?.dpsReasons.length);
});

test('conditional strike explosions block whole-skill DPS', () => {
  const catalog = JSON.parse(readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));
  for (const name of ['Blade of Night', 'Blood Hunt', 'Engage', 'Shattering Palm', 'Siphoning Strike']) {
    const gem = catalog.gems.find((entry: { name: string; gemType: string }) =>
      entry.name === name && entry.gemType === 'active');
    const definition = gem.skillDefinitions[0];
    const set = definition.statSets[0];
    const level = set.levels[0];
    const profile = skillMechanicProfile(definition, set, level, level.level, 'attack', true, gem.id);
    assert.deepEqual(profile?.hitReasons, [], name);
    assert.ok(profile?.dpsReasons.some(reason => reason.includes('Conditional secondary damage')), name);
  }
});

test('direct attack profiles use current weapon timing through the calculation engine', () => {
  const skills = JSON.parse(readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));
  for (const [name, speed] of [['Ice Shot', 0.9], ['Wind Blast', 0.75], ['Wave of Frost', 0.55]] as const) {
    const gem = skills.gems.find((entry: { name: string }) => entry.name === name);
    const definition = gem.skillDefinitions[0];
    for (const attackTimeMs of [1000, 2000]) {
      const input = adaptPoe2Build({
        weaponSets: { '1': { 'main-hand': { weapon: {
          physicalDamageMin: 10, physicalDamageMax: 20, attackTimeMs, baseCritChance: 5,
        } } } },
        poe2Skills: [{ skillId: gem.id, skillDefinitionId: definition.id,
          statSetId: definition.statSets[0].id, level: 1, selected: true }],
      }, { skills });
      const offence = evaluatePoe2(input).result.offence;
      assert.ok(offence?.rate != null && offence.dps != null && offence.averageHit != null);
      assert.ok(Math.abs(offence.rate - speed * 1000 / attackTimeMs) < 1e-12);
      assert.ok(Math.abs(offence.dps - offence.averageHit * offence.rate) < 1e-12);
    }
  }
});
