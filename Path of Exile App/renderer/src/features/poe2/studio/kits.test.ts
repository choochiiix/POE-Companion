import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { newCharacter, remixBuild, startOptions, starts } from './model.ts';
import { getEquippedItem, type Poe2CharacterData } from '../character-model.ts';
import type { ItemCatalogData } from '../items-types.ts';
import type { SkillsSnapshot } from '../skills-types.ts';
import { resolvePoe2GemRequirements } from '../../../../../calculation-engine/poe2/gem-requirements.ts';

function fixture<T>(path: string): T {
  return JSON.parse(readFileSync(new URL(`../../../../public/poe2/${path}.json`, import.meta.url), 'utf8')) as T;
}

test('all 10 starter kits expose three source-valid level-one choices and remix preserves unrelated source', () => {
  const characters = fixture<Poe2CharacterData>('character/classes');
  const items = fixture<ItemCatalogData>('items/items');
  const { gems } = fixture<SkillsSnapshot>('skills/data');
  assert.equal(characters.classes.length, 10);
  assert.equal(Object.keys(starts).length, 10);
  let total = 0;
  for (const character of characters.classes) {
    const options = startOptions(character, gems, items);
    assert.equal(options.skills.length, 3, character.name);
    const weapon = options.weapon!;
    assert.ok(weapon.allowedSlots.includes('main-hand'));
    assert.equal(weapon.requirements.level, 1);
    for (const attribute of ['strength','dexterity','intelligence'] as const) assert.ok(weapon.requirements[attribute] <= Number(character.baseStats?.[attribute]));
    for (const skill of options.skills) {
      const build = newCharacter(character, '', 1, options, skill.id);
      const group = (build.poe2Skills as Record<string,unknown>[])[0];
      const definition = skill.skillDefinitions.find(row => row.id === group.skillDefinitionId)!;
      const part = definition.statSets.find(row => row.id === group.statSetId)!;
      assert.equal(definition.manuallyCasted, true);
      assert.equal(part.id, definition.statSets[Number(group.skillPart) - 1].id);
      if (skill.name === 'Rolling Slam') assert.equal(group.statSetId, 'RollingSlamFirstSlamPlayer');
      if (skill.name === 'Boneshatter') assert.equal(group.statSetId, 'BoneshatterShockwavePlayer');
      assert.equal(group.level, 1);
      assert.equal(group.quality, 0);
      assert.equal(group.selected, true);
      assert.equal(getEquippedItem(build, 'main-hand', 1)?.baseId, weapon.id);
      const allowed = skill.card?.weapons?.split(',').map(type => type.trim() === 'Quarterstaff' ? 'Warstaff' : type.trim());
      if (allowed?.length) assert.ok(allowed.includes(weapon.itemClass), `${character.name} · ${skill.name}`);
      const requirements = resolvePoe2GemRequirements({ selectedSkillId: definition.id, source: { id: skill.id, skillId: definition.id, kind: 'socketed-gem' },
        requiredLevel: part.levels.find(row => row.level === 1)?.requiredLevel, weights: skill.requirementWeights });
      assert.equal(requirements.requirementsKnown, true);
      assert.ok(requirements.requiredLevel! <= 1);
      for (const attribute of ['strength','dexterity','intelligence'] as const) assert.ok(requirements.requiredAttributes![attribute] <= Number(character.baseStats?.[attribute]));
      total += 1;
    }
  }
  assert.equal(total, 30);
  const base = { className: 'Witch', level: 1, weaponSet: 1, customData: { source: 'untouched', values: [1, 2] } };
  const donor = { className: 'Warrior', level: 12, weaponSet: 2, customData: { source: 'donor' } };
  const before = JSON.stringify(base);
  const after = remixBuild(base, donor, ['level']);
  assert.equal(after.level, 12);
  assert.equal(after.className, 'Witch');
  assert.equal(after.weaponSet, 1);
  assert.deepEqual(after.customData, base.customData);
  assert.equal(JSON.stringify(base), before);
});
