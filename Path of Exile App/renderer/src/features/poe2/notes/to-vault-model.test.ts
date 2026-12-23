import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseCatalog} from '../../../../../crafting-engine/poe2/engine.ts';
import {collectCandidate,linkedGear} from './to-vault-model.ts';
import type {Note} from './types.ts';
import type {ItemCatalogData} from '../items-types.ts';

test('visible note aliases resolve one validated catalog reference without rolls or raw item text',()=>{
  const catalog=JSON.parse(readFileSync(new URL('../../../../public/poe2/items/items.json',import.meta.url),'utf8')) as ItemCatalogData;
  const data={catalog:parseCatalog(catalog),uniques:catalog.uniques,augments:[]};
  const source=catalog.bases.find(item=>item.allowedSlots.length&&item.name==='Ruby Ring')!;
  assert.ok(source);
  const note:Note={id:'note',title:'Equipment',body:'[[Ring]] then [[Ruby]]',created:1,updated:1,starred:false,links:[
    {kind:'base',sourceId:source.id,title:source.name,alias:'Ring'},
    {kind:'base',sourceId:source.id,title:source.name,alias:'Ruby'},
    {kind:'base',sourceId:'absent',title:'Not used',alias:'Unused'}
  ]};
  const links=linkedGear(note);
  assert.equal(links.length,1);
  assert.deepEqual(links[0]!.aliases,['Ring','Ruby']);
  const candidate=collectCandidate(links[0]!,catalog,data,[]);
  assert.equal(candidate.issue,undefined);
  assert.equal(candidate.snapshot?.status,'reference');
  assert.equal(candidate.snapshot?.item.baseId,source.id);
  assert.equal(candidate.snapshot?.raw,undefined);
  assert.equal(candidate.snapshot?.item.rawExplicitRolls,undefined);
  const duplicate=collectCandidate(links[0]!,catalog,data,[{id:'old',label:'Previous',tags:[],notes:'',favorite:false,source:'catalog',createdAt:1,updatedAt:1,snapshot:candidate.snapshot!}]);
  assert.equal(duplicate.duplicates.length,1);
  assert.match(collectCandidate(links[0]!,catalog,data,[],'unavailable').issue??'',/unavailable/);
});
