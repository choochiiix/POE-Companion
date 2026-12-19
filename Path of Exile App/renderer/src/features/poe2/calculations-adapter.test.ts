import test from 'node:test';
import assert from 'node:assert/strict';
import { adaptPoe2Build, parsePoe2StatLine } from './calculations-adapter.ts';

const characterData = {
  game: 'poe2',
  classes: [{
    name: 'Warrior',
    ascendancies: [],
    baseStats: { life: 16, mana: 30, strength: 12, dexterity: 7, intelligence: 7 },
  }],
};

test('PoE2 character resources use the pinned level gains and class attributes', () => {
  const input = adaptPoe2Build({ className: 'Warrior', level: 10 }, { characters: characterData });
  assert.equal(input.pools.life, 160);
  assert.equal(input.pools.mana, 84);
});

test('explicit resource totals override character progression estimates', () => {
  const input = adaptPoe2Build({
    className: 'Warrior', level: 10, baseStats: { life: 777, mana: 555 },
  }, { characters: characterData });
  assert.equal(input.pools.life, 777);
  assert.equal(input.pools.mana, 555);
});

test('PoE2 stat lines respect resource, elemental and conditional scopes', () => {
  const stats = (line: string) => parsePoe2StatLine(line, 'fixture').map(row => row.stat);
  assert.deepEqual(stats('+20 to maximum Energy Shield'), ['energyShield']);
  assert.deepEqual(stats('+12% to all Elemental Resistances'),
    ['fireResistance', 'coldResistance', 'lightningResistance']);
  assert.deepEqual(stats('10% increased Attack and Cast Speed'), ['attackSpeed', 'castSpeed']);
  assert.deepEqual(stats('15% increased Critical Hit Chance'), ['critChance']);
  for (const line of ['20% increased Life Recovery Rate', '10% increased Mana Cost',
    '45% more Spell Damage while moving', '10% increased Fire Damage taken']) {
    assert.deepEqual(stats(line), []);
  }
});

test('generic attribute allocation requires an explicit choice', () => {
  const data = { tree: { nodes: { '1': { id: '1', isGenericAttribute: true, stats: ['+5 to any [Attributes|Attribute]'] } } } };
  const build = { tree: { allocatedNodeIds: ['1'], attributeSelections: { '1': 'dexterity' } } };
  const selected = adaptPoe2Build(build, data).sources.find(source => source.id === 'passive:1')!;
  assert.deepEqual(selected.modifiers.map(mod => [mod.stat, mod.value]), [['dexterity', 5]]);
  const unknown = adaptPoe2Build({ tree: { allocatedNodeIds: ['1'] } }, data).sources.find(source => source.id === 'passive:1')!;
  assert.equal(unknown.modifiers.length, 0);
  assert.ok(unknown.unsupported?.some(text => text.includes('attribute selection')));
});

test('passive variants store and calculate the source effect ID, not its option index', () => {
  const data = { tree: { nodes: { '1': { id: '1', type: 'variant', variantEffects: [
    { effectId: 19007, stats: ['+5 to Strength'] },
    { effectId: 19993, stats: ['+9 to Strength'] },
  ] } } } };
  const input = adaptPoe2Build({ tree: { allocatedNodeIds: ['1'], variantSelections: { '1': 19993 } } }, data);
  const passive = input.sources.find(source => source.id === 'passive:1')!;
  assert.deepEqual(passive.modifiers.map(mod => [mod.stat, mod.value]), [['strength', 9]]);
});

test('unverified imported supports remain inert and produce a diagnostic', () => {
  const build = { poe2Skills: [{ skillId: 'hit', selected: true, supports: ['support'], supportMetadata: { support: { verified: false } } }] };
  const data = { skills: { gems: [{ id: 'hit' }, { id: 'support', modifiers: [{ stat: 'damage', kind: 'MORE', value: 50 }] }] } };
  const input = adaptPoe2Build(build, data);
  assert.equal(input.sources.some(source => source.id === 'support:support'), false);
  assert.ok(input.sources.some(source => source.unsupported?.some(text => text.includes('compatibility is unverified'))));
});

test('weapon-local damage rolls affect only the weapon profile and are not global player damage', () => {
  const input = adaptPoe2Build({
    weaponSets: { '1': { 'main-hand': {
      weapon: { physicalDamageMin: 10, physicalDamageMax: 20, attackTimeMs: 1000, baseCritChance: 5 },
      explicit: ['Adds 5 to 10 Physical Damage', '20% increased Physical Damage'],
    } } },
    poe2Skills: [{ id: 'strike', selected: true, kind: 'attack', baseTime: 1,
      calculation: { damageEffectiveness: 1, damage: {}, kind: 'attack' } }],
  });
  const weapon = input.sources.find(source => source.id === 'weapon-set-1:main-hand');
  assert.ok(weapon);
  assert.equal(weapon.modifiers.some(modifier => modifier.stat === 'physicalDamage'), false);
  assert.deepEqual(input.skill?.weaponDamage?.physical, { min: 18, max: 36 });
  assert.equal(input.sources.flatMap(source => source.modifiers)
    .some(modifier => modifier.stat === 'damage' || modifier.stat === 'physicalDamage' && modifier.kind === 'INC'), false);
});

test('weapon sets, structured local rolls and explicitly rolled properties remain isolated', () => {
  const build = {
    weaponSets: { '1': { 'main-hand': {
      baseStats: { physical_damage_min: 10, physical_damage_max: 20 },
      modifiers: [{ stat: 'physicalDamage', kind: 'BASE', value: 5 }, { stat: 'physicalDamage', kind: 'INC', value: 20 }],
      explicit: ['20% increased Physical Damage'],
      weapon: { physicalDamageMin: 10, physicalDamageMax: 20, attackTimeMs: 1000 },
    } }, '2': { 'main-hand': {
      weapon: { physicalDamageMin: 24, physicalDamageMax: 40, attackTimeMs: 1000, alreadyRolled: true },
      explicit: ['20% increased Physical Damage'],
    } } },
    poe2Skills: [1, 2].map(weaponSet => ({ id: 'strike', selected: true, weaponSet, kind: 'attack', baseTime: 1,
      calculation: { damageEffectiveness: 1, damage: {}, kind: 'attack' } })),
  };
  assert.deepEqual(adaptPoe2Build({ ...build, weaponSet: 1 }).skill?.weaponDamage?.physical, { min: 18, max: 30 });
  assert.deepEqual(adaptPoe2Build({ ...build, weaponSet: 2 }).skill?.weaponDamage?.physical, { min: 24, max: 40 });
});

test('RePoE exact local roll stats preserve ranges and explicitly global damage stays global',()=>{
 const input=adaptPoe2Build({weaponSets:{'1':{'main-hand':{weapon:{physicalDamageMin:10,physicalDamageMax:20,attackTimeMs:1000},explicit:[
  {text:'Adds 5 to 10 Physical Damage',stats:[{id:'local_minimum_added_physical_damage',min:5,max:5},{id:'local_maximum_added_physical_damage',min:10,max:10}]},
  {text:'20% increased Physical Damage',stats:[{id:'local_physical_damage_+%',min:20,max:20}]},
  '15% increased Global Physical Damage',
 ]}}},poe2Skills:[{id:'strike',selected:true,kind:'attack',baseTime:1,calculation:{damageEffectiveness:1,damage:{},kind:'attack'}}]});
 assert.deepEqual(input.skill?.weaponDamage?.physical,{min:18,max:36});
 assert.deepEqual(input.sources.flatMap(source=>source.modifiers).filter(mod=>mod.stat==='physicalDamage').map(mod=>mod.value),[15]);
});
