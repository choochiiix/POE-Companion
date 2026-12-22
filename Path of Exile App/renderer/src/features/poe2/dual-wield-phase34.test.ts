import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { selectedDualWieldDamageMore, selectedDualWieldProfile } from './dual-wield-profile.ts';
import { evaluateBuild, evaluateBuildMetricEligibility } from './evaluation.ts';
import { poe2CampaignRewardIds } from '../../../../calculation-engine/poe2/model.ts';

const data = JSON.parse(
  readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'),
);
const tree = JSON.parse(
  readFileSync(new URL('../../../public/poe2/tree/tree.json', import.meta.url), 'utf8'),
);
const gem = data.gems.find(
  (value: { id: string }) => value.id === 'Metadata/Items/Gems/SkillGemSkewer',
);
assert.ok(gem);
const definition = gem.skillDefinitions.find((value: { id: string }) => value.id === 'Skewer');
assert.ok(definition);
const set = definition.statSets.find((value: { id: string }) => value.id === 'SkewerPlayer');
assert.ok(set);
const weapon = {
  itemClass: 'One Hand Sword',
  weaponDamage: { physical: { min: 10, max: 20 } },
  damage: { physical: { min: 10, max: 20 } },
  baseTime: 0.8,
  baseCritChance: 5,
  accuracy: 20,
  weaponBaseAccuracy: 20,
};

test('Skewer uses both eligible sword hands for all exact paired damage rows', () => {
  for (const level of set.levels) {
    const paired = [...set.staticLines, ...level.statLines].find(
      (line: { sourceIds: string[] }) =>
        line.sourceIds.length === 2 &&
        line.sourceIds.includes('display_skill_hits_with_both_weapons_when_dual_wielding'),
    );
    assert.ok(paired);
    const amount = paired.valuesById['active_skill_damage_+%_final_while_dual_wielding'];
    assert.equal(typeof amount, 'number');
    assert.equal(amount, 30);
    assert.equal(selectedDualWieldDamageMore(set, level), amount);
    const profile = selectedDualWieldProfile(definition, set, level, weapon, weapon, [
      'One Hand Sword',
    ]);
    assert.equal(profile?.mode, 'separate-hits');
    assert.equal(
      selectedDualWieldProfile(definition, set, level, weapon, { ...weapon, itemClass: 'Dagger' }, [
        'One Hand Sword',
        'Dagger',
      ]),
      undefined,
    );
  }
  assert.equal(
    selectedDualWieldProfile(definition, set, set.levels[0], weapon, weapon, []),
    undefined,
  );
});

test('adapter and evaluator use Skewer dual hands only on the selected legal weapon set', () => {
  const testData = {
    skills: { gems: data.gems, skillTypes: data.skillTypes },
    characters: {
      game: 'poe2',
      classes: [
        {
          name: 'Warrior',
          ascendancies: [],
          baseStats: { life: 16, mana: 30, strength: 100, dexterity: 100, intelligence: 30 },
        },
      ],
    },
    tree,
    items: {
      bases: [
        ...['a', 'b', 'c', 'd'].map((id) => ({
          id: `sword-${id}`,
          itemClass: 'One Hand Sword',
          requirements: { strength: 0, dexterity: 0 },
          baseStats: {
            physicalDamageMin: 10,
            physicalDamageMax: 20,
            attackTimeMs: 800,
            baseCritChance: 5,
          },
        })),
        { id: 'dagger-c', itemClass: 'Dagger', requirements: { dexterity: 0 }, baseStats: {} },
      ],
    },
  };
  const buildFor = (mainClass: string, offClass: string, weaponSet = 1) => ({
    className: 'Warrior',
    level: 100,
    weaponSet,
    tree: {
      className: 'Warrior',
      ascendancy: 'None',
      allocatedNodeIds: [],
      pointBudgetProvenance: 'controlled-level-only',
      weaponSetPointBudgets: { '1': 0, '2': 0, '3': 0 },
    },
    weaponSets: {
      '1': {
        'main-hand': {
          baseId: mainClass === 'One Hand Sword' ? 'sword-a' : 'dagger-c',
          itemClass: mainClass,
          physicalDamageMin: 10,
          physicalDamageMax: 20,
          attackTimeMs: 800,
          baseCritChance: 5,
          accuracy: 100,
        },
        'off-hand': {
          baseId: offClass === 'One Hand Sword' ? 'sword-b' : 'dagger-c',
          itemClass: offClass,
          physicalDamageMin: 20,
          physicalDamageMax: 40,
          attackTimeMs: 1000,
          baseCritChance: 5,
          accuracy: 100,
        },
      },
      '2': {
        'main-hand': {
          baseId: 'sword-c',
          itemClass: 'One Hand Sword',
          physicalDamageMin: 30,
          physicalDamageMax: 50,
          attackTimeMs: 700,
          baseCritChance: 5,
          accuracy: 100,
        },
        'off-hand': {
          baseId: 'sword-d',
          itemClass: 'One Hand Sword',
          physicalDamageMin: 40,
          physicalDamageMax: 60,
          attackTimeMs: 900,
          baseCritChance: 5,
          accuracy: 100,
        },
      },
    },
    poe2Skills: [
      {
        groupId: 'skewer',
        skillId: gem.id,
        skillDefinitionId: definition.id,
        statSetId: set.id,
        level: 20,
        quality: 0,
        selected: true,
        weaponSet,
      },
    ],
  });
  const absentRewards = Object.fromEntries(poe2CampaignRewardIds.map((id) => [id, 'absent']));
  const legal = evaluateBuild(
    {
      ...buildFor('One Hand Sword', 'One Hand Sword'),
      calculation: { campaignRewards: absentRewards },
    },
    testData,
    undefined,
    undefined,
    undefined,
    { evasion: 0 },
  );
  assert.equal(legal.input.skill?.dualWield?.mode, 'separate-hits');
  assert.equal(legal.legality.equipment, 'verified');
  assert.equal(legal.legality.passives, 'verified');
  assert.equal(legal.legality.skill, 'verified');
  assert.ok(legal.result.offence);
  assert.equal(
    evaluateBuildMetricEligibility(legal, 'offence.averageHit').status,
    'eligible',
    JSON.stringify({
      legality: legal.legality,
      eligibility: evaluateBuildMetricEligibility(legal, 'offence.averageHit'),
      hit: legal.result.offence.averageHit,
      diagnostics: legal.result.diagnostics,
    }),
  );
  assert.equal(legal.result.offence.averageHit, 86.3625);
  assert.equal(legal.result.offence.dps, 134.3416666666667);

  const mixed = evaluateBuild(
    buildFor('One Hand Sword', 'Dagger'),
    testData,
    undefined,
    undefined,
    undefined,
    { evasion: 0 },
  );
  assert.equal(mixed.input.skill?.dualWield, undefined);
  assert.notEqual(evaluateBuildMetricEligibility(mixed, 'offence.averageHit').status, 'eligible');

  const swapped = evaluateBuild(
    {
      ...buildFor('One Hand Sword', 'One Hand Sword', 2),
      calculation: { campaignRewards: absentRewards },
    },
    testData,
    undefined,
    undefined,
    undefined,
    { evasion: 0 },
  );
  assert.equal(swapped.input.weaponSet, 2);
  assert.equal(
    swapped.input.skill?.dualWield?.mode,
    'separate-hits',
    JSON.stringify(swapped.input.skill),
  );
  assert.equal(swapped.input.skill?.dualWield?.mainHand.weaponDamage.physical?.min, 30);
  assert.equal(swapped.input.skill?.dualWield?.offHand.weaponDamage.physical?.min, 40);
  assert.ok(swapped.result.offence);
  assert.equal(swapped.result.offence.averageHit, 172.725);
  assert.equal(swapped.legality.equipment, 'verified');
  assert.equal(evaluateBuildMetricEligibility(swapped, 'offence.averageHit').status, 'eligible');

  const reversed = evaluateBuild(
    buildFor('Dagger', 'One Hand Sword'),
    testData,
    undefined,
    undefined,
    undefined,
    { evasion: 0 },
  );
  assert.equal(reversed.input.skill?.dualWield, undefined);

  const falseFlagSkills = structuredClone(data);
  const falseFlagGem = falseFlagSkills.gems.find((row: { id: string }) => row.id === gem.id);
  const falseFlagSet = falseFlagGem.skillDefinitions
    .find((row: { id: string }) => row.id === definition.id)
    .statSets.find((row: { id: string }) => row.id === set.id);
  const dualLine = falseFlagSet.staticLines.find((line: { sourceIds: string[] }) =>
    line.sourceIds.includes('display_skill_hits_with_both_weapons_when_dual_wielding'),
  );
  dualLine.valuesById.display_skill_hits_with_both_weapons_when_dual_wielding = 0;
  const falseFlag = evaluateBuild(
    {
      ...buildFor('One Hand Sword', 'One Hand Sword'),
      calculation: { campaignRewards: absentRewards },
    },
    { ...testData, skills: falseFlagSkills },
    undefined,
    undefined,
    undefined,
    { evasion: 0 },
  );
  assert.equal(falseFlag.input.skill?.dualWield, undefined);
  assert.notEqual(
    evaluateBuildMetricEligibility(falseFlag, 'offence.averageHit').status,
    'eligible',
  );
});

test('paired damage requires a true display flag and consistent compound raw value', () => {
  const paired = set.staticLines.find((line: { sourceIds: string[] }) =>
    line.sourceIds.includes('display_skill_hits_with_both_weapons_when_dual_wielding'),
  );
  assert.ok(paired);
  const display = 'display_skill_hits_with_both_weapons_when_dual_wielding';
  const damage = 'active_skill_damage_+%_final_while_dual_wielding';
  const reject = (valuesById: Record<string, number>) =>
    selectedDualWieldDamageMore(
      { ...set, staticLines: [{ ...paired, valuesById }] },
      set.levels[0],
    );
  assert.equal(reject({ [damage]: 30 }), undefined);
  assert.equal(reject({ [display]: 0, [damage]: 30 }), undefined);
  assert.equal(
    reject({ [display]: 1, [damage]: 30, [[display, damage].join('\n')]: 29 }),
    undefined,
  );
  assert.equal(
    reject({ [display]: 1, [damage]: 30, [[display, damage].join('\n')]: NaN }),
    undefined,
  );
  assert.equal(reject({ [display]: 1, [damage]: 30, [[display, damage].join('\n')]: 30 }), 30);
});
