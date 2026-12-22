import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { calculatePoe2, poe2Rules } from '../../../../calculation-engine/poe2/index.ts';
import { reservationGroupsForBuild } from './calculations-adapter.ts';

const skills = JSON.parse(readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));
function id(name: string): string {
  const gem = skills.gems.find((row: { name: string }) => row.name === name);
  assert.ok(gem, name);
  return gem.id;
}
function group(name: string, extra: Record<string, unknown> = {}) {
  return { groupId: name, skillId: id(name), level: 1, quality: 0, ...extra };
}

test('production reservation resolves independent socketed and life groups', () => {
  const atziri = id("Atziri's Communion");
  const groups = reservationGroupsForBuild({ poe2Skills: [
    group('Blasphemy', { socketedSkillIds: [id('Enfeeble'), id('Flammability')] }),
    group('Herald of Ash', { statSetId: 'HeraldOfAshPlayer', supports: [atziri],
      supportMetadata: { [atziri]: { level: 1, quality: 0 } } }),
    group('Cast on Critical'),
    group('Cast on Freeze', { enabled: false }),
  ] }, { skills }, 1);
  const result = calculatePoe2({ version: 1, ruleset: poe2Rules.id, sources: [], pools: { spirit: 250, life: 1000 },
    reservationGroups: groups });
  assert.equal(groups[1]?.unresolved, undefined, JSON.stringify(groups[1]));
  assert.deepEqual(result.reservation.groups.map(row => row.cost), [120, 0, 100]);
  assert.equal(result.reservation.used.value, 220);
  assert.equal(result.reservation.groups[1]?.lifePercent, 19.8);
});

test('unverified or duplicate socket relationships cannot establish a zero cost', () => {
  for (const socketedSkillIds of [undefined, [id('Herald of Ash')], [id('Enfeeble'), id('Enfeeble')]]) {
    const [groupInput] = reservationGroupsForBuild({ poe2Skills: [group('Blasphemy', { socketedSkillIds })] }, { skills }, 1);
    assert.ok(groupInput?.unresolved?.length);
  }
});
