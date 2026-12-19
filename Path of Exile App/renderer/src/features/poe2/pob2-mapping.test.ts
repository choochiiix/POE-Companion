import test from 'node:test';
import assert from 'node:assert/strict';
import { mapPob2Build } from './pob2-mapping.ts';

test('mapping emits live class, level, separate weapon sets, skill part and escaped item rolls', () => {
  const data = {
    characters: { classes: [{ name: 'Warrior', treeIndex: 6, ascendancies: [] }] },
    tree: { classes:[{name:'Warrior',ascendancies:[]}],classStartNodeIds:{Warrior:'1'},classNodeOverrides:{},nodes:{'1':{id:'1',sourceId:'root',type:'classStart',classStartIndexes:[6],links:['123'],stats:[]},'123':{id:'123',sourceId:'123',links:['1'],stats:[]}} },
    skills: { gems: [{id:'active'}, {id:'support'}] },
  };
  const build = { className: 'Warrior', level: 60, weaponSet: 2,
    weaponSets: { '1': {'main-hand': {itemId:'one', name:'First & weapon', baseType:'Wooden Club', rarity:'Rare', explicit:['Adds 5 to 10 Physical Damage']}},
      '2': {'main-hand': {itemId:'two', name:'Second', baseType:'Smithing Hammer', rarity:'Rare'}} },
    tree:{allocatedNodeIds:['123'],nodeWeaponSets:{'123':[2]}},
    poe2Skills:[{skillId:'active',weaponSet:2,level:10,quality:15,skillPart:2,selected:true,supports:['support']}],
  };
  const mapped=mapPob2Build(build,data,{weaponSet:2,resistancePenalty:-10,enemyResistance:20});
  assert.equal(mapped.skillIndex,1);
  assert.match(mapped.xml,/level="60"/);
  assert.match(mapped.xml,/First &amp; weapon/);
  assert.match(mapped.xml,/Weapon 1 Swap/);
  assert.match(mapped.xml,/<WeaponSet2 nodes="123"/);
  assert.match(mapped.xml,/skillPart="2"/);
  assert.match(mapped.xml,/gemId="support"/);
  assert.deepEqual(mapped.omissions,['Point budgets are not serialized in PoB2 output.','Support support has unspecified level or quality; export uses defaults.']);
});

test('tree export emits source-backed mastery, attribute, and variant choices',()=>{
  const data={characters:{classes:[{name:'Warrior',treeIndex:6,ascendancies:[]}]},tree:{classes:[{name:'Warrior',ascendancies:[]}],classStartNodeIds:{Warrior:'47175'},classNodeOverrides:{},nodes:{'47175':{id:'47175',sourceId:'start',type:'classStart',classStartIndexes:[6],links:['22'],stats:[]},'22':{id:'22',sourceId:'dexterity46',isGenericAttribute:true,group:'g',links:['47175','23'],stats:[]},'23':{id:'23',sourceId:'warriorNode',group:'g',variantEffects:[{effectId:777,stats:['10% increased Life']}],links:['22','24','25'],stats:[]},'24':{id:'24',sourceId:'mastery_life',isMastery:true,type:'masteryMarker',group:'mastery-a',links:['23'],stats:[]},'25':{id:'25',sourceId:'mastery_resist',isMastery:true,type:'masteryMarker',group:'mastery-b',links:['23'],stats:[]}}},skills:{gems:[]}};
  const result=mapPob2Build({className:'Warrior',level:20,tree:{allocatedNodeIds:['22','23'],nodeWeaponSets:{},attributeSelections:{'22':'dexterity'},variantSelections:{'23':777},masterySelections:{'24':'9001','25':'9002'}}},data,{weaponSet:1,resistancePenalty:0,enemyResistance:0});
  assert.match(result.xml,/nodes="47175,22,23"/);
  assert.match(result.xml,/masteryEffects="\{24,9001\},\{25,9002\}"/);
  assert.match(result.xml,/dexNodes="22"/);
  assert.match(result.xml,/VariantOverride nodeId="23" effectId="777"/);
});

test('tree export rejects choices attached to the wrong kind of unallocated node',()=>{
  const data={characters:{classes:[{name:'Warrior',treeIndex:6,ascendancies:[]}]},tree:{classes:[{name:'Warrior',ascendancies:[]}],classStartNodeIds:{Warrior:'47175'},classNodeOverrides:{},nodes:{'47175':{id:'47175',sourceId:'start',type:'classStart',classStartIndexes:[6],links:['22'],stats:[]},'22':{id:'22',sourceId:'dexterity46',group:'allocated',links:['47175','23','24'],stats:[]},'23':{id:'23',sourceId:'mastery_life',isMastery:true,type:'masteryMarker',group:'unallocated',links:['24'],stats:[]},'24':{id:'24',sourceId:'unallocated-node',group:'unallocated',links:['22','23'],stats:[]}}},skills:{gems:[]}};
  const result=mapPob2Build({className:'Warrior',level:20,tree:{allocatedNodeIds:['22'],nodeWeaponSets:{},attributeSelections:{'22':'dexterity'},masterySelections:{'23':'9001'}}},data,{weaponSet:1,resistancePenalty:0,enemyResistance:0});
  assert.ok(result.omissions.some(line=>line.includes('not an allocated generic attribute')));
  assert.ok(result.omissions.some(line=>line.includes('verified allocated effect mapping')));
  assert.doesNotMatch(result.xml,/masteryEffects="\{23,9001\}"/);
});
