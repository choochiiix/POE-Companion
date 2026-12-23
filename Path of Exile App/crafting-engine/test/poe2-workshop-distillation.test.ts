import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { startWorkshop } from '../poe2/session.ts';
import { affixLimit, validateItem, createEngine, createItem, eligibleMods, parseCatalog, SeededRng } from '../poe2/engine.ts';
import { applyEmotionJewel, applyInstill, canCraftEmotionJewel, emotionCurrencies, emotionForcedMods, findInstillRecipe, validateEmotionRoll, validateInstill } from '../poe2/distillation.ts';

const catalog = parseCatalog(JSON.parse(readFileSync('renderer/public/poe2/items/items.json','utf8')));
const findBase = (name:string) => catalog.bases.find(row=>row.name===name)!;

test('pinned recipe generator records exactly the ordered notable recipes',()=>{
  assert.equal(JSON.parse(readFileSync('crafting-engine/poe2/distillation-recipes.generated.json','utf8')).recipes.length,959);
  const emotions=['Metadata/Items/Currency/DistilledEmotion1','Metadata/Items/Currency/DistilledEmotion2','Metadata/Items/Currency/DistilledEmotion3'] as const;
  const recipe=findInstillRecipe(emotions);
  assert.ok(recipe);
  const amulet=createItem(findBase('Gold Amulet'),70,'rare');
  const applied=applyInstill(amulet,emotions);
  assert.equal(applied.ok,true);
  if(applied.ok) assert.equal(validateInstill(applied.item),null);
});

test('ordinary and Ancient emotions enforce Basic versus Time-Lost jewel families',()=>{
  const basic=findBase('Ruby');
  const engine=createEngine(catalog,basic);
  const jewel={...createItem(basic,85,'rare'),modifiers:[{id:'OpenJewelPrefix',values:{}},{id:'OpenJewelSuffix',values:{}}]};
  const ordinary='Metadata/Items/Currency/DistilledEmotion1';
  const ancient='Metadata/Items/Currency/DistilledEmotionTimeLost1';
  assert.equal(canCraftEmotionJewel(engine,jewel,ordinary),null);
  assert.match(canCraftEmotionJewel(engine,jewel,ancient)!,/other jewel family/);
  const mods=emotionForcedMods(engine,basic).filter(row=>row.sourceRecord.currencyId===ordinary);
  assert.equal(mods.length,1);
  assert.equal(mods[0]!.stats.length,0);
  assert.equal(mods[0]!.sourceRecord.calculationStatus,'text-only-unresolved');
});

test('Diamond jewel forced outcome and applied emotion source are explicitly sampled and validated',()=>{
  const base=findBase('Diamond'); const engine=createEngine(catalog,base);
  const currency=emotionCurrencies[0]!.id;
  const forced=emotionForcedMods(engine,base).filter(row=>row.sourceRecord.currencyId===currency);
  assert.equal(forced.length,3);
  const available=eligibleMods(engine,createItem(base,85,'rare')).map(row=>row.mod);
  const prefix=available.find(row=>row.affixType==='prefix')!;
  const suffix=available.find(row=>row.affixType==='suffix')!;
  const item={...createItem(base,85,'rare'),modifiers:[{id:prefix.id,values:{}},{id:suffix.id,values:{}}]};
  const result=applyEmotionJewel(engine,item,currency,new SeededRng(5));
  assert.equal(result.ok,true);
  if(result.ok){
    const crafted=result.item.modifiers.find(row=>row.id===result.item.craftedId)!;
    assert.equal(validateEmotionRoll(engine,result.item,crafted),null);
    assert.match(validateEmotionRoll(engine,result.item,{...crafted,values:{invented_stat:12}})!,/unsupported calculation data/);
    assert.equal(result.item.modifiers.length,2);
  }
});

test('emotion craft blocks unverified random removals that can overflow the forced affix side',()=>{
  const base=findBase('Ruby'); const engine=createEngine(catalog,base);
  const available=eligibleMods(engine,createItem(base,85,'rare')).map(row=>row.mod);
  const prefixes=available.filter(row=>row.affixType==='prefix').slice(0,2);
  const suffix=available.find(row=>row.affixType==='suffix')!;
  const item={...createItem(base,85,'rare'),modifiers:[...prefixes.map(row=>({id:row.id,values:{}})),{id:suffix.id,values:{}}]};
  const reason=canCraftEmotionJewel(engine,item,'Metadata/Items/Currency/DistilledEmotion1');
  assert.match(reason!,/side-aware removal is not verified/);
});

test('Time-Lost and Potent emotion pools are separated and preserve fractured allowance origins',()=>{
  const base=findBase('Time-Lost Ruby'); const engine=createEngine(catalog,base);
  const jewel={...createItem(base,85,'rare'),modifiers:[{id:'TimeLostPrefix',values:{}},{id:'TimeLostSuffix',values:{}}]};
  const ancient='Metadata/Items/Currency/DistilledEmotionTimeLost1';
  assert.equal(canCraftEmotionJewel(engine,jewel,ancient),null);
  assert.match(canCraftEmotionJewel(engine,jewel,'Metadata/Items/Currency/DistilledEmotion1')!,/other jewel family/);
  const contempt='Metadata/Items/Currency/EndgameDistilledEmotionTimeLost3';
  const results=emotionForcedMods(engine,base).filter(row=>row.sourceRecord.currencyId===contempt);
  assert.equal(results.length,2);
  assert.ok(results.every(row=>row.sourceRecord.fractured===true));
});

test('A real two-per-side jewel rejects an unsafe removal and charges nothing', () => {
  const engine = createEngine(catalog, findBase('Ruby'));
  const s = startWorkshop(engine, 85, 1, 'rare');
  const before = s.item;
  const rejected = s.apply('Diluted Liquid Ire');
  assert.ok(!rejected.ok);
  assert.match(rejected.reason, /side-aware removal/);
  assert.equal(s.item, before);
  assert.deepEqual(s.spentById, {});
  assert.ok(s.apply('annulment').ok && s.apply('annulment').ok && s.apply('annulment').ok);
  assert.ok(s.apply('Diluted Liquid Ire').ok);
  const crafted = s.item.modifiers[0]!;
  assert.ok(crafted.literalValue! >= 12 && crafted.literalValue! <= 18);
  assert.deepEqual(crafted.values, {});
  assert.match(validateItem(engine, { ...s.item, modifiers: [{ ...crafted, literalValue: 19 }] })!, /literal/);
  assert.ok(s.apply('divine').ok);
  const divine = s.item;
  assert.ok(s.undo() && s.apply('divine').ok);
  assert.deepEqual(s.item, divine);
});

test('Contempt consumes an affix and grants only the opposite side a fifth jewel slot', () => {
  const engine = createEngine(catalog, findBase('Ruby'));
  for (const seed of [1, 2, 3, 4]) {
    const s = startWorkshop(engine, 85, seed, 'rare');
    for (let i = 0; i < 3; i++) assert.ok(s.apply('annulment').ok);
    assert.ok(s.apply('Potent Liquid Contempt').ok);
    const locked = s.item.fracturedId!;
    const side = engine.byId.get(locked)!.affixType;
    assert.equal(affixLimit(s.item, 'prefix'), side === 'prefix' ? 2 : 3);
    assert.equal(affixLimit(s.item, 'suffix'), side === 'prefix' ? 3 : 2);
    for (let i = 0; i < 4; i++) assert.ok(s.apply('exalted').ok);
    assert.equal(s.item.modifiers.length, 5);
    assert.equal(s.apply('exalted').ok, false);
    assert.equal(s.item.fracturedId, locked);
    assert.equal(validateItem(engine, s.item), null);
  }
});
