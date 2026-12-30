import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { derivePoe2BuildLegality } from './build-legality.ts';
import { calculatePoe2, poe2Rules } from '../../../../calculation-engine/poe2/index.ts';

test('passive legality rejects a tree belonging to a different character class', () => {
  const tree = JSON.parse(readFileSync(new URL('../../../public/poe2/tree/tree.json', import.meta.url), 'utf8'));
  const result = calculatePoe2({ version: 1, ruleset: poe2Rules.id, pools: {}, sources: [] });
  const build = { className: 'Warrior', tree: { className: 'Sorceress', allocatedNodeIds: [],
    pointBudgetProvenance: 'verified', passivePointBudget: 0, ascendancyPointBudget: 0,
    weaponSetPointBudgets: { '1': 0, '2': 0, '3': 0 } } };
  assert.equal(derivePoe2BuildLegality(build, { tree }, result).passives, 'illegal');
});

test('skill legality checks the selected stat set and its exact level', () => {
  const data = { skills: { gems: [{ id: 'skill', kind: 'active', skillDefinitions: [
    { id: 'grant', primary: true, statSets: [
      { id: 'first', levels: [{ level: 1 }] }, { id: 'second', levels: [{ level: 2 }] },
    ] },
  ] }] } };
  const result = calculatePoe2({ version: 1, ruleset: poe2Rules.id, pools: {}, sources: [] });
  const state = (part?: number, level = 1, statSetId?: string) => derivePoe2BuildLegality({
    poe2Skills: [{ skillId: 'skill', level, selected: true, ...(part === undefined ? {} : { skillPart: part }),
      ...(statSetId === undefined ? {} : { statSetId }) }],
  }, data, result).skill;
  assert.equal(state(), 'unknown');
  assert.equal(state(1), 'unknown'); // No matching calculated gem requirements were supplied.
  assert.equal(state(2), 'illegal');
  assert.equal(state(2, 2), 'unknown');
  assert.equal(state(2, 2, 'first'), 'illegal');
});

test('equipment legality checks active hand combinations without inspecting inactive sets', () => {
  const base = calculatePoe2({ version: 1, ruleset: poe2Rules.id, pools: {}, sources: [] });
  const met = (slot: string, set: number) => ({ sourceId: `weapon-set-${set}:${slot}`, slot,
    status: 'met' as const, deficits: {}, reasons: [] });
  const state = (mainClass?: string, offClass?: string, set = 1) => {
    const hands = { ...(mainClass ? { 'main-hand': { itemClass: mainClass } } : {}),
      ...(offClass ? { 'off-hand': { itemClass: offClass } } : {}) };
    const result = { ...base, requirements: Object.keys(hands).map(slot => met(slot, set)) };
    return derivePoe2BuildLegality({ weaponSet: set, weaponSets: { [String(set)]: hands } }, {}, result).equipment;
  };
  assert.equal(state('Two Hand Sword', 'TowerShield'), 'illegal');
  assert.equal(state('Bow', 'Quiver'), 'verified');
  assert.equal(state('Spear', 'Focus'), 'verified');
  assert.equal(state(undefined, 'One Hand Sword'), 'verified');
  assert.equal(state(undefined, 'Wand'), 'verified');
  assert.equal(state(undefined, 'Focus'), 'verified');
  assert.equal(state(undefined, 'TowerShield'), 'verified');
  assert.equal(state(undefined, 'One Hand Sword', 2), 'verified');
  assert.equal(state('Two Hand Sword', 'Focus', 2), 'illegal');
  assert.equal(state(undefined, 'Quiver'), 'illegal');
  assert.equal(state('Wand', 'Quiver'), 'illegal');
  assert.equal(state('One Hand Sword', 'One Hand Sword'), 'unknown');
  assert.equal(derivePoe2BuildLegality({ weaponSet: 1, weaponSets: {
    '1': {}, '2': { 'main-hand': { itemClass: 'One Hand Sword' } },
  } }, {}, base).equipment, 'verified');
  assert.equal(derivePoe2BuildLegality({ weaponSet: 1, weaponSets: { '1': {} },
    equipment: { 'main-hand': { itemClass: 'One Hand Sword' } } }, {}, base).equipment, 'unknown');
});

test('selected skill weapon restrictions reject an incompatible active weapon', () => {
  const data = { skills: { gems: [{ id: 'strike', kind: 'active', card: { weapons: 'One Hand Sword, Two Hand Sword' },
    skillDefinitions: [{ id: 'strike-grant', primary: true, statSets: [{ id: 'strike', levels: [{ level: 1 }] }] }] }] } };
  const result = calculatePoe2({ version: 1, ruleset: poe2Rules.id, pools: {}, sources: [] });
  const build = { weaponSet: 1, weaponSets: { '1': { 'main-hand': { itemClass: 'Bow' } } },
    poe2Skills: [{ skillId: 'strike', level: 1, skillPart: 1, selected: true }] };
  assert.equal(derivePoe2BuildLegality(build, data, result).skill, 'illegal');
  assert.equal(derivePoe2BuildLegality({ ...build, weaponSets: { '1': {
    'main-hand': { itemClass: 'One Hand Sword' } } } }, data, result).skill, 'unknown');
});

test('duplicate linked supports cannot establish legality when their source is unavailable', () => {
  const data = { skills: { gems: [{ id: 'strike', kind: 'active', skillDefinitions: [
    { id: 'grant', primary: true, statSets: [{ id: 'strike-set', levels: [{ level: 1 }] }] },
  ] }] } };
  const result = calculatePoe2({ version: 1, ruleset: poe2Rules.id, pools: {}, sources: [] });
  assert.equal(derivePoe2BuildLegality({ poe2Skills: [
    { skillId: 'strike', level: 1, selected: true, supports: ['same', 'same'] },
  ] }, data, result).skill, 'unknown');
});

test('distinct support gems sharing a granted effect cannot establish stacking legality', () => {
  const data = { skills: { skillTypes: [], gems: [
    { id: 'strike', kind: 'active', skillDefinitions: [
      { id: 'strike-grant', primary: true, types: [], statSets: [{ id: 'strike-set', levels: [{ level: 1 }] }] },
    ] },
    ...['support-a', 'support-b'].map(id => ({ id, kind: 'support', skillDefinitions: [
      { id: 'shared-grant', supportRules: { allowedTypes: null, excludedTypes: null, addedTypes: null },
        statSets: [{ id: 'support-set', levels: [{ level: 1 }] }] },
    ] })),
  ] } };
  const result = calculatePoe2({ version: 1, ruleset: poe2Rules.id, pools: {}, sources: [] });
  const build = { poe2Skills: [{ skillId: 'strike', level: 1, selected: true,
    supports: ['support-a', 'support-b'], supportMetadata: { 'support-a': { level: 1 }, 'support-b': { level: 1 } } }] };
  assert.equal(derivePoe2BuildLegality(build, data, result).skill, 'unknown');
});

test('skill legality resolves compatible enabled support links and validates their metadata', () => {
  const catalog = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
  const find = (name: string) => catalog.gems.find((gem: { name: string }) => gem.name === name);
  const active = find('Fireball'), cold = find('Cold Attunement'), fire = find('Fire Attunement');
  const base = calculatePoe2({ version: 1, ruleset: poe2Rules.id, pools: {}, sources: [] });
  const build = { poe2Skills: [{ groupId: 'g', skillId: active.id, level: 1, selected: true,
    statSetId: active.skillDefinitions[0].statSets[0].id,
    supports: [cold.id, fire.id], supportMetadata: {
      [cold.id]: { level: 1, quality: 0 }, [fire.id]: { level: 1, quality: 0 },
    } }] };
  const result = { ...base, requirements: [
    { sourceId: 'skill-group:g', itemId: active.id, slot: 'active-gem', status: 'met' as const, deficits: {}, reasons: [] },
    ...[cold, fire].map(gem => ({ sourceId: `support:${gem.id}:g`, itemId: gem.id,
      slot: 'support-gem', status: 'met' as const, deficits: {}, reasons: [] })),
  ] };
  assert.equal(derivePoe2BuildLegality(build, { skills: catalog }, result).skill, 'verified');
  const invalid = { ...build, poe2Skills: [{ ...build.poe2Skills[0]!,
    supportMetadata: { ...build.poe2Skills[0]!.supportMetadata, [cold.id]: { level: 1, quality: -1 } } }] };
  assert.equal(derivePoe2BuildLegality(invalid, { skills: catalog }, result).skill, 'illegal');
});

test('equipment requires a requirement result for each equipped slot', () => {
  const base = calculatePoe2({ version: 1, ruleset: poe2Rules.id, pools: {}, sources: [] });
  const result = { ...base, requirements: [{ sourceId: 'equipment:helmet', slot: 'helmet',
    status: 'met' as const, deficits: {}, reasons: [] }] };
  const build = { equipment: { helmet: { itemClass: 'Helmet' }, boots: { itemClass: 'Boots' } } };
  assert.equal(derivePoe2BuildLegality(build, {}, result).equipment, 'unknown');
});

test('reservation legality checks persistent groups independently of the selected offensive skill', () => {
  const base = calculatePoe2({ version: 1, ruleset: poe2Rules.id, pools: {}, sources: [],
    reservationGroups: [{ sourceId: 'skill-group:aura', skillId: 'aura', statSetId: 'aura-set',
      level: 1, weaponSet: 1, enabled: true, persistent: true, baseSpirit: 0 }] });
  const result = { ...base, reservation: { ...base.reservation, capacity: { value: 30 },
    remaining: { value: 30 }, overReserved: false }, validity: { ...base.validity,
    'reservation.remaining': { status: 'verified' as const, reasons: [] } },
    requirements: [{ sourceId: 'skill-group:aura', itemId: 'aura', slot: 'active-gem',
      status: 'met' as const, deficits: {}, reasons: [] }] };
  const data = { skills: { gems: [
    { id: 'aura', kind: 'active', gemType: 'spirit', skillDefinitions: [
      { id: 'aura-def', primary: true, statSets: [{ id: 'aura-set', levels: [{ level: 1 }] }] },
    ] },
    { id: 'strike', kind: 'active', card: { weapons: 'Bow' } },
  ] } };
  const build = { poe2Skills: [
    { groupId: 'aura', skillId: 'aura', level: 1 },
    { groupId: 'strike', skillId: 'strike', level: 1, selected: true },
  ] };
  const legality = derivePoe2BuildLegality(build, data, result);
  assert.equal(legality.skill, 'illegal');
  assert.equal(legality.reservation, 'verified');
  assert.equal(derivePoe2BuildLegality(build, data, { ...result, requirements: [
    { ...result.requirements[0]!, status: 'unmet' },
  ] }).reservation, 'illegal');
});

test('equipment legality ignores only explicitly out-of-scope stun threshold diagnostics', () => {
  const result = calculatePoe2({ version: 1, ruleset: poe2Rules.id, pools: {}, sources: [{
    id: 'equipment:helmet', kind: 'equipment', modifiers: [],
    unsupportedIssues: [{ effect: 'Stun threshold', domains: ['stunThreshold'] }],
  }] });
  const met = { sourceId: 'equipment:helmet', slot: 'helmet', status: 'met' as const, deficits: {}, reasons: [] };
  const build = { equipment: { helmet: { itemClass: 'Helmet' } } };
  assert.equal(derivePoe2BuildLegality(build, {}, { ...result, requirements: [met] }).equipment, 'verified');
  assert.equal(derivePoe2BuildLegality(build, {}, { ...result, requirements: [met],
    diagnostics: [...result.diagnostics, { sourceId: 'equipment:helmet', effect: 'Unknown effect' }],
  }).equipment, 'unknown');
});

test('unassigned skill groups belong to weapon set one', () => {
  const result = calculatePoe2({ version: 1, ruleset: poe2Rules.id, pools: {}, sources: [] });
  const build = { weaponSet: 2, poe2Skills: [
    { skillId: 'first-set', selected: true, level: 1 },
    { skillId: 'second-set', selected: true, level: 1, weaponSet: 2 },
  ] };
  const data = { skills: { gems: [
    { id: 'second-set', kind: 'active', skillDefinitions: [
      { id: 'grant', primary: true, statSets: [{ id: 'set', levels: [{ level: 1 }] }] },
    ] },
  ] } };
  const requirements = [{ sourceId: 'skill-group:1', itemId: 'second-set', slot: 'active-gem',
    status: 'met' as const, deficits: {}, reasons: [] }];
  assert.equal(derivePoe2BuildLegality(build, data, { ...result, requirements }).skill, 'verified');
});

test('equipment recognizes only matching adapted dual-wield hands and active requirements', () => {
  const hand = { weaponClass: 'One Hand Mace', weaponDamage: { physical: { min: 10, max: 20 } },
    baseTime: 1, baseCritChance: 5 };
  const skill = { id: 'strike', kind: 'attack' as const, damage: {}, damageEffectiveness: 1,
    statSetId: 'strike-set', mechanicProfile: { definitionId: 'grant', statSetId: 'strike-set',
      level: 1, actor: 'player' as const, delivery: 'strike' as const, formula: 'weapon' as const,
      hitReasons: [], dpsReasons: [] },
    dualWield: { mode: 'alternating' as const, mainHand: hand, offHand: hand } };
  const base = calculatePoe2({ version: 1, ruleset: poe2Rules.id, pools: {}, sources: [], skill });
  const requirements = ['main-hand', 'off-hand'].map(slot => ({
    sourceId: 'weapon-set-1:' + slot, slot, status: 'met' as const, deficits: {}, reasons: [],
  }));
  const result = { ...base, requirements };
  const build = { weaponSet: 1, weaponSets: { '1': {
    'main-hand': { itemClass: 'One Hand Mace' }, 'off-hand': { itemClass: 'One Hand Mace' },
  } } };
  assert.equal(derivePoe2BuildLegality(build, {}, result, skill).equipment, 'verified');
  assert.equal(derivePoe2BuildLegality(build, {}, result).equipment, 'unknown');
  assert.equal(derivePoe2BuildLegality(build, {}, result, { ...skill, dualWield: {
    ...skill.dualWield, offHand: { ...hand, weaponClass: 'Dagger' },
  } }).equipment, 'unknown');
  assert.equal(derivePoe2BuildLegality(build, {}, { ...result, requirements: requirements.slice(0, 1) }, skill).equipment, 'unknown');
  assert.equal(derivePoe2BuildLegality(build, {}, { ...result, requirements: [
    requirements[0]!, { ...requirements[1]!, status: 'unmet' },
  ] }, skill).equipment, 'illegal');
});
