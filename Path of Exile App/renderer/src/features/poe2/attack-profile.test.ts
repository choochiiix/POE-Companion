import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { defaultProjectileAttack, isDefaultMeleeStrike, isSingleMeleeStrike, resolveAttackTiming } from './attack-profile.ts';
import { independentActiveHitEffects, skillMechanicProfile } from './active-mechanic-profile.ts';

test('pinned cannot-be-evaded flag applies only to the selected attack', () => {
  const data = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
  const gem = data.gems.find((entry: { name: string }) => entry.name === 'Anchor Drop');
  const definition = gem.skillDefinitions[0];
  const set = definition.statSets[0];
  const row = set.levels[0];
  assert.ok([...set.staticLines, ...row.statLines].some((line: { sourceIds: string[] }) =>
    line.sourceIds.includes('global_always_hit')));
  assert.equal(skillMechanicProfile(definition, set, row, row.level, 'attack', true, gem.id)?.alwaysHits, true);
  assert.equal(skillMechanicProfile(definition, set, row, row.level, 'spell', true, gem.id)?.alwaysHits, undefined);
  assert.equal(independentActiveHitEffects(['melee_range_+']), true);
  assert.equal(independentActiveHitEffects(['melee_range_+', 'global_always_hit']), false);
});

test('attack timing keeps skill speed separate from additional seconds', () => {
  assert.deepEqual(resolveAttackTiming(0.8, 0.15, 20), {
    baseTime: 0.9500000000000001, baseSpeedModifier: 20,
  });
  assert.equal(resolveAttackTiming(1, undefined, 0), undefined);
  assert.equal(resolveAttackTiming(1, -2, 0), undefined);
  assert.equal(resolveAttackTiming(1, 0, -100), undefined);
});

test('pinned Armour Breaker strike uses selected source flags at multiple levels', () => {
  const data = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
  const gem = data.gems.find((entry: { name: string }) => entry.name === 'Armour Breaker');
  const definition = gem.skillDefinitions[0];
  const set = definition.statSets[0];
  for (const level of [1, 12, 20, 30, 40]) {
    const row = set.levels.find((entry: { level: number }) => entry.level === level);
    assert.ok(row);
    const ids: string[] = [...set.staticLines, ...row.statLines].flatMap((line: { sourceIds: string[] }) => line.sourceIds);
    assert.equal(isSingleMeleeStrike(definition.types, ids, true), true);
    assert.equal(isSingleMeleeStrike(definition.types, ids, false), false);
    assert.equal(isSingleMeleeStrike([...definition.types, 'Projectile'], ids, true), false);
    assert.equal(resolveAttackTiming(1, row.additionalAttackTime, row.attackSpeedModifier)?.baseTime, 1.15);
  }
});


test('pinned default melee strikes share the direct single-weapon profile', () => {
  const data = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
  for (const name of ['Axe Slash', 'Claw Stab', 'Dagger Stab', 'Flail Strike',
    'Mace Strike', 'Punch', 'Quarterstaff Strike', 'Spear Stab']) {
    const gem = data.gems.find((entry: { name: string; id: string }) =>
      entry.name === name && entry.id.startsWith('Metadata/Items/Gem/SkillGemPlayerDefault'));
    assert.ok(gem, name);
    const definition = gem.skillDefinitions[0];
    const set = definition.statSets[0];
    for (const level of [1, 10, 20, 40]) {
      const row = set.levels.find((entry: { level: number }) => entry.level === level);
      assert.ok(row, name);
      const ids: string[] = [...set.staticLines, ...row.statLines]
        .flatMap((line: { sourceIds: string[] }) => line.sourceIds);
      assert.equal(isDefaultMeleeStrike(gem.id, definition.types, ids, true), true, name);
      assert.equal(isDefaultMeleeStrike(gem.id, definition.types, ids, false), false, name);
      assert.equal(isDefaultMeleeStrike(gem.id, [...definition.types, 'Duration'], ids, true), false);
    }
  }
});


test('default projectile attacks retain separate bow and crossbow delivery', () => {
  const data = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
  for (const [name, delivery] of [['Bow Shot', 'bow'], ['Crossbow Shot', 'crossbow']] as const) {
    const gem = data.gems.find((entry: { name: string }) => entry.name === name);
    assert.ok(gem);
    const definition = gem.skillDefinitions[0];
    const set = definition.statSets[0];
    for (const level of [1, 10, 20, 40]) {
      const row = set.levels.find((entry: { level: number }) => entry.level === level);
      const ids: string[] = [...set.staticLines, ...row.statLines]
        .flatMap((line: { sourceIds: string[] }) => line.sourceIds);
      assert.equal(defaultProjectileAttack(gem.id, definition.types, ids), delivery);
      assert.equal(defaultProjectileAttack(gem.id, definition.types, ['base_number_of_projectiles']), undefined);
      assert.equal(defaultProjectileAttack(gem.id, [...definition.types, 'Duration'], ids), undefined);
    }
  }
});
