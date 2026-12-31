import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { freshStartState, newCharacter, remixBuild, startOptions, starts } from './model.ts';
import { getEquippedItem, type Poe2CharacterData } from '../character-model.ts';
import type { ItemCatalogData } from '../items-types.ts';
import type { SkillsSnapshot } from '../skills-types.ts';
import { resolvePoe2GemRequirements } from '../../../../../calculation-engine/poe2/gem-requirements.ts';
import { poe2CampaignRewardIds } from '../../../../../calculation-engine/poe2/model.ts';
import { evaluateBuild, evaluateBuildMetricEligibility } from '../evaluation.ts';
import { validateBuild } from '../platform.ts';
import type { StarterData } from './starter-data.ts';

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

test('generated starter subset round-trips to the exact 30 full-catalog Studio builds', () => {
  const fullCharacters = fixture<Poe2CharacterData>('character/classes');
  const fullItems = fixture<ItemCatalogData>('items/items');
  const { gems: fullGems } = fixture<SkillsSnapshot>('skills/data');
  const compact = fixture<StarterData>('studio/starter-data');
  assert.equal(compact.snapshotId, 'poe2-1.0.0-hotfix9');
  assert.equal(compact.characters.classes.length, 10);
  assert.equal(compact.skills.gems.length, 22);
  assert.equal(compact.items.bases.length, 8);
  const roundTripped = JSON.parse(JSON.stringify(compact)) as StarterData;
  let fixtureCount = 0;
  for (const source of fullCharacters.classes) {
    const compactSource = roundTripped.characters.classes.find(row => row.name === source.name)!;
    const fullOptions = startOptions(source, fullGems, fullItems);
    const compactOptions = startOptions(compactSource, roundTripped.skills.gems as never,
      roundTripped.items as ItemCatalogData);
    assert.deepEqual(compactOptions, fullOptions, source.name);
    for (const skill of fullOptions.skills) {
      const fullBuild = newCharacter(source, '', 1, fullOptions, skill.id);
      const compactGem = compactOptions.skills.find(row => row.id === skill.id)!;
      const compactBuild = newCharacter(compactSource, '', 1, compactOptions, compactGem.id);
      assert.deepEqual(compactBuild, fullBuild, `${source.name} · ${skill.name}`);
      fixtureCount += 1;
    }
  }
  assert.equal(fixtureCount, 30);
});

test('direct level-one and level-two starts keep earned allowance separate from unearned campaign rewards', () => {
  const characters = fixture<Poe2CharacterData>('character/classes');
  const gems = fixture<SkillsSnapshot>('skills/data').gems;
  const items = fixture<ItemCatalogData>('items/items');
  for (const source of characters.classes) {
    const state = freshStartState(source, 1, '');
    const tree = state.tree as Record<string, unknown>;
    assert.deepEqual(tree.allocatedNodeIds, []);
    assert.equal(tree.passivePointBudget, 0);
    assert.equal(tree.ascendancyPointBudget, 0);
    assert.deepEqual(tree.weaponSetPointBudgets, { '1': 0, '2': 0, '3': 0 });
    const rewards = (state as { calculation: { campaignRewards: Record<string, string> } }).calculation.campaignRewards;
    assert.deepEqual(Object.keys(rewards).sort(), [...poe2CampaignRewardIds].sort());
    assert.ok(Object.values(rewards).every(value => value === 'absent'));
    const levelTwo = freshStartState(source, 2, '');
    assert.equal((levelTwo.tree as Record<string, unknown>).passivePointBudget, 1);
    assert.equal(Object.hasOwn(levelTwo.calculation as object, 'campaignRewards'), false);
    assert.deepEqual(freshStartState(source, 1, source.ascendancies[0]?.name ?? 'Ascendancy'), {});
    const options = startOptions(source, gems, items);
    const fresh = newCharacter(source, '', 1, options, options.skills[0]!.id);
    const direct = newCharacter(source, '', 2, options, options.skills[0]!.id);
    assert.equal((direct.tree as Record<string, unknown>).passivePointBudget, 1);
    assert.equal((fresh.calculation as Record<string, unknown>).studioFreshStart, true);
    assert.equal(Object.hasOwn(direct.calculation as object, 'studioFreshStart'), false);
  }
});

test('30 saved starter fixtures keep defensive eligibility evidence including the pinned Spear Throw display grant and gating DPS', () => {
  const characters = fixture<Poe2CharacterData>('character/classes');
  const items = fixture<ItemCatalogData>('items/items');
  const { gems } = fixture<SkillsSnapshot>('skills/data');
  const data = {
    characters,
    items,
    skills: fixture<SkillsSnapshot>('skills/data'),
    tree: fixture('tree/tree'),
  };
  let fixtures = 0, lifeEligible = 0, coldEligible = 0, spiritEligible = 0, averageHitEligible = 0, dpsEligible = 0;
  const blockers: string[] = [];
  for (const source of characters.classes) {
    const options = startOptions(source, gems, items);
    for (const skill of options.skills) {
      const created = newCharacter(source, '', 1, options, skill.id);
      const saved = validateBuild(JSON.parse(JSON.stringify(created)));
      assert.deepEqual(saved, created, `${source.name} · ${skill.name} save/reload`);
      const evaluation = evaluateBuild(saved, data, 0, 0);
      const check = (id: string) => evaluateBuildMetricEligibility(evaluation, id);
      const life = check('resources.life');
      const cold = check('resistances.cold');
      const spirit = check('reservation.remaining');
      const average = check('offence.averageHit');
      const dps = check('offence.dps');
      lifeEligible += Number(life.status === 'eligible');
      coldEligible += Number(cold.status === 'eligible');
      spiritEligible += Number(spirit.status === 'eligible');
      averageHitEligible += Number(average.status === 'eligible');
      dpsEligible += Number(dps.status === 'eligible');
      if (life.status !== 'eligible') blockers.push(`${source.name} · ${skill.name}: ${life.reasons.join(' ')}`);
      if (source.name === 'Huntress') {
        const changed = structuredClone(saved);
        const hand = (changed.weaponSets as Record<string, Record<string, { implicit: { id: string }[] }>>)['1']!['main-hand']!;
        hand.implicit[0]!.id = 'UnfamiliarGrant';
        const unknown = evaluateBuild(changed, data, 0, 0);
        assert.equal(evaluateBuildMetricEligibility(unknown, 'resources.life').status, 'unknown');
        assert.ok(unknown.result.diagnostics.some(row => /spear throw/i.test(row.effect)));
      }
      fixtures += 1;
    }
  }
  assert.equal(fixtures, 30);
  assert.equal(lifeEligible, 30, blockers.join('\n'));
  assert.equal(coldEligible, 30);
  assert.equal(spiritEligible, 30);
  assert.equal(averageHitEligible, 2);
  assert.equal(dpsEligible, 0);
  assert.deepEqual(blockers, []);
});
