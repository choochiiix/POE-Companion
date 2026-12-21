import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { adaptPoe2Build, reviewedSupportLine, singleWeaponForProfile, skillMechanicProfile } from './calculations-adapter.ts';
import { calculatePoe2, poe2Rules } from '../../../../calculation-engine/poe2/index.ts';

const catalog = JSON.parse(readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));
const items = JSON.parse(readFileSync(new URL('../../../public/poe2/items/items.json', import.meta.url), 'utf8'));

test('known passive stat identity scopes invalid values while unknown stats remain global', () => {
  const input = adaptPoe2Build({ tree: { allocatedNodeIds: ['1', '2'] } }, { tree: { nodes: [
    { id: '1', modifiers: [{ stat: 'life', kind: 'BASE', value: null }] },
    { id: '2', modifiers: [{ stat: 'unrecognized', kind: 'BASE', value: 10 }] },
  ] } });
  const life = input.sources.find(source => source.id === 'passive:1')!;
  const unknown = input.sources.find(source => source.id === 'passive:2')!;
  assert.deepEqual(life.unsupportedIssues?.[0]?.domains, ['life']);
  assert.ok(unknown.unsupported?.length);
  const result = calculatePoe2({ version: 1, ruleset: poe2Rules.id, pools: { life: 100, armour: 100 },
    sources: [life] });
  assert.equal(result.validity['resources.life']?.status, 'unsupported');
  assert.equal(result.validity['resources.armour']?.status, 'verified');
  const combined = calculatePoe2({ version: 1, ruleset: poe2Rules.id, pools: { life: 100, armour: 100 },
    sources: [life, unknown] });
  assert.equal(combined.validity['resources.armour']?.status, 'unsupported');
});

test('focus and shield offhands do not imply dual wielding', () => {
  const item = (itemClass: string) => ({ baseId: items.bases.find((base: { itemClass: string }) => base.itemClass === itemClass).id });
  const data = { items };
  assert.equal(singleWeaponForProfile([], data), true);
  assert.equal(singleWeaponForProfile([['off-hand', item('Focus')]], data), true);
  assert.equal(singleWeaponForProfile([['off-hand', item('Targe')]], data), true);
  assert.equal(singleWeaponForProfile([['off-hand', item('Wand')]], data), false);
  assert.equal(singleWeaponForProfile([['off-hand', { baseId: 'unresolved' }]], data), undefined);
});

function source(name: string) {
  return catalog.gems.find((gem: { name: string }) => gem.name === name).skillDefinitions[0];
}

test('rapid casting is reviewed while conditional casting speed remains unresolved', () => {
  const rapid = source('Rapid Casting II').statSets[0].staticLines[0];
  const shifting = source('Shifting Rapid Casting').statSets[0].staticLines[0];
  assert.equal(reviewedSupportLine(rapid), true);
  assert.equal(reviewedSupportLine(shifting), false);
});

test('attack timing coverage stays limited to the verified single-weapon baseline', () => {
  const definition = source('Skewer');
  const set = definition.statSets[0];
  assert.deepEqual(skillMechanicProfile(definition, set, set.levels[0], 1, 'attack', true)?.dpsReasons, []);
  assert.deepEqual(skillMechanicProfile(definition, set, set.levels[2], 3, 'attack', true)?.dpsReasons, []);
  assert.ok(skillMechanicProfile(definition, set, { ...set.levels[2], additionalAttackTime: undefined }, 3, 'attack', true)?.dpsReasons
    .some(reason => reason.includes('additional attack timing')));
  assert.ok(skillMechanicProfile(definition, set, set.levels[0], 1, 'attack', false)?.dpsReasons
    .some(reason => reason.includes('Dual-wield')));
});

test('only the uninfused Ice Nova set establishes a single direct hit', () => {
  const definition = source('Ice Nova');
  const base = definition.statSets.find((set: { id: string }) => set.id === 'IceNovaPlayer');
  const infused = definition.statSets.find((set: { id: string }) => set.id === 'IceNovaColdInfusedPlayer');
  assert.deepEqual(skillMechanicProfile(definition, base, base.levels[0], 1, 'spell')?.dpsReasons, []);
  assert.ok(skillMechanicProfile(definition, infused, infused.levels[0], 1, 'spell')?.dpsReasons.length);
  const changed = { ...base, staticLines: [...base.staticLines, { sourceIds: ['unreviewed_hit_modifier'] }] };
  assert.ok(skillMechanicProfile(definition, changed, base.levels[0], 1, 'spell')?.hitReasons.length);
});

test('mismatched levels and duplicate source damage ranges remain unresolved', () => {
  const definition = source('Ice Nova');
  const set = definition.statSets[0];
  const level = set.levels[0];
  assert.ok(skillMechanicProfile(definition, set, level, 2, 'spell')?.hitReasons
    .some(reason => reason.includes('one source row')));
  const range = level.statLines.find((line: { sourceIds: string[] }) => line.sourceIds.includes('spell_minimum_base_cold_damage'));
  const duplicate = { ...level, statLines: [...level.statLines, range] };
  assert.ok(skillMechanicProfile(definition, set, duplicate, 1, 'spell')?.hitReasons
    .some(reason => reason.includes('Multiple source damage ranges')));
});

test('pinned projectile spell has an independent hit and deferred whole-skill output', () => {
  const definition = source('Fireball');
  const set = definition.statSets[0];
  const profile = skillMechanicProfile(definition, set, set.levels[19], 20, 'spell');
  assert.deepEqual(profile?.hitReasons, []);
  assert.ok(profile?.dpsReasons.length);
  assert.equal(profile?.delivery, 'projectile');
});

test('only exact intrinsic conversion and known actors can establish a hit', () => {
  const definition = source('Glacial Cascade');
  const set = definition.statSets[0];
  const profile = skillMechanicProfile(definition, set, set.levels[0], 1, 'attack');
  assert.ok(!profile?.hitReasons.some(reason => reason.includes('convert')));
  const invalidSet = { ...set, staticLines: [...set.staticLines, {
    sourceIds: ['active_skill_base_physical_damage_%_to_convert_to_fire'], valuesById: {},
  }] };
  const invalid = skillMechanicProfile({ ...definition, statSets: [invalidSet] }, invalidSet, set.levels[0], 1, 'attack');
  assert.ok(invalid?.hitReasons.some(reason => reason.includes('convert')));
  const unknown = skillMechanicProfile({ ...definition, types: ['Minion', 'Hit'] }, set, set.levels[0], 1, 'attack');
  assert.ok(unknown?.hitReasons.some(reason => reason.includes('Minion')));
});

test('caller overrides cannot replace pinned spell timing, damage or actor', () => {
  const gem = catalog.gems.find((row: { name: string }) => row.name === 'Power Siphon');
  const group = { selected: true, skillId: gem.id, level: 1, quality: 0 };
  const original = adaptPoe2Build({ poe2Skills: [group] }, { skills: catalog });
  const changed = adaptPoe2Build({ poe2Skills: [{ ...group, baseTime: 0.01,
    damage: { fire: { min: 9000, max: 9999 } },
    calculation: { kind: 'attack', baseTime: 0.01, baseCritChance: 100 } }] }, { skills: catalog });
  assert.deepEqual(changed.skill, original.skill);
  assert.ok(changed.sources.some(source => source.unsupported?.some(reason => reason.includes('caller calculation overrides'))));
});
