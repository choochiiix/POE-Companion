import assert from 'node:assert/strict';
import test from 'node:test';
import { diffSources } from './diff-poe2-sources.mjs';
import { evaluateBuild, evaluateBuildMetricEligibility } from '../renderer/src/features/poe2/evaluation.ts';
import { adaptPoe2Build } from '../renderer/src/features/poe2/calculations-adapter.ts';
import { baseline, catalog, checkBindings, checkChild, checkFresh, checkMatrix, checkPins, checkWitnesses, checkZeroSample,
  read, reconcile, reconcileSpirit, validation } from './poe2-phase34-evidence.mjs';

test('orphaned, duplicate, stale and missing evidence fail independently', () => {
  assert.throws(() => reconcile(['a','b'], ['a'], 'fixture'), /Orphaned/);
  assert.throws(() => reconcile(['a'], ['a','a'], 'fixture'), /duplicate/);
  assert.throws(() => checkFresh('old', 'new', 'fixture'), /Stale/);
  assert.throws(() => checkFresh('', '', 'fixture'), /Stale/);
  const broken = read(validation + 'phase34-inventory.json').families;
  const family = broken.find(f => f.bindings?.['supported-energy-component']);
  assert.ok(family);
  delete family.bindings['supported-energy-component'];
  assert.throws(() => checkBindings(broken), /Missing rule/);
  assert.throws(() => checkPins({ [Object.keys(baseline.snapshot)[0]]: 'stale' }), /drift/);
});

test('a scenario needs its own rule binding and every display exclusion needs a reason', () => {
  const families = read(validation + 'phase34-inventory.json').families;
  const status = 'supported-component-actors-scenario';
  const actor = families.find(f => f.bindings?.[status]);
  const display = families.find(f => f.reasons?.['proven-display-only']);
  assert.ok(actor && display);
  const binding = actor.bindings[status];
  delete actor.bindings[status];
  assert.throws(() => checkBindings(families), /Missing rule supported-component-actors-scenario/);
  actor.bindings[status] = binding;
  delete display.reasons['proven-display-only'];
  assert.throws(() => checkBindings(families), /Missing reason proven-display-only/);
});

test('an unexplained zero cannot certify a component or a waived cost', () => {
  const row = { section: 'static', ids: ['no_cost'], sample: {
    operation: 'supported-skill-cost-zero', raw: [1], inputs: [['Mana', 35]], outputs: [['Mana', 0]],
  } };
  assert.equal(checkZeroSample(row), true);
  assert.throws(() => checkZeroSample({ ...row, ids: ['unverified_cost'] }), /Unexplained zero/);
  assert.throws(() => checkZeroSample({ ...row, section: 'quality' }), /Unexplained zero/);
  assert.throws(() => checkZeroSample({ ...row, sample: { ...row.sample, raw: [0] } }));
  assert.throws(() => checkZeroSample({ ...row, sample: { ...row.sample, inputs: [['Mana', 0]] } }));
  assert.throws(() => checkZeroSample({ ...row, sample: { ...row.sample, outputs: [['Mana', 35]] } }));
});

test('gates, prior profiles, dependency barriers and unknown Spirit costs are mandatory', () => {
  const matrix = read(validation + 'phase33-rule-family-coverage.json');
  const copy = structuredClone(matrix);
  copy.completionGateIds.pop();
  assert.throws(() => checkMatrix(copy), /Orphaned gate/);
  const without = structuredClone(baseline);
  without.supportProfiles.pop();
  assert.throws(() => checkWitnesses(without), /Lost/);
  matrix.skillCompletion.passed = true;
  matrix.skillCompletion.unresolvedFamilies = 1;
  matrix.openCompletionGates = [];
  assert.throws(() => checkMatrix(matrix));
  assert.throws(() => reconcileSpirit([{ statSetId: 'unproven', sourceCost: null,
    disposition: 'unresolved', runtimeCost: 0, unresolved: ['unknown'] }], ['unproven']), /Unproven/);
  assert.throws(() => reconcileSpirit([{ statSetId: 'unproven', sourceCost: 0,
    disposition: 'explicit', runtimeCost: 0 }], ['unproven']), /Missing original/);
});

test('missing, empty, skipped or failed subprocesses cannot certify a pass', () => {
  const ok = { status: 0, stdout: '# pass 3\n# skipped 0\n# todo 0\n' };
  checkChild(ok, true);
  for (const delta of [{ status: 1 }, { status: null }, { error: Error() }, { stdout: '' },
    { stdout: '# pass 0' }, { stdout: '# pass 1\n# skipped 1' }, { stdout: '# pass 1\n# todo 2' },
    { stdout: 'ok 1 - omitted # SKIP\n# pass 1' }, { stdout: 'ok 1 - incomplete # TODO\n# pass 1' }])
    assert.throws(() => checkChild({ ...ok, ...delta }, true));
});

test('source diff reports added and removed identities, units, numeric drift, changed tuples and lost levels', () => {
  const stat = 'active_skill_damage_+%_final_vs_immobilised_enemies';
  const before = [['test', { gems: [{ id: baseline.activeProfiles[0].gemId, skillDefinitions: [
    { id: 'd', statSets: [{ id: 'set', levels: [{ level: 1, sourceIds: [stat], unit: 'percent',
      valuesById: { [stat]: 100 } }, { level: 2 }] }] }] }, { id: 'removed' }] }]];
  const after = structuredClone(before);
  after[0][1].gems[1].id = 'added';
  const levels = after[0][1].gems[0].skillDefinitions[0].statSets[0].levels;
  levels.pop();
  levels[0].valuesById[stat] = 35;
  levels[0].sourceIds.push('other');
  levels[0].unit = 'ms';
  assert.deepEqual(diffSources(before, before).changes, []);
  const { changes } = diffSources(before, after);
  assert.equal(changes.length, 4);
  assert.ok(changes.some(c => c.missingLevel && c.id.at(-1) === 2));
  const edited = changes.find(c => c.kind === 'changed');
  assert.deepEqual(edited.rules, [stat]);
  assert.equal(edited.fields.length, 3);
  assert.deepEqual(edited.declaredUnits, ['ms','percent']);
  assert.ok(edited.potentialUnits.includes('percent'));
  assert.notEqual(edited.beforeHash, edited.afterHash);
  assert.ok(edited.legalMetrics.includes('dps'));
  assert.ok(edited.witnesses.length && edited.tests.length);
  after[0][1].gems.push({ id: 'added' });
  assert.throws(() => diffSources(before, after), /Duplicate/);
  assert.throws(() => diffSources([], []), /no records/);
  const siege = [['test', { gems: [{ id: 'Metadata/Items/Gem/SkillGemSiegeCascade', flags: [] }] }]];
  const mutated = structuredClone(siege);
  mutated[0][1].gems[0].flags = {};
  const [hit] = diffSources(siege, mutated).changes;
  assert.deepEqual(hit.legalMetrics, ['hit']);
  assert.equal(hit.fields[0].path, '/flags');
  assert.ok(hit.tests.includes('scripts/report-poe2-phase34-witnesses.mjs'));
});

test('a timing source change identifies its evaluator, affected shapes and test', () => {
  const before = [['test', { rows: [{ id:'fuse', sourceIds:['base_skill_detonation_time'], ms:850 }] }]];
  const after = structuredClone(before);
  after[0][1].rows[0].ms = 820;
  const [change] = diffSources(before, after).changes;
  assert.ok(change.rules.includes('componentTiming') && change.potentialFamilies.length);
  assert.ok(change.tests.includes('renderer/src/features/poe2/phase34-components.test.ts'));
});

test('a scenario change identifies affected numerical operations, proof groups and test owners', () => {
  const stat = 'active_skill_minion_mana_cost_+%_final';
  const before = [['test', { rows: [{ id:'cost', sourceIds:[stat], value:-50 }] }]];
  const after = structuredClone(before);
  after[0][1].rows[0].value = -40;
  const [change] = diffSources(before, after).changes;
  assert.ok(change.rules.includes('actors/more'));
  assert.ok(change.tests.includes('calculation-engine/test/poe2-component-actors.test.ts'));
  assert.ok(change.tests.includes('scripts/report-poe2-phase34-component-scenarios.mjs'));
  const groups = read(validation + 'phase34-component-scenarios.json').groups;
  const affected = groups.filter(g => g.ids.includes(stat) && g.operations.includes('actors/more'));
  assert.equal(affected.length, 2);
  assert.deepEqual(change.scenarioGroups, affected.map(g => g.id).sort());
});

// Held out from the 10,000 generated inputs. They use different equipment,
// gem rows, and quality while checking the other metrics after every edit.
test('new Duelist and Druid inputs recalculate only the changed hit, roll, or selected weapon', () => {
  const data = { characters: catalog('character/classes'), tree: catalog('tree/tree'),
    skills: catalog('skills/data'), items: catalog('items/items') };
  const original = read(validation + 'reference-driven/phase33-melee-support-inputs.json').fixtures[0].companionBuild;
  const equip = suffix => {
    const item = data.items.bases.find(row => row.id.endsWith('/' + suffix));
    return { itemId: item.id, baseId: item.id, baseType: item.baseType, name: item.name,
      itemClass: item.itemClass, rarity: 'Normal', requirements: item.requirements, explicit: [] };
  };
  const build = { ...original, className: 'Duelist', level: 28, weaponSet: 2,
    tree: { ...original.tree, className: 'Duelist', passivePointBudget: 27,
      allocatedNodeIds: [data.tree.classStartNodeIds.Duelist] },
    equipment: { 'body-armour': { ...equip('FourBodyStr1'), rarity: 'Rare' } },
    weaponSets: { 1: { 'main-hand': equip('FourOneHandMace2') }, 2: { 'main-hand': equip('FourCrossbow2') } },
    poe2Skills: [{ groupId: 'selected', skillId: 'Metadata/Items/Gem/SkillGemSiegeCascade',
      skillDefinitionId: 'siege_cascade', statSetId: 'SiegeCascadePlayer', level: 2, quality: 13,
      selected: true, enabled: true, weaponSet: 2, supports: [] }] };
  const roll = value => {
    build.equipment['body-armour'].explicit = [{ id: 'IncreasedLife1', text: '+' + value + ' to maximum Life',
      stats: [{ id: 'base_maximum_life', value }] }];
  };
  function verify(enemyImmobilised, expected, life) {
    const result = evaluateBuild(build, data, 0, 0, undefined, { noOtherTargets: true, distanceMeters: 2,
      evasion: 0, supportCombat: { enemyImmobilised } });
    for (const metric of ['resources.life','resources.mana','offence.averageHit']) {
      const check = evaluateBuildMetricEligibility(result, metric);
      assert.equal(check.status, 'eligible', check.reasons.join(' '));
    }
    assert.equal(result.result.resources.life.value, life);
    assert.equal(result.result.resources.mana.value, build.className === 'Druid' ? 164 : 156);
    assert.ok(Math.abs(result.result.offence.averageHit - expected) < 1e-9,
      'Expected ' + expected + ', received ' + result.result.offence.averageHit);
  }
  roll(14);
  // Physical 9–16 × 44% gives 4–7, or 9–16 with 100 + 26% more.
  verify(false, 5.5 * 1.05, 388);
  verify(true, 12.5 * 1.05, 388);
  roll(17);
  verify(true, 12.5 * 1.05, 391);
  build.weaponSets[1]['main-hand'] = equip('FourOneHandMace1');
  verify(true, 12.5 * 1.05, 391);
  build.weaponSets[2]['main-hand'] = equip('FourCrossbow1');
  verify(true, 8.5 * 1.05, 391);
  build.weaponSets[2]['main-hand'] = equip('FourOneHandMace2');
  build.poe2Skills = [{ ...original.poe2Skills[0], level: 2, weaponSet: 2 }];
  // Physical 11–18 × 55% × 1.35 gives 8–13, unlinked 6–10.
  verify(true, 10.5 * 1.05, 391);
  build.poe2Skills[0].supportMetadata['Metadata/Items/Gems/SupportGemHeavySwing'].enabled = false;
  verify(true, 8 * 1.05, 391);
  const arc = data.skills.gems.find(g => g.name === 'Arc');
  build.poe2Skills = [{ groupId: 'spell', skillId: arc.id, skillDefinitionId: arc.skillDefinitions[0].id,
    statSetId: arc.skillDefinitions[0].statSets[0].id, level: 2, skillInfusion: 'none',
    weaponSet: 2, quality: 0, enabled: true, selected: true, supports: [] }];
  // The Duelist has only 7 Intelligence, below the second Arc row's requirement.
  const illegal = evaluateBuild(build, data, 0, 0, undefined, { noOtherTargets: true, evasion: 0 });
  assert.equal(evaluateBuildMetricEligibility(illegal, 'offence.averageHit').status, 'rejected');
  build.className = build.tree.className = 'Druid';
  build.tree.allocatedNodeIds = [data.tree.classStartNodeIds.Druid];
  // Lightning 1–26, 9% crit. The mace's physical damage has no effect.
  verify(true, 13.5 * 1.09, 391);
  build.weaponSets[2]['main-hand'] = equip('FourOneHandMace1');
  verify(true, 13.5 * 1.09, 391);
  verify(false, 13.5 * 1.09, 391);

  build.level = 100;
  build.tree.passivePointBudget = 99;
  // At level 90 the pure Intelligence threshold is 157. This equipment
  // supplies 168 Intelligence on top of the Druid's 11. No item needs it.
  for (const [slot, suffix, value] of [
    ['helmet', 'FourHelmetStr1', 36], ['gloves', 'FourGlovesInt1', 33],
    ['body-armour', 'FourBodyInt1', 33], ['boots', 'FourBootsInt1', 33],
    ['focus', 'FourFocus1', 33],
  ]) {
    const item = equip(suffix);
    const id = value === 36 ? 'Intelligence9' : 'Intelligence8';
    assert.ok(data.items.bases.find(b => b.id === item.itemId).modPool.includes(id));
    item.rarity = 'Rare';
    item.explicit.push({ id, text: '+' + value + ' to Intelligence',
      stats: [{ id: 'additional_intelligence', value }] });
    if (slot === 'focus') build.weaponSets[2]['off-hand'] = item;
    else build.equipment[slot] = item;
  }
  for (const [level, mean] of [[20, 308], [40, 4124.5]]) {
    for (const quality of [0, 20]) {
      Object.assign(build.poe2Skills[0], { level, quality });
      const result = evaluateBuild(build, data, 0, 0, undefined, { noOtherTargets: true, evasion: 0 });
      const status = evaluateBuildMetricEligibility(result, 'offence.averageHit');
      assert.equal(status.status, 'eligible', status.reasons.join(' '));
      assert.equal(result.result.resources.mana.value, 788);
      assert.ok(Math.abs(result.result.offence.averageHit - mean * 1.09) < 1e-9);
    }
  }
  delete build.weaponSets[2]['off-hand'];
  const unmet = evaluateBuild(build, data, 0, 0, undefined, { noOtherTargets: true, evasion: 0 });
  assert.equal(evaluateBuildMetricEligibility(unmet, 'offence.averageHit').status, 'rejected');
});

// This checks the normalized base contribution before any affixes. An
// isolated weapon read does not assert the skill accepts that weapon class.
test('catalogue bases retain their local ratings, endpoints, crit and timing at both quality bounds', () => {
  const items = catalog('items/items');
  const source = read(validation + 'reference-driven/phase33-melee-support-inputs.json').fixtures[0].companionBuild;
  const data = { items, characters: catalog('character/classes'), skills: catalog('skills/data') };
  const slots = { 'Body Armour':'body-armour', Helmet:'helmet', Gloves:'gloves', Boots:'boots',
    Targe:'off-hand', TowerShield:'off-hand', CrestShield:'off-hand', Buckler:'off-hand', Focus:'off-hand' };
  const fields = { armour:'armour', energy_shield:'energyShield', evasion:'evasion', ward:'ward', spirit:'spirit' };
  const bases = new Map(items.bases.map(base => [base.id,base]));
  let compared = 0, weapons = 0, inherited = 0;
  for (const unique of items.uniques) {
    const parent = bases.get(unique.baseId);
    if (!parent) continue;
    assert.deepEqual(unique.baseStats, parent.baseStats, unique.id);
    inherited++;
  }
  for (const base of bases.values()) {
    const raw = base.baseStats;
    const weapon = Object.hasOwn(raw, 'physical_damage_min');
    if (!weapon && !Object.keys(fields).some(k => Object.hasOwn(raw,k))) continue;
    const slot = slots[base.itemClass] ?? 'main-hand';
    const hand = slot.endsWith('-hand');
    for (const quality of [0,20]) {
      const item = { itemId:base.id, baseId:base.id, itemClass:base.itemClass, baseType:base.baseType,
        name:base.name, rarity:'Normal', quality, requirements:base.requirements, explicit:[] };
      const input = adaptPoe2Build({ ...source, level:100, equipment:hand ? {} : { [slot]:item },
        weaponSets:{1:hand ? { [slot]:item } : {}} },data);
      const mods = input.sources.find(s => s.id.endsWith(':' + slot)).modifiers;
      const scaled = n => Math.round(n * (100 + quality) / 100);
      for (const [key,stat] of Object.entries(fields)) {
        if (!Object.hasOwn(raw,key)) continue;
        const matching = mods.filter(m => m.stat === stat && m.kind === 'BASE');
        assert.deepEqual(matching.map(m => m.value), [key === 'spirit' ? raw[key] : scaled(raw[key])],base.id);
      }
      if (weapon) {
        assert.deepEqual(input.skill.weaponDamage.physical,
          { min:scaled(raw.physical_damage_min),max:scaled(raw.physical_damage_max) },base.id);
        assert.equal(input.skill.baseCritChance,raw.critical_strike_chance / 100,base.id);
        const attacksPerSecond = Math.round(100000 / raw.attack_time) / 100;
        // The selected Armour Breaker row adds 150 ms after local rate rounding.
        assert.ok(Math.abs(input.skill.baseTime - 0.15 - 1 / attacksPerSecond) < 1e-9,base.id);
        weapons++;
      }
      compared++;
    }
  }
  assert.deepEqual({compared,weapons,inherited}, {compared:3434,weapons:864,inherited:404});
});

test('two real weapons keep separate damage and crit expectation, without a total DPS claim', () => {
  const data = { characters: catalog('character/classes'), tree: catalog('tree/tree'),
    skills: catalog('skills/data'), items: catalog('items/items') };
  const original = read(validation + 'reference-driven/phase33-melee-support-inputs.json').fixtures[0].companionBuild;
  function setup(definitionId, name, prefix, swap = false) {
    const g = data.skills.gems.find(g => g.skillDefinitions.some(d => d.id === definitionId));
    const def = g.skillDefinitions.find(d => d.id === definitionId);
    const equip = index => {
      const item = data.items.bases.find(b => b.id.endsWith('/' + prefix + index));
      return { itemId: item.id, baseId: item.id, baseType: item.baseType, itemClass: item.itemClass,
        name: item.name, rarity: 'Normal', requirements: item.requirements, explicit: [] };
    };
    return { ...original, className: name, level: 17,
      tree: { ...original.tree, className: name, allocatedNodeIds: [data.tree.classStartNodeIds[name]], passivePointBudget: 16 },
      weaponSets: { 1: { 'main-hand': equip(swap ? 2 : 1), 'off-hand': equip(swap ? 1 : 2) } },
      poe2Skills: [{ groupId:'attack', skillId:g.id, skillDefinitionId:def.id, statSetId:def.statSets[0].id,
        selected:true, enabled:true, weaponSet:1, level:1, quality:0, supports:[] }] };
  }
  const run = build => evaluateBuild(build, data, 0, 0, undefined,
    { noOtherTargets: true, evasion: 0, distanceMeters: 2 });
  // Row 2 Boneshatter and Viper's Bite have 110% base. Engage and Viper
  // Strike use their explicit 60% row. Each pair is rounded per endpoint.
  for (const [id, cls, weapon, level, more, expected] of [
    ['boneshatter','Warrior','FourOneHandMace',2,-30, (6.5 + 11) / 2 * 1.05],
    ['engage','Duelist','FourOneHandSword',1,-35, (3 + 4.5) / 2 * 1.05],
    ['viper_strike','Shadow','FourDagger',1,-30, (2.5 * 1.15 + 4 * 1.17) / 2],
    ['vipers_bite','Monk','FourDagger',2,-35, (4 * 1.15 + 6.5 * 1.17) / 2],
  ]) {
    for (const swap of [false, true]) {
      const build = setup(id, cls, weapon, swap);
      if (level === 2) {
        const missing = run(build);
        assert.equal(evaluateBuildMetricEligibility(missing, 'offence.averageHit').status, 'rejected');
        assert.equal(missing.result.offence, null);
      }
      build.poe2Skills[0].level = level;
      const result = run(build);
      assert.equal(result.input.skill.dualWield.mode, 'separate-hits');
      assert.equal(evaluateBuildMetricEligibility(result, 'offence.averageHit').status, 'eligible');
      assert.notEqual(evaluateBuildMetricEligibility(result, 'offence.dps').status, 'eligible');
      assert.deepEqual(result.input.sources.flatMap(s => s.modifiers)
        .filter(m => m.id === 'dual-wield-damage').map(m => m.value), [more]);
      assert.ok(Math.abs(result.result.offence.averageHit - expected) < 1e-9, id);
      const invalid = structuredClone(build);
      invalid.weaponSets[1]['off-hand'] = setup('engage', 'Duelist',
        weapon === 'FourDagger' ? 'FourOneHandSword' : 'FourDagger').weaponSets[1]['main-hand'];
      assert.notEqual(evaluateBuildMetricEligibility(run(invalid), 'offence.averageHit').status, 'eligible');
    }
  }
});
