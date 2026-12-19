import test from 'node:test';
import assert from 'node:assert/strict';
import { adaptPoe2Build, candidatePoe2Requirement, parsePoe2StatLine } from './calculations-adapter.ts';
import { evaluatePoe2 } from '../../../../calculation-engine/poe2/provider.ts';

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
  const result = evaluatePoe2(input).result;
  assert.equal(result.attributes.strength.value, 12);
  assert.equal(result.resources.life.value, 160);
  assert.equal(result.resources.mana.value, 84);
});

test('explicit resource totals override character progression estimates', () => {
  const input = adaptPoe2Build({
    className: 'Warrior', level: 10, baseStats: { life: 777, mana: 555 },
  }, { characters: characterData });
  assert.equal(input.pools.life, 777);
  assert.equal(input.pools.mana, 555);
});

test('computed stats and imported attributes remain inert while explicit baseStats overrides are honored', () => {
  const data = { characters: { game: 'poe2', classes: [{ name: 'Ranger', ascendancies: [],
    baseStats: { life: 16, mana: 30, strength: 7, dexterity: 15, intelligence: 7 } }] } };
  const importedTotals = adaptPoe2Build({ className: 'Ranger', level: 1,
    stats: { life: 9999, mana: 8888, strength: 500 },
    attributes: { strength: 400, dexterity: 300, intelligence: 200 },
  }, data);
  assert.deepEqual(importedTotals.pools, {});
  assert.equal(importedTotals.character?.baseAttributes?.strength, 7);
  assert.equal(evaluatePoe2(importedTotals).result.resources.life.value, 42);

  const manualOverride = adaptPoe2Build({ className: 'Ranger', level: 1, baseStats: { life: 123, strength: 10 } }, data);
  assert.equal(manualOverride.pools.life, 123);
  assert.equal(manualOverride.character?.baseAttributes?.strength, 10);
});

test('explicit campaign reward states normalize through the calculation adapter', () => {
  const build = { className: 'Warrior', level: 1, calculation: { campaignRewards: {
    'act1.king-in-mists.spirit': 'present',
    'act1.candlemass.life': 'absent',
  } } };
  const input = adaptPoe2Build(build, { characters: characterData });
  assert.deepEqual(input.campaignRewards, build.calculation.campaignRewards);
  assert.equal(evaluatePoe2(input).result.resources.life.value, 52);
  assert.equal(evaluatePoe2(input).result.resources.spirit.value, 30);
  assert.equal(evaluatePoe2(input).result.validity['resources.life']?.status, 'conditional');
});

test('PoE2 stat lines respect resource, elemental and conditional scopes', () => {
  const stats = (line: string) => parsePoe2StatLine(line, 'fixture').map(row => row.stat);
  assert.deepEqual(stats('+20 to maximum Energy Shield'), ['energyShield']);
  assert.deepEqual(stats('+12% to all Elemental Resistances'),
    ['fireResistance', 'coldResistance', 'lightningResistance']);
  assert.deepEqual(stats('10% increased Attack and Cast Speed'), ['attackSpeed', 'castSpeed']);
  assert.deepEqual(stats('15% increased Critical Hit Chance'), ['critChance']);
  assert.deepEqual(parsePoe2StatLine('35% more Melee Physical Damage', 'fixture')
    .map(row => [row.stat, row.kind, row.value]), [['physicalDamage', 'MORE', 35]]);
  assert.deepEqual(parsePoe2StatLine('10% less Attack Speed', 'fixture')
    .map(row => [row.stat, row.kind, row.value]), [['attackSpeed', 'MORE', -10]]);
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

test('active gem level and selected stat set use exact pinned level rows without fallback', () => {
  const data = { skills: { gems: [{ id: 'fireball', name: 'Fireball', kind: 'active', gemType: 'active',
    skillDefinitions: [{ id: 'fireball-skill', primary: true, types: ['Spell', 'Hit'], castTimeMs: 1000,
      statSets: [
        { id: 'Fireball', levels: [
          { level: 1, statLines: [{ text: 'Deals 1 to 2 Fire Damage', values: [1, 2] }] },
          { level: 2, statLines: [{ text: 'Deals 3 to 4 Fire Damage', values: [3, 4] }] },
        ] },
        { id: 'FireballExplosion', levels: [
          { level: 1, statLines: [{ text: 'Deals 5 to 6 Fire Damage', values: [5, 6] }] },
          { level: 2, statLines: [{ text: 'Deals 7 to 8 Fire Damage', values: [7, 8] }] },
        ] },
      ] }],
  }] } };
  const build = { poe2Skills: [{ skillId: 'fireball', name: 'Fireball', level: 2, selected: true, skillPart: 2 }] };
  const selected = adaptPoe2Build(build, data);
  assert.deepEqual(selected.skill?.damage.fire, { min: 7, max: 8 });
  assert.equal(selected.skill?.baseTime, 1);
  const absent = adaptPoe2Build({ poe2Skills: [{ skillId: 'fireball', level: 3, selected: true }] }, data);
  assert.equal(absent.skill, undefined);
  assert.ok(absent.sources.some(source => source.unsupported?.some(reason => reason.includes('level 3'))));
});

test('weapon-local attack speed, critical chance, and accuracy resolve before player modifiers', () => {
  const input = adaptPoe2Build({
    weaponSets: { '1': { 'main-hand': { weapon: {
      physicalDamageMin: 10, physicalDamageMax: 20, attackTimeMs: 1000, baseCritChance: 5, accuracy: 50,
    }, explicit: [{ text: 'local rolls', stats: [
      { id: 'local_attack_speed_+%', min: 20, max: 20 },
      { id: 'local_critical_strike_chance_+%', min: 20, max: 20 },
      { id: 'local_accuracy_rating_+%', min: 20, max: 20 },
    ] }] } } },
    poe2Skills: [{ id: 'strike', selected: true, kind: 'attack', level: 1,
      calculation: { kind: 'attack', damage: { physical: { min: 1, max: 1 } }, damageEffectiveness: 1 } }],
  });
  assert.ok(Math.abs((input.skill?.baseTime ?? 0) - 1 / 1.2) < 1e-12);
  assert.equal(input.skill?.baseCritChance, 6);
  assert.equal(input.skill?.accuracy, 60);
  assert.equal(input.sources.find(source => source.id === 'weapon-set-1:main-hand')?.modifiers.length, 0);
});

test('text-only real weapon rolls resolve locally and supported static hit modifiers apply to the selected skill', () => {
  const data = {
    characters: characterData,
    items: { bases: [{ id: 'shortsword', name: 'Shortsword', itemClass: 'One Hand Sword',
      allowedSlots: ['main-hand', 'off-hand'], requirements: { level: 1, strength: 0, dexterity: 0, intelligence: 0 },
      baseStats: { physical_damage_min: 6, physical_damage_max: 9, attack_time: 645, critical_strike_chance: 500 } }] },
    skills: {
      skillTypes: ['Attack', 'Hit', 'Melee', 'Physical'],
      gems: [
        { id: 'skewer', name: 'Skewer', kind: 'active', gemType: 'active', requirementWeights: { strength: 0, dexterity: 0, intelligence: 0 },
          skillDefinitions: [{ id: 'Skewer', primary: true, types: ['Attack', 'Hit', 'Melee', 'Physical'],
            statSets: [{ id: 'SkewerPlayer', levels: [{ level: 1, requiredLevel: 0, damageMultiplier: 90,
              attackSpeedModifier: -30, statLines: [] }] }] }] },
        { id: 'heavy-swing', name: 'Heavy Swing', kind: 'support', gemType: 'support', requirementWeights: { strength: 0, dexterity: 0, intelligence: 0 },
          skillDefinitions: [{ id: 'SupportMeleePhysicalDamagePlayer', supportRules: { allowedTypes: ['Melee'], excludedTypes: null,
            addedTypes: null, supportsGemsOnly: false, costMultiplier: 100 }, statSets: [{
            staticLines: [{ text: 'Supported Skills deal 35% more Melee Physical Damage' },
              { text: 'Supported Skills have 10% less Attack Speed' }], levels: [{ level: 1, statLines: [] }],
          }] }] },
      ],
    },
  };
  const input = adaptPoe2Build({ className: 'Warrior', level: 10,
    weaponSets: { '1': { 'main-hand': { itemId: 'shortsword', baseId: 'shortsword', explicit: [
      'Adds 2 to 5 Physical Damage', 'Adds 2 to 5 Fire Damage',
      '49% increased Physical Damage', '7% increased Attack Speed', '16% increased Critical Hit Chance',
    ] } } },
    poe2Skills: [{ groupId: 'skewer', skillId: 'skewer', name: 'Skewer', level: 1, selected: true,
      weaponSet: 1, supports: ['heavy-swing'], supportMetadata: { 'heavy-swing': { level: 1, verified: true } } }],
  }, data);
  assert.deepEqual(input.skill?.weaponDamage?.physical, { min: 12, max: 21 });
  assert.deepEqual(input.skill?.weaponDamage?.fire, { min: 2, max: 5 });
  assert.equal(input.skill?.baseTime, 1 / 1.66);
  assert.equal(input.skill?.baseCritChance, 5.8);
  const supportModifiers = input.sources.find(source => source.id === 'support:heavy-swing')?.modifiers ?? [];
  assert.deepEqual(supportModifiers.map(modifier => [modifier.stat, modifier.kind, modifier.value, modifier.skillId]), [
    ['physicalDamage', 'MORE', 35, 'skewer'], ['attackSpeed', 'MORE', -10, 'skewer'],
  ]);
  assert.equal(input.sources.find(source => source.id === 'skill:skewer')?.unsupported?.length ?? 0, 0);
});

test('armour local rolls resolve once before character-wide modifiers are applied', () => {
  const data = {
    characters: characterData,
    items: { bases: [{ id: 'steel-plate', name: 'Steel Plate', itemClass: 'Body Armour',
      baseStats: { armour: 100 }, requirements: { level: 1, strength: 0, dexterity: 0, intelligence: 0 } }] },
  };
  const input = adaptPoe2Build({ className: 'Warrior', level: 10, equipment: {
    'body-armour': { itemId: 'steel-plate', baseId: 'steel-plate', explicit: [{
      text: '20% increased Armour', stats: [{ id: 'local_armour_+%', min: 20, max: 20 }],
    }] },
  } }, data);
  const result = evaluatePoe2(input).result;
  assert.equal(result.resources.armour.value, 120);
  assert.equal(result.requirements[0]?.status, 'met');
});

test('candidate equipment requirements use the canonical engine attributes without a full result pass', () => {
  const data = {
    characters: characterData,
    tree: { nodes: { '10': { id: '10', stats: ['+5 to Strength'] } } },
    items: { bases: [{ id: 'steel-helm', name: 'Rusted Greathelm', itemClass: 'Helmet',
      allowedSlots: ['helmet'], requirements: { level: 10, strength: 16 } }] },
  };
  const build = { className: 'Warrior', level: 10, tree: { allocatedNodeIds: ['10'] } };
  const input = adaptPoe2Build(build, data);
  const candidate = { id: 'steel-helm', baseId: 'steel-helm', itemClass: 'Helmet', allowedSlots: ['helmet'] };
  const requirement = candidatePoe2Requirement(input, build, data, candidate, 'helmet');
  assert.equal(requirement?.status, 'met');
  assert.deepEqual(requirement?.deficits, {});
});
