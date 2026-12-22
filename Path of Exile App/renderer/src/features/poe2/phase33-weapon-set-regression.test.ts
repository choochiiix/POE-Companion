import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { evaluateBuild, comparisonGate, evaluateBuildMetricEligibility } from './evaluation.ts';
import { adaptPoe2Build } from './calculations-adapter.ts';
import { calculatePoe2, poe2Rules } from '../../../../calculation-engine/poe2/index.ts';

const read = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const data = {
  skills: read('../../../public/poe2/skills/data.json'),
  characters: read('../../../public/poe2/character/classes.json'),
  tree: read('../../../public/poe2/tree/tree.json'),
  items: read('../../../public/poe2/items/items.json'),
};
const ref = '../../../../calculation-engine/poe2/validation/reference-driven/';
const build = read(ref + 'phase33-frostbolt-first-hit-inputs.json').fixtures[0].companionBuild;
const gem = (name: string) => data.skills.gems.find((row: {name: string}) => row.name === name);
const group = (name: string, fields: Record<string, unknown>) => ({
  skillId: gem(name).id, skillDefinitionId: gem(name).skillDefinitions[0].id,
  statSetId: gem(name).skillDefinitions[0].statSets[0].id,
  level: 1, quality: 0, supports: [], selected: false, ...fields,
});

test('weapon set selection has a shared default, identity and ambiguity rule', () => {
  const frostbolt = { ...build.poe2Skills[0], weaponSet: undefined };
  const fireball = group('Fireball', { weaponSet: 2, selected: true, skillInfusion: 'none' });
  const setup = { ...build, poe2Skills: [frostbolt, fireball] };
  const first = evaluateBuild(setup, data);
  const secondBuild = { ...setup, weaponSet: 2 };
  const second = evaluateBuild(secondBuild, data);
  for (const [evaluation, expected] of [[first, frostbolt], [second, fireball]] as const) {
    assert.equal(evaluation.input.skill?.id, expected.skillId);
    assert.equal(evaluation.context.skillId, expected.skillId);
    assert.equal(evaluation.result.requirements.filter(row => row.slot === 'active-gem').length, 1);
    assert.equal(evaluation.result.requirements.find(row => row.slot === 'active-gem')?.itemId, expected.skillId);
  }
  assert.equal(comparisonGate(setup, secondBuild, first, second).sameSkill, false);
  for (const groups of [[frostbolt, fireball, { ...fireball, groupId: 'ambiguous' }],
    [frostbolt, { ...fireball, enabled: false }], [frostbolt]]) {
    const evaluation = evaluateBuild({ ...secondBuild, poe2Skills: groups }, data);
    assert.equal(evaluation.input.skill, undefined);
    assert.notEqual(evaluation.legality.skill, 'verified');
  }
});

test('always reserved group retains its original identity and unmet requirements in both weapon sets', () => {
  const eternal = group('Eternal Rage', { weaponSet: 2, level: 20 });
  for (const weaponSet of [1, 2]) {
    const scoped = { ...build, weaponSet, poe2Skills: [build.poe2Skills[0], eternal] };
    const evaluation = evaluateBuild(scoped, data);
    assert.equal(evaluation.input.reservationGroups?.find(row => row.skillId === eternal.skillId)?.sourceId, 'skill-group:1');
    assert.equal(evaluation.result.reservation.groups.find(row => row.sourceId === 'skill-group:1')?.cost, 100);
    assert.equal(evaluation.result.requirements.find(row => row.sourceId === 'skill-group:1')?.status, 'unmet');
    assert.equal(evaluation.result.validity['reservation.used']?.status, 'illegal');
    const disabled = evaluateBuild({ ...scoped, poe2Skills: [build.poe2Skills[0], { ...eternal, enabled: false }] }, data);
    assert.equal(disabled.result.reservation.groups.length, 0);
  }
});

test('ordinary off-set reservation does not reserve and original unnamed position is stable', () => {
  const herald = group('Herald of Ash', { weaponSet: 2 });
  const scoped = { ...build, poe2Skills: [build.poe2Skills[0], herald] };
  const first = evaluateBuild(scoped, data);
  assert.equal(first.result.reservation.groups.length, 0);
  const second = evaluateBuild({ ...scoped, weaponSet: 2 }, data);
  assert.equal(second.result.reservation.groups[0]?.sourceId, 'skill-group:1');
  assert.equal(second.result.requirements.find(row => row.sourceId === 'skill-group:1')?.itemId, herald.skillId);
});

test('a legal persistent group is eligible without selecting an offensive skill', () => {
  const reference = read(ref + 'phase33-spirit-reservation-inputs.json').fixtures[1].companionBuild;
  const groups = reference.poe2Skills.map((group: Record<string, unknown>) => ({ ...group, selected: false }));
  const evaluated = evaluateBuild({ ...reference, poe2Skills: groups }, data);
  assert.equal(evaluated.input.skill, undefined);
  assert.equal(evaluated.legality.reservation, 'verified');
  assert.equal(evaluated.result.reservation.used.value, 30);
  assert.equal(evaluateBuildMetricEligibility(evaluated, 'reservation.used').status, 'eligible');
  assert.equal(evaluateBuildMetricEligibility(evaluated, 'reservation.remaining').status, 'eligible');
  assert.notEqual(evaluateBuildMetricEligibility(evaluated, 'offence.dps').status, 'eligible');
});

test('reservation efficiency from unmet equipment blocks verified reservation', () => {
  for (const stat of ['spiritReservationEfficiency','reservationEfficiency','scopedReservationEfficiencyMore',
    'heraldReservationEfficiency','nonMinionReservationEfficiency'] as const) {
    const result = calculatePoe2({ version: 1, ruleset: poe2Rules.id, character: { level: 1 },
      pools: { spirit: 100 }, sources: [{ id: 'equipment:amulet', kind: 'equipment', modifiers: [{
        id: stat, stat, kind: stat === 'scopedReservationEfficiencyMore' || stat === 'nonMinionReservationEfficiency' ? 'MORE' : 'INC',
        value: 50, ...(stat === 'scopedReservationEfficiencyMore' ? { reservationSkillType: 'Herald' } : {}),
      }] }], equipment: [{ sourceId: 'equipment:amulet', slot: 'amulet',
        requiredLevel: 10, requirementsKnown: true }], reservationGroups: [{
        sourceId: 'skill-group:0', skillId: 'herald', persistent: true, enabled: true, weaponSet: 1,
        level: 1, baseSpirit: 90, skillTypes: ['Herald'],
      }] });
    assert.equal(result.reservation.used.value, 60, stat);
    assert.equal(result.validity['reservation.used']?.status, 'illegal', stat);
  }
});

test('Bone Cage requires the explicit single-spike encounter', () => {
  const cage = group('Bone Cage', { selected: true, boneCageSingleSpike: true });
  const input = adaptPoe2Build({ ...build, poe2Skills: [cage] }, data);
  assert.deepEqual(input.skill?.mechanicProfile?.hitReasons, []);
  assert.deepEqual(input.skill?.mechanicProfile?.dpsReasons, []);
  const unknown = adaptPoe2Build({ ...build, poe2Skills: [{ ...cage, boneCageSingleSpike: undefined }] }, data);
  assert.ok(unknown.skill?.mechanicProfile?.dpsReasons.length);
});

test('full-life support hit bypass consumes explicit target state', () => {
  const attack = read(ref + 'phase33-spirit-reservation-inputs.json').fixtures[0].companionBuild;
  const support = gem('Heightened Accuracy II');
  const target = { ...attack.poe2Skills[0], supports: [support.id],
    supportMetadata: { [support.id]: { level: 1, quality: 0 } } };
  const setup = { ...attack, poe2Skills: [target] };
  const full = evaluateBuild(setup, data, 0, 0, undefined, { evasion: 10000, supportCombat: { targetOnFullLife: true } });
  const partial = evaluateBuild(setup, data, 0, 0, undefined, { evasion: 10000, supportCombat: { targetOnFullLife: false } });
  const unknown = evaluateBuild(setup, data, 0, 0, undefined, { evasion: 10000 });
  assert.equal(full.input.skill?.mechanicProfile?.alwaysHits, true);
  assert.equal(full.result.defences.outgoingChanceToHit.value, 100);
  assert.ok(partial.result.defences.outgoingChanceToHit.value! < 100);
  assert.notEqual(unknown.input.skill?.supportMechanicsVerified, true);
});

test('reviewed Hexblast curse age changes one hit, sustained delivery stays unresolved', () => {
  const fresh = group('Hexblast', { selected: true, hexblastIsolatedTarget: true,
    hexblastCurseReapplied: true, hexblastCurseExpiredFraction: 0.49 });
  const evaluate = (fields: Record<string, unknown>) => evaluateBuild({ ...build, poe2Skills: [{ ...fresh, ...fields }] }, data);
  const low = evaluate({});
  const high = evaluate({ hexblastCurseExpiredFraction: 0.5 });
  assert.deepEqual(high.input.skill?.mechanicProfile?.hitReasons, []);
  assert.ok(high.input.skill?.mechanicProfile?.dpsReasons.length);
  assert.equal(high.result.offence?.averageHit, low.result.offence!.averageHit * 3);
  const qualityFresh = evaluate({ quality: 20 });
  const qualityExpired = evaluate({ quality: 20, hexblastCurseExpiredFraction: 0.5 });
  assert.equal(qualityFresh.result.offence?.averageHit, low.result.offence?.averageHit);
  assert.ok(Math.abs(qualityExpired.result.offence!.averageHit - low.result.offence!.averageHit * 3.5) < 0.3);
  assert.deepEqual(qualityExpired.input.skill?.mechanicProfile?.hitReasons, []);
  assert.equal(evaluateBuildMetricEligibility(qualityExpired, 'offence.averageHit').status, 'eligible');
  assert.equal(evaluateBuildMetricEligibility(qualityFresh, 'offence.averageHit').status, 'eligible');
  assert.notEqual(evaluateBuildMetricEligibility(qualityExpired, 'offence.dps').status, 'eligible');
  assert.ok(qualityExpired.input.skill?.mechanicProfile?.dpsReasons.length);
  const condition = qualityExpired.input.sources.find(source => source.id.startsWith('hexblast-curse:'));
  assert.equal(condition?.modifiers.length, 1);
  assert.equal(condition?.modifiers[0]?.value, 250);
  for (const invalid of [{ hexblastIsolatedTarget: false }, { hexblastCurseReapplied: false },
    { hexblastCurseExpiredFraction: undefined }, { hexblastCurseExpiredFraction: 1 }]) {
    assert.ok(evaluate({ quality: 20, ...invalid }).input.skill?.mechanicProfile?.hitReasons.length);
  }
  const unknown = evaluate({ hexblastCurseExpiredFraction: undefined });
  assert.ok(unknown.input.skill?.mechanicProfile?.hitReasons.length);
});

test('isolated unshocked Lightning Conduit resolves exactly one ordinary cast hit', () => {
  const active = group('Lightning Conduit', { selected: true });
  const setup = { ...build, poe2Skills: [active] };
  const evaluate = (noOtherTargets?: boolean, targetShocked?: boolean) =>
    evaluateBuild(setup, data, undefined, undefined, undefined, { noOtherTargets,
      supportCombat: { targetShocked } });
  const known = evaluate(true, false);
  assert.deepEqual(known.input.skill?.mechanicProfile?.hitReasons, []);
  assert.deepEqual(known.input.skill?.mechanicProfile?.dpsReasons, []);
  assert.equal(evaluateBuildMetricEligibility(known, 'offence.dps').status, 'eligible');
  assert.ok(known.result.offence!.dps! > 0);
  assert.ok(Math.abs(known.result.offence!.dps! - known.result.offence!.averageHit * known.result.offence!.rate!) < 1e-8);
  for (const unresolved of [evaluate(false, false), evaluate(true, true), evaluate(true, undefined)]) {
    assert.notEqual(evaluateBuildMetricEligibility(unresolved, 'offence.dps').status, 'eligible');
  }
});

test('Bone Blast single-rune DPS requires target occupancy on every detonation', () => {
  const active = group('Bone Blast', { selected: true });
  const setup = { ...build, poe2Skills: [active] };
  const evaluate = (noOtherTargets?: boolean, boneBlastOneRuneHit?: boolean) =>
    evaluateBuild(setup, data, undefined, undefined, undefined, { noOtherTargets,
      supportCombat: { boneBlastOneRuneHit } });
  const known = evaluate(true, true);
  assert.deepEqual(known.input.skill?.mechanicProfile?.hitReasons, []);
  assert.deepEqual(known.input.skill?.mechanicProfile?.dpsReasons, []);
  assert.equal(evaluateBuildMetricEligibility(known, 'offence.dps').status, 'eligible');
  assert.ok(Math.abs(known.result.offence!.dps! - known.result.offence!.averageHit * known.result.offence!.rate!) < 1e-8);
  for (const unknown of [evaluate(false, true), evaluate(true, false), evaluate(true, undefined)]) {
    assert.notEqual(evaluateBuildMetricEligibility(unknown, 'offence.dps').status, 'eligible');
  }
});

test('Fangs of Frost has one primary strike against an explicitly non-Parried enemy', () => {
  const spear = data.items.bases.find((base: { itemClass: string; availability: string; requirements: { level: number } }) =>
    base.itemClass === 'Spear' && base.availability === 'released' && base.requirements.level === 1);
  const active = group('Fangs of Frost', { selected: true });
  const setup = { ...build, poe2Skills: [active], weaponSets: { '1': { 'main-hand': {
    itemId: spear.id, baseId: spear.id, itemClass: spear.itemClass, requirements: spear.requirements,
  } } } };
  const evaluate = (targetParried?: boolean) => evaluateBuild(setup, data, undefined, undefined, undefined,
    { evasion: 0, supportCombat: { targetParried } });
  const known = evaluate(false);
  assert.deepEqual(known.input.skill?.mechanicProfile?.hitReasons, []);
  assert.deepEqual(known.input.skill?.mechanicProfile?.dpsReasons, []);
  assert.equal(evaluateBuildMetricEligibility(known, 'offence.dps').status, 'eligible');
  for (const unknown of [evaluate(true), evaluate(undefined)])
    assert.notEqual(evaluateBuildMetricEligibility(unknown, 'offence.dps').status, 'eligible');
});

test('delayed arrows combine the initial and delayed source damage in one firing action', () => {
  const bow = data.items.bases.find((base: { itemClass: string; availability: string; requirements: { level: number } }) =>
    base.itemClass === 'Bow' && base.availability === 'released' && base.requirements.level === 1);
  for (const name of ['Phantasmal Arrow', 'Stormcaller Arrow']) {
    const active = group(name, { selected: true });
    const setup = { ...build, poe2Skills: [active], weaponSets: { '1': { 'main-hand': {
      itemId: bow.id, baseId: bow.id, itemClass: bow.itemClass, requirements: bow.requirements,
    } } } };
    const evaluate = (bothDelayedArrowHits?: boolean, targetShocked = false) =>
      evaluateBuild(setup, data, undefined, undefined, undefined,
        { noOtherTargets: true, evasion: 0, supportCombat: { bothDelayedArrowHits, targetShocked } });
    const result = evaluate(true);
    assert.deepEqual(result.input.skill?.mechanicProfile?.hitReasons, [], name);
    assert.deepEqual(result.input.skill?.mechanicProfile?.dpsReasons, [], name);
    const sequence = result.input.skill?.attackSequence;
    assert.equal(sequence?.length, 2, name);
    assert.equal(result.input.skill?.attackSequenceSharesActivation, true, name);
    assert.equal(evaluateBuildMetricEligibility(result, 'offence.dps').status, 'eligible', name);
    let expected = 0;
    for (const step of sequence!) {
      const { attackSequence: _sequence, attackSequenceSharesActivation: _shared, ...skill } = result.input.skill!;
      const part = calculatePoe2({ ...result.input, skill: { ...skill, ...step } });
      expected += part.offence!.averageHit * part.offence!.rate!;
    }
    assert.ok(Math.abs(result.result.offence!.dps! - expected) < 1e-8, name);
    assert.notEqual(evaluateBuildMetricEligibility(evaluate(undefined), 'offence.dps').status, 'eligible', name);
    if (name === 'Stormcaller Arrow')
      assert.notEqual(evaluateBuildMetricEligibility(evaluate(true, true), 'offence.dps').status, 'eligible');
  }
});

test('cooldown-limited nova and emergence are one hit only without the ground debuff', () => {
  const sword = data.items.bases.find((base: { itemClass: string; availability: string; requirements: { level: number } }) =>
    base.itemClass === 'One Hand Sword' && base.availability === 'released' && base.requirements.level === 1);
  const cases = [['Blade Conduit', 'targetShocked', 6], ['His Foul Emergence', 'targetWithered', 8]] as const;
  for (const [name, condition, cooldown] of cases) {
    const active = group(name, { selected: true });
    const setup = { ...build, poe2Skills: [active], ...(name === 'Blade Conduit' ? {
      weaponSets: { '1': { 'main-hand': { itemId: sword.id, baseId: sword.id,
        itemClass: sword.itemClass, requirements: sword.requirements } } },
    } : {}) };
    const evaluate = (debuff?: boolean) => evaluateBuild(setup, data, undefined, undefined, undefined,
      { noOtherTargets: true, evasion: 0, supportCombat: { [condition]: debuff } });
    const known = evaluate(false);
    assert.deepEqual(known.input.skill?.mechanicProfile?.hitReasons, [], name);
    assert.deepEqual(known.input.skill?.mechanicProfile?.dpsReasons, [], name);
    const exactCooldown = Math.ceil(cooldown / 0.033) * 0.033;
    assert.ok(Math.abs(known.input.skill!.cooldownSeconds! - exactCooldown) < 1e-8, name);
    assert.ok(Math.abs(known.result.offence!.rate! - 1 / exactCooldown) < 1e-8, name);
    assert.equal(evaluateBuildMetricEligibility(known, 'offence.dps').status, 'eligible', name);
    for (const unknown of [evaluate(true), evaluate(undefined)])
      assert.notEqual(evaluateBuildMetricEligibility(unknown, 'offence.dps').status, 'eligible', name);
  }
});

test('uninfused Spark has complete single-hit DPS only with explicit landed hits per cast', () => {
  const spark = data.skills.gems.find((entry: { id: string }) => entry.id === 'Metadata/Items/Gems/SkillGemSpark');
  const definition = spark.skillDefinitions[0];
  const active = { skillId: spark.id, skillDefinitionId: definition.id, statSetId: definition.statSets[0].id,
    selected: true, level: 1, quality: 0, supports: [], skillInfusion: 'none' };
  const setup = { ...build, poe2Skills: [active] };
  const evaluate = (sparkSingleHit?: boolean) => evaluateBuild(setup, data, undefined, undefined, undefined,
    { noOtherTargets: true, supportCombat: { sparkSingleHit } });
  const known = evaluate(true);
  assert.deepEqual(known.input.skill?.mechanicProfile?.hitReasons, []);
  assert.deepEqual(known.input.skill?.mechanicProfile?.dpsReasons, []);
  assert.ok(Math.abs(known.result.offence!.dps! - known.result.offence!.averageHit * known.result.offence!.rate!) < 1e-8);
  assert.equal(evaluateBuildMetricEligibility(known, 'offence.dps').status, 'eligible');
  assert.notEqual(evaluateBuildMetricEligibility(evaluate(undefined), 'offence.dps').status, 'eligible');
});

test('Excise changes the selected hit and keeps its cooldown-dependent DPS gated', () => {
  const active = group('Fireball', { selected: true, skillInfusion: 'none' });
  const support = gem('Excise');
  const plain = adaptPoe2Build({ ...build, poe2Skills: [active] }, data);
  const linked = adaptPoe2Build({ ...build, poe2Skills: [{ ...active, supports: [support.id],
    supportMetadata: { [support.id]: { level: 1, quality: 0 } } }] }, data);
  assert.equal(linked.skill?.supportMechanicsVerified, true);
  assert.ok(linked.skill?.mechanicProfile?.dpsReasons.some(reason => /cooldown/i.test(reason)));
  assert.ok(calculatePoe2(linked).offence!.criticalChance! > calculatePoe2(plain).offence!.criticalChance!);
});

test('uninfused Frost Darts counts only the explicitly landed primary projectiles', () => {
  const darts = group('Frost Darts', { selected: true, skillInfusion: 'none' });
  const run = (projectileHits: number, targetChilled = false) => adaptPoe2Build({ ...build,
    poe2Skills: [{ ...darts, projectileHits }] }, data, undefined,
    { supportCombat: { targetChilled, targetFrozen: false } });
  const one = run(1);
  const three = run(3);
  assert.equal(one.skill?.hitsPerUse, 1);
  assert.equal(three.skill?.hitsPerUse, 3);
  assert.deepEqual(three.skill?.mechanicProfile?.hitReasons, []);
  assert.deepEqual(three.skill?.mechanicProfile?.dpsReasons, []);
  const baseline = calculatePoe2(one).offence!;
  const multi = calculatePoe2(three).offence!;
  assert.equal(multi.averageHit, baseline.averageHit);
  assert.ok(Math.abs(multi.dps! - baseline.dps! * 3) < 1e-7);
  assert.ok(run(4).skill?.mechanicProfile?.dpsReasons.length);
  assert.ok(run(1, true).skill?.mechanicProfile?.dpsReasons.length);
});

test('local Ward is resolved once by the ordinary item property adapter', () => {
  const input = adaptPoe2Build({ className: 'Witch', level: 10, equipment: { helmet: { baseStats: { ward: 100 },
    explicitMods: [{ stats: [{ id: 'local_ward_+%', value: 50 }] }] } } }, data);
  const source = input.sources.find(source => source.id === 'equipment:helmet');
  assert.deepEqual(source?.modifiers.map(mod => [mod.stat, mod.kind, mod.value]), [['ward', 'BASE', 150]]);
  assert.equal(source?.unsupported, undefined);
  assert.equal(calculatePoe2(input).resources.ward.value, 150);
});

test('Bone Cage single-spike hit and DPS agree with the pinned reference at both qualities', () => {
  const fixtures = read(ref + 'phase33-bone-cage-single-spike-inputs.json').fixtures;
  const capture = read(ref + 'phase33-bone-cage-single-spike-candidate.json').fixtures;
  for (const fixture of fixtures) {
    const expected = capture.find((row: {id: string}) => row.id === fixture.id).reference.metrics;
    const setup = structuredClone(fixture.companionBuild);
    setup.poe2Skills[0].boneCageSingleSpike = true;
    const evaluation = evaluateBuild(setup, data);
    assert.equal(evaluation.result.offence?.averageHit, expected.AverageDamage);
    assert.equal(evaluation.result.offence?.dps, expected.TotalDPS);
  }
});

test('conditional Freeze and armour consumption scale a hit only with the exact target state', () => {
  const active = group('Fireball', { selected: true, skillInfusion: 'none' });
  const base = evaluateBuild({ ...build, poe2Skills: [active] }, data);
  for (const [name, field] of [['Biting Frost I', 'targetFrozen'], ['Biting Frost II', 'targetFrozen'],
    ['Exploit Weakness', 'targetArmourFullyBroken']]) {
    const support = gem(name);
    const setup = { ...build, poe2Skills: [{ ...active, supports: [support.id],
      supportMetadata: { [support.id]: { level: 1, quality: 0 } } }] };
    const activeState = evaluateBuild(setup, data, undefined, undefined, undefined, { supportCombat: { [field]: true } });
    assert.equal(activeState.input.skill?.supportMechanicsVerified, true, name);
    const original = base.result.offence!.damage.fire;
    const modified = activeState.result.offence!.damage.fire;
    assert.equal(modified.min, Math.round(original.min * 1.4), name);
    assert.equal(modified.max, Math.round(original.max * 1.4), name);
    assert.ok(activeState.result.offence!.averageHit > base.result.offence!.averageHit, name);
    assert.ok(activeState.input.skill?.mechanicProfile?.dpsReasons.length, name);
    const absent = evaluateBuild(setup, data, undefined, undefined, undefined, { supportCombat: { [field]: false } });
    assert.equal(absent.result.offence?.averageHit, base.result.offence?.averageHit, name);
    const unknown = evaluateBuild(setup, data);
    assert.equal(unknown.input.skill?.supportMechanicsVerified, false, name);
  }
});

test('Shifting Rapid Casting scales cast rate by distinct spells used', () => {
  const active = group('Fireball', { selected: true, skillInfusion: 'none' });
  const support = gem('Shifting Rapid Casting');
  const setup = { ...build, poe2Skills: [{ ...active, supports: [support.id],
    supportMetadata: { [support.id]: { level: 1, quality: 0 } } }] };
  const run = (distinctSpellsCastInPast8Seconds: number) => evaluateBuild(setup, data, undefined, undefined, undefined,
    { supportCombat: { distinctSpellsCastInPast8Seconds } });
  const zero = run(0);
  const three = run(3);
  assert.equal(three.input.skill?.supportMechanicsVerified, true);
  assert.equal(three.result.offence?.averageHit, zero.result.offence?.averageHit);
  assert.ok(Math.abs(three.result.offence!.rate! - zero.result.offence!.rate! * 1.3) < 1e-8);
});

test('compound source coefficients preserve independent cost and damage values', () => {
  const active = group('Fireball', { selected: true, skillInfusion: 'none' });
  const baseline = evaluateBuild({ ...build, poe2Skills: [active] }, data);
  for (const name of ['Rageforged I','Rageforged II']) {
    const support = gem(name);
    const line = support.skillDefinitions[0].statSets[0].staticLines.find((item: {sourceIds: string[]}) =>
      item.sourceIds.includes('support_rageforged_enraged_damage_+%_final'));
    assert.equal(line.valuesById.support_rageforged_consumes_X_rage_to_enrage_skill_use, 10);
    assert.equal(line.valuesById['support_rageforged_enraged_damage_+%_final'], 35);
    const setup = { ...build, poe2Skills: [{ ...active, supports: [support.id],
      supportMetadata: { [support.id]: { level: 1, quality: 0 } } }] };
    const high = evaluateBuild(setup, data, undefined, undefined, undefined, { supportCombat: { rage: 10 } });
    assert.equal(high.input.skill?.supportMechanicsVerified, true, name);
    assert.ok(high.result.offence!.averageHit > baseline.result.offence!.averageHit);
    assert.ok(high.input.skill?.mechanicProfile?.dpsReasons.length);
    const low = evaluateBuild(setup, data, undefined, undefined, undefined, { supportCombat: { rage: 9 } });
    assert.equal(low.input.skill?.supportMechanicsVerified, false);
  }
});

test('Combo Finisher and Culmination require source-backed Combo prerequisites', () => {
  const melee = read(ref + 'phase33-spirit-reservation-inputs.json').fixtures[0].companionBuild;
  for (const name of ['Combo Finisher I','Combo Finisher II','Culmination I','Culmination II']) {
    const support = gem(name);
    const setup = { ...melee, poe2Skills: [{ ...melee.poe2Skills[0], supports: [support.id],
      supportMetadata: { [support.id]: { level: 1, quality: 0 } } }] };
    const before = evaluateBuild(melee, data);
    const after = evaluateBuild(setup, data, undefined, undefined, undefined, { supportCombat: { comboBeforeUse: 10 } });
    assert.equal(after.input.skill?.supportMechanicsVerified, true, name);
    assert.ok(after.result.offence!.averageHit > before.result.offence!.averageHit, name);
    assert.ok(after.input.skill?.mechanicProfile?.dpsReasons.length, name);
    const unknown = evaluateBuild(setup, data);
    assert.equal(unknown.input.skill?.supportMechanicsVerified, false, name);
  }
});

test('single grenade sustained use is capped by exact cooldown, separate from fuse timing', () => {
  const crossbow = data.items.bases.find((base: {itemClass: string; availability: string; requirements: {level: number}}) =>
    base.itemClass === 'Crossbow' && base.availability === 'released' && base.requirements.level === 1);
  const setup = { ...build, weaponSets: { '1': { 'main-hand': {
    itemId: crossbow.id, baseId: crossbow.id, itemClass: crossbow.itemClass, requirements: crossbow.requirements,
  } } } };
  for (const [name, cooldown] of [['Flash Grenade', Math.ceil(5 / 0.033) * 0.033],['Explosive Grenade',5],['Voltaic Grenade',4]] as const) {
    const active = group(name, { selected: true });
    const evaluation = evaluateBuild({ ...setup, poe2Skills: [active] }, data, undefined, undefined, undefined,
      { supportCombat: { oneGrenadeHit: true, heat: 0 } });
    assert.ok(Math.abs(evaluation.input.skill!.cooldownSeconds! - cooldown) < 1e-8, name);
    assert.deepEqual(evaluation.input.skill?.mechanicProfile?.hitReasons, [], name);
    assert.deepEqual(evaluation.input.skill?.mechanicProfile?.dpsReasons, [], name);
    assert.ok(Math.abs(evaluation.result.offence!.rate! - 1 / cooldown) < 1e-8, name);
    assert.ok(Math.abs(evaluation.result.offence!.dps! - evaluation.result.offence!.averageHit / cooldown) < 1e-8, name);
    const unknown = evaluateBuild({ ...setup, poe2Skills: [active] }, data);
    assert.equal(unknown.input.skill?.cooldownSeconds, undefined, name);
    assert.ok(unknown.input.skill?.mechanicProfile?.dpsReasons.length, name);
  }
});

test('complete strike combos use the exact time and hit count of every source part', () => {
  const staff = data.items.bases.find((base: {itemClass: string; availability: string; requirements: {level: number}}) =>
    base.itemClass === 'Warstaff' && base.availability === 'released' && base.requirements.level === 1);
  const setup = { ...build, weaponSets: { '1': { 'main-hand': {
    itemId: staff.id, baseId: staff.id, itemClass: staff.itemClass, requirements: staff.requirements,
  } } } };
  for (const [name, counts] of [['Ice Strike', [2,1]], ['Tempest Flurry', [2,1,1]]] as const) {
    const active = group(name, { selected: true });
    const input = evaluateBuild({ ...setup, poe2Skills: [active] }, data, undefined, undefined, undefined,
      { supportCombat: { completeStrikeCombo: true } });
    const sequence = input.input.skill?.attackSequence;
    assert.ok(sequence, name);
    assert.deepEqual(sequence.map(step => step.uses), counts, name);
    let elapsed = 0, damage = 0;
    for (const step of sequence) {
      const { attackSequence, ...skill } = input.input.skill!;
      const result = calculatePoe2({ ...input.input, skill: { ...skill, ...step } }).offence!;
      elapsed += step.uses / result.rate!;
      damage += step.uses * step.hitsPerUse * result.averageHit;
    }
    assert.ok(Math.abs(input.result.offence!.dps! - damage / elapsed) < 1e-8);
    const unknown = evaluateBuild({ ...setup, poe2Skills: [active] }, data);
    assert.equal(unknown.input.skill?.attackSequence, undefined);
    assert.ok(unknown.input.skill?.mechanicProfile?.dpsReasons.length);
  }
});

test('Ice Nova quality requires the chilled state before the hit', () => {
  const ice = group('Ice Nova', { selected: true, quality: 20, skillInfusion: 'none', nearFrostbolt: false });
  const run = (targetChilled?: boolean) => evaluateBuild({ ...build, poe2Skills: [ice] }, data,
    undefined, undefined, undefined, { supportCombat: { targetChilled } });
  const chilled = run(true), unchilled = run(false), unknown = run();
  assert.equal(chilled.input.sources.find(source => source.id === 'quality:' + ice.skillId)?.modifiers[0]?.value, 20);
  assert.equal(unchilled.input.sources.find(source => source.id === 'quality:' + ice.skillId)?.modifiers.length ?? 0, 0);
  assert.equal(chilled.result.validity['offence.averageHit']?.status, 'verified');
  assert.equal(unchilled.result.validity['offence.averageHit']?.status, 'verified');
  assert.equal(evaluateBuildMetricEligibility(chilled, 'offence.averageHit').status, 'eligible');
  assert.equal(evaluateBuildMetricEligibility(unchilled, 'offence.averageHit').status, 'eligible');
  const invalidDelivery = evaluateBuild({ ...build, poe2Skills: [{ ...ice, nearFrostbolt: true }] }, data,
    undefined, undefined, undefined, { supportCombat: { targetChilled: true } });
  assert.notEqual(evaluateBuildMetricEligibility(invalidDelivery, 'offence.averageHit').status, 'eligible');
  assert.notEqual(unknown.result.validity['offence.averageHit']?.status, 'verified');
  const invalidState = run('invalid' as unknown as boolean);
  assert.deepEqual(invalidState.result.validity['offence.averageHit'], unknown.result.validity['offence.averageHit']);
  assert.ok(!unknown.input.sources.find(source => source.id === 'quality:' + ice.skillId)?.modifiers.some(mod => mod.stat === 'damage'));
  const malformedData = structuredClone(data);
  const badIce = malformedData.skills.gems.find((entry: { id: string }) => entry.id === ice.skillId);
  badIce.skillDefinitions[0].statSets[0].qualityLines[0].text += ' while moving';
  const malformed = evaluateBuild({ ...build, poe2Skills: [ice] }, malformedData, undefined, undefined, undefined,
    { supportCombat: { targetChilled: true } });
  assert.notEqual(evaluateBuildMetricEligibility(malformed, 'offence.averageHit').status, 'eligible');
  assert.equal(malformed.input.sources.find(source => source.id === 'quality-condition:' + ice.skillId), undefined);
  const stateIssue = unknown.input.sources.find(source => source.id === 'quality-condition:' + ice.skillId);
  assert.deepEqual(stateIssue?.unsupportedIssues?.map(issue => issue.domains), [['offence']]);
  for (const metric of ['resources.life', 'resources.mana', 'resources.spirit', 'resources.armour',
    'resistances.fire', 'resistances.cold', 'resistances.lightning', 'reservation.used']) {
    assert.equal(evaluateBuildMetricEligibility(unchilled, metric).status, 'eligible', metric);
    assert.deepEqual(unknown.result.validity[metric], unchilled.result.validity[metric], metric);
    assert.deepEqual(evaluateBuildMetricEligibility(unknown, metric), evaluateBuildMetricEligibility(unchilled, metric), metric);
  }
});
