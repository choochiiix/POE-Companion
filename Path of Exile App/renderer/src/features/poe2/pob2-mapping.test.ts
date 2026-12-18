import test from 'node:test';
import assert from 'node:assert/strict';
import { mapPob2Build } from './pob2-mapping.ts';

test('mapping emits live class, level, separate weapon sets, skill part and escaped item rolls', () => {
  const data = {
    characters: { classes: [{ name: 'Warrior', treeIndex: 6, ascendancies: [] }] },
    tree: { nodes: {'123': {id:'123'}} },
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
  assert.deepEqual(mapped.omissions,[]);
});
