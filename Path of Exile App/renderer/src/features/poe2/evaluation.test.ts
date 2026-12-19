import test from 'node:test';
import assert from 'node:assert/strict';
import { comparisonGate, evaluateBuild, sweep } from './evaluation.ts';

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

test('comparison gates stay metric-specific when campaign context blocks resources', () => {
  const skill = { skillId: 'manual-strike', id: 'manual-strike', selected: true, level: 1,
    kind: 'attack', baseTime: 1,
    calculation: { kind: 'attack', damage: { physical: { min: 1, max: 1 } }, damageEffectiveness: 0 } };
  const beforeBuild = { className: 'Warrior', level: 10, poe2Skills: [skill] };
  const afterBuild = { className: 'Warrior', level: 10, poe2Skills: [skill] };
  const before = evaluateBuild(beforeBuild, data);
  const after = evaluateBuild(afterBuild, data);
  const gate = comparisonGate(beforeBuild, afterBuild, before, after);

  assert.equal(gate.canCompare, true);
  assert.equal(gate.canCompareMetric('resources.armour'), true);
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
  assert.equal(gate.canCompareMetric('resources.armour'), true);
  assert.equal(gate.canCompareMetric('offence.dps'), false);
});

test('Combat withholds elemental hit values when campaign resistance context is unknown', () => {
  const evaluation = evaluateBuild({ className: 'Warrior', level: 10 }, data);
  const physical = sweep(evaluation, 'physical', 100);
  const fire = sweep(evaluation, 'fire', 100);
  assert.ok(physical.every(point => point.trusted && point.taken !== null));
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
