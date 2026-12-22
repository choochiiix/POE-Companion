import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { calculatePoe2, poe2Rules } from '../calculation-engine/poe2/index.ts';
import { poe2CampaignRewardIds } from '../calculation-engine/poe2/model.ts';
import { adaptPoe2Build } from '../renderer/src/features/poe2/calculations-adapter.ts';
import { mapScopedStatLine } from '../calculation-engine/poe2/scoped-stat-lines.ts';
import { globalItemStat } from '../calculation-engine/poe2/item-stat-mapping.ts';
import { mapOrdinaryPassiveStatLine } from '../calculation-engine/poe2/passive-stat-lines.ts';

const input = {
  version: 1, ruleset: poe2Rules.id, pools: { life: 100, mana: 100, spirit: 100,
    armour: 100, evasion: 100, energyShield: 100 },
  character: { className: 'Ranger', level: 10, baseAttributes: { strength: 10, dexterity: 10, intelligence: 10 },
    baseAccuracy: 100 },
  campaignRewards: Object.fromEntries(poe2CampaignRewardIds.map(id => [id, 'absent'])),
  skill: { id: 'test', kind: 'attack', damage: { physical: { min: 10, max: 10 } }, baseCritChance: 5,
    baseTime: 1, mechanicProfile: { definitionId: 'test', statSetId: 'test', level: 1,
      actor: 'player', delivery: 'strike', formula: 'weapon', alwaysHits: true, hitReasons: [], dpsReasons: [] } },
  incomingHit: { damage: { physical: 10 } }, sources: [],
};
const affected = {
  strength: 'attributes.strength', dexterity: 'attributes.dexterity', intelligence: 'attributes.intelligence',
  life: 'resources.life', mana: 'resources.mana', spirit: 'resources.spirit', armour: 'resources.armour',
  evasion: 'resources.evasion', energyShield: 'resources.energyShield', accuracy: 'defences.playerAccuracy',
  offence: 'offence.averageHit', mitigation: 'incomingHit.afterDefences',
};
test('material unresolved domains block their dependent metrics', () => {
  for (const [domain, metric] of Object.entries(affected)) {
    const result = calculatePoe2({ ...input, sources: [{ id: 'unknown', kind: 'passive', modifiers: [],
      unsupportedIssues: [{ effect: 'unresolved', domains: [domain] }] }] });
    assert.equal(result.validity[metric]?.status, 'unsupported', domain);
  }
});

test('unresolved effects with unknown scope block all dependent metrics', () => {
  const result = calculatePoe2({ ...input, sources: [{ id: 'unknown-scope', kind: 'equipment', modifiers: [],
    unsupportedIssues: [{ effect: 'unknown radius or form effect', domains: [] }] }] });
  for (const metric of Object.values(affected)) {
    assert.equal(result.validity[metric]?.status, 'unsupported', metric);
  }
});
test('independent recovery, cost, actor and thorns effects leave player maxima and hit available', () => {
  for (const domain of ['recovery', 'cost', 'minion', 'ailment', 'thorns', 'duration', 'movement', 'area', 'utility']) {
    const result = calculatePoe2({ ...input, sources: [{ id: 'other', kind: 'passive', modifiers: [],
      unsupportedIssues: [{ effect: domain, domains: [domain] }] }] });
    for (const metric of ['resources.life', 'resources.mana', 'resources.spirit', 'offence.averageHit'])
      assert.equal(result.validity[metric]?.status, 'verified', domain + ':' + metric);
  }
});
test('selected missing mastery does not authorize dependent metrics', () => {
  const tree = JSON.parse(readFileSync(new URL('../renderer/public/poe2/tree/tree.json', import.meta.url), 'utf8'));
  const id = Object.keys(tree.nodes).find(key => tree.nodes[key].isMastery && !tree.nodes[key].masteryEffects);
  assert.ok(id);
  const adapted = adaptPoe2Build({ tree: { allocatedNodeIds: [id], masterySelections: { [id]: 'missing' } } }, { tree });
  const result = calculatePoe2({ ...input, sources: adapted.sources });
  assert.notEqual(result.validity['resources.life']?.status, 'verified');
});
test('elemental skill speed requires a matching source type and actor', () => {
  const line = '10% increased Attack and Cast Speed with [Lightning] Skills';
  const context = { skillId: 'skill', kind: 'spell', skillTypes: ['Lightning', 'Spell'] };
  assert.equal(mapScopedStatLine(line, 'speed', context)?.[0]?.stat, 'castSpeed');
  assert.deepEqual(mapScopedStatLine(line, 'speed', { ...context, skillTypes: ['Fire'] }), []);
  assert.equal(mapScopedStatLine(line, 'speed', { skillId: 'skill', kind: 'spell' }), undefined);
});
test('item requirement reductions apply before legality without reducing levels or gem requirements', () => {
  assert.deepEqual(globalItemStat('global_item_attribute_requirements_+%'),
    { stats: ['itemAttributeRequirements'], kind: 'INC' });
  const requirement = { requiredLevel: 10, requiredAttributes: { strength: 12 }, requirementsKnown: true };
  const result = calculatePoe2({ ...input, sources: [{ id: 'mod', kind: 'equipment', modifiers: [
    { id: 'req', stat: 'itemAttributeRequirements', kind: 'INC', value: -20 },
  ] }], equipment: [
    { ...requirement, sourceId: 'item', slot: 'belt' },
    { ...requirement, sourceId: 'gem', slot: 'active-gem', kind: 'active-gem' },
  ] });
  assert.equal(result.requirements[0].status, 'met');
  assert.equal(result.requirements[1].deficits.strength, 2);
});
test('passive reservation efficiency applies to matching persistent skills only', () => {
  const mapped = mapOrdinaryPassiveStatLine('20% increased Reservation Efficiency of [Herald] Skills', 'herald');
  assert.equal(mapped?.[0]?.stat, 'reservationEfficiency');
  assert.equal(mapped?.[0]?.reservationSkillType, 'Herald');
  const groups = ['Herald', 'Other'].map((type, index) => ({
    sourceId: String(index), skillId: type, skillTypes: [type], level: 1, weaponSet: 1,
    enabled: true, persistent: true, baseSpirit: 60,
  }));
  const result = calculatePoe2({ ...input, reservationGroups: groups,
    sources: [{ id: 'passive', kind: 'passive', modifiers: mapped }] });
  assert.deepEqual(result.reservation.groups.map(group => group.cost), [50, 60]);
  const unknown = calculatePoe2({ ...input, reservationGroups: [{ ...groups[0], skillTypes: undefined }],
    sources: [{ id: 'passive', kind: 'passive', modifiers: mapped }] });
  assert.equal(unknown.reservation.used.value, null);
});
