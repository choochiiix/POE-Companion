import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { isBowProjectileSpeedConversion, mapBowProjectileSpeedDamage, mapProjectileSpeedSource } from '../poe2/bow-projectile-speed.ts';
import { calculatePoe2 } from '../poe2/engine.ts';
import { poe2Rules } from '../poe2/rules.ts';

test('pinned bow mastery converts only increased and reduced projectile speed for bow hits', () => {
  const tree = JSON.parse(readFileSync(new URL('../../renderer/public/poe2/tree/tree.json', import.meta.url), 'utf8'));
  assert.equal(isBowProjectileSpeedConversion(tree.nodes['60764'].stats[0]), true);
  assert.equal(isBowProjectileSpeedConversion('Increases to Projectile Speed also apply to Damage with Bows'), false);
  const bow = { skillId: 'selected', kind: 'attack' as const, weaponClass: 'Bow' };
  assert.deepEqual(mapBowProjectileSpeedDamage('20% increased Projectile Speed', 'source', true, bow), [{
    id: 'source:bow-projectile-speed', stat: 'damage', kind: 'INC', value: 20,
    scope: 'global', skillId: 'selected', skillKind: 'attack',
  }]);
  assert.equal(mapBowProjectileSpeedDamage('10% reduced Projectile Speed', 's', true, bow)?.[0]?.value, -10);
  assert.deepEqual(mapBowProjectileSpeedDamage('20% increased Projectile Speed', 's', false, bow), []);
  assert.deepEqual(mapBowProjectileSpeedDamage('20% increased Projectile Speed', 's', true, { ...bow, weaponClass: 'Crossbow' }), []);
  assert.equal(mapBowProjectileSpeedDamage('20% increased Projectile Speed', 's', true, { skillId: 'selected', kind: 'attack' }), undefined);
  assert.equal(mapBowProjectileSpeedDamage('20% more Projectile Speed', 's', true, bow), undefined);
  assert.equal(mapBowProjectileSpeedDamage('20% increased Projectile Speed with Bows', 's', true, bow), undefined);
});

test('bow conversion adds increased projectile speed to hit damage once', () => {
  const input = { version: 1 as const, ruleset: poe2Rules.id, pools: {},
    sources: [{ id: 'passives', kind: 'passive' as const, modifiers: [
      ...mapProjectileSpeedSource('Increases and Reductions to Projectile Speed also apply to Damage with Bows', 'flag')!,
      ...mapProjectileSpeedSource('20% increased Projectile Speed', 'speed')!,
      { id: 'damage', stat: 'damage' as const, kind: 'INC' as const, value: 30 },
    ] }],
    skill: { id: 'shot', kind: 'attack' as const, weaponClass: 'Bow', damage: { physical: { min: 100, max: 100 } }, baseCritChance: 0 },
  };
  assert.equal(calculatePoe2(input).offence?.rawAverageHit, 150);
  assert.equal(calculatePoe2({ ...input, skill: { ...input.skill, weaponClass: 'Spear' } }).offence?.rawAverageHit, 130);
  const { weaponClass: _weaponClass, ...unknownSkill } = input.skill;
  assert.notEqual(calculatePoe2({ ...input, skill: unknownSkill }).validity['offence.averageHit']?.status, 'verified');
});
