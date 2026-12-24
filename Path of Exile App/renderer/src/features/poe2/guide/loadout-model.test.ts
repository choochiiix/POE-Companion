import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { equippedGuideRows, itemGuideDetails, itemGuideSource } from './loadout-model.ts';
import type { ItemCatalogData } from '../items-types.ts';

const catalog=JSON.parse(readFileSync(new URL('../../../../public/poe2/items/items.json',import.meta.url),'utf8')) as ItemCatalogData;
const base=catalog.bases.find(row=>row.name==='Ashen Staff')!;
const staff={itemId:base.id,baseId:base.id,name:'Ashen Staff',rarity:'Normal',itemClass:base.itemClass,baseStats:base.baseStats,
  requirements:{...base.requirements},implicit:[],explicit:[],modifiers:[],sockets:[]};

test('guide lists actual occupied shared slots and each available equipped weapon set',()=>{
  const loadout=equippedGuideRows({className:'Sorceress',weaponSet:2,
    equipment:{helmet:{itemId:'helmet',name:'Helm'}},
    weaponSets:{1:{'main-hand':staff},2:{'main-hand':{...staff,name:'Second staff'}}}});
  assert.equal(loadout.count,3);
  assert.deepEqual(loadout.weapons.map(group=>group.set),[2,1]);
  assert.equal(loadout.weapons[0].rows[0].item.name,'Second staff');
  assert.equal(itemGuideSource(staff,catalog).icon,base.icon);
  assert.equal(equippedGuideRows({}).count,0);
});

test('guide preserves saved rolled lines and sockets without exposing pasted private source text',()=>{
  const details=itemGuideDetails({...staff,explicit:[{id:'life',text:'+42 to maximum Life',fractured:true,stats:[{id:'life',min:42,max:42}]}],
    sockets:[{name:'Socketed rune',effects:['+7 to Strength']},null],itemLevel:80,
    clipboardText:'PRIVATE RAW SOURCE',unresolvedLines:['PRIVATE UNSUPPORTED LINE']});
  assert.deepEqual(details.groups[0].lines,[{text:'+42 to maximum Life',fractured:true,crafted:false}]);
  assert.equal(details.sockets?.[1].name,'Empty socket');
  assert.equal(details.itemLevel,80);
  assert.equal(details.unresolved,1);
  assert.doesNotMatch(JSON.stringify(details),/PRIVATE/);
});
