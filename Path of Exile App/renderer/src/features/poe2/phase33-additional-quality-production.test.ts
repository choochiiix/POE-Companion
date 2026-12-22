import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { calculatePoe2 } from '../../../../calculation-engine/poe2/index.ts';
import { adaptPoe2Build } from './calculations-adapter.ts';
import { evaluateBuild } from './evaluation.ts';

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
