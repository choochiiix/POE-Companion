import assert from 'node:assert/strict'
import test from 'node:test'
import {deflateSync} from 'node:zlib'
import {createRequire} from 'node:module'
import {shift,sweep,evaluateBuild,comparisonGate} from './evaluation.ts'
import {sensitivity,issues} from './intelligence/audit.ts'
import {decodeCode,readPlan,importPlan,exportPlan} from './interop/guidance.ts'
import {parseItem} from './interop/paste.ts'
import {marks,search,filterSnippet} from './discovery/search.ts'
import {data as referenceData} from '../../../../scripts/pob2-fixture-inputs.mjs'
const require=createRequire(import.meta.url)
const data={skills:require('../../../public/poe2/skills/data.json'),tree:require('../../../public/poe2/tree/tree.json'),characters:require('../../../public/poe2/character/classes.json')}
test('model deltas distinguish missing, zero and percentage points',()=>{
 assert.equal(shift(null,1),null)
 assert.deepEqual(shift(0,100),{delta:100,relative:null})
 assert.deepEqual(shift(75,61,true),{delta:-14,relative:null})
})
test('physical hit sweep keeps synthetic armour outputs provisional until real evidence is registered',()=>{
 const b=Object.freeze({baseStats:Object.freeze({armour:1000,life:300,coldResistance:75})})
 const ev=evaluateBuild(b,{})
 const points=sweep(ev,'physical',100)
 assert.equal(points[9].taken,null)
 assert.ok(points.every(p=>p.trusted===false&&p.taken===null&&p.reduction===null))
 assert.throws(()=>sweep(ev,'physical',0))
 assert.equal(sweep(evaluateBuild({},{}),'physical',1)[0].taken,null)
 const changes=sensitivity(ev)
 assert.equal(changes[0].after,null)
 assert.equal(changes[0].trusted,false)
 assert.equal(changes.at(-1).after,null)
 assert.equal(changes.at(-1).trusted,false)
 assert.equal(ev.result.resources.life.value,300)
})
test('comparison gate rejects mismatched setups, unresolved effects and unverified attack hit chance',()=>{
 const build={className:'Warrior',level:55,poe2Skills:[{groupId:'test-strike',skillId:'test-strike',name:'Test Strike',
  selected:true,weaponSet:1,kind:'attack',baseTime:1,calculation:{kind:'attack',baseTime:1,baseCritChance:5,
   critMultiplier:1.5,damageEffectiveness:1,damage:{physical:{min:10,max:20}}}}]}
 const before=evaluateBuild(build,referenceData,0,0)
 const otherSet={...build,weaponSet:2}
 const alternate=evaluateBuild(otherSet,referenceData,0,0)
 assert.equal(comparisonGate(build,otherSet,before,alternate).sameSet,false)
 assert.equal(comparisonGate(build,otherSet,before,alternate).canCompare,false)
 const selected=(build.poe2Skills||[]).find(group=>group.selected)
 assert.ok(selected)
 const otherPart={...build,poe2Skills:build.poe2Skills.map(group=>group===selected?{...group,skillPart:2}:group)}
 const otherPartEvaluation=evaluateBuild(otherPart,referenceData,0,0)
 assert.equal(comparisonGate(build,otherPart,before,otherPartEvaluation).samePart,false)
 const unresolved={...build,pobSource:{omissions:['Unknown imported calculation field']}}
 const unresolvedEvaluation=evaluateBuild(unresolved,referenceData,0,0)
 assert.equal(comparisonGate(build,unresolved,before,unresolvedEvaluation).canCompareMetric('offence.dps'),false)
 assert.equal(before.input.skill?.kind,'attack')
 assert.equal(before.result.offence?.chanceToHit,null)
 assert.equal(comparisonGate(build,build,before,before).canCompareOffence,false)
})
test('official guidance IDs and intervals stay separate from allocations',()=>{
 const id='Metadata/Items/Gems/SkillGemEarthquake'
 const key=Object.values(data.tree.nodes).find(n=>n.sourceId==='strength17').id
 const {json}=exportPlan('Titan Warrior',{className:'Warrior',ascendancy:'Titan',tree:{allocatedNodeIds:[key],nodeWeaponSets:{[key]:[1]}},poe2Skills:[{skillId:id}]},data)
 const plan=readPlan(json)
 assert.equal(plan.ascendancy,'Warrior1')
 assert.deepEqual(plan.passives,[{id:'strength17',weapon_set:0}])
 assert.equal(plan.skills[0].id,id)
 const imported=importPlan(json,data,'')
 assert.equal(imported.build.className,'Warrior')
 assert.equal(imported.build.tree,undefined)
 assert.deepEqual(imported.omissions,[])
 const retained=exportPlan('Retained', {...imported.build,level:50},data)
 assert.equal(readPlan(retained.json).skills[0].id,id)
 assert.match(retained.omissions[0],/preserved/)
 const edited=exportPlan('Retained edits',{...imported.build,tree:{allocatedNodeIds:[key],nodeWeaponSets:{[key]:[2]}},poe2Skills:[{skillId:id,supports:[]}]},data)
 assert.deepEqual(readPlan(edited.json).passives,[{id:'strength17',weapon_set:1}])
 assert.deepEqual(readPlan(edited.json).skills,[{id,support_skills:[]}])
 assert.throws(()=>readPlan('{"name":"x","passives":[{"id":"a","weapon_set":3}]}'))
 assert.throws(()=>readPlan('{"name":"x","skills":[{"id":"a","level_interval":[9,2]}]}'))
 assert.throws(()=>readPlan('{"name":"x","__proto__":1}'))
 assert.throws(()=>readPlan('{"name":"x","skills":["a","a"]}'))
})
test('socket effects use only supported global text and expose unknown lines',()=>{
 const {result}=evaluateBuild({equipment:{helmet:{sockets:[{effects:['+10% to Fire Resistance','30% increased Armour']}]}}},{})
 assert.equal(result.resistances.fire.effective,10)
 assert.ok(result.diagnostics.some(d=>d.effect.includes('30% increased Armour')))
})
test('local codes use bounded zlib and reject links and oversized expansion',async()=>{
 const code=s=>deflateSync(s).toString('base64url')
 const xml='<PathOfBuilding2/>'
 assert.equal(await decodeCode(code(xml)),xml)
 await assert.rejects(decodeCode('https://invalid'))
 await assert.rejects(decodeCode(code('X'.repeat(2100000))))
})
test('real ring preserves unknown and fractured lines without simulating local damage',()=>{
 const items=require('../../../public/poe2/items/items.json')
 const raw='Item Class: Rings\r\nRarity: Rare\r\nSwift Loop\r\nRuby Ring\r\n--------\r\nItem Level: 57\r\n+20% to Fire Resistance (fractured)\r\nMystery'
 const p=parseItem(raw,items)
 assert.equal(p.instance.clipboardText,raw)
 const b={level:1,equipment:{'ring-one':p.instance}}
 const result=evaluateBuild(b,{}).result
 assert.equal(result.resistances.fire.effective,20)
 assert.ok(issues(b,result).some(r=>r.text.includes('Mystery')))
 assert.throws(()=>parseItem(raw,{...items,bases:[p.record,p.record]}))
})
test('search prioritizes IDs and watch filters cannot inject commands',()=>{
 const rows=['Fireball 2','Fireball'].map((name,i)=>({name,key:name,kind:'Gem',index:name.toLowerCase(),id:String(i)}))
 assert.equal(search(rows,'fireball')[0].name,'Fireball')
 const row={name:'Ruby Ring',level:60,priority:1}
 assert.match(filterSnippet([row]),/^Show\n    BaseType == "Ruby Ring"/)
 assert.throws(()=>filterSnippet([{...row,name:'Ring"\nHide'}]))
 assert.throws(()=>marks('[{"key":"item"}]'))
})
