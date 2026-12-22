import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { reservationGroupsForBuild } from './calculations-adapter.ts';

const skills = JSON.parse(readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));
function gemId(name: string): string {
  const gem = skills.gems.find((row: { name: string }) => row.name === name);
  assert.ok(gem, name);
  return gem.id;
}

test('pinned spirit-category active skills do not reserve Spirit', () => {
  const groups = reservationGroupsForBuild({
    poe2Skills: ['Pounce', 'Hand of Chayula', 'Ferocious Roar'].map(name => ({
      skillId: gemId(name), level: 1, quality: 0,
    })),
  }, { skills }, 1);
  assert.equal(groups.length, 3);
  assert.ok(groups.every(group => !group.persistent));
});

test('pinned persistent groups distinguish known costs from missing dynamic costs', () => {
  const groups = reservationGroupsForBuild({
    poe2Skills: ['Cast on Critical', 'Cast on Freeze', 'Blasphemy'].map(name => ({
      skillId: gemId(name), level: 1, quality: 0,
    })),
  }, { skills }, 1);
  assert.ok(groups.every(group => group.persistent));
  assert.deepEqual(groups.map(group => group.baseSpirit), [100, 60, undefined]);
  assert.ok(groups[2].unresolved?.length);
});

test('trigger energy loss does not make the known Spirit cost unresolved', () => {
  const [group] = reservationGroupsForBuild({ poe2Skills: [{
    skillId: gemId('Cast while Channelling'), skillDefinitionId: 'cast_while_channelling',
    statSetId: 'MetaCastWhileChannellingPlayer', level: 11, quality: 0,
  }] }, { skills }, 1);
  assert.equal(group?.baseSpirit, 100);
  assert.equal(group?.unresolved, undefined);
});
