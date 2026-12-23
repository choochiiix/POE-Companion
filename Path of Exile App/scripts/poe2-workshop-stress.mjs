import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { currencies, stressInput, catalog } from './poe2-workshop-witnesses.mjs';
import { costDeltaMatches, assertProtected, assertRestored } from './poe2-workshop-guards.mjs';
import { unavailableReason } from '../crafting-engine/poe2/support.ts';
import { siblingEngine, createEngine, createItem, eligibleMods, previewSocket, SeededRng, validateItem } from '../crafting-engine/poe2/engine.ts';
import { CraftSession, startWorkshop } from '../crafting-engine/poe2/session.ts';
import { previewWorkshop, reveal, reroll, choose, reforge, instill } from '../crafting-engine/poe2/workshop.ts';
import { currencyNames } from '../crafting-engine/poe2/identities.ts';
import { qualityNames } from '../crafting-engine/poe2/quality.ts';
import { emotionCurrencies, emotionInstillRecipes } from '../crafting-engine/poe2/distillation.ts';
import { forgemarkNames } from '../crafting-engine/poe2/benches.ts';
import { specialNames, chancePoolForBase } from '../crafting-engine/poe2/special.ts';
import { targetNames, targetOmenNames } from '../crafting-engine/poe2/targets.ts';
import { boneNames, abyssOmenNames } from '../crafting-engine/poe2/abyss.ts';
import { bloodmarkNames, bloodforgedMods } from '../crafting-engine/poe2/benches.ts';
import { createUniqueInput } from '../crafting-engine/poe2/runeforge.ts';
import { infuserNames } from '../crafting-engine/poe2/infusers.ts';
import { runeforgeRecipes } from '../crafting-engine/poe2/runeforge.ts';
import { AUGMENT_RULES } from '../crafting-engine/poe2/augment-rules.ts';
import { previewRuneConversion } from '../crafting-engine/poe2/augment-conversion.ts';
import { specialSocketTransformation } from '../crafting-engine/poe2/augment-special.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outputPath = path.join(root, 'docs/POE2-WORKSHOP-STRESS.json');
const mdPath = path.join(root, 'docs/POE2-WORKSHOP-STRESS.md');
const args = new Set(process.argv.slice(2));
const CHECK = args.has('--check');
const TARGET = 100_000;
const readJson = async p => JSON.parse(await readFile(path.join(root, p), 'utf8'));
const stable = value => JSON.stringify(value, Object.keys(value ?? {}).sort());
const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
const requireOk = (result, label) => { if (!result?.ok) throw new Error(`${label}: ${result?.reason ?? 'action did not succeed'}`); return result.item; };
const targetSource = await readJson('renderer/public/poe2/crafting/targets.json');
const sourceBytes = await readFile(path.join(root, 'renderer/public/poe2/items/items.json'));
const targetBytes = await readFile(path.join(root, 'renderer/public/poe2/crafting/targets.json'));
const digest = (await import('node:crypto')).createHash('sha256').update(sourceBytes).digest('hex');
const targetDigest=(await import('node:crypto')).createHash('sha256').update(targetBytes).digest('hex');
const baseOrder = ['Rawhide Belt', 'Ruby Ring', 'Crimson Amulet', 'Shortbow', 'Emerald', 'Waystone (Tier 1)', 'Expert Ornate Mace', 'Advanced Cultist Bow', 'Expert Vaal Regalia'];
const findBase = (predicate, preferred=[]) => {
  const named = preferred.map(n=>catalog.bases.find(b=>b.name===n)).filter(Boolean);
  return [...named,...catalog.bases].find(b=>predicate(b));
};
const engineFor = base => createEngine(catalog, base);
const fresh = (engine, rarity='rare', seed=1, level=80) => startWorkshop(engine, Math.max(level,engine.base.dropLevel ?? 1), seed, rarity).item;
const currencyByName = name => [...currencyNames].find(([,n])=>n===name)?.[0] ?? name;
const actionByName = name => [...currencyNames].find(([,n])=>n===name)?.[0] ?? [...specialNames].find(([,n])=>n===name)?.[0] ?? name;
const chooseModifier = item => item.modifiers.find(m=>m.id!==item.fracturedId)?.id;
let lastProbeFailure='No legal preview found in bounded base/seed search.';
const findProbe = (name, basePredicate, rarity='rare', omens=[], select) => {
  lastProbeFailure='No legal preview found in bounded base/seed search.';
  const preferred=baseOrder.map(name=>catalog.bases.find(base=>base.name===name)).filter(base=>base&&basePredicate(base));
  const preferredIds=new Set(preferred.map(base=>base.id));
  const bases = [...preferred,...catalog.bases.filter(base=>basePredicate(base)&&!preferredIds.has(base.id)).slice(0,80)];
  for (const base of bases) {
    const engine=engineFor(base);
    for (let seed=1;seed<=4;seed++) {
      let item; try { item=fresh(engine,rarity,seed); } catch { continue; }
      const selections=select ? select(engine,item) : [undefined];
      for (const selection of selections) {
        if (previewWorkshop(engine,item,name,omens,selection).reason) continue;
        try {
          const witness=new CraftSession(engine,item,new SeededRng(seed));
          for(const omen of omens)witness.toggleOmen(omen);
          const output=witness.apply(name,selection);
          if(!output.ok){lastProbeFailure=output.reason;continue;}
          const invalid=validateItem(engine,output.item);if(invalid){lastProbeFailure=invalid;continue;}
        } catch (error) { lastProbeFailure=String(error);continue; }
        return {engine,item,action:name,omens,selection,seed,base:base.name};
      }
    }
  }
  return null;
};
const isEquipment = b => ['Ring','Amulet','Belt','Bow','Crossbow','Wand','Staff','Sceptre','One Hand Sword','Two Hand Sword','One Hand Axe','Two Hand Axe','One Hand Mace','Two Hand Mace','Spear','Dagger','Claw','Flail','Warstaff','Body Armour','Helmet','Gloves','Boots','TowerShield','Targe','CrestShield','Buckler','Focus','Quiver'].includes(b.itemClass);
const scenarioSpecs = [];
const addProbe = (family,label,name,pred,rarity='rare',omens=[],select) => scenarioSpecs.push({family,label,find:()=>findProbe(name,pred,rarity,omens,select)});
addProbe('ordinary','Exalted Orb','Exalted Orb',isEquipment);
const essenceIds=[...currencyNames].filter(([,name])=>/Essence/.test(name)).map(([id])=>id);
for (const id of essenceIds) { const name=currencyNames.get(id); if (name && scenarioSpecs.filter(s=>s.family==='essence').length<1) addProbe('essence',name,id,isEquipment); }
const alloyIds=[...currencyNames].filter(([,name])=>/Alloy/.test(name)).map(([id])=>id);
for (const id of alloyIds) { const name=currencyNames.get(id); if (name && scenarioSpecs.filter(s=>s.family==='alloy').length<1) addProbe('alloy',name,id,isEquipment); }
for(const name of qualityNames) if (scenarioSpecs.filter(s=>s.family==='quality').length<1) addProbe('quality',name,name,isEquipment);
scenarioSpecs.push({family:'socket',label:'Artificer + Soul Core',find:()=>{
 const b=findBase(x=>x.name==='Golden Blade');if(!b)return null;const e=engineFor(b),item=fresh(e,'rare',31);
 const augmentId='Metadata/Items/SoulCores/IdolCorrupted1';const witness=new CraftSession(e,item,new SeededRng(31));
 const socket=witness.apply("Artificer's Orb");if(!socket.ok||!socket.item.sockets.length)return null;
 try{witness.socket(augmentId,0);}catch{return null;}
 return {engine:e,item,base:b.name,sequence:[{action:"Artificer's Orb"},{kind:'socket',augmentId,index:0}]};
}});
for(const [id,name] of specialNames) if(['Mirror of Kalandra','Hinekora\'s Lock','Orb of Chance'].includes(name)) {
 const pred=name==='Orb of Chance' ? b=>true : isEquipment;
 const rarity=name==='Orb of Chance'?'normal':'rare';
 const spec={family:'special',label:name,name:id,id,pred,rarity};
 if(name==='Orb of Chance')scenarioSpecs.push({...spec,find:()=>{
  for(const b of catalog.bases){const uniquePool=chancePoolForBase(b);if(!uniquePool.length)continue;const e=engineFor(b);for(let seed=1;seed<=4;seed++)try{
   const item=fresh(e,'normal',seed);const witness=new CraftSession(e,item,new SeededRng(seed));const result=witness.apply(id);
   if(result.ok&&!validateItem(e,result.item))return {engine:e,item,action:id,base:b.name,seed};
  }catch{}}
  lastProbeFailure='No base has a verified chanceable unique pool with a valid runtime outcome.';return null;
 }});
 else scenarioSpecs.push({...spec,find:()=>findProbe(id,pred,rarity)});
}
for(const name of forgemarkNames) if(scenarioSpecs.filter(s=>s.family==='forgemark').length<1)
 scenarioSpecs.push({family:'forgemark',label:name,find:()=>{
  const p=findProbe(name,isEquipment,'rare',[],(e,i)=>i.modifiers.filter(m=>m.id!==i.fracturedId).map(m=>m.id));if(!p)return null;
  const session=new CraftSession(p.engine,p.item,new SeededRng(91));const marked=session.apply(name,p.selection);if(!marked.ok)return null;
  const resolved=session.apply(reforge);if(!resolved.ok||validateItem(p.engine,resolved.item))return null;
  return {...p,sequence:[{action:name,selection:p.selection},{action:reforge}]};
 }});
scenarioSpecs.push({family:'distillation',label:'Liquid Emotion',find:()=>{
 const row=emotionCurrencies.find(x=>x.id.endsWith('DistilledEmotion1'));
 const b=catalog.bases.find(x=>x.name==='Emerald'&&x.itemClass==='Jewel');
 if(row&&b){const e=engineFor(b),raw=fresh(e,'rare',1);let prefix=0,suffix=0;
  const modifiers=raw.modifiers.filter(m=>{const side=e.byId.get(m.id)?.affixType;if(side==='prefix'&&prefix++===0)return true;if(side==='suffix'&&suffix++===0)return true;return false;});
  const item={...raw,modifiers};if(!validateItem(e,item)&&!previewWorkshop(e,item,row.id).reason)return {engine:e,item,action:row.id,base:b.name,label:row.name};}
 return null;
}});
const gemSocket=[...targetNames].find(([,n])=>n.includes("Jeweller's Orb")); if(gemSocket) addProbe('gem',gemSocket[1],gemSocket[0],b=>/Skill Gem/.test(b.itemClass),'normal');
for(const [id,name] of targetNames) if(name==='Thaumaturgic Flux (Level 2)') {
 const fluxTargets=new Set(targetSource.kalguuranFluxTargets);
 addProbe('flux',name,id,b=>fluxTargets.has(b.id),'normal'); break;
}
for(const omen of targetOmenNames){
 scenarioSpecs.push({family:'waystone',label:omen,find:()=>findProbe('Chaos Orb',b=>b.itemClass==='Map','rare',[omen])});break;
}
const benchRecipe=emotionInstillRecipes[0];
if(benchRecipe) scenarioSpecs.push({family:'instill',label:benchRecipe.name,find:()=>{
 const emotions=benchRecipe.emotions.map(token=>emotionCurrencies.find(row=>row.name.toLowerCase().replace(/[^a-z]/g,'')===token.toLowerCase())?.id);
 if(emotions.some(x=>!x))return null;
 const selected=emotions;const p=findProbe(instill,b=>b.itemClass==='Amulet','rare',[],()=>[selected]); return p ? {...p,action:instill,selection:selected} : null;
}});
scenarioSpecs.push({family:'extraction',label:'Orb of Extraction',find:()=>{
 const p=scenarioSpecs.find(x=>x.label==='Artificer + Soul Core')?.find();if(!p)return null;
 const extract=[...specialNames].find(([,n])=>n==='Orb of Extraction')?.[0];if(!extract)return null;
 const session=new CraftSession(p.engine,p.item,new SeededRng(81));const socket=session.apply("Artificer's Orb");if(!socket.ok)return null;
 try{session.socket('Metadata/Items/SoulCores/IdolCorrupted1',0);}catch{return null;}
 const result=session.apply(extract);if(!result.ok||validateItem(p.engine,result.item))return null;
 return {engine:p.engine,item:p.item,base:p.base,sequence:[{action:"Artificer's Orb"},{kind:'socket',augmentId:'Metadata/Items/SoulCores/IdolCorrupted1',index:0},{action:extract}]};
}});
scenarioSpecs.push({family:'recombination',label:'Recombination',find:()=>{
 const candidates=[...new Map([...catalog.bases.filter(b=>['Golden Blade','Ruby Ring','Rawhide Belt'].includes(b.name))].map(b=>[b.id,b])).values()];
 for(const b of candidates){
  const e=engineFor(b); for(let a=1;a<=4;a++)for(let z=5;z<=8;z++)try{
   const primary=fresh(e,'rare',a),secondary=fresh(e,'rare',z);
   const session=new CraftSession(e,primary,new SeededRng(9));
   const selected={primary:[0],secondary:[0]};const result=session.recombine(secondary,selected);
   if(result.ok&&!validateItem(e,result.item))return {engine:e,item:primary,other:secondary,action:'bench:recombine',selection:selected,base:b.name,sequence:[{kind:'recombine',other:secondary,selected}]};
  }catch{}
 }
 return null;
}});
const boneId=[...boneNames.keys()].find(x=>x.includes('Jewellery')&&!x.endsWith('Low'));
if(boneId) scenarioSpecs.push({family:'abyss',label:boneNames.get(boneId),find:()=>{
 const b=findBase(x=>x.itemClass==='Ring',['Ruby Ring']); const e=engineFor(b); const item=fresh(e,'rare',41); const start=new CraftSession(e,item,new SeededRng(41));
 const bone=boneNames.get(boneId); const armed=['Omen of the Liege','Omen of Dextral Necromancy','Omen of Abyssal Echoes'];
 for(const omen of armed)start.toggleOmen(omen);
 let x=start.apply(bone); if(!x.ok)return null; x=start.apply(reveal); if(!x.ok)return null; x=start.apply(reroll); if(!x.ok)return null;
 if(!x.item.pending?.options?.length)return null;
 start.undo(); start.undo(); start.undo(); return {engine:e,item,action:bone,base:b.name,seed:41,omens:armed,sequence:[{action:bone},{action:reveal},{action:reroll},{action:choose,pickCurrent:true}]};
}});
if(boneId)scenarioSpecs.push({family:'putrefaction',label:'Omen of Putrefaction',find:()=>{
 const b=findBase(x=>x.itemClass==='Ring',['Ruby Ring']);if(!b)return null;const e=engineFor(b),item=fresh(e,'rare',71),session=new CraftSession(e,item,new SeededRng(71));
 const omens=['Omen of Putrefaction'];session.toggleOmen(omens[0]);const bone=boneNames.get(boneId);const sequence=[{action:bone}];
 let result=session.apply(bone);if(!result.ok)return null;
 let guard=0;while(session.item.pending&&guard++<8){
  const revealResult=session.apply(reveal);if(!revealResult.ok)return null;sequence.push({action:reveal});
  const choice=session.item.pending?.options?.[0]?.id;if(!choice)return null;
  result=session.apply(choose,choice);if(!result.ok)return null;sequence.push({action:choose,pickCurrent:true});
 }
 if(session.item.pending||guard>8||validateItem(e,session.item))return null;
 for(let i=0;i<sequence.length;i++)session.undo();
 return {engine:e,item,base:b.name,omens,sequence};
}});

// Current workshop additions. Each probe needs a successful preview and a real,
// validated committed result before it is admitted to the stress run.
for (const name of bloodmarkNames) scenarioSpecs.push({family:'bloodforged',label:name,find:()=>{
 const id=({ 'Bloodvial of Komaki':'Metadata/Items/Currency/ConquerorsReforgeKarui','Bloodvial of Eldra':'Metadata/Items/Currency/ConquerorsReforgeEzomyte','Bloodvial of Rithva':'Metadata/Items/Currency/ConquerorsReforgeMaraketh','Bloodvial of Sevira':'Metadata/Items/Currency/ConquerorsReforgeVampireJewellery' })[name];
 const bases=name.includes('Komaki')?catalog.bases.filter(b=>b.tags.includes('weapon')):name.includes('Eldra')?catalog.bases.filter(b=>b.tags.some(t=>['armour','armor','belt'].includes(t))):name.includes('Rithva')?catalog.bases.filter(b=>['Ring','Amulet'].includes(b.itemClass)):catalog.bases.filter(b=>['Belt','Amulet'].includes(b.itemClass));
 for(const b of bases){const e=engineFor(b),mods=bloodforgedMods(e,b).filter(m=>m.sourceRecord?.currencyIds?.includes(id));if(!mods.length)continue;
  for(let seed=1;seed<5;seed++)try{const raw=fresh(e,'rare',seed),match=raw.modifiers.find(m=>mods.some(x=>x.affixType===e.byId.get(m.id)?.affixType));if(!match)continue;const s=new CraftSession(e,raw,new SeededRng(seed));const marked=s.apply(name,match.id);if(!marked.ok)continue;const done=s.apply(reforge);if(done.ok&&!validateItem(e,done.item)&&done.item.modifiers.some(m=>m.origin==='bloodforged'&&m.sourceId===id))return {engine:e,item:raw,base:b.name,sequence:[{action:name,selection:match.id},{action:reforge}]};}catch{}
 }return null;
}});
const vaalOrb=[...specialNames].find(([,n])=>n==='Vaal Orb');
if(vaalOrb)addProbe('vaal','Vaal Orb',vaalOrb[0],isEquipment,'rare');
scenarioSpecs.push({family:'sanctification',label:'Omen of Sanctification + Divine Orb',find:()=>findProbe('Divine Orb',isEquipment,'rare',['Omen of Sanctification'])});
scenarioSpecs.push({family:'core-destabiliser',label:'Core Destabiliser',find:()=>{
 const core=Object.values(AUGMENT_RULES).find(r=>r.coreTier>0);if(!core)return null;
 const b=findBase(isEquipment,['Rough Greaves']);if(!b)return null;const e=engineFor(b),item=fresh(e,'normal',81);
 const p=findProbe('Metadata/Items/Currency/CurrencyIncursionModifySoulCore',x=>x.id===b.id,'normal',[],()=>[core.id]);
 return p?{...p,selection:core.id}:null;
}});
for(const [id,name] of infuserNames) scenarioSpecs.push({family:'infuser',label:name,find:()=>{
 const cls= /Armourer/.test(name)?['Boots','Body Armour','Helmet','Gloves']: /Blacksmith/.test(name)?['Bow','One Hand Sword','One Hand Mace','Two Hand Mace','Spear','Crossbow','Dagger','Axe']: /Arcanist/.test(name)?['Wand','Staff','Sceptre']:['Ring','Amulet'];
 for(const b of catalog.bases.filter(x=>cls.includes(x.itemClass))){const e=engineFor(b);let item=fresh(e,'normal',86);const type=qualityNames.find(n=>!previewWorkshop(e,item,n).reason);if(!type)continue;item={...item,quality:20,qualityType:type};if(validateItem(e,item))continue;
  const s=new CraftSession(e,item,new SeededRng(86));const out=s.apply(id);if(out.ok&&!validateItem(e,out.item)&&out.item.infusion?.sourceId===id&&out.item.quality>20)return {engine:e,item,action:id,base:b.name,sequence:[{action:id}],label:name};}
 return null;
}});
for(const id of ['Metadata/Items/SoulCores/RuneWarpingCreateJewelSocket','Metadata/Items/SoulCores/RuneWarpingAdditionalCraftedMod','Metadata/Items/SoulCores/RuneWarpingAdditionalSuffix','Metadata/Items/SoulCores/RuneUpgrade']){
 const name=AUGMENT_RULES[id]?.name??id;
 scenarioSpecs.push({family:'socket-special',label:name,find:()=>{
  const categories=AUGMENT_RULES[id]?.targets.map(t=>t.category)??[];
  const base=catalog.bases.find(b=>categories.some(c=>c==='All'?b.itemClass==='One Hand Sword':c==='Armour'?['Body Armour','Helmet','Gloves','Boots','Focus','Buckler','Targe','TowerShield','CrestShield'].includes(b.itemClass):c===b.itemClass));if(!base)return null;
  const e=engineFor(base);for(let seed=1;seed<=6;seed++)try{const initial=fresh(e,'rare',seed);let item=initial;let s=new CraftSession(e,item,new SeededRng(seed));let startingRune;
   if(id==='Metadata/Items/SoulCores/RuneUpgrade'){
    const rune=Object.values(AUGMENT_RULES).find(r=>r.type==='Rune'&&r.level&&r.id!==id&&r.targets.some(t=>t.category==='All'||(t.category==='Armour'&&['Body Armour','Helmet','Gloves','Boots','Focus','Buckler','Targe','TowerShield','CrestShield'].includes(base.itemClass))||t.category===base.itemClass));if(!rune)continue;startingRune=rune.id;
    let a=s.apply("Artificer's Orb");if(!a.ok||!a.item.sockets.length)continue; s.socket(rune.id,0);item=s.item;
   } else {let a=s.apply("Artificer's Orb");if(!a.ok||!a.item.sockets.length)continue;}
   const before=s.item;try{s.socket(id,0);}catch{continue;}if(validateItem(e,s.item))continue;
   const signal=id.includes('CreateJewelSocket')?s.item.socketTopology?.jewelSockets===1:id.includes('RuneUpgrade')?s.item.sockets[0]?.id!==before.sockets[0]?.id:id.includes('RuneConvert')?s.item.sockets[0]?.id===id:s.item.sockets.some(x=>x?.id===id);
   if(signal)return {engine:e,item:initial,base:base.name,sequence:[...(id==='Metadata/Items/SoulCores/RuneUpgrade'?[{action:"Artificer's Orb"},{kind:'socket',augmentId:startingRune,index:0}]:[{action:"Artificer's Orb"}]),{kind:'socket',augmentId:id,index:0}]};
  }catch{} return null;
 }});
}
scenarioSpecs.push({family:'warping-influence',label:"Uhtred's Sidereus opens Chronomancy pool",find:()=>{
 const base=catalog.bases.find(b=>b.name==='Rough Greaves');if(!base)return null;const e=engineFor(base),id='Metadata/Items/SoulCores/RuneWarpingTimeInfluence';
 for(let seed=1;seed<=100;seed++)try{const s=startWorkshop(e,85,seed,'normal'),item=s.item;let r=s.apply("Artificer's Orb");if(!r.ok||!r.item.sockets.length)continue;s.socket(id,0);const pool=eligibleMods(e,{...s.item,rarity:'rare'});if(pool.filter(x=>x.mod.sourceRecord.influenceTag==='chronomancy').length===17&&!validateItem(e,s.item))return {engine:e,item,base:base.name,sequence:[{action:"Artificer's Orb"},{kind:'socket',augmentId:id,index:0}]};}catch{}return null;
}});
scenarioSpecs.push({family:'runeforge',label:'Runeforging recipe',find:()=>{
 const recipe=runeforgeRecipes.find(r=>!r.from);if(!recipe)return null;const base=catalog.bases[0];if(!base)return null;const e=engineFor(base),item=fresh(e,'normal',101),s=new CraftSession(e,item,new SeededRng(101));const out=s.apply(recipe.costs[0][0],recipe.id);
 return out.ok&&!validateItem(e,out.item)&&!!out.secondary?{engine:e,item,base:base.name,action:recipe.costs[0][0],selection:recipe.id}:null;
}});
scenarioSpecs.push({family:'aldur-legacy',label:"Aldur's Legacy on Bramblejack",find:()=>{
 const b=catalog.bases.find(x=>x.name==='Rusted Cuirass');if(!b)return null;const e=engineFor(b),u=e.uniques?.find(x=>x.name==='Bramblejack');if(!u)return null;
 for(let seed=1;seed<=3;seed++)try{const item=createUniqueInput(e,u.id,85,new SeededRng(seed));const s=new CraftSession(e,item,new SeededRng(seed));const a=s.apply("Artificer's Orb");if(!a.ok||!s.item.sockets.length)continue;const id='Metadata/Items/SoulCores/RuneWarpingOlrothsLegacy';s.socket(id,0);const secondary=s.history.at(-1)?.secondaryAugments?.[0];if(s.item.special?.destroyed&&secondary?.id==='Metadata/Items/SoulCores/RuneOlrothsLegacyBramblejack')return {engine:e,item,base:b.name,sequence:[{action:"Artificer's Orb"},{kind:'socket',augmentId:id,index:0}]};}catch{}return null;
}});
for(const [id,sourceId,targetId] of [
 ['Metadata/Items/SoulCores/RuneConvertLightning','SpellDamageGainedAsFire1','SpellDamageGainedAsLightning1'],
 ['Metadata/Items/SoulCores/RuneConvertCold','SpellDamageGainedAsFire1','SpellDamageGainedAsCold1'],
 ['Metadata/Items/SoulCores/RuneConvertFire','SpellDamageGainedAsCold1','SpellDamageGainedAsFire1'],
])scenarioSpecs.push({family:'rune-conversion',label:AUGMENT_RULES[id]?.name??id,find:()=>{
 const b=catalog.bases.find(x=>x.itemClass==='Wand');if(!b)return null;const e=engineFor(b),mod=e.byId.get(sourceId);if(!mod)return null;const stat=mod.stats[0]?.id;if(!stat)return null;
 const item={...createItem(b,85,'rare'),modifiers:[{id:sourceId,values:{[stat]:14}}],sockets:[null]};if(validateItem(e,item))return null;
 const s=new CraftSession(e,item,new SeededRng(111));try{s.socket(id,0);}catch{return null;}if(s.item.sockets[0]?.id!==id||s.item.modifiers[0]?.id!==targetId)return null;
 return {engine:e,item,base:b.name,sequence:[{kind:'socket',augmentId:id,index:0}]};
}});

const executable = currencies.filter(c => !unavailableReason(c.id));
for (const currency of executable) {
  scenarioSpecs.push({
    family: 'catalog/' + currency.category,
    label: currency.name,
    find: () => stressInput(currency),
  });
}
const discovered=[];
for(const spec of scenarioSpecs){ try {const probe=spec.find();discovered.push({...spec,probe:probe??null,...(!probe&&{discoveryError:lastProbeFailure})});}catch(error){discovered.push({...spec,probe:null,discoveryError:String(error)});} }
const uniqueFamilies=[...new Set(discovered.filter(x=>x.probe).map(x=>x.family))];
if(!uniqueFamilies.length) throw new Error('No legal integrated Workshop scenarios discovered.');
const perFamily=Math.ceil(TARGET/uniqueFamilies.length);
const familyResults=[]; const failures=[]; let totalTransitions=0;
for(const family of uniqueFamilies){
 const specs=discovered.filter(s=>s.family===family&&s.probe);
  const count=Math.ceil(perFamily/specs.reduce((n,s)=>n+(s.probe.sequence?.length??1),0));
 for(const spec of specs){
  const p=spec.probe, scenario={family,label:spec.label,base:p.base ?? p.engine.base.name,action:p.action ?? spec.name,attempts:0,successes:0,validated:0,undos:0,redos:0,replays:0,forks:0,spendChecks:0,rejections:0,restorations:0,seedSet:[],...(p.currencyId && {currencyId:p.currencyId})};
  for(let i=0;i<count;i++){
   const seed=(0xA51B1E+i*7919+family.length*313)>>>0; scenario.seedSet.push(seed);
   let session;
   try {session=new CraftSession(p.engine,p.item,new SeededRng(seed)); for(const omen of p.omens ?? []) session.toggleOmen(omen);
    const verify = i % 10 === 0;
    const checkpoint = verify ? session.checkpoint() : null;
    if (verify) {
      const invalid = session.apply(choose, 'stale-option');
      if (invalid.ok || Object.keys(session.spentById).length) throw Error('Stale selection committed');
      assertRestored(checkpoint, session.checkpoint());
      scenario.rejections++;
    }
    const before=session.item; const beforeSpent=structuredClone(session.spentById); const action=p.action??spec.name;
    const seq=p.sequence ?? [{action,selection:p.selection}];
    let expected=session.step; const observed=[];
    for(const step of seq){
      const stepSpent=structuredClone(session.spentById);
      const selected=step.pickCurrent?session.item.pending?.options?.[0]?.id:step.selection;
      const priorItem = session.item;
      const preview=step.kind==='recombine'||step.kind==='socket'?null:previewWorkshop(session.engine,session.item,step.action,session.activeOmens,selected);
      if(preview?.reason) throw new Error(`preflight drift: ${preview.reason}`);
      let out;
      if(step.kind==='recombine')out=session.recombine(step.other,step.selected);
      else if(step.kind==='socket'){try{session.socket(step.augmentId,step.index);out={ok:true,item:session.item};}catch(error){out={ok:false,reason:String(error)};}}
      else out=session.apply(step.action,selected);
      scenario.attempts++;
      if(!out.ok) throw new Error(out.reason);
      expected++;
      const entry = session.history.at(-1);
      if (p.currencyId) {
        // A paid witness can have additional, free resolution steps (Siphoner).
        const paid = entry.costs.includes(p.currencyId);
        if (observed.length === 0 && !paid) throw Error('Missing expected currency cost');
        if (observed.length && paid) throw Error('Charged for the same currency during resolution');
      }
      assertProtected(priorItem, session.item);
      for (const extra of entry.secondary ?? []) {
        const invalid = validateItem(siblingEngine(session.engine, extra.base.id), extra);
        if (invalid) throw Error('Invalid secondary item ' + invalid);
      }
      const invalid=validateItem(session.engine,session.item); if(invalid) throw new Error(`post-transition validation: ${invalid}`);
      if(session.step!==expected) throw new Error(`step count drift: wanted ${expected}, got ${session.step}`);
      if(!costDeltaMatches(stepSpent,session.spentById,preview?.costs ?? (step.kind==='socket'?[step.augmentId]:[]),preview?.amounts)) throw new Error('currency cost did not match the committed transition');
      scenario.successes++;scenario.validated++;scenario.spendChecks++;totalTransitions++;
      observed.push(structuredClone(session.item));
    }
    for(let j=0;j<seq.length;j++) if(!session.undo())throw new Error('undo unexpectedly unavailable'); else scenario.undos++;
    if(!same(session.item,before)||!same(session.spentById,beforeSpent))throw new Error('undo lost starting item or refunded spend incorrectly');
    if(verify) {
      assertRestored(checkpoint, session.checkpoint());
      scenario.restorations++;
    }
    if(i%100===0){
      const fork=session.fork();if(!same(fork.item,session.item))throw new Error('fork did not reproduce current item');
      if(fork.step>0){fork.undo();if(validateItem(p.engine,fork.item))throw new Error('forked checkpoint failed validation');}
      scenario.forks++;
      for(let j=0;j<seq.length;j++)if(!session.redo())throw new Error('redo unexpectedly unavailable');
      if(!same(session.item,observed.at(-1)))throw new Error('redo did not restore the prior item');
      scenario.redos+=seq.length;
      for(let j=0;j<seq.length;j++)session.undo();
      const replay=[]; for(const step of seq){const selection=step.pickCurrent?session.item.pending?.options?.[0]?.id:step.selection;let out;if(step.kind==='recombine')out=session.recombine(step.other,step.selected);else if(step.kind==='socket'){try{session.socket(step.augmentId,step.index);out={ok:true,item:session.item};}catch(error){out={ok:false,reason:String(error)};}}else out=session.apply(step.action,selection);if(!out.ok)throw new Error(`replay failed: ${out.reason}`);replay.push(session.item);const invalid=validateItem(session.engine,session.item);if(invalid)throw new Error(invalid);}
      for(let j=0;j<seq.length;j++)session.undo();
      const again=[]; for(const step of seq){const selection=step.pickCurrent?session.item.pending?.options?.[0]?.id:step.selection;let out;if(step.kind==='recombine')out=session.recombine(step.other,step.selected);else if(step.kind==='socket'){try{session.socket(step.augmentId,step.index);out={ok:true,item:session.item};}catch(error){out={ok:false,reason:String(error)};}}else out=session.apply(step.action,selection);if(!out.ok)throw new Error(`second replay failed: ${out.reason}`);again.push(session.item);}
      if(!same(observed,replay) || !same(replay,again))throw new Error('RNG replay mismatch after undo');
      scenario.replays++;
      for(let j=0;j<seq.length;j++)session.undo();
    }
   }catch(error){failures.push({family,label:spec.label,base:p.base ?? p.engine.base.name,baseId:p.engine.base.id,itemLevel:p.item.itemLevel,
    modifierIds:p.item.modifiers.map(m=>m.id),prefixCount:p.item.modifiers.filter(m=>p.engine.byId.get(m.id)?.affixType==='prefix').length,
    suffixCount:p.item.modifiers.filter(m=>p.engine.byId.get(m.id)?.affixType==='suffix').length,
    transitionSeed:seed,iteration:i,error:String(error)}); break;}
  }
  scenario.seedSet=[...new Set(scenario.seedSet)].slice(0,10);familyResults.push(scenario);
 }
}

const controls={staleChoice:false,invalidReveal:false,freeReroll:false,putrefactionBounded:false,lockForecastPreserved:false,lockClearedAfterUse:false,rngMismatchDetected:false,incorrectCostDetected:false,lostFractureDetected:false,originalEmotionOverflowRejected:false,infuserBelowMaximumQualityRejected:false,coreWithoutInputRejected:false,staleRuneforgeRecipeRejected:false,sanctificationRepeatRejected:false,fracturedRuneConversionPreserved:false,cadiganSocketBoundProtected:false};
for(const row of discovered.filter(x=>x.probe)){
 const p=row.probe;
 {
  const s=new CraftSession(p.engine,p.item,new SeededRng(987));
  if(!p.sequence){
   const itemBefore=JSON.stringify(s.item); const spentBefore=JSON.stringify(s.spentById);
   const bad=s.apply(choose,'stale-choice'); controls.staleChoice ||= !bad.ok&&JSON.stringify(s.item)===itemBefore&&JSON.stringify(s.spentById)===spentBefore;
   const badReveal=s.apply(reveal); controls.invalidReveal ||= !badReveal.ok&&JSON.stringify(s.item)===itemBefore&&JSON.stringify(s.spentById)===spentBefore;
  }
  const before=s.item;const spentBefore=structuredClone(s.spentById);const key=p.action??row.name;const preview=previewWorkshop(p.engine,before,key,[],p.selection);const one=s.apply(key,p.selection);
  if(one.ok){controls.incorrectCostDetected ||= costDeltaMatches(spentBefore,s.spentById,preview.costs);s.undo();const two=s.apply(key,p.selection);controls.rngMismatchDetected ||= two.ok&&JSON.stringify(one.item)===JSON.stringify(two.item);}
 }
}
const ordinary=discovered.find(x=>x.family==='ordinary'&&x.probe)?.probe;
if(ordinary){const row=ordinary.item.modifiers[0];if(row){const fractured={...ordinary.item,fracturedId:row.id};const malformed={...fractured,modifiers:fractured.modifiers.filter(x=>x.id!==row.id)};controls.lostFractureDetected=!!validateItem(ordinary.engine,malformed);}}
const costProbe=discovered.find(x=>x.probe)?.probe;
if(costProbe){const session=new CraftSession(costProbe.engine,costProbe.item,new SeededRng(445));const preview=previewWorkshop(costProbe.engine,session.item,costProbe.action,[],costProbe.selection);const result=session.apply(costProbe.action,costProbe.selection);if(result.ok){const expected=preview.costs;const fake={...session.spentById,[expected[0]]:(session.spentById[expected[0]]??0)+1};controls.incorrectCostDetected=costDeltaMatches({},session.spentById,expected)&&!costDeltaMatches({},fake,expected);}}
{
 const base=catalog.bases.find(x=>x.name==='Emerald'&&x.itemClass==='Jewel');
 const id='Metadata/Items/Currency/DistilledEmotion1';
 if(base){const engine=engineFor(base),item=fresh(engine,'rare',1),session=new CraftSession(engine,item,new SeededRng(10847895));
  const before=JSON.stringify(session.item),spent=JSON.stringify(session.spentById),result=session.apply(id);
  controls.originalEmotionOverflowRejected=(!result.ok||!validateItem(engine,result.item))&&(!result.ok?session.step===0&&JSON.stringify(session.item)===before&&JSON.stringify(session.spentById)===spent:true);
 }
}
const specialProbe=discovered.find(x=>x.family==='special'&&x.probe&&x.label==='Hinekora\'s Lock');
if(specialProbe){const p=specialProbe.probe,s=new CraftSession(p.engine,p.item,new SeededRng(77));const lock=s.apply(p.action);if(lock.ok){controls.lockForecastPreserved=s.forecast('Exalted Orb').ok;const use=s.apply('Exalted Orb');controls.lockClearedAfterUse=use.ok&&!s.item.special?.hinekoraLock;}}
const echoBase=discovered.find(x=>x.family==='abyss'&&x.probe);
if(echoBase){
 const p=echoBase.probe;const s=new CraftSession(p.engine,p.item,new SeededRng(8));
 const b=s.apply(p.action);const shown=b.ok?s.apply(reveal):b;
 if(shown.ok){const before=JSON.stringify(s.item),spend=JSON.stringify(s.spentById);const invalid=s.apply(reroll);controls.freeReroll=!invalid.ok&&JSON.stringify(s.item)===before&&JSON.stringify(s.spentById)===spend;}
}
const multi=discovered.find(x=>x.family==='putrefaction'&&x.probe);if(multi)controls.putrefactionBounded=!!multi.probe.sequence.length&&multi.probe.sequence.length<=13;
const infuser=discovered.find(x=>x.family==='infuser'&&x.probe);
if(infuser){const p=infuser.probe;const item={...p.item,quality:0};const s=new CraftSession(p.engine,item,new SeededRng(91));const before=JSON.stringify(s.item),spent=JSON.stringify(s.spentById),r=s.apply(p.action);controls.infuserBelowMaximumQualityRejected=!r.ok&&s.step===0&&JSON.stringify(s.item)===before&&JSON.stringify(s.spentById)===spent;}
const coreScenario=discovered.find(x=>x.family==='core-destabiliser'&&x.probe);
if(coreScenario){const p=coreScenario.probe,s=new CraftSession(p.engine,p.item,new SeededRng(92)),before=JSON.stringify(s.item),spent=JSON.stringify(s.spentById),r=s.apply(p.action);controls.coreWithoutInputRejected=!r.ok&&s.step===0&&JSON.stringify(s.item)===before&&JSON.stringify(s.spentById)===spent;}
const forgeScenario=discovered.find(x=>x.family==='runeforge'&&x.probe);
if(forgeScenario){const p=forgeScenario.probe,s=new CraftSession(p.engine,p.item,new SeededRng(93)),before=JSON.stringify(s.item),spent=JSON.stringify(s.spentById),r=s.apply(p.action,'forge/stale-recipe-id');controls.staleRuneforgeRecipeRejected=!r.ok&&s.step===0&&JSON.stringify(s.item)===before&&JSON.stringify(s.spentById)===spent;}
const sanctScenario=discovered.find(x=>x.family==='sanctification'&&x.probe);
if(sanctScenario){const p=sanctScenario.probe,s=new CraftSession(p.engine,p.item,new SeededRng(94));s.toggleOmen('Omen of Sanctification');const first=s.apply(p.action);if(first.ok){const before=JSON.stringify(s.item),spent=JSON.stringify(s.spentById);try{s.toggleOmen('Omen of Sanctification');}catch{}controls.sanctificationRepeatRejected=JSON.stringify(s.item)===before&&JSON.stringify(s.spentById)===spent&&s.step===1;}}
{
 const scenario=discovered.find(x=>x.family==='rune-conversion'&&x.probe);
 if(scenario){const p=scenario.probe,modifierId=p.item.modifiers[0]?.id,runeId=p.sequence[0]?.augmentId;if(modifierId&&runeId){const item={...p.item,fracturedId:modifierId},result=previewRuneConversion(p.engine,item,runeId,0);controls.fracturedRuneConversionPreserved=!result.ok&&/fractured/.test(result.reason);}}
}
{
 const b=catalog.bases.find(x=>x.itemClass==='Gloves');const id='Metadata/Items/SoulCores/RuneWarpingCreateJewelSocket';
 if(b){const item={...createItem(b,80,'normal'),sockets:[null,{id:'bound-control',name:'Bound control',effects:[],icon:null,socketBound:true}]};const result=specialSocketTransformation(item,id,0);controls.cadiganSocketBoundProtected=result?.ok===false;}
}

const expectedFamilies=['ordinary','essence','alloy','quality','socket','special','extraction','forgemark','distillation','instill','recombination','abyss','putrefaction','gem','flux','waystone','bloodforged','vaal','sanctification','core-destabiliser','socket-special','runeforge','infuser','aldur-legacy','rune-conversion','warping-influence'];
const missingFamilies=expectedFamilies.filter(name=>!uniqueFamilies.includes(name));
const sampled = new Set(familyResults.filter(s => s.validated > 0 && s.currencyId).map(s => s.currencyId));
const missingCurrencies = executable.filter(c => !sampled.has(c.id)).map(c => c.id);
const report={schemaVersion:2,source:{patch:catalog.patch,sha256:digest,targetSha256:targetDigest,sourceRevision:targetSource.sourceRevision,baseCount:catalog.bases.length,modCount:catalog.mods.length},replay:{seedFormula:'0xA51B1E + i*7919 + family.length*313 (uint32)',targetTransitions:TARGET,actualTransitions:totalTransitions,uniqueFamilies:uniqueFamilies.length,transitionsPerFamily:perFamily,command:'node scripts/poe2-workshop-stress.mjs --check'},summary:{scenarios:familyResults.length,currencyIds:sampled.size,missingCurrencies,
  rejectedAttempts:familyResults.reduce((n,x)=>n+x.rejections,0),
  restoredCheckpoints:familyResults.reduce((n,x)=>n+x.restorations,0),successes:familyResults.reduce((n,x)=>n+x.successes,0),validated:familyResults.reduce((n,x)=>n+x.validated,0),failures:failures.length,missingFamilies},families:familyResults,negativeControls:controls,regressionFixture:{case:'Liquid Emotion forced-prefix overflow',base:'Emerald',baseId:'Metadata/Items/Jewels/JewelDex',itemLevel:80,currencyId:'Metadata/Items/Currency/DistilledEmotion1',startingItemSeed:1,transitionSeed:10847895,modifiers:['JewelFlaskChargesGained','JewelCharmChargesGained','JewelFragmentDamage','JewelQuiverEffect'],startingSideCounts:{prefix:2,suffix:2},expectation:'the operation rejects without changing item or cost, or returns a valid item'},failures,discovery:discovered.filter(x=>!x.probe).map(x=>({family:x.family,label:x.label,reason:x.discoveryError??'No legal pinned scenario found'}))};
const text=JSON.stringify(report,null,2)+'\n';
if(CHECK){const existing=await readFile(outputPath,'utf8').catch(()=>null);if(!existing||existing!==text)throw new Error('Stress report is stale; regenerate with node scripts/poe2-workshop-stress.mjs');}
else await writeFile(outputPath,text);
const md=`# Integrated Workshop stress report\n\nGenerated from pinned item catalog SHA-256 \`${digest}\` and target supplement SHA-256 \`${targetDigest}\` (patch ${catalog.patch}, RePoE revision ${targetSource.sourceRevision}).\n\n- Successful and validated transitions: ${totalTransitions} / ${TARGET} target\n- Paid currency identities: ${sampled.size} / ${executable.length}. Missing IDs: ${missingCurrencies.length}\n- Rejection and RNG restoration checks: ${report.summary.rejectedAttempts}\n- Scenario rows: ${familyResults.length}; failures: ${failures.length}; missing families: ${missingFamilies.length}\n- Replay seed formula: \`${report.replay.seedFormula}\`\n- Reproduce: \`node scripts/poe2-workshop-stress.mjs\`; verify: \`node scripts/poe2-workshop-stress.mjs --check\`\n\n## Per-family results\n\n| Family | Scenario | Base | Transitions | Undo | Redo | Fork | Replay |\n| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |\n${familyResults.map(x=>`| ${x.family} | ${x.label} | ${x.base} | ${x.validated} | ${x.undos} | ${x.redos} | ${x.forks} | ${x.replays} |`).join('\n')}\n\n## Controls and gaps\n\nAll failure controls must be true: \`${JSON.stringify(controls)}\`. The regression fixture is a rare Emerald Jewel at item level 80 with modifiers \`${report.regressionFixture.modifiers.join(', ')}\`; the fixed verifier checks that Diluted Liquid Ire (\`${report.regressionFixture.currencyId}\`) cannot commit the previously observed 2-prefix/2-suffix overflow under RNG seed ${report.regressionFixture.transitionSeed}. Unsupported or undiscovered scenarios are recorded in the JSON report and cause a nonzero exit.\n\nThe verifier validates the engine's deterministic model and replay behavior. It does not establish actual in-game odds; the JSON report records all sampled base/action pairs and seeds.\n`;
const addedCoverage=`## Added mechanics covered

The expanded scenarios include every Bloodvial, all four Vaal Infusers, Vaal Orb, Omen of Sanctification with a Divine Orb, Core Destabiliser, Runeforging, Bramblejack through Aldur's Legacy, three verified elemental Rune conversions, Cadigan's Epiphany, Astrid's Creativity, Serle's Triumph, Masterwork Rune, and the Warping influence pool. The Warping fixture commits Uhtred's Sidereus and checks all 17 Chronomancy modifiers become eligible on Rough Greaves. Random Alchemy output is not used as the positive witness for that family. Well of Souls coverage retains stacked Omens, Echoes rerolls, protected removals, stale selections and bounded Putrefaction.

## Controls and gaps`;
const mdReport=md.replace('## Controls and gaps',addedCoverage);
if(CHECK){const current=await readFile(mdPath,'utf8').catch(()=>null);if(current!==mdReport)throw new Error('Markdown report is stale; regenerate with node scripts/poe2-workshop-stress.mjs');}
else await writeFile(mdPath,mdReport);
console.log(`validated ${totalTransitions} transitions across ${uniqueFamilies} families; failures=${failures.length}; discovery gaps=${report.discovery.length}`);
if(totalTransitions<TARGET||report.discovery.length||missingCurrencies.length||failures.length||missingFamilies.length||Object.values(controls).some(v=>!v))process.exitCode=1;
