import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { calculatePoe2 } from '../../../../calculation-engine/poe2/index.ts';
import { adaptPoe2Build } from './calculations-adapter.ts';
import { evaluateBuild, evaluateBuildMetricEligibility } from './evaluation.ts';
import { validateBuild } from './platform.ts';

const tree = JSON.parse(readFileSync(new URL('../../../public/poe2/tree/tree.json', import.meta.url), 'utf8'));
const catalog = JSON.parse(readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));
const armour = catalog.gems.find((gem: { name: string }) => gem.name === 'Armour Breaker');
const arc = catalog.gems.find((gem: { name: string }) => gem.name === 'Arc');
const fireball = catalog.gems.find((gem: { name: string }) => gem.name === 'Fireball');
const rapidShot = catalog.gems.find((gem: { name: string }) => gem.name === 'Rapid Shot');
const volcanicFissure = catalog.gems.find((gem: { name: string }) => gem.name === 'Volcanic Fissure');
const forgeHammer = catalog.gems.find((gem: { name: string }) => gem.name === 'Forge Hammer');
const castOnElementalAilment = catalog.gems.find((gem: { name: string }) => gem.name === 'Cast on Elemental Ailment');
const characters = { game: 'poe2', classes: [{
  name: 'Mercenary', ascendancies: [], baseStats: { life: 16, mana: 30, strength: 7, dexterity: 12, intelligence: 7 },
}] };
const weaponSets = { '1': { 'main-hand': { weapon: {
  physicalDamageMin: 100, physicalDamageMax: 200, attackTimeMs: 1000, baseCritChance: 5,
} } } };
const treeState = { ascendancy: 'Gemling Legionnaire', allocatedNodeIds: ['14429'] };
const group = { skillId: armour.id, level: 1, quality: 20, selected: true, supports: [] };

function adapt(gem: typeof armour, groups: unknown[], state = treeState) {
  return adaptPoe2Build({ className: 'Mercenary', ascendancy: 'Gemling Legionnaire', level: 10,
    tree: state, weaponSets, poe2Skills: groups }, { tree, characters,
      skills: { gems: [gem, arc, fireball, castOnElementalAilment] } });
}

test('allocated Advanced Thaumaturgy adds mapped quality to the selected hit', () => {
  const input = adapt(armour, [group]);
  assert.equal(input.sources.find(source => source.id === 'passive:14429'), undefined);
  const quality = input.sources.find(source => source.id === 'quality:' + armour.id);
  assert.ok(quality?.modifiers.some(mod => mod.stat === 'physicalDamage' && mod.kind === 'MORE' && mod.value === 20));
  const plain = adapt(armour, [group], { ...treeState, allocatedNodeIds: [] });
  assert.equal(plain.sources.find(source => source.id === 'quality:' + armour.id)?.modifiers.length ?? 0, 0);
  const hit = calculatePoe2({ ...input, enemy: { evasion: 0 } }).offence!.averageHit;
  const plainHit = calculatePoe2({ ...plain, enemy: { evasion: 0 } }).offence!.averageHit;
  assert.ok(Math.abs(hit / plainHit - 1.2) < 0.01);
});

test('Forge Hammer gain-as-fire additional quality reaches evaluateBuild', () => {
  const selected = { skillId: forgeHammer.id, skillDefinitionId: 'forge_hammer', statSetId: 'ForgeHammerPlayer',
    level: 1, quality: 20, selected: true, supports: [] };
  const build = { className: 'Mercenary', ascendancy: 'Gemling Legionnaire', level: 10,
    tree: treeState, weaponSets, poe2Skills: [selected] };
  const data = { tree, characters, skills: { gems: [forgeHammer] } };
  const modifiers = evaluateBuild(build, data).input.sources.find(source => source.id === 'quality:' + forgeHammer.id)?.modifiers;
  assert.ok(modifiers?.some(modifier => modifier.stat === 'damageGainAs' && modifier.value === 20 &&
    modifier.gainAs?.from === 'all' && modifier.gainAs?.to === 'fire'));
  const withoutNode = evaluateBuild({ ...build, tree: { ...treeState, allocatedNodeIds: [] } }, data).input;
  assert.ok(!withoutNode.sources.find(source => source.id === 'quality:' + forgeHammer.id)?.modifiers
    .some(modifier => modifier.stat === 'damageGainAs'));
});

test('additional quality follows the selected socketed skill and gates unmapped lines', () => {
  const multi = adapt(armour, [group, { skillId: arc.id, quality: 20, level: 1, selected: false }]);
  assert.equal(multi.sources.find(source => source.id === 'passive:14429'), undefined);
  assert.ok(multi.sources.find(source => source.id === 'quality:' + armour.id)?.modifiers.some(mod => mod.value === 20));
  for (const groups of [
    [{ ...group, supports: ['unverified'] }],
    [{ ...group, skillId: arc.id }],
  ]) {
    const input = adapt(armour, groups);
    assert.ok(input.sources.find(source => source.id === 'passive:14429')?.unsupportedIssues?.length);
  }
  const inactive = adapt(armour, [group], { ...treeState, nodeWeaponSets: { '14429': [2] } } as typeof treeState);
  assert.equal(inactive.sources.find(source => source.id === 'passive:14429'), undefined);
  assert.equal(inactive.sources.find(source => source.id === 'quality:' + armour.id)?.modifiers.length ?? 0, 0);
});

test('Advanced Thaumaturgy follows each selected socketed group and reservation quality', () => {
  const groups = [
    { ...group, groupId: 'armour-breaker', selected: true },
    { skillId: fireball.id, groupId: 'fireball', level: 1, quality: 20, selected: false, supports: [] },
    { skillId: castOnElementalAilment.id, groupId: 'cast-on-elemental-ailment',
      skillDefinitionId: castOnElementalAilment.skillDefinitions[0].id,
      statSetId: castOnElementalAilment.skillDefinitions[0].statSets[0].id,
      level: 1, quality: 20, weaponSet: 1, selected: false, enabled: true, supports: [] },
  ];
  const input = adapt(armour, groups);
  assert.ok(input.sources.find(source => source.id === 'quality:' + armour.id)?.modifiers
    .some(modifier => modifier.value > 0));
  assert.equal(input.sources.find(source => source.id === 'quality:' + fireball.id), undefined,
    'unselected socketed skill does not receive hit quality modifiers');
  const reservation = input.reservationGroups?.find(group => group.skillId === castOnElementalAilment.id);
  assert.ok(reservation, 'reservation group remains present alongside another selected socketed group');
  assert.equal(reservation.reservationEfficiency, 40,
    '20 quality points scale the pinned 2% reservation efficiency per point');
});

test('same source MORE quality stats combine additively before multiplication', () => {
  const definition = armour.skillDefinitions[0];
  const set = definition.statSets[0];
  const line = set.alternateQualityLines[0];
  const modified = { ...armour, skillDefinitions: [{ ...definition, statSets: [{
    ...set, qualityLines: [{ ...line, valuesById: { [line.sourceIds[0]]: 500 } }],
  }] }] };
  const input = adapt(modified, [group]);
  const modifiers = input.sources.find(source => source.id === 'quality:' + armour.id)?.modifiers
    .filter(mod => mod.stat === 'physicalDamage' && mod.kind === 'MORE');
  assert.equal(modifiers?.length, 1);
  assert.equal(modifiers?.[0]?.value, 30);
});

test('actual source quality reaches the selected skill and follows node allocation', () => {
  for (const [gem, definitionId, setId, stat] of [
    [rapidShot, 'rapid_shot', 'RapidShotPlayer', 'attackSpeed'],
    [volcanicFissure, 'volcanic_fissure', 'VolcanicFissurePlayer', 'fireDamage'],
  ] as const) {
    const selected = { skillId: gem.id, skillDefinitionId: definitionId, statSetId: setId,
      level: 1, quality: 20, selected: true, supports: [] };
    const build = { className: 'Mercenary', ascendancy: 'Gemling Legionnaire', level: 10,
      tree: treeState, weaponSets, poe2Skills: [selected] };
    const data = { tree, characters, skills: { gems: [gem, arc, fireball, castOnElementalAilment] } };
    const enabled = evaluateBuild(build, data).input;
    const disabled = evaluateBuild({ ...build, tree: { ...treeState, allocatedNodeIds: [] } }, data).input;
    assert.ok(enabled.sources.find(source => source.id === 'quality:' + gem.id)?.modifiers
      .some(modifier => modifier.stat === stat && modifier.kind === 'MORE' && modifier.value === 20));
    assert.ok(!disabled.sources.find(source => source.id === 'quality:' + gem.id)?.modifiers
      .some(modifier => modifier.stat === stat && modifier.kind === 'MORE'));
  }
});

test('connected Gemling quality path scales both grenade gains from one hit', () => {
  const items = JSON.parse(readFileSync(new URL('../../../public/poe2/items/items.json', import.meta.url), 'utf8'));
  const fullCharacters = JSON.parse(readFileSync(new URL('../../../public/poe2/character/classes.json', import.meta.url), 'utf8'));
  const fixture = JSON.parse(readFileSync(new URL('../../../../calculation-engine/poe2/validation/reference-driven/phase33-melee-support-inputs.json', import.meta.url), 'utf8')).fixtures[0].companionBuild;
  const flash = catalog.gems.find((gem: any) => gem.name === 'Flash Grenade');
  const crossbow = items.bases.find((base: any) => base.id.endsWith('/FourCrossbow1'));
  const mod = items.mods.find((row: any) => row.id === 'LocalAddedPhysicalDamageTwoHand9');
  const build = { ...fixture, className: 'Mercenary', ascendancy: 'Gemling Legionnaire', level: 90,
    tree: { ...fixture.tree, className: 'Mercenary', ascendancy: 'Gemling Legionnaire',
      allocatedNodeIds: ['50986', '55536', '34882', '11641', '45248', '14429'], ascendancyPointBudget: 8 },
    weaponSets: { '1': { 'main-hand': { itemId: crossbow.id, baseId: crossbow.id, baseType: crossbow.baseType,
      itemClass: crossbow.itemClass, name: crossbow.name, rarity: 'Rare', requirements: crossbow.requirements,
      implicit: [], modifiers: [], tags: crossbow.tags, level: crossbow.level, baseStats: crossbow.baseStats,
      explicit: [{ id: mod.id, text: mod.text, stats: mod.stats.map((stat: any) => ({ id: stat.id, min: stat.min, max: stat.max, value: stat.min })) }] } } },
    poe2Skills: [{ groupId: 'flash', name: flash.name, skillId: flash.id, skillDefinitionId: 'flash_grenade',
      statSetId: 'FlashGrenadePlayer', level: 1, quality: 20, supports: [], selected: true, enabled: true,
      weaponSet: 1, supportCombat: { oneGrenadeHit: true, heat: 0, playerOutsideGrenadeBlast: true } }] };
  assert.doesNotThrow(() => validateBuild(build));
  const data = { tree, skills: catalog, items, characters: fullCharacters };
  const scenario = { supportCombat: { oneGrenadeHit: true, heat: 0, playerOutsideGrenadeBlast: true } };
  const enabled = evaluateBuild(build, data, undefined, undefined, undefined, scenario);
  const disabled = evaluateBuild({ ...build, tree: { ...build.tree, allocatedNodeIds: build.tree.allocatedNodeIds.filter((id: string) => id !== '14429') } }, data, undefined, undefined, undefined, scenario);
  const gains = enabled.input.sources.find(source => source.id === 'quality:' + flash.id)?.modifiers.filter(m => m.stat === 'damageGainAs');
  assert.deepEqual(gains?.map(m => [m.gainAs?.to, m.value]).sort(), [['cold', 12], ['lightning', 12]]);
  assert.equal(disabled.input.sources.find(source => source.id === 'quality:' + flash.id)?.modifiers.filter(m => m.stat === 'damageGainAs').length ?? 0, 0);
  assert.equal(evaluateBuildMetricEligibility(enabled, 'offence.averageHit').status, 'eligible');
  assert.equal(enabled.input.skill?.cooldownSeconds, Math.ceil((5 / 1.24) / 0.033) * 0.033);
  assert.equal(disabled.input.skill?.cooldownSeconds, enabled.input.skill?.cooldownSeconds);
  assert.equal(evaluateBuildMetricEligibility(disabled, 'offence.averageHit').status, 'eligible');
  assert.deepEqual([enabled.result.offence!.damage.physical.min, enabled.result.offence!.damage.physical.max], [40, 69]);
  for (const type of ['cold', 'lightning'] as const) {
    assert.deepEqual([enabled.result.offence!.damage[type].min, enabled.result.offence!.damage[type].max], [5, 8]);
    assert.deepEqual([disabled.result.offence!.damage[type].min, disabled.result.offence!.damage[type].max], [0, 0]);
  }
  const unknown = evaluateBuild(build, data);
  assert.notEqual(evaluateBuildMetricEligibility(unknown, 'offence.averageHit').status, 'eligible');
  const inactive = evaluateBuild({ ...build, tree: { ...build.tree, nodeWeaponSets: { '34882': [2], '14429': [2] } } }, data, undefined, undefined, undefined, scenario);
  assert.equal(inactive.input.sources.find(source => source.id === 'quality:' + flash.id)?.modifiers.some(m => m.stat === 'damageGainAs') ?? false, false);
  const zero = evaluateBuild({ ...build, poe2Skills: [{ ...build.poe2Skills[0], quality: 0 }] }, data);
  assert.deepEqual(zero.input.sources.find(source => source.id === 'quality:' + flash.id)?.modifiers.filter(m => m.stat === 'damageGainAs').map(m => m.value), [2, 2]);
  const zeroControl = evaluateBuild({ ...build, tree: { ...build.tree, allocatedNodeIds: build.tree.allocatedNodeIds.filter((id: string) => id !== '14429') },
    poe2Skills: [{ ...build.poe2Skills[0], quality: 0 }] }, data);
  assert.equal(zeroControl.input.sources.find(source => source.id === 'quality:' + flash.id)?.modifiers
    .some(m => m.stat === 'damageGainAs') ?? false, false);
  const glacial = catalog.gems.find((gem: any) => gem.name === 'Glacial Lance');
  const spear = items.bases.find((base: any) => base.itemClass === 'Spear' && base.availability === 'released' &&
    Object.values(base.requirements).every((value: any) => typeof value !== 'number' || value <= 1));
  const glacialBuild = { ...build, weaponSets: { '1': { 'main-hand': { ...spear, itemId: spear.id, baseId: spear.id,
    implicit: [], explicit: [], modifiers: [] } } }, poe2Skills: [{ ...build.poe2Skills[0], skillId: glacial.id,
    skillDefinitionId: 'glacial_lance', statSetId: 'GlacialLancePlayer', frenzyCharges: 0 }] };
  const glacialEvaluation = evaluateBuild(glacialBuild, data);
  const glacialInput = glacialEvaluation.input;
  assert.equal(evaluateBuildMetricEligibility(glacialEvaluation, 'offence.averageHit').status, 'eligible');
  assert.ok(glacialInput.sources.find(source => source.id === 'quality:' + glacial.id)?.modifiers
    .some(m => m.stat === 'damageGainAs' && m.gainAs?.to === 'cold' && m.value === 36));
  const flicker = catalog.gems.find((gem: any) => gem.name === 'Flicker Strike');
  const mace = items.bases.find((base: any) => base.itemClass === 'Warstaff' && base.availability === 'released' && Object.values(base.requirements).every((n: any) => typeof n !== 'number' || n <= 1));
  const flickerBuild = { ...build, weaponSets: { '1': { 'main-hand': { ...mace, itemId: mace.id, baseId: mace.id,
    implicit: [], explicit: [], modifiers: [] } } }, poe2Skills: [{ ...build.poe2Skills[0], skillId: flicker.id,
    skillDefinitionId: 'flicker_strike', statSetId: 'FlickerStrikePlayer', powerCharges: 0 }] };
  const flickerRun = (targetOnFullLife?: boolean, b = flickerBuild) =>
    evaluateBuild(b, data, undefined, undefined, undefined, { supportCombat: { targetOnFullLife } });
  const flickerTrue = flickerRun(true), flickerFalse = flickerRun(false), flickerUnknown = flickerRun();
  assert.ok(flickerTrue.input.sources.find(source => source.id === 'quality:' + flicker.id)?.modifiers
    .some(m => m.stat === 'damage' && m.kind === 'MORE' && m.value === 36));
  assert.ok(!flickerFalse.input.sources.find(source => source.id === 'quality:' + flicker.id)?.modifiers
    .some(m => m.stat === 'damage' && m.value !== 0));
  assert.equal(evaluateBuildMetricEligibility(flickerTrue, 'offence.averageHit').status, 'eligible', JSON.stringify(evaluateBuildMetricEligibility(flickerTrue, 'offence.averageHit')));
  assert.notEqual(evaluateBuildMetricEligibility(flickerTrue, 'offence.dps').status, 'eligible');
  assert.notEqual(evaluateBuildMetricEligibility(flickerUnknown, 'offence.averageHit').status, 'eligible');
  const flickerInvalid = flickerRun('invalid' as unknown as boolean);
  assert.deepEqual(flickerInvalid.result.validity['offence.averageHit'], flickerUnknown.result.validity['offence.averageHit']);
  assert.ok(!flickerUnknown.input.sources.find(source => source.id === 'quality:' + flicker.id)?.modifiers
    .some(mod => mod.stat === 'damage'));
  assert.equal(flickerUnknown.input.sources.find(source => source.id === 'passive:14429'), undefined);
  const malformedSkills = structuredClone(catalog);
  const badFlicker = malformedSkills.gems.find((gem: any) => gem.id === flicker.id);
  badFlicker.skillDefinitions[0].statSets[0].alternateQualityLines[0].text += ' while moving';
  const malformedFlicker = evaluateBuild(flickerBuild, { ...data, skills: malformedSkills }, undefined, undefined, undefined,
    { supportCombat: { targetOnFullLife: true } });
  assert.deepEqual(malformedFlicker.input.sources.find(source => source.id === 'passive:14429')?.unsupportedIssues?.[0]?.domains, []);
  assert.deepEqual(flickerUnknown.input.sources.find(source => source.id === 'quality-condition:' + flicker.id)
    ?.unsupportedIssues?.map(issue => issue.domains), [['offence']]);
  for (const metric of ['resources.life', 'resources.mana', 'resources.spirit', 'resources.armour',
    'resistances.fire', 'resistances.cold', 'resistances.lightning', 'reservation.used']) {
    assert.equal(evaluateBuildMetricEligibility(flickerFalse, metric).status, 'eligible', metric);
    assert.deepEqual(flickerUnknown.result.validity[metric], flickerFalse.result.validity[metric], metric);
    assert.deepEqual(evaluateBuildMetricEligibility(flickerUnknown, metric), evaluateBuildMetricEligibility(flickerFalse, metric), metric);
  }
  const noNotable = flickerRun(true, { ...flickerBuild, tree: { ...flickerBuild.tree,
    allocatedNodeIds: flickerBuild.tree.allocatedNodeIds.filter((id: string) => id !== '14429') } });
  assert.ok(!noNotable.input.sources.find(source => source.id === 'quality:' + flicker.id)?.modifiers
    .some(m => m.stat === 'damage'));
  assert.equal(flickerFalse.result.offence?.averageHit, noNotable.result.offence?.averageHit);
  assert.deepEqual([flickerTrue.result.offence!.damage.physical.min, flickerTrue.result.offence!.damage.physical.max], [8, 13]);
  assert.deepEqual([flickerFalse.result.offence!.damage.physical.min, flickerFalse.result.offence!.damage.physical.max], [6, 10]);
  assert.ok(flickerTrue.result.offence!.averageHit > flickerFalse.result.offence!.averageHit);
  const inactiveNotable = flickerRun(true, { ...flickerBuild, tree: { ...flickerBuild.tree,
    nodeWeaponSets: { '14429': [2] } } });
  assert.ok(!inactiveNotable.input.sources.find(source => source.id === 'quality:' + flicker.id)?.modifiers
    .some(m => m.stat === 'damage'));

  const charged = flickerRun(true, { ...flickerBuild, poe2Skills: [{ ...flickerBuild.poe2Skills[0], powerCharges: 1 }] });
  assert.notEqual(evaluateBuildMetricEligibility(charged, 'offence.averageHit').status, 'eligible');
  const oil = catalog.gems.find((gem: any) => gem.name === 'Oil Barrage');
  const oilBuild = { ...build, poe2Skills: [{ ...build.poe2Skills[0], skillId: oil.id,
    skillDefinitionId: 'oil_barrage', statSetId: 'OilBarragePlayer' }] };
  assert.notEqual(evaluateBuildMetricEligibility(evaluateBuild(oilBuild, data), 'offence.dps').status, 'eligible');
});

test('persistent Trinity uses effective quality for unresolved effect scope', () => {
  const trinity = catalog.gems.find((gem: { name: string }) => gem.name === 'Trinity');
  const persistent = { groupId: 'trinity', skillId: trinity.id, skillDefinitionId: 'trinity',
    statSetId: 'TrinityPlayer', level: 1, quality: 0, selected: false, enabled: true, weaponSet: 1, supports: [] };
  const build = { className: 'Mercenary', ascendancy: 'Gemling Legionnaire', level: 10, weaponSet: 1,
    weaponSets, tree: { ascendancy: 'Gemling Legionnaire', allocatedNodeIds: ['34882', '45248'] },
    poe2Skills: [{ ...group, groupId: 'selected' }, persistent] };
  const data = { tree, characters, skills: { gems: [armour, trinity] } };
  const passive = evaluateBuild(build, data);
  const socketed = evaluateBuild({ ...build, tree: { ...build.tree, nodeWeaponSets: { '34882': [2], '45248': [2] } },
    poe2Skills: [build.poe2Skills[0], { ...persistent, quality: 4 }] }, data);
  const issues = (evaluation: typeof passive) => evaluation.input.sources.find(source => source.id === 'persistent-effects:trinity')?.unsupportedIssues;
  assert.deepEqual(issues(passive), issues(socketed));
  assert.deepEqual(passive.input.reservationGroups, socketed.input.reservationGroups);
  assert.deepEqual(issues(passive)?.[0]?.domains, []);
  assert.notEqual(evaluateBuildMetricEligibility(passive, 'offence.dps').status, 'eligible');
  const inactive = evaluateBuild({ ...build, tree: { ...build.tree, nodeWeaponSets: { '34882': [2], '45248': [2] } } }, data);
  assert.ok(issues(inactive)?.[0]?.domains.includes('offence'));
  assert.notDeepEqual(issues(inactive), issues(passive));
  const malformed = evaluateBuild({ ...build, tree: { ...build.tree, allocatedNodeIds: [] },
    poe2Skills: [build.poe2Skills[0], { ...persistent, quality: '4' }] }, data);
  assert.deepEqual(issues(malformed)?.[0]?.domains, []);
  for (const changed of [{ ...persistent, enabled: false }, { ...persistent, weaponSet: 2 }]) {
    const evaluation = evaluateBuild({ ...build, poe2Skills: [build.poe2Skills[0], changed] }, data);
    assert.equal(issues(evaluation), undefined);
  }
  // Reservation alone must still qualify a definition for the persistent-effect scan.
  const reservationOnly = { ...trinity, gemType: 'active', skillDefinitions: trinity.skillDefinitions.map((def: any) => ({ ...def, types: [] })) };
  const reservationData = { ...data, skills: { gems: [armour, reservationOnly] } };
  const reservationEffect = evaluateBuild(build, reservationData);
  assert.deepEqual(issues(reservationEffect), issues(passive));
});
