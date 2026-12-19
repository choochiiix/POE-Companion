import test from 'node:test';
import assert from 'node:assert/strict';
import { comparisonGate, evaluateBuild, sweep } from './evaluation.ts';
import { adaptPoe2Build } from './calculations-adapter.ts';
import { poe2CampaignRewardIds } from '../../../../calculation-engine/poe2/model.ts';

const data = {
  characters: { classes: [{ name: 'Warrior', ascendancies: [], baseStats: { life: 16, mana: 30, strength: 12, dexterity: 7, intelligence: 7 } }] },
};

test('preserved PoB2 metadata and inactive configuration notes do not taint calculations', () => {
  const build = {
    className: 'Warrior', level: 10,
    pobSource: { report: { issues: [
      { domain: 'encounter', path: '/config/1', status: 'unsupported', message: 'Configuration mystery retained in source only', affectsCalculation: true },
      { domain: 'tree', path: '/tree/budget', status: 'unsupported', message: 'Tree point budgets are unverified; displayed defaults are not evidence of legality.', affectsCalculation: true },
      { domain: 'source', path: '/metadata/1', status: 'unsupported', message: 'Unrecognized active source fields were carried forward where their source association remained clear; review them after export.', affectsCalculation: true },
    ], counts: {} } },
  };
  const result = evaluateBuild(build, data).result;
  assert.equal(result.status, 'partial');
  assert.ok(result.diagnostics.some(row => row.sourceId === 'campaign:rewards'));
  assert.ok(result.diagnostics.every(row => !row.effect.includes('Configuration mystery')));
});

test('eligibility uses the same defaulted character identity as calculation inputs', () => {
  const evaluation = evaluateBuild({}, data);
  assert.deepEqual(evaluation.context.className, 'Warrior');
  assert.deepEqual(evaluation.context.level, 1);
});

test('material unresolved PoB2 effects remain calculation blockers', () => {
  const build = {
    className: 'Warrior', level: 10,
    pobSource: { report: { issues: [
      { domain: 'equipment', path: '/equipment/1', status: 'unsupported', message: 'Unknown active equipment effect', affectsCalculation: true },
    ], counts: {} } },
  };
  const result = evaluateBuild(build, data).result;
  assert.equal(result.status, 'partial');
  assert.ok(result.diagnostics.some(row => row.effect === 'Unknown active equipment effect'));
});

test('comparison gates distinguish runtime-complete values from Phase 4 verified objectives', () => {
  const skill = { skillId: 'manual-strike', id: 'manual-strike', selected: true, level: 1,
    kind: 'attack', baseTime: 1,
    calculation: { kind: 'attack', damage: { physical: { min: 1, max: 1 } }, damageEffectiveness: 0 } };
  const beforeBuild = { className: 'Warrior', level: 10, poe2Skills: [skill] };
  const afterBuild = { className: 'Warrior', level: 10, poe2Skills: [skill] };
  const before = evaluateBuild(beforeBuild, data);
  const after = evaluateBuild(afterBuild, data);
  const gate = comparisonGate(beforeBuild, afterBuild, before, after);

  assert.equal(gate.canCompare, true);
  assert.equal(gate.sameEncounterContext, true);
  assert.equal(gate.canCompareMetric('resources.armour'), false);
  assert.equal(gate.canCompareMetric('resources.life'), false);
});

test('resource comparisons do not require the same selected skill', () => {
  const beforeBuild = { className: 'Warrior', level: 10, poe2Skills: [
    { skillId: 'manual-strike', selected: true, level: 1, kind: 'attack', baseTime: 1,
      calculation: { kind: 'attack', damage: { physical: { min: 1, max: 1 } }, damageEffectiveness: 0 } },
  ] };
  const afterBuild = { ...beforeBuild, poe2Skills: [
    { ...beforeBuild.poe2Skills[0], skillId: 'another-skill' },
  ] };
  const gate = comparisonGate(beforeBuild, afterBuild,
    evaluateBuild(beforeBuild, data), evaluateBuild(afterBuild, data));
  assert.equal(gate.canCompare, false);
  assert.equal(gate.sameEncounterContext, true);
  assert.equal(gate.canCompareMetric('resources.armour'), false);
  assert.equal(gate.canCompareMetric('offence.dps'), false);
});

test('comparison checks actual metric context even when the caller passes its default flag', () => {
  const skill = { skillId: 'manual-strike', id: 'manual-strike', selected: true, level: 1,
    kind: 'attack', baseTime: 1,
    calculation: { kind: 'attack', damage: { physical: { min: 1, max: 1 } }, damageEffectiveness: 0 } };
  const beforeBuild = { className: 'Warrior', level: 10, weaponSet: 1, poe2Skills: [skill],
    calculation: { enemy: { evasion: 500, distanceMeters: 5, resistances: { fire: 10 } } } };
  const afterBuild = { ...beforeBuild,
    calculation: { enemy: { evasion: 750, distanceMeters: 5, resistances: { fire: 10 } } } };
  const before = evaluateBuild(beforeBuild, data);
  const after = evaluateBuild(afterBuild, data);
  const gate = comparisonGate(beforeBuild, afterBuild, before, after);

  assert.equal(gate.canCompare, false);
  assert.equal(gate.sameEncounterContext, false);
  assert.equal(gate.canCompareMetric('resources.armour'), false);
  assert.equal(gate.canCompareMetric('offence.dps'), false);
});

test('relevant campaign and resistance contexts are compared per metric', () => {
  const rewards = Object.fromEntries(poe2CampaignRewardIds.map(id => [id, 'absent']));
  const beforeBuild = { className: 'Warrior', level: 10, weaponSet: 1,
    calculation: { campaignRewards: rewards, resistancePenalty: 0 } };
  const afterBuild = { ...beforeBuild,
    calculation: { campaignRewards: rewards, resistancePenalty: -60 } };
  const before = evaluateBuild(beforeBuild, data);
  const after = evaluateBuild(afterBuild, data);
  const gate = comparisonGate(beforeBuild, afterBuild, before, after);

  assert.equal(gate.sameEncounterContext, false);
  assert.equal(gate.canCompareMetric('resources.life'), false);
  assert.equal(gate.canCompareMetric('resistances.fire'), false);
});

test('candidate gem level changes remain comparable with matching encounter and objective', () => {
  const skill = { skillId: 'manual-strike', id: 'manual-strike', selected: true, level: 1,
    kind: 'attack', baseTime: 1,
    calculation: { kind: 'attack', damage: { physical: { min: 1, max: 1 } }, damageEffectiveness: 0 } };
  const beforeBuild = { className: 'Warrior', level: 10, weaponSet: 1, poe2Skills: [skill] };
  const afterBuild = { ...beforeBuild, poe2Skills: [{ ...skill, level: 2 }] };
  const gate = comparisonGate(beforeBuild, afterBuild,
    evaluateBuild(beforeBuild, data), evaluateBuild(afterBuild, data));

  assert.equal(gate.sameSkill, true);
  assert.equal(gate.samePart, true);
  assert.equal(gate.sameEncounterContext, true);
  assert.equal(gate.canCompare, true);
});

test('Combat retains calculated hit values as provisional until independent validation is registered', () => {
  const evaluation = evaluateBuild({ className: 'Warrior', level: 10 }, data);
  const physical = sweep(evaluation, 'physical', 100);
  const fire = sweep(evaluation, 'fire', 100);
  assert.ok(physical.every(point => !point.trusted && point.taken === null));
  assert.ok(fire.every(point => !point.trusted && point.taken === null));
});

test('lab resistance overrides preserve caller-supplied enemy accuracy, evasion, and distance', () => {
  const evaluation = evaluateBuild({
    className: 'Warrior', level: 10,
    calculation: { enemy: { accuracy: 250, evasion: 800, distanceMeters: 7, resistances: { fire: 15 } } },
    poe2Skills: [{ skillId: 'manual-strike', id: 'manual-strike', selected: true, level: 1,
      kind: 'attack', baseTime: 1, calculation: { kind: 'attack', damage: { physical: { min: 1, max: 1 } }, damageEffectiveness: 0 } }],
  }, data, -60, 25);
  assert.equal(evaluation.input.enemy?.accuracy, 250);
  assert.equal(evaluation.input.enemy?.evasion, 800);
  assert.equal(evaluation.input.enemy?.distanceMeters, 7);
  assert.equal(evaluation.input.enemy?.resistances?.fire, 25);
  assert.notEqual(evaluation.result.defences.outgoingChanceToHit.value, null);
});

test('session hit context overrides saved enemy ratings and distance without changing the build', () => {
  const build = {
    className: 'Warrior', level: 10,
    calculation: { enemy: { accuracy: 250, evasion: 800, distanceMeters: 7 } },
    poe2Skills: [{ skillId: 'manual-strike', id: 'manual-strike', selected: true, level: 1,
      kind: 'attack', baseTime: 1, calculation: { kind: 'attack', accuracy: 300, damage: { physical: { min: 1, max: 1 } }, damageEffectiveness: 0 } }],
  };
  const evaluation = evaluateBuild(build, data, 0, 0, undefined, { accuracy: 500, evasion: 1200, distanceMeters: 15 });
  assert.deepEqual(evaluation.input.enemy, { accuracy: 500, evasion: 1200, distanceMeters: 15, resistances: { fire: 0, cold: 0, lightning: 0, chaos: 0 } });
  assert.equal(build.calculation.enemy.accuracy, 250);
  assert.equal(build.calculation.enemy.evasion, 800);
  assert.equal(build.calculation.enemy.distanceMeters, 7);
});

test('pinned gem requirement weights resolve exact active-gem and support-gem legality inputs', () => {
  const skillData = { gems: [
    { id: 'active-test', kind: 'active', requirementWeights: { strength: 100, dexterity: 0, intelligence: 0 },
      skillDefinitions: [{ id: 'active-test', primary: true, statSets: [{ id: 'active-test', levels: [
        { level: 1, requiredLevel: 0 }, { level: 2, requiredLevel: 3 },
      ] }] }] },
    { id: 'support-test', kind: 'support', requirementWeights: { strength: 0, dexterity: 0, intelligence: 100 },
      skillDefinitions: [{ id: 'support-test', primary: true, supportRules: { allowedTypes: ['Attack'] },
        statSets: [{ id: 'support-test', levels: [{ level: 1 }] }] }] },
  ] };
  const adaptRequirements = (level: number) => adaptPoe2Build({
    className: 'Warrior', level: 10, weaponSet: 1,
    poe2Skills: [{ groupId: 'actual-skill', skillId: 'active-test', level, selected: true,
      weaponSet: 1, supports: ['support-test'], supportMetadata: { 'support-test': { level: 1 } } }],
  }, { ...data, skills: skillData } as never).equipment;

  const level1 = adaptRequirements(1);
  assert.ok(level1);
  const [level1Active, level1Support] = level1;
  assert.ok(level1Active);
  assert.ok(level1Support);
  assert.deepEqual(level1Active.requiredAttributes, { strength: 0, dexterity: 0, intelligence: 0 });
  assert.equal(level1Active.requirementsKnown, true);
  assert.deepEqual(level1Support.requiredAttributes, { strength: 0, dexterity: 0, intelligence: 0 });
  assert.equal(level1Support.requirementsKnown, true);

  const level2 = adaptRequirements(2);
  assert.ok(level2);
  const [level2Active] = level2;
  assert.ok(level2Active);
  assert.deepEqual(level2Active.requiredAttributes, { strength: 9, dexterity: 0, intelligence: 0 });
  assert.equal(level2Active.requiredLevel, 3);
  assert.equal(level2Active.requirementsKnown, true);
});
