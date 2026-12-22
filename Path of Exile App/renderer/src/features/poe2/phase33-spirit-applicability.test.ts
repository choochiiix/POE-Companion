import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { resolvePoe2ReservationCosts } from '../../../../calculation-engine/poe2/spirit-reservation.ts';
import { resolvePoe2ScopedSpiritEfficiency } from '../../../../calculation-engine/poe2/scoped-spirit-efficiency.ts';
import { reservationGroupsForBuild } from './calculations-adapter.ts';

const skills = JSON.parse(readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));
const gemId = (name: string): string => {
  const gem = skills.gems.find((row: { name: string }) => row.name === name);
  assert.ok(gem, name);
  return gem.id;
};
const makeGroup = (name: string, extra: Record<string, unknown> = {}) => ({
  groupId: name, skillId: gemId(name), level: 1, quality: 0, weaponSet: 1,
  statSetId: skills.gems.find((row: { name: string }) => row.name === name)
    ?.skillDefinitions.find((row: { primary?: boolean }) => row.primary)?.statSets[0]?.id,
  enabled: true, supports: [], ...extra,
});

test('production reservation ignores disabled supports and keeps valid conversion', () => {
  const support = gemId("Atziri's Communion");
  const ash = makeGroup('Herald of Ash', { supports: [support], supportMetadata: {
    [support]: { level: 1, quality: 0, enabled: false },
  } });
  const [result] = reservationGroupsForBuild({ poe2Skills: [ash] }, { skills }, 1);
  assert.equal(result?.unresolved, undefined);
  assert.deepEqual(resolvePoe2ReservationCosts(result!), { cost: 30, lifePercent: 0 });
});

test('production reservation rejects invalid enabled support metadata', () => {
  const support = gemId("Atziri's Communion");
  const [result] = reservationGroupsForBuild({ poe2Skills: [makeGroup('Herald of Ash', {
    supports: [support], supportMetadata: { [support]: { level: 99, quality: 0 } },
  })] }, { skills }, 1);
  assert.ok(result?.supports?.[0]?.unresolved?.some(reason => reason.includes('Level 99 data is unavailable.')),
    JSON.stringify(result));
  assert.equal(resolvePoe2ReservationCosts(result!).cost, null);
});

test('inactive reservation groups are absent in both weapon-set directions', () => {
  const one = makeGroup('Herald of Ash', { weaponSet: 1 });
  const two = makeGroup('Herald of Ice', { weaponSet: 2 });
  const activeOne = reservationGroupsForBuild({ poe2Skills: [one, two] }, { skills }, 1);
  const activeTwo = reservationGroupsForBuild({ poe2Skills: [one, two] }, { skills }, 2);
  assert.deepEqual(activeOne.map(group => group.skillId), [one.skillId]);
  assert.deepEqual(activeTwo.map(group => group.skillId), [two.skillId]);
});

test('disabled groups remain zero cost while active groups reserve their selected level', () => {
  const active = makeGroup('Herald of Ash');
  const disabled = makeGroup('Herald of Ice', { enabled: false });
  const groups = reservationGroupsForBuild({ poe2Skills: [active, disabled] }, { skills }, 1);
  assert.deepEqual(groups.map(group => resolvePoe2ReservationCosts(group).cost), [30, 0]);
});

test('scoped efficiency applies to matching skill types and unknown types stay unresolved', () => {
  const line = [{ sourceIds: ['reservation_efficiency_+%_of_herald_skills'],
    valuesById: { 'reservation_efficiency_+%_of_herald_skills': 20 } }];
  assert.deepEqual(resolvePoe2ScopedSpiritEfficiency(line, ['Herald']), { efficiency: 20, unresolved: [] });
  const unknown = resolvePoe2ScopedSpiritEfficiency(line, undefined);
  assert.equal(unknown.efficiency, 0);
  assert.equal(unknown.unresolved.length, 1);
});
