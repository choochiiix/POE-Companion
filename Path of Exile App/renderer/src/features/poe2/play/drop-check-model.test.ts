import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseCatalog } from '../../../../../crafting-engine/poe2/engine.ts';
import { dropCandidate, dropSlots, parseSingleDrop } from './drop-check-model.ts';

const read=(path:string)=>JSON.parse(readFileSync(new URL('../../../../public/poe2/'+path,import.meta.url),'utf8'));
const library=read('items/items.json');
const data={catalog:parseCatalog(library),uniques:library.uniques,augments:read('augments/index.json').entries};
const ring='Rarity: Rare\nSwift Loop\nRuby Ring\n--------\nItem Level: 57\n+20% to Fire Resistance\nMystery';

test('single drop recognizes exact text and both ring destinations without changing the equipped build',()=>{
  const row=parseSingleDrop(ring,library)!;
  assert.ok(row.parsed);
  assert.deepEqual(row.parsed?.unknown,['Mystery']);
  assert.deepEqual(dropSlots(row,data).map(slot=>slot.key),['ring-one','ring-two']);
  const base={className:'Warrior',weaponSet:2,equipment:{helmet:null}};
  const candidate=dropCandidate(base,row,'ring-one',data);
  assert.deepEqual(base.equipment,{helmet:null});
  assert.equal((candidate.equipment as Record<string,Record<string,unknown>>)['ring-one'].clipboardText,ring);
  assert.throws(()=>dropCandidate(base,row,'helmet',data),/verified equipment destination/);
  assert.throws(()=>dropCandidate({...base,weaponSet:3},row,'ring-one',data),/available active weapon set/);
});

test('single-drop flow rejects multiple pasted items and leaves unsupported source text intact',()=>{
  const row=parseSingleDrop(ring+'\n\n'+ring,library)!;
  assert.match(row.error??'',/one item at a time/);
  assert.equal(row.parsed,undefined);
  const invalid=parseSingleDrop('Rarity: Currency\nOrb\n--------\nStack Size: 1/10',library)!;
  assert.ok(invalid.error);
  assert.equal(dropSlots(invalid,data).length,0);
});
