import test from 'node:test';
import assert from 'node:assert/strict';
import { comparisonGate, evaluateBuild, evaluateBuildMetricEligibility, shift, sweep } from './evaluation.ts';
import { adaptPoe2Build } from './calculations-adapter.ts';
import { poe2CampaignRewardIds } from '../../../../calculation-engine/poe2/model.ts';

test('historical support bookkeeping leaves live unknown import effects intact', () => {
  const issues = [
    { domain: 'skills', path: '/skills/1', sourceId: 'Metadata/Gems/Test', status: 'unsupported',
      message: 'Metadata/Gems/Test support levels and quality are preserved but not calculated', affectsCalculation: true },
    { domain: 'skills', path: '/skills/2', status: 'unsupported',
      message: 'Metadata/Gems/Test support gem variant remains source-only', affectsCalculation: true },
  ];
  const build = { className: 'Warrior', level: 10, poe2Skills: [],
    pobSource: { report: { issues, counts: {} } } };
  const evaluation = evaluateBuild(build, data);
  const source = evaluation.input.sources.find(row => row.id === 'pob-source');
  assert.deepEqual(source?.unsupported, issues.map(issue => issue.message));
  assert.equal(build.pobSource.report.issues.length, 2);
});

test('mapped item diagnostics follow source identity across equipment changes', () => {
  const issue = { domain: 'equipment', path: '/equipment/1', sourceId: '42',
    status: 'unsupported', message: 'Helmet / Unrecognized effect', affectsCalculation: true };
  const base = { className: 'Warrior', level: 10, pobSource: { report: { issues: [issue], counts: {} } } };
  const moved = evaluateBuild({ ...base, equipment: {}, weaponSets: { '2': { 'main-hand': { pobItemId: '42' } } } }, data);
  assert.ok(moved.input.sources.find(row => row.id === 'pob-source'));
  const removed = evaluateBuild({ ...base, equipment: {} }, data);
  assert.equal(removed.input.sources.find(row => row.id === 'pob-source'), undefined);
  const sourceOnly = evaluateBuild({ ...base, equipment: {},
    pobSource: { report: { issues: [{ ...issue, sourceId: undefined }], counts: {} } } }, data);
  assert.ok(sourceOnly.input.sources.find(row => row.id === 'pob-source'));
});

test('mapped skill part notes reconcile only against the current resolved part identity', () => {
  const issues = [
    { domain: 'skills', path: '/skills/1', sourceId: 'pob-3',
      status: 'unsupported', message: 'Gem part 2 is stored only', affectsCalculation: true },
    { domain: 'skills', path: '/skills/2', sourceId: 'Gem',
      status: 'unsupported', message: 'Gem active gem variant remains source-only', affectsCalculation: true },
  ];
  const result = evaluateBuild({ className: 'Warrior', level: 10,
    poe2Skills: [{ groupId: 'pob-3-1', skillId: 'Gem', skillPart: 2, level: 1 }],
    pobSource: { report: { issues, counts: {} } } }, data);
  assert.deepEqual(result.input.sources.find(row => row.id === 'pob-source')?.unsupported, [issues[1].message]);
  const wrongPart = evaluateBuild({ className: 'Warrior', level: 10,
    poe2Skills: [{ groupId: 'pob-3-1', skillId: 'Gem', skillPart: 1, level: 1 }],
    pobSource: { report: { issues: [issues[0]], counts: {} } } }, data);
  assert.equal(wrongPart.input.sources.find(row => row.id === 'pob-source'), undefined);
  const replaced = evaluateBuild({ className: 'Warrior', level: 10,
    poe2Skills: [{ groupId: 'pob-3-1', skillId: 'Other', skillPart: 1, level: 1 }],
    pobSource: { report: { issues: [issues[0]], counts: {} } } }, data);
  assert.equal(replaced.input.sources.find(row => row.id === 'pob-source'), undefined);
  const unresolvedSet = evaluateBuild({ className: 'Warrior', level: 10,
    poe2Skills: [{ groupId: 'pob-3-1', skillId: 'Gem', skillPart: 2, statSetId: 'missing', level: 1 }],
    pobSource: { report: { issues: [issues[0]], counts: {} } } }, data);
  assert.deepEqual(unresolvedSet.input.sources.find(row => row.id === 'pob-source')?.unsupported, [issues[0].message]);
});

const data = {
  characters: { classes: [{ name: 'Warrior', ascendancies: [], baseStats: { life: 16, mana: 30, strength: 12, dexterity: 7, intelligence: 7 } }] },
  skills: { gems: [
    { id: 'Gem', kind: 'active', skillDefinitions: [{ id: 'gem-definition', primary: true, statSets: [
      { id: 'gem-part-1', levels: [{ level: 1 }] }, { id: 'gem-part-2', levels: [{ level: 1 }] },
    ] }] },
    { id: 'Support', kind: 'support', skillDefinitions: [{ id: 'support-definition', supportRules: {}, statSets: [
      { id: 'support-set', levels: [{ level: 1 }, { level: 2 }] },
    ] }] },
  ] },
};

test('mapped support notes follow their original group and preserve incomplete current metadata', () => {
  const issue = { domain: 'skills', path: '/skills/1', sourceId: 'pob-3',
    status: 'unsupported', message: 'Gem support levels and quality are preserved but not calculated', affectsCalculation: true };
  const base = { className: 'Warrior', level: 10, pobSource: { report: { issues: [issue], counts: {} } } };
  const removed = evaluateBuild({ ...base, poe2Skills: [] }, data);
  assert.equal(removed.input.sources.find(row => row.id === 'pob-source'), undefined);
  const current = evaluateBuild({ ...base, poe2Skills: [{ groupId: 'pob-3-1', skillId: 'Gem', skillPart: 1, level: 1,
    supports: ['Support'], supportMetadata: { Support: { level: 1, quality: 10 } } }] }, data);
  assert.deepEqual(current.input.sources.find(row => row.id === 'pob-source')?.unsupported, [issue.message]);
  const resolved = evaluateBuild({ ...base, poe2Skills: [{ groupId: 'pob-3-1', skillId: 'Gem', skillPart: 1,
    level: 1, supports: ['Support'], supportMetadata: { Support: { level: 1, quality: 0, statSetId: 'support-set' } } }] }, data);
  assert.equal(resolved.input.sources.find(row => row.id === 'pob-source'), undefined);
  const staleDefinition = evaluateBuild({ ...base, poe2Skills: [{ groupId: 'pob-3-1', skillId: 'Gem', skillPart: 1,
    level: 1, supports: ['Support'], supportMetadata: { Support: { level: 3, quality: 0, statSetId: 'missing' } } }] }, data);
  assert.deepEqual(staleDefinition.input.sources.find(row => row.id === 'pob-source')?.unsupported, [issue.message]);
  const unverified = evaluateBuild({ ...base, poe2Skills: [{ groupId: 'pob-3-1', skillId: 'Gem', skillPart: 1,
    level: 1, supports: ['Support'], supportMetadata: { Support: {
      level: 1, quality: 0, statSetId: 'support-set', verified: false,
    } } }] }, data);
  assert.deepEqual(unverified.input.sources.find(row => row.id === 'pob-source')?.unsupported, [issue.message]);
  const disabled = evaluateBuild({ ...base, poe2Skills: [{ groupId: 'pob-3-1', skillId: 'Gem', skillPart: 1,
    level: 1, supports: ['Support'], supportMetadata: { Support: {
      enabled: false, level: 99, quality: 20, statSetId: 'missing', verified: false,
    } } }] }, data);
  assert.equal(disabled.input.sources.find(row => row.id === 'pob-source'), undefined);
});

test('legacy unsupported import issues without an explicit calculation flag remain blockers', () => {
  const issue = { domain: 'skills', path: '/skills/1', status: 'unsupported',
    message: 'Unknown active skill effect' };
  const evaluation = evaluateBuild({ className: 'Warrior', level: 10,
    pobSource: { report: { issues: [issue] } } }, data);
  assert.deepEqual(evaluation.input.sources.find(row => row.id === 'pob-source')?.unsupported, [issue.message]);
});

test('partial mapping coverage cannot suppress an explicitly unsupported material issue', () => {
  const issue = { domain: 'equipment', path: '/equipment/1', status: 'unsupported',
    message: '1 of 2 records mapped; remaining equipment effect is unknown.', affectsCalculation: true };
  const evaluation = evaluateBuild({ className: 'Warrior', level: 10,
    pobSource: { report: { issues: [issue] } } }, data);
  assert.deepEqual(evaluation.input.sources.find(row => row.id === 'pob-source')?.unsupported, [issue.message]);
});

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

test('disabled supports are excluded from the evaluated skill context', () => {
  const evaluation = evaluateBuild({ className: 'Warrior', level: 1, poe2Skills: [
    { skillId: 'skill', selected: true, supports: ['enabled', 'disabled'],
      supportMetadata: { disabled: { enabled: false } } },
  ] }, data);
  assert.deepEqual(evaluation.context.supportIds, ['enabled']);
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

test('incoming hit comparisons require matching enemy Accuracy', () => {
  const build = { className: 'Warrior', level: 10, weaponSet: 1 };
  const legality = { equipment: 'verified', passives: 'verified', skill: 'verified', reservation: 'verified' } as const;
  const before = { ...evaluateBuild(build, data, 0, undefined, undefined, { accuracy: 100 }), legality };
  const after = { ...evaluateBuild(build, data, 0, undefined, undefined, { accuracy: 500 }), legality };
  assert.equal(comparisonGate(build, build, before, before).canCompareMetric('defences.incomingChanceToHit'), true);
  const gate = comparisonGate(build, build, before, after);
  assert.equal(gate.canCompareMetric('defences.incomingChanceToHit'), false);
  assert.equal(gate.canCompareMetric('defences.chanceToEvadeIncomingHit'), false);
  const unrelated = { ...evaluateBuild(build, data, 0, 50, undefined,
    { accuracy: 100, evasion: 900, distanceMeters: 12 }), legality };
  assert.equal(comparisonGate(build, build, before, unrelated).canCompareMetric('defences.incomingChanceToHit'), true);
  assert.equal(comparisonGate(build, build, before, unrelated).canCompareMetric('defences.chanceToEvadeIncomingHit'), true);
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

test('changes preserve zero and withhold nonfinite measurements or differences', () => {
  assert.deepEqual(shift(0, 0), { delta: 0, relative: null });
  assert.deepEqual(shift(0, 12), { delta: 12, relative: null });
  assert.deepEqual(shift(75, 75, true), { delta: 0, relative: null });
  assert.equal(shift(-Number.MAX_VALUE, Number.MAX_VALUE), null);
  assert.equal(shift(12, Infinity), null);
});

test('comparison treats different explicit definitions or stat sets as different skill parts', () => {
  const skill = { skillId: 'manual-strike', selected: true, level: 1, skillPart: 1,
    skillDefinitionId: 'first-grant', statSetId: 'first-set' };
  const before = { className: 'Warrior', level: 10, weaponSet: 1, poe2Skills: [skill] };
  for (const changed of [{ skillDefinitionId: 'second-grant' }, { statSetId: 'second-set' }]) {
    const after = { ...before, poe2Skills: [{ ...skill, ...changed }] };
    const gate = comparisonGate(before, after, evaluateBuild(before, data), evaluateBuild(after, data));
    assert.equal(gate.samePart, false);
    assert.match(gate.offenceReason!, /skill parts differ/);
  }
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

async function offenceFixtures() {
  const { readFileSync } = await import('node:fs');
  const read = (path: string) => JSON.parse(readFileSync(new URL('../../../../' + path, import.meta.url), 'utf8'));
  const ref = 'calculation-engine/poe2/validation/reference-driven/';
  const data = {
    characters: read('renderer/public/poe2/character/classes.json'),
    tree: read('renderer/public/poe2/tree/tree.json'),
    items: read('renderer/public/poe2/items/items.json'),
    skills: read('renderer/public/poe2/skills/data.json'),
  };
  const baseline = read(ref + 'phase33-offence-context-inputs.json').fixtures
    .find((row: { id: string }) => row.id.includes('skewer')).companionBuild;
  return { read, ref, data, baseline };
}

test('Skewer needs complete weapon ranges even with other damage and a pinned physical base', async () => {
  const { baseline, data } = await offenceFixtures();
  const before = evaluateBuild(baseline, data);
  const withWeapon = (fields: Record<string, unknown>) => {
    const next = structuredClone(baseline);
    Object.assign(next.weaponSets[1]['main-hand'], fields);
    return next;
  };
  const complete = withWeapon({ fireDamageMin: 0, fireDamageMax: 15 });
  const valid = evaluateBuild(complete, data);
  assert.equal(comparisonGate(baseline, complete, before, valid).canCompareMetric('offence.dps'), true);
  assert.deepEqual(valid.input.skill?.weaponDamage?.fire, { min: 0, max: 15 });
  const malformed = [
    { id: 'local_minimum_added_fire_damage', value: Infinity },
    { id: 'local_maximum_added_fire_damage' },
  ];
  for (const [fields, type] of [
    [{ fireDamageMax: 15 }, 'fire'],
    [{ explicit: [{ text: '', stats: malformed }] }, 'fire'],
    [{ explicit: [{ text: 'Adds 2 to 4 Fire Damage', stats: malformed }] }, 'fire'],
    [{ explicit: [{ text: 'Adds 8 to 2 Fire Damage' }] }, 'fire'],
    [{ fireDamageMin: 0, fireDamageMax: Infinity }, 'fire'],
    [{ physicalDamageMax: 15 }, 'physical'],
    [{ weapon: { alreadyRolled: true, physical_damage_min: 0 } }, 'physical'],
    [{ fields: { fireMin: 8, fireMax: 3 } }, 'fire'],
  ] as const) {
    const next = withWeapon(fields);
    const after = evaluateBuild(next, data);
    const gate = comparisonGate(baseline, next, before, after);
    assert.equal(gate.canCompareMetric('offence.dps'), false);
    assert.equal(after.result.offence?.dps ?? null, null);
    assert.equal(gate.canCompareMetric('offence.averageHit'), false);
    assert.equal(gate.canCompareMetric('resources.life'), true);
    assert.match(evaluateBuildMetricEligibility(after, 'offence.dps').reasons.join(' '), new RegExp(type + ' damage', 'i'));
    for (const comparison of [gate, comparisonGate(next, baseline, after, before)]) {
      assert.match(comparison.offenceReason!, new RegExp(type + ' damage', 'i'));
      assert.doesNotMatch(comparison.reason ?? '', /skill parts differ/);
    }
  }
  const paired = structuredClone(baseline);
  paired.weaponSets[1]['off-hand'] = { ...paired.weaponSets[1]['main-hand'], coldDamageMin: 0 };
  const dual = evaluateBuild(paired, data);
  const hit = evaluateBuildMetricEligibility(dual, 'offence.averageHit');
  assert.notEqual(hit.status, 'eligible');
  assert.match(hit.reasons.join(' '), /off-hand.*cold damage/i);
  assert.match(comparisonGate(baseline, paired, before, dual).offenceReason!, /Check the off-hand cold damage range/);
});

test('real Phase 3.3 support candidates compare in the same offence context', async () => {
  const { baseline, data, read, ref } = await offenceFixtures();
  const candidate = read(ref + 'phase33-support-inputs.json').fixtures
    .find((row: { id: string }) => row.id === 'phase33-support-heightened-accuracy-i').companionBuild;
  const before = evaluateBuild(baseline, data);
  const after = evaluateBuild(candidate, data);
  const gate = comparisonGate(baseline, candidate, before, after);
  assert.equal(gate.canCompareMetric('offence.dps'), true);
  assert.notEqual(after.result.offence?.dps, before.result.offence?.dps);

  const changedIncomingAccuracy = structuredClone(candidate);
  changedIncomingAccuracy.calculation.enemy.accuracy = 123;
  const incoming = evaluateBuild(changedIncomingAccuracy, data);
  assert.equal(comparisonGate(baseline, changedIncomingAccuracy, before, incoming).canCompareMetric('offence.dps'), true);
  const changedDistance = structuredClone(candidate);
  changedDistance.calculation.enemy.distanceMeters = 25;
  const distant = evaluateBuild(changedDistance, data);
  const distanceGate = comparisonGate(baseline, changedDistance, before, distant);
  assert.equal(distanceGate.canCompareMetric('offence.dps'), false);
  assert.equal(distanceGate.canCompareMetric('resources.life'), true);
  assert.match(distanceGate.offenceReason!, /distance/);
  assert.doesNotMatch(distanceGate.reason!, /deltas are unavailable/i);

  const spell = read(ref + 'phase33-offence-context-inputs.json').fixtures
    .find((row: { id: string }) => row.id.includes('power-siphon')).companionBuild;
  const changedSpellTarget = structuredClone(spell);
  changedSpellTarget.calculation.enemy.evasion = 1234;
  changedSpellTarget.calculation.enemy.distanceMeters = 25;
  const spellBefore = evaluateBuild(spell, data, undefined, undefined, undefined, { targetInCullingRange: true });
  const spellAfter = evaluateBuild(changedSpellTarget, data, undefined, undefined, undefined, { targetInCullingRange: true });
  assert.equal(comparisonGate(spell, changedSpellTarget, spellBefore, spellAfter).canCompareMetric('offence.dps'), true);
  const caster = structuredClone(spell);
  caster.weaponSets[1]['main-hand'] = { ...baseline.weaponSets[1]['main-hand'], fireDamageMax: 15 };
  const cast = evaluateBuild(caster, data, undefined, undefined, undefined, { targetInCullingRange: true });
  assert.equal(comparisonGate(spell, caster, spellBefore, cast).canCompareMetric('offence.dps'), true);
  assert.equal(cast.result.offence?.dps, spellBefore.result.offence?.dps);

  const changedEncounter = structuredClone(candidate);
  changedEncounter.calculation.enemy.evasion += 100;
  const different = evaluateBuild(changedEncounter, data);
  assert.equal(comparisonGate(baseline, changedEncounter, before, different).canCompareMetric('offence.dps'), false);

  const moving = { ...before, input: { ...before.input, conditions: ['moving'] } };
  const stationary = { ...before, input: { ...before.input, conditions: ['stationary'] } };
  const alsoMoving = { ...before, input: { ...before.input, conditions: ['moving', 'moving'] } };
  assert.equal(comparisonGate(baseline, baseline, moving, stationary).canCompareMetric('offence.dps'), false);
  assert.equal(comparisonGate(baseline, baseline, moving, alsoMoving).canCompareMetric('offence.dps'), true);
  assert.equal(comparisonGate(baseline, baseline, moving, before).sameEncounterContext, false);

  const unsupported = structuredClone(candidate);
  unsupported.poe2Skills[0].supports = ['missing-support'];
  unsupported.poe2Skills[0].supportMetadata = {};
  const invalid = evaluateBuild(unsupported, data);
  assert.equal(comparisonGate(baseline, unsupported, before, invalid).canCompareMetric('offence.dps'), false);
});
