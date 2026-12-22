import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { resolvePoe2ReservationCosts } from '../../../../calculation-engine/poe2/spirit-reservation.ts';
import { reservationGroupsForBuild } from './calculations-adapter.ts';

test('pinned Warrior requires explicit count and exempts its first two minions', () => {
  const skills = JSON.parse(readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));
  const skillId = 'Metadata/Items/Gems/SkillGemSkeletalWarriorWeaponSkill';
  const group = { groupId: 'warrior', skillId, level: 1, quality: 0, weaponSet: 1, enabled: true, supports: [] };
  const resolve = (activeMinionCount?: number) => reservationGroupsForBuild(
    { poe2Skills: [{ ...group, activeMinionCount }] }, { skills }, 1)[0];
  assert.ok(resolve().unresolved?.length);
  for (const [count, cost] of [[0, 0], [1, 0], [2, 0], [3, 60], [5, 180]]) {
    const result = resolve(count);
    assert.equal(result.unresolved, undefined);
    assert.equal(resolvePoe2ReservationCosts(result).cost, cost);
  }
});

test('captured spectres and companions cannot use placeholder costs', () => {
  const skills = JSON.parse(readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));
  for (const skillId of ['Metadata/Items/Gems/SkillGemSummonSpectre', 'Metadata/Items/Gems/SkillGemSummonBeast']) {
    const [group] = reservationGroupsForBuild({ poe2Skills: [{ groupId: 'captured', skillId,
      level: 1, quality: 0, activeMinionCount: 1, weaponSet: 1, enabled: true, supports: [] }] }, { skills }, 1);
    assert.equal(resolvePoe2ReservationCosts(group).cost, null);
  }
});

test('duplicate enabled reservation supports fail closed', () => {
  const skills = JSON.parse(readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));
  const support = skills.gems.find((gem: { name: string }) => gem.name === "Atziri's Communion").id;
  const herald = skills.gems.find((gem: { name: string }) => gem.name === 'Herald of Ash').id;
  const [group] = reservationGroupsForBuild({ poe2Skills: [{ groupId: 'duplicate', skillId: herald,
    level: 1, quality: 0, weaponSet: 1, enabled: true, supports: [support, support],
    supportMetadata: { [support]: { level: 1, quality: 0 } } }] }, { skills }, 1);
  assert.ok(group.unresolved?.some(reason => reason.includes('Duplicate enabled support')));
  assert.equal(resolvePoe2ReservationCosts(group).cost, null);
});
