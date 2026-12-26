import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {equipmentItems} from '../character-model.ts';
import {makeItemInstance} from '../items-model.ts';
import type {ItemCatalogData} from '../items-types.ts';
import {applyGearSet, captureGear, GearLockerStore} from './locker-model.ts';

test('gear locker preserves exact alternate weapon snapshot and untouched build fields',()=>{
  const raw=JSON.parse(readFileSync(new URL('../../../../public/poe2/items/items.json',import.meta.url),'utf8')) as ItemCatalogData;
  const catalog=equipmentItems(raw);
  const base=raw.bases.find(row=>row.allowedSlots.includes('main-hand'))!;
  const weapon=makeItemInstance(base);
  const source={weaponSet:2,weaponSets:{2:{'main-hand':weapon}},className:'Warrior',level:12};
  let stored:string|null=null;
  const disk={getItem:()=>stored,setItem:(_key:string,value:string)=>{stored=value}};
  const locker=new GearLockerStore(disk);
  const saved=locker.save('Alternate','Source',source);
  assert.equal(saved.positions.length,12);
  const ritualist={className:'Huntress',ascendancy:'Ritualist',tree:{allocatedNodeIds:['34785']},
    equipment:{'ring-three':makeItemInstance(raw.bases.find(row=>row.allowedSlots.includes('ring-one'))!)}};
  const withGrant={...saved,positions:captureGear(ritualist)};
  assert.equal(withGrant.positions.length,13);
  assert.deepEqual(applyGearSet(ritualist,withGrant,['ring-three'],catalog).equipment,ritualist.equipment);
  assert.throws(()=>applyGearSet(source,withGrant,['ring-three'],catalog),/Unfurled Finger/);
  assert.deepEqual(saved.positions.find(row=>row.slot==='main-hand'&&row.set===2)?.item,weapon);
  assert.deepEqual(new GearLockerStore(disk).sets[0],saved);
  const current={className:'Warrior',level:25,weaponSet:1,weaponSets:{1:{'main-hand':weapon}}};
  const next=applyGearSet(current,saved,['2:main-hand'],catalog);
  assert.equal(next.level,25);
  assert.equal(next.weaponSet,1);
  assert.deepEqual((next.weaponSets as Record<string,unknown>)['1'],current.weaponSets[1]);
  assert.deepEqual(captureGear(next).find(row=>row.slot==='main-hand'&&row.set===2)?.item,weapon);
  assert.throws(()=>applyGearSet(current,saved,['2:main-hand'],[]),/verified eligibility/);
  const clear=applyGearSet(next,saved,['1:main-hand'],catalog);
  assert.equal(captureGear(clear).find(row=>row.slot==='main-hand'&&row.set===1)?.item,null);
});
