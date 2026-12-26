import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { activeProfile } from './profile.ts';
import { newCharacter, startOptions } from '../studio/model.ts';
import type { Poe2CharacterData } from '../character-model.ts';
import type { SkillsSnapshot } from '../skills-types.ts';
import type { ItemCatalogData } from '../items-types.ts';
import type { SkillGroupSave } from '../theorycrafting-skill-handoff.ts';

function fixture<T>(path: string): T {
  return JSON.parse(readFileSync(new URL(`../../../../public/poe2/${path}.json`, import.meta.url), 'utf8')) as T;
}
const { gems } = fixture<SkillsSnapshot>('skills/data');
const items = fixture<ItemCatalogData>('items/items');
const { classes } = fixture<Poe2CharacterData>('character/classes');

test('all starter profiles select exact pinned parts, manual Spark has Lightning and source dot is distinct', () => {
  let total = 0;
  for (const source of classes) {
    const options = startOptions(source, gems, items);
    for (const skill of options.skills) {
      const draft = newCharacter(source, '', 1, options, skill.id);
      const group = (draft.poe2Skills as SkillGroupSave[])[0];
      const profile = activeProfile({ ...skill }, group, draft);
      assert.equal(profile.definition?.id, group.skillDefinitionId);
      assert.equal(profile.statSet?.id, group.statSetId);
      assert.deepEqual(profile.blocked, [], `${source.name} ${skill.name}`);
      assert.ok(profile.components.size > 0 || profile.unknown.length > 0, `${source.name} ${skill.name}`);
      if (skill.name === 'Spark') {
        assert.equal(profile.manual, true); assert.equal(profile.spell, true); assert.equal(profile.hit, true);
        assert.deepEqual([...profile.components], ['Lightning']); assert.deepEqual(profile.unknown, []);
      }
      if (skill.name === 'Contagion') {
        assert.equal(profile.dot, true); assert.equal(profile.hit, false); assert.deepEqual([...profile.components], ['Chaos']);
      }
      if (profile.types.has('CrossbowAmmoSkill')) { assert.equal(profile.hit, false); assert.equal(profile.manual, false); }
      total += 1;
    }
  }
  assert.equal(total, 30);
});

test('explicit secondary triggered grant and invalid part do not inherit another grant’s components', () => {
  const triggered = gems.find(gem => gem.name === 'Spark' && gem.skillDefinitions.some(row => row.id === 'unique_earthbound_triggered_spark'))!;
  const definition = triggered.skillDefinitions[0];
  const group = { skillId: triggered.id, level: 1, quality: 0, selected: true, weaponSet: 1 as const, skillDefinitionId: definition.id, skillPart: 1 };
  const profile = activeProfile({ ...triggered }, group, { className: 'Witch', level: 1, weaponSet: 1 });
  assert.equal(profile.manual, false);
  assert.deepEqual([...profile.components], ['Lightning']);
  const invalid = activeProfile({ ...triggered }, { ...group, skillPart: 999 }, { className: 'Witch', level: 1, weaponSet: 1 });
  assert.equal(invalid.components.size, 0);
  assert.ok(invalid.blocked.some(reason => /source skill part/i.test(reason)));
});

test('sandbox checks the gem itself without requiring a character or weapon', () => {
  const skill = { ...gems.find(gem => gem.name === 'Rolling Slam' && gem.selectable)! };
  const grant = skill.skillDefinitions.find(row => row.primary)!;
  const group = {
    skillId: skill.id, level: 15, quality: 0, selected: true, weaponSet: 1 as const,
    skillDefinitionId: grant.id, statSetId: grant.statSets[0].id, skillPart: 1,
  };
  const character = activeProfile(skill, group, { level: 1, className: 'Warrior' });
  assert.match(character.blocked.join(' '), /requires character level/);
  assert.match(character.blocked.join(' '), /Mace/);
  const sandbox = activeProfile(skill, group, {}, 'sandbox');
  assert.deepEqual(sandbox.blocked, []);
  assert.deepEqual(sandbox.unknown, []);
  const invalid = activeProfile(skill, { ...group, skillPart: 999 }, {}, 'sandbox');
  assert.ok(invalid.blocked.some(reason => /source skill part/i.test(reason)));
});
