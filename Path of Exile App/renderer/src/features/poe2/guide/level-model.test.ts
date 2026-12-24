import test from 'node:test';
import assert from 'node:assert/strict';
import { guideLevelRequirements,guideLevelStages } from './level-model.ts';
import type { GuideContext } from './types.ts';

const base = (id:string,name:string,required:number) => ({itemId:id,baseId:id,name,baseType:name,itemClass:'Helmet',rarity:'Normal',requirements:{level:required,strength:0,dexterity:0,intelligence:0},allowedSlots:['helmet'],implicit:[],explicit:[],modifiers:[],baseStats:{},tags:[],level:required});
const start={className:'Warrior',ascendancy:'',level:10,equipment:{helmet:base('old','Old helm',5)},weaponSets:{},poe2Skills:[],tree:{className:'Warrior',ascendancy:'',allocatedNodeIds:['a'],nodeWeaponSets:{},attributeSelections:{},variantSelections:{},masterySelections:{}}};
const next={...start,level:20,equipment:{helmet:base('new','New helm',25)},tree:{...start.tree,allocatedNodeIds:['a','b']}};
const data={skills:{gems:[]},items:{bases:[],uniques:[]},characters:{classes:[]}};
const context={build:next,name:'Test',data,sources:{issues:[],tree:{nodes:{a:{id:'a',name:'First passive'},b:{id:'b',name:'Second passive'}}}},encounter:{penalty:0,enemy:0},notes:[],stages:[{name:'Starting',level:10,build:start},{name:'Next',level:15,build:next}]} as unknown as GuideContext;

test('level path shows starting snapshot and exact adjacent gear/passive changes with capture warning',()=>{
 const stages=guideLevelStages(context);
 assert.equal(stages.length,2);
 assert.equal(stages[0].gear[0].detail,'Old helm');
 assert.match(stages[1].gear[0].detail,/Old helm → New helm/);
 assert.match(stages[1].passives[0].detail,/Second passive \[b\]/);
 assert.match(stages[1].notes[0],/Captured at level 20/);
});

test('guide without stages groups actual source-backed equipment requirements instead of inventing milestones',()=>{
 const result=guideLevelRequirements({...context,stages:[]});
 assert.ok(result.groups.some(group=>group.level===25&&group.rows.some(row=>row.title.includes('New helm'))));
 assert.match(result.notes.at(-1)??'',/not suggested leveling stages/);
});
