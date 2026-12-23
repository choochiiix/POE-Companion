import { makeItemInstance } from '../items-model.ts';
import type { ItemRecord } from '../items-types.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { VaultStore } from './store.ts';
import { parseCatalog, eligibleMods } from '../../../../../crafting-engine/poe2/engine.ts';
import { createDraft, minimumRoll, resolveDraft, structuredSnapshot, craftedSnapshot } from '../item-editor/item-bridge.ts';
import { adaptPoe2Build } from '../calculations-adapter.ts';
import { parseItem } from '../interop/paste.ts';
import { parsePob2Item } from '../interop/pob2-items.ts';
import { isReadOnlyLegacySnapshot, legacyHandoffBlock } from './legacy.ts';

const read=(path:string)=>JSON.parse(readFileSync(new URL('../../../../public/poe2/'+path,import.meta.url),'utf8'));
const library=read('items/items.json');
const data={catalog:parseCatalog(library),uniques:library.uniques,augments:read('augments/index.json').entries};
const ring=createDraft(data,'Metadata/Items/Rings/FourRing1',82);
const mod=(id:string)=>minimumRoll(data.catalog.mods.find(m=>m.id===id)!);
const raw={...ring,modifiers:[mod('IncreasedLife1'),mod('ColdResist1')],quality:20,qualityType:'Flesh Catalyst',fracturedId:'IncreasedLife1'};
const snapshot=structuredSnapshot(data,raw);
function disk(){
  let value:string|null=null;
  return {getItem:()=>value,setItem:(_k:string,v:string)=>{value=v}};
}
test('imported equipped ring is stored as an independent reference copy',()=>{
  const equipped=parsePob2Item('Rarity: RARE\nAsh Loop\nRuby Ring\nImplicits: 1\n+20% to Fire Resistance\n+50 to maximum Life',library).instance;
  const store=new VaultStore(data,disk());
  assert.equal(store.create({status:'reference',item:equipped,warnings:['Exact raw rolls are unavailable.']},'equipped','Ash Loop').ok,true);
  assert.equal(isReadOnlyLegacySnapshot(store.entries[0]!.snapshot),false);
  (store.entries[0].snapshot.item.explicit as Array<{text:string}>)[0].text='+82 to maximum Life';
  assert.equal(equipped.explicit[0].text,'+50 to maximum Life');
});
test('unequipped imported items append as one atomic vault batch',()=>{
  const store=new VaultStore(data,disk());
  const item=parsePob2Item('Rarity: NORMAL\nIron Ring\nImplicits: 0',library).instance;
  const input={status:'reference' as const,item,warnings:['Unequipped source reference.']};
  const result=store.createMany([
    {snapshot:input,source:'equipped',label:'Iron Ring A'},
    {snapshot:input,source:'equipped',label:'Iron Ring B'},
  ]);
  assert.equal(result.ok,true);
  if(result.ok)assert.equal(result.entries.length,2);
  const before=store.export();
  const invalid={...input,item:{...item,itemId:'missing-base',baseId:'missing-base'}};
  assert.equal(store.createMany([{snapshot:input,source:'equipped',label:'Valid'},{snapshot:invalid,source:'equipped',label:'Invalid'}]).ok,false);
  assert.equal(store.export(),before);
});
test('Iron Ring · exact raw rolls survive quality, fracture and bridge without double counting',()=>{
  const instance=resolveDraft(data,raw).item;
  assert.deepEqual(craftedSnapshot(data,instance),snapshot);
  const sources=adaptPoe2Build({equipment:{'ring-one':snapshot.item}}).sources;
  const mods=sources.flatMap(s=>s.modifiers);
  assert.deepEqual(mods.filter(m=>m.stat==='life').map(m=>m.value),[12]);
  assert.deepEqual(mods.filter(m=>m.stat==='coldResistance').map(m=>m.value),[6]);
  assert.equal(Object.values(raw.modifiers[0].values)[0],10);
});
test('reject invalid ranges, missing stats, conflicts, item level and impossible sockets',()=>{
  const bad=(patch:Partial<typeof ring>)=>assert.throws(()=>resolveDraft(data,{...raw,...patch}));
  bad({quality:21});bad({qualityType:"Armourer's Scrap"});bad({sockets:[null]});
  bad({modifiers:[mod('IncreasedLife1'),mod('IncreasedLife2')]});
  bad({modifiers:[mod('IncreasedLife1'),mod('IncreasedLife1')]});
  bad({itemLevel:1,modifiers:[mod('IncreasedLife8')],fracturedId:'IncreasedLife8'});
  for(const n of [NaN,Infinity,20,9,10.5]) {
    const m=mod('IncreasedLife1');m.values[Object.keys(m.values)[0]]=n;bad({modifiers:[m]});
  }
  bad({modifiers:[{id:'IncreasedLife1',values:{}}]});
  assert.throws(()=>minimumRoll({id:'unknown',stats:[{id:'x',min:null,max:null}]}));
  assert.equal(minimumRoll({id:'negative',stats:[{id:'x',min:-1,max:-4}]}).values.x,-4);
});
test('replay exhausts three prefixes and three suffixes on a ring',()=>{
  const draft=structuredClone(ring);
  for(const kind of ['prefix','suffix']){
    for(let i=0;i<3;i++){
      const {engine,item}=resolveDraft(data,draft);
      draft.modifiers.push(minimumRoll(eligibleMods(engine,item).find(m=>m.mod.affixType===kind)!.mod));
    }
  }
  const {engine,item}=resolveDraft(data,draft);
  assert.equal(eligibleMods(engine,item).length,0);
});
test('independent snapshots, collision append and atomic invalid archive rejection',()=>{
  const storage=disk(),s=new VaultStore(data,storage);
  const input=structuredClone(snapshot);
  assert.deepEqual(s.create(input,'manual','Design'),{ok:true});
  input.item.name='changed';
  assert.notEqual(s.entries[0].snapshot.item.name,'changed');
  const archive=s.export();
  assert.equal(s.previewImport(archive).collisions,1);
  assert.deepEqual(s.import(archive),{ok:true});
  assert.equal(new Set(s.entries.map(e=>e.id)).size,2);
  const before=s.export();
  for(const invalid of [archive.replace('"poe2"','"poe1"'),archive.replace('hotfix9','hotfix8'),
    archive.replace('IncreasedLife1','IncreasedLife8'),archive.replace('"tags"','"__proto__"'),
    'X'.repeat(2097153),'{}','{']){
    assert.equal(s.import(invalid).ok,false);
    assert.equal(s.export(),before);
  }
  const entry=s.entries[0];
  assert.equal(s.update(entry.id,entry.updatedAt,{notes:'x'.repeat(1001)}).ok,false);
  assert.equal(s.update(entry.id,entry.updatedAt,{favorite:true}).ok,true);
  assert.equal(s.update(entry.id,entry.updatedAt,{label:'stale'}).ok,false);
  assert.equal(new VaultStore(data,storage).entries[0].favorite,true);
});
test('storage denial, quota and conflicting writers retain prior copies',()=>{
  const storage=disk(),a=new VaultStore(data,storage),b=new VaultStore(data,storage);
  a.create(snapshot,'manual','A');
  const saved=storage.getItem();
  assert.equal(b.create(snapshot,'manual','B').ok,false);
  assert.equal(b.status,'conflict');
  storage.setItem=()=>{throw Error('quota')};
  assert.equal(a.duplicate(a.entries[0].id).ok,true);
  assert.equal(a.status,'session-only');
  assert.equal(storage.getItem(),saved);
  assert.equal(JSON.parse(a.export()).entries.length,2);
  const denied=new VaultStore(data,{...storage,getItem(){throw Error('denied')}});
  assert.equal(denied.status,'session-only');
  assert.equal(denied.create(snapshot,'manual','Session').ok,true);
});
test('clipboard reference preserves unresolved lines and rejects accessors',()=>{
  const s=new VaultStore(data,disk());
  const text='Rarity: Rare\nStorm Grasp\nIron Ring\n--------\n+15 to maximum Life\nMystery effect';
  const item=parseItem(text,library).instance;
  const ref={item,status:'reference' as const,warnings:[]};
  assert.deepEqual(s.create(ref,'clipboard','Import'),{ok:true});
  assert.equal(s.entries[0].snapshot.item.clipboardText,text);
  assert.deepEqual(s.entries[0].snapshot.item.unresolvedLines,['Mystery effect']);
  let used=false;
  Object.defineProperty(item,'evil',{get(){used=true}});
  assert.equal(s.create(ref,'clipboard','Bad').ok,false);
  assert.equal(used,false);
});

test('catalog variants including alternate class labels and missing bases remain references',()=>{
  for(const record of library.uniques as ItemRecord[]){
    const store=new VaultStore(data,disk());
    const variant=record.variants.at(-1);
    const item={...makeItemInstance(record,variant),allowedSlots:record.allowedSlots,icon:record.icon};
    const result=store.create({item,status:'reference',warnings:[]},'catalog',record.name);
    assert.ok(result.ok,record.name+' '+JSON.stringify(result));
    assert.deepEqual(store.entries[0].snapshot.item,item);
  }
});
test('Chain Mail multi-stat rolls, canonical sockets and per-item limits',()=>{
  const armour=createDraft(data,'Metadata/Items/Armours/BodyArmours/FourBodyStrDex1',90);
  const line=mod('LocalBaseArmourAndEvasionRating1');
  const key=Object.keys(line.values)[0];
  line.values[key]=13;
  const augment={id:'Metadata/Items/SoulCores/AmanamusGaze'};
  const design={...armour,modifiers:[line],sockets:[augment,null]};
  const saved=structuredSnapshot(data,design);
  assert.equal(saved.raw!.modifiers[0].values[key],13);
  assert.equal(new VaultStore(data,disk()).create(saved,'manual','Chain Mail').ok,true);
  assert.throws(()=>resolveDraft(data,{...design,sockets:[augment,augment]}),/limit/);
  assert.throws(()=>resolveDraft(data,{...design,sockets:[{...augment,socketBound:true}]}));
  assert.throws(()=>resolveDraft(data,{...design,sockets:[{id:'unavailable'}]}));
  const forged = {...augment,effects:['fake']};
  assert.throws(()=>resolveDraft(data,{...design,sockets:[forged]}));
});
test('previous-main socketed archive remains readable and preserves its bytes across metadata saves',()=>{
  const fixture=JSON.parse(readFileSync(new URL('./fixtures/previous-main-vault.json',import.meta.url),'utf8'));
  const archive=JSON.stringify(fixture);
  const storage=disk(); storage.setItem('poe-companion.poe2.item-vault.v1',archive);
  const store=new VaultStore(data,storage);
  for(const entry of fixture.entries) {
    const single={...fixture,entries:[entry]};
    const isolated=new VaultStore(data,{getItem:()=>JSON.stringify(single),setItem:()=>{}});
    assert.equal(isolated.status,'durable',entry.id+' '+isolated.warning);
  }
  assert.equal(store.status,'durable',store.warning);
  assert.equal(store.entries.length,fixture.entries.length);
  assert.equal(store.entries[0].snapshot.status,'structured');
  for(const entry of store.entries.slice(2)) {
    assert.equal(entry.snapshot.status,'reference');
    assert.equal(isReadOnlyLegacySnapshot(entry.snapshot),true);
    assert.match(legacyHandoffBlock(entry.snapshot)!,/cannot be equipped/);
  }
  assert.equal(legacyHandoffBlock(store.entries[0].snapshot),null);
  const duplicate=store.duplicate(fixture.entries[2].id);
  assert.equal(duplicate.ok,true);
  assert.equal(isReadOnlyLegacySnapshot(store.entries[3]!.snapshot),true);
  assert.equal(store.update(fixture.entries[1].id,store.entries[1].updatedAt,{notes:'updated'}).ok,true);
  assert.equal(store.update(fixture.entries[2].id,store.entries[2].updatedAt,{favorite:true}).ok,true);
  const exported=store.export();
  // Archived bytes remain in the old representation; no guessed fields are written.
  assert.equal(JSON.stringify(JSON.parse(exported).entries[0].snapshot.item.sockets[0]).includes('socketBound'),false);
  const reloaded=new VaultStore(data,{getItem:()=>exported,setItem:()=>{}});
  assert.equal(reloaded.status,'durable');
  assert.equal(reloaded.entries.length,fixture.entries.length+1);
  assert.equal(reloaded.entries[1].notes,'updated');
  for(const entry of reloaded.entries.slice(2)) {
    assert.equal(entry.snapshot.status,'reference');
    assert.equal(isReadOnlyLegacySnapshot(entry.snapshot),true);
    assert.match(legacyHandoffBlock(entry.snapshot)!,/cannot be equipped/);
  }
  assert.equal(JSON.stringify(JSON.parse(exported).entries[2].snapshot),
    JSON.stringify(fixture.entries[2].snapshot));
  const spoofed=JSON.parse(archive);
  spoofed.entries[0].snapshot.raw.sockets[0]={id:'Metadata/Items/SoulCores/RetiredTransformationOutput'};
  const rejected=new VaultStore(data,{getItem:()=>JSON.stringify(spoofed),setItem:()=>{}});
  assert.equal(rejected.status,'conflict');
  const corrupt=JSON.parse(archive); corrupt.entries[1].snapshot.item.name='Forged unrelated item';
  assert.equal(new VaultStore(data,{getItem:()=>JSON.stringify(corrupt),setItem:()=>{}}).status,'conflict');
});
test('Breach caps, jewel affix limit and illegal base rejection',()=>{
  for(const [name,quality] of [['Breach Ring',40],['Refined Breach Ring',45]] as const){
    const draft=createDraft(data,data.catalog.bases.find(b=>b.name===name)!.id,100);
    const design={...draft,quality,qualityType:'Flesh Catalyst'};
    assert.equal(resolveDraft(data,design).item.quality,quality);
    assert.throws(()=>resolveDraft(data,{...design,quality:quality+1}));
  }
  const draft=createDraft(data,'Metadata/Items/Jewels/JewelStr',100);
  for(let i=0;i<2;i++){
    const {engine,item}=resolveDraft(data,draft);
    draft.modifiers.push(minimumRoll(eligibleMods(engine,item).find(m=>m.mod.affixType==='prefix')!.mod));
  }
  const {engine,item}=resolveDraft(data,draft);
  assert.ok(!eligibleMods(engine,item).some(m=>m.mod.affixType==='prefix'));
  assert.throws(()=>createDraft(data,'Metadata/Items/Heist/HeistEquipmentWeaponTest',100));
});
